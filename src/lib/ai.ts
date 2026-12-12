import { keywordHint, type ReplyClass } from "@/domain/classify";

const RIGHTS = [
  "information in plain and understandable language",
  "disclosure of the price of goods or services",
  "product labelling and trade descriptions",
  "disclosure where goods are reconditioned or second-hand",
  "a sales record",
  "fair and honest dealing, including not being subjected to unconscionable terms",
  "a choice of supplier, and not being forced to buy something extra",
  "cancellation of an advance booking, reservation, or order in the circumstances the Act allows",
  "goods that are safe and of good quality, including the implied warranty of quality",
  "being heard, and a path to redress",
];

export function aiConfigured(): boolean {
  return (process.env.OPENAI_API_KEY?.trim() ?? "") !== "";
}

type ChatResult = { ok: true; text: string } | { ok: false; error: string };

async function chat(system: string, user: string): Promise<ChatResult> {
  const key = process.env.OPENAI_API_KEY?.trim() ?? "";
  if (key === "") return { ok: false, error: "AI assist is off until an API key is added." };
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user.slice(0, 12000) },
        ],
      }),
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) {
      return {
        ok: false,
        error: `The AI service returned an error (${response.status}). Nothing on the file was changed.`,
      };
    }
    const payload = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = payload.choices?.[0]?.message?.content?.trim() ?? "";
    if (text === "") return { ok: false, error: "The AI service returned an empty reply. Nothing on the file was changed." };
    return { ok: true, text };
  } catch {
    return { ok: false, error: "The AI service did not respond. Nothing on the file was changed." };
  }
}

const ADVISORY =
  "This is advisory only. It is not legal advice and it is not a decision of the Commission. The officer decides.";

export async function mandateCheck(summary: string, sector: string): Promise<{
  mode: "ai" | "checklist";
  text: string;
  error: string | null;
}> {
  if (!aiConfigured()) {
    return {
      mode: "checklist",
      error: null,
      text: [
        "AI assist is off, so this is a checklist, not an assessment.",
        "",
        "Ask two questions before the file goes further:",
        "1. Is this a consumer complaint, rather than (for example) unpaid wages, a land dispute, or a purely criminal matter for the police?",
        "2. Does the story look like one of these rights in the Federal Competition and Consumer Protection Act 2018?",
        ...RIGHTS.map((right) => `   • ${right}`),
        "",
        `Sector on the file: ${sector}.`,
        ADVISORY,
      ].join("\n"),
    };
  }
  const result = await chat(
    [
      "You help a complaints officer at Nigeria's Federal Competition and Consumer Protection Commission do a first look at a new complaint.",
      "Use only the consumer-rights ideas listed. Do not invent section numbers of the Act.",
      "Rights:",
      ...RIGHTS.map((right) => `- ${right}`),
      "Matters that are often outside this desk include pure employment or wage claims, land title, family disputes, and crimes with no consumer element.",
      "Reply in plain prose of at most 180 words. Start with one of: Leaning: within the mandate / Leaning: outside the mandate / Leaning: unclear.",
      "Name which listed rights, if any, the story appears to touch. Say what fact is missing if you cannot tell.",
      `End with this sentence: ${ADVISORY}`,
    ].join("\n"),
    `Sector: ${sector}\n\nComplaint:\n${summary}`,
  );
  if (!result.ok) return { mode: "ai", text: "", error: result.error };
  return { mode: "ai", text: result.text, error: null };
}

export async function classifyReply(text: string): Promise<{
  mode: "ai" | "keyword";
  classification: ReplyClass | null;
  text: string;
  error: string | null;
}> {
  if (!aiConfigured()) {
    const hint = keywordHint(text);
    return { mode: "keyword", classification: hint.classification, text: hint.note, error: null };
  }
  const result = await chat(
    [
      "You read a company's reply to a consumer complaint for a case officer.",
      "Classify it as exactly one of: resolved, will_resolve, disputes, unclear.",
      "resolved = they say it is already fixed. will_resolve = they promise to fix it. disputes = they deny wrongdoing or reject the complaint. unclear = you cannot tell.",
      "Reply as JSON only: {\"classification\":\"resolved|will_resolve|disputes|unclear\",\"summary\":\"two or three sentences\"}.",
      "Do not give legal advice.",
    ].join("\n"),
    text,
  );
  if (!result.ok) return { mode: "ai", classification: null, text: "", error: result.error };
  try {
    const parsed = JSON.parse(result.text) as { classification?: string; summary?: string };
    const classification = parsed.classification;
    if (classification !== "resolved" && classification !== "will_resolve" && classification !== "disputes" && classification !== "unclear") {
      return { mode: "ai", classification: null, text: result.text, error: null };
    }
    return {
      mode: "ai",
      classification,
      text: `${parsed.summary ?? ""}\n\n${ADVISORY}`,
      error: null,
    };
  } catch {
    return { mode: "ai", classification: null, text: result.text, error: null };
  }
}

export async function polishDraft(draft: string): Promise<{ text: string; error: string | null }> {
  if (!aiConfigured()) {
    return { text: "", error: "AI assist is off, so the draft was not rewritten. Edit it yourself, or add an API key." };
  }
  const result = await chat(
    [
      "You polish a draft letter for a Nigerian public-service complaints desk.",
      "Keep every fact, name, date, case reference, and deadline. Do not invent facts or legal conclusions.",
      "Use formal, plain English. Keep the placeholder banner if it is present.",
      "Return only the revised letter.",
    ].join("\n"),
    draft,
  );
  if (!result.ok) return { text: "", error: result.error };
  return { text: `${result.text}\n\n${ADVISORY}`, error: null };
}
