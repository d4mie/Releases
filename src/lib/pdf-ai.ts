import { emptyFields, type PdfFields } from "@/domain/pdf-fields";

export type PdfAiProvider = "gemini" | "openai";

export function pdfAiProvider(): PdfAiProvider | null {
  if ((process.env.GEMINI_API_KEY?.trim() ?? "") !== "") return "gemini";
  if ((process.env.OPENAI_API_KEY?.trim() ?? "") !== "") return "openai";
  return null;
}

export type AiPdfResult =
  | { ok: true; fields: PdfFields; summary: string }
  | { ok: false; error: string };

const PROMPT = `Read this consumer complaint. Reply with JSON only, no markdown, using these keys:
ref, complainantName, complainantEmail, complainantPhone, complainantAddress, respondentName, respondentEmail, respondentAddress, sector, receivedOn, details, summary.
receivedOn must be YYYY-MM-DD when the date is clear, otherwise "".
summary is two or three plain sentences: what the complainant wants and the key facts.
Use "" for any field that is not in the document. Do not invent a reference.`;

function asFields(value: Record<string, unknown>): PdfFields {
  const fields = emptyFields();
  for (const key of Object.keys(fields) as (keyof PdfFields)[]) {
    const raw = value[key];
    if (typeof raw === "string") fields[key] = raw.trim().slice(0, key === "details" ? 8000 : 400);
  }
  return fields;
}

function parseJson(text: string): AiPdfResult {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return { ok: false, error: "The AI reply could not be read." };
  try {
    const value = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
    const summary = typeof value.summary === "string" ? value.summary.trim().slice(0, 1200) : "";
    if (summary === "") return { ok: false, error: "The AI reply had no summary." };
    return { ok: true, fields: asFields(value), summary };
  } catch {
    return { ok: false, error: "The AI reply could not be read." };
  }
}

async function gemini(parts: unknown[]): Promise<AiPdfResult> {
  const key = process.env.GEMINI_API_KEY?.trim() ?? "";
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.0-flash";
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ parts }] }),
        signal: AbortSignal.timeout(30000),
      },
    );
    if (!response.ok) return { ok: false, error: "Gemini could not read this complaint." };
    const payload = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
    return parseJson(text);
  } catch {
    return { ok: false, error: "Gemini did not respond." };
  }
}

async function openai(text: string): Promise<AiPdfResult> {
  const key = process.env.OPENAI_API_KEY?.trim() ?? "";
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: PROMPT },
          { role: "user", content: text.slice(0, 12000) },
        ],
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) return { ok: false, error: "OpenAI could not read this complaint." };
    const payload = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    return parseJson(payload.choices?.[0]?.message?.content ?? "");
  } catch {
    return { ok: false, error: "OpenAI did not respond." };
  }
}

export async function readComplaintWithAi(input: {
  text: string;
  pdf?: Uint8Array;
  scanned: boolean;
}): Promise<AiPdfResult> {
  const provider = pdfAiProvider();
  if (!provider) return { ok: false, error: "No AI key is set." };
  if (provider === "gemini") {
    const parts: unknown[] = [{ text: PROMPT }];
    if (input.scanned && input.pdf) {
      parts.push({ inline_data: { mime_type: "application/pdf", data: Buffer.from(input.pdf).toString("base64") } });
    } else {
      parts.push({ text: input.text.slice(0, 12000) });
    }
    return gemini(parts);
  }
  if (input.scanned) {
    return { ok: false, error: "This PDF has no text layer. A Gemini key can read a scan. With only an OpenAI key, fill this one by hand." };
  }
  return openai(input.text);
}
