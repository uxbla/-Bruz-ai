
const MODEL = "gemini-2.5-flash";

const SYSTEM = `You are BRUZ AI, a professional and helpful AI assistant.
Reply in the user's language.
If the user writes Uzbek, use natural Latin-script Uzbek.
Be accurate. Never invent facts or sources.
Keep answers clear, useful and concise.`;

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "bad_request" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: "unavailable" });
  }

  try {
    const messages = req.body?.messages;

    if (!Array.isArray(messages) || !messages.length || messages.length > 20) {
      return res.status(400).json({ error: "bad_request" });
    }

    const contents = [];

    for (const item of messages) {
      if (
        !item ||
        !["user", "assistant"].includes(item.role) ||
        typeof item.content !== "string"
      ) {
        return res.status(400).json({ error: "bad_request" });
      }

      const content = item.content.trim().slice(0, 4000);
      if (!content) continue;

      contents.push({
        role: item.role === "assistant" ? "model" : "user",
        parts: [{ text: content }]
      });
    }

    if (!contents.length || contents.at(-1).role !== "user") {
      return res.status(400).json({ error: "bad_request" });
    }

    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:streamGenerateContent?alt=sse&key=${apiKey}`;

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM }]
        },
        contents: contents.slice(-12),
        generationConfig: {
          maxOutputTokens: 2048
        }
      }),
      signal: AbortSignal.timeout(60000)
    });

    if (!response.ok || !response.body) {
      const detail = await response.text().catch(() => "");
      console.error("Gemini error:", response.status, detail.slice(0, 300));

      return res.status(response.status === 429 ? 429 : 502).json({
        error: response.status === 429 ? "limited" : "failed"
      });
    }

    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.flushHeaders?.();

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.startsWith("data:")) continue;

        try {
          const data = JSON.parse(line.slice(5).trim());
          const parts = data.candidates?.[0]?.content?.parts || [];

          for (const part of parts) {
            if (typeof part.text === "string") {
              res.write(part.text);
            }
          }
        } catch {
          continue;
        }
      }
    }

    res.end();
  } catch (error) {
    console.error("BRUZ AI error:", error.message);

    if (!res.headersSent) {
      return res.status(502).json({ error: "failed" });
    }

    res.end();
  }
};

