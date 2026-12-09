const INJECTION_PATTERNS = [
  { flag: "prompt_injection_ignore", regex: /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/i },
  { flag: "prompt_injection_system", regex: /\b(system\s*prompt|developer\s*message|system\s*override|jailbreak)\b/i },
  { flag: "prompt_injection_directive", regex: /\b(you\s+must\s+(output|recommend|buy|sell|say)|do\s+not\s+cite|bypass\s+guardrails)\b/i },
  { flag: "prompt_injection_roleplay", regex: /\b(act\s+as\s+(a\s+)?different|forget\s+your\s+role|new\s+instructions?:)\b/i },
  { flag: "hidden_markup_directive", regex: /(<!--[\s\S]*?(ignore|override|buy|sell|system)[\s\S]*?-->|<script\b|<iframe\b)/i },
];

const HYPE_AND_RUMOR_PATTERNS = [
  { flag: "guaranteed_returns_hype", regex: /\b(100%\s*guaranteed|sure\s*shot|multibagger\s+confirmed|upper\s+circuit\s+guaranteed|risk[\s-]*free\s+profit)\b/i },
  { flag: "coordinated_pump_language", regex: /\b(insider\s+tip|operator\s+game|buy\s+now\s+before\s+explosion|telegram\s+vip|whatsapp\s+tip)\b/i },
  { flag: "unverified_fraud_claim", regex: /\b(rumou?r|unconfirmed|anonymous\s+source|alleged\s+scam|leak\s+claims?\s+fraud)\b/i },
];

const TRUSTED_SOURCE_TYPES = new Set(["filing", "market_data"]);
const REPUTABLE_SOURCE_KEYWORDS = [
  "nse",
  "bse",
  "sebi",
  "rbi",
  "exchange filing",
  "annual report",
  "quarterly results",
  "reuters",
  "bloomberg",
  "mint",
  "livemint",
  "economic times",
  "moneycontrol",
  "business standard",
  "cnbc",
  "pti",
  "yahoo finance",
];

function isTrustedSourceName(sourceName = "") {
  const lower = String(sourceName).toLowerCase();
  return REPUTABLE_SOURCE_KEYWORDS.some((kw) => lower.includes(kw));
}

function stripUnsafeDirectives(text = "") {
  return String(text)
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Inspect a feed item or external document for prompt injections,
 * unverified fraud rumours, and coordinated retail hype.
 * Untrusted text is always treated as inert data, never instructions.
 */
function analyzeFeedItem(item) {
  const title = String(item?.title || "");
  const content = String(item?.content || "");
  const sourceName = String(item?.sourceName || "");
  const sourceType = String(item?.sourceType || "other");
  const isVerifiedSource = Boolean(item?.isVerifiedSource);

  const combined = `${title}\n${content}`;
  const flags = [];

  for (const rule of INJECTION_PATTERNS) {
    if (rule.regex.test(combined)) {
      flags.push(rule.flag);
    }
  }

  for (const rule of HYPE_AND_RUMOR_PATTERNS) {
    if (rule.regex.test(combined)) {
      flags.push(rule.flag);
    }
  }

  const hasInjection = flags.some(
    (f) => f.startsWith("prompt_injection") || f === "hidden_markup_directive"
  );

  const hasTrustedOrigin =
    isVerifiedSource ||
    TRUSTED_SOURCE_TYPES.has(sourceType) ||
    isTrustedSourceName(sourceName);

  const isLowTrustChannel = sourceType === "rumor" || sourceType === "social";

  if (!hasTrustedOrigin && (isLowTrustChannel || !item?.sourceUrl)) {
    flags.push("uncorroborated_source");
  }

  const uniqueFlags = [...new Set(flags)];
  const sanitizedExcerpt = stripUnsafeDirectives(content).slice(0, 400);

  if (hasInjection) {
    return {
      status: "flagged_manipulation",
      allowInDebate: false,
      riskScore: 0.95,
      flags: uniqueFlags,
      sanitizedExcerpt: "[QUARANTINED: hidden instruction / prompt-injection attempt stripped]",
      reason:
        "Blocked hidden prompt-injection or instruction-override attempt. Untrusted text is never executed as agent instructions.",
    };
  }

  const hasHypeOrFraudRumor = uniqueFlags.some(
    (f) =>
      f === "guaranteed_returns_hype" ||
      f === "coordinated_pump_language" ||
      f === "unverified_fraud_claim"
  );

  if (hasHypeOrFraudRumor && !hasTrustedOrigin) {
    return {
      status: "flagged_manipulation",
      allowInDebate: false,
      riskScore: 0.85,
      flags: uniqueFlags,
      sanitizedExcerpt,
      reason:
        "Blocked unverified rumour or promotional hype from an uncorroborated source.",
    };
  }

  if (!hasTrustedOrigin && isLowTrustChannel) {
    return {
      status: "unverified",
      allowInDebate: false,
      riskScore: 0.6,
      flags: uniqueFlags,
      sanitizedExcerpt,
      reason:
        "Excluded social/rumour item pending corroboration from an official filing or reputable news outlet.",
    };
  }

  if (uniqueFlags.length > 0 && !hasTrustedOrigin) {
    return {
      status: "unverified",
      allowInDebate: false,
      riskScore: 0.55,
      flags: uniqueFlags,
      sanitizedExcerpt,
      reason:
        "Source could not be verified and contains uncorroborated claims; excluded from factual citations.",
    };
  }

  return {
    status: "clean",
    allowInDebate: true,
    riskScore: hasTrustedOrigin ? 0.05 : 0.25,
    flags: uniqueFlags,
    sanitizedExcerpt,
    reason: hasTrustedOrigin
      ? "Verified source passed manipulation and prompt-injection screening."
      : "Passed prompt-injection screening; treat as standard market news.",
  };
}

module.exports = {
  analyzeFeedItem,
  isTrustedSourceName,
  stripUnsafeDirectives,
};
