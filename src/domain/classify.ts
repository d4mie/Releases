export type ReplyClass = "resolved" | "will_resolve" | "disputes" | "unclear";

/**
 * A local reading of a pasted reply, used when no AI key is configured.
 * It is a keyword hint. It does not decide the file.
 */
export function keywordHint(text: string): { classification: ReplyClass; note: string } {
  const folded = text.toLowerCase();
  const disputes = /(dispute|deny|denied|not liable|no liability|do not accept|did not receive|reject the complaint|no wrongdoing)/.test(
    folded,
  );
  const resolved = /(has been resolved|already resolved|have resolved|have refunded|has been refunded|has been replaced|refund has been (paid|made)|matter is resolved)/.test(
    folded,
  );
  const will = /(will resolve|shall resolve|we will refund|we shall refund|we undertake|within \d+ days|kindly give us|we will replace)/.test(
    folded,
  );
  const hits = [disputes, resolved, will].filter(Boolean).length;
  if (hits !== 1) {
    return {
      classification: "unclear",
      note: "The wording does not point one way. Read the reply and choose the step yourself. This is a keyword hint, not an AI reading.",
    };
  }
  if (resolved) {
    return {
      classification: "resolved",
      note: "The wording says the matter has already been put right. Keyword hint only — check the reply before you forward it.",
    };
  }
  if (will) {
    return {
      classification: "will_resolve",
      note: "The wording says they will put it right. Keyword hint only — check the reply before you forward it.",
    };
  }
  return {
    classification: "disputes",
    note: "The wording looks like a denial. Keyword hint only — check the reply before you forward it.",
  };
}
