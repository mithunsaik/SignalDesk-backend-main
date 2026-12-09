const AppError = require("../utils/AppError");

const OPENAI_API_URL = "https://api.openai.com/v1/chat/completions";

function createLlmClient({
  fetchImpl = global.fetch,
  apiKey = process.env.OPENAI_API_KEY,
  defaultModel = process.env.OPENAI_MODEL || "gpt-4o-mini",
} = {}) {
  function isConfigured() {
    return Boolean(apiKey && String(apiKey).trim());
  }

  /**
   * Call OpenAI Chat Completions and parse a strict JSON object response.
   */
  async function generateJson({
    systemPrompt,
    userPrompt,
    model = defaultModel,
    temperature = 0.2,
    maxTokens = 900,
  }) {
    const activeKey = apiKey || process.env.OPENAI_API_KEY;
    if (!activeKey || !String(activeKey).trim()) {
      throw new AppError(
        "OPENAI_API_KEY is not configured in the environment",
        503
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetchImpl(OPENAI_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${activeKey.trim()}`,
        },
        body: JSON.stringify({
          model,
          temperature,
          max_tokens: maxTokens,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: controller.signal,
      });

      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        const msg = body?.error?.message || `OpenAI API returned HTTP ${response.status}`;
        throw new AppError(`LLM request failed: ${msg}`, 502);
      }

      const rawText = body?.choices?.[0]?.message?.content;
      if (!rawText) {
        throw new AppError("LLM returned an empty response", 502);
      }

      let parsed;
      try {
        parsed = JSON.parse(rawText);
      } catch (_parseErr) {
        throw new AppError("LLM returned invalid JSON output", 502);
      }

      return {
        data: parsed,
        usage: {
          promptTokens: body?.usage?.prompt_tokens || 0,
          completionTokens: body?.usage?.completion_tokens || 0,
          totalTokens: body?.usage?.total_tokens || 0,
          model: body?.model || model,
        },
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    isConfigured,
    generateJson,
  };
}

const defaultLlmClient = createLlmClient();

module.exports = {
  createLlmClient,
  ...defaultLlmClient,
};
