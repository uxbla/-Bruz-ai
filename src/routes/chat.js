
const MODEL = "gemini-3.8-flash";

const SYSTEM = `You are BRUZ AI, a professional, friendly, and useful AI assistant.
Reply in the user's language. If they write Uzbek, use clear, natural Latin-script Uzbek.
Be accurate and concrete. If you do not know, say so. Never invent facts, numbers, quotes, or sources.
For complex questions, explain step by step and keep each step short.
Stay warm and direct. Do not use emoji unless the user used them first.`;

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Faqat POST so‘rovi ruxsat etilgan." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: "GEMINI_API_KEY sozlanmagan." });
  }

  try {
    const body = req.body;
    const messages = body && body.messages;

    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 20) {
      return res.status(400).json({ error: "Xabarlar formati noto‘g‘ri." });
    }

    const contents = [];
    for (const item of messages) {
      if (!item || !["user", "assistant"].includes(item.role) ||
          typeof item.content !== "string") {
        return res.status(400).json({ error: "Xabar formati noto‘g‘ri." });
      }

      const text = item.content.trim().slice(0, 4000);
      if (!text) continue;

      contents.push({
        role: item.role === "assistant" ? "model" : "user",
        parts: [{ text }]
      });
    }

    if (!contents.length || contents[contents.length - 1].role !== "user") {
      return res.status(400).json({ error: "Foydalanuvchi xabari topilmadi." });
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: contents.slice(-12),
        generationConfig: { maxOutputTokens: 2048 }
      }),
      signal: AbortSignal.timeout(45000)
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API error:", response.status, data.error?.message);
      return res.status(response.status === 429 ? 429 : 502).json({
        error: response.status === 429
          ? "AI so‘rovlari limiti tugadi. Birozdan keyin urinib ko‘ring."
          : "Gemini xizmatida xatolik yuz berdi."
      });
    }

    const answer = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!answer) {
      return res.status(502).json({ error: "AI javobi olinmadi." });
    }

    return res.status(200).json({ answer });
  } catch (error) {
    console.error("BRUZ AI server error:", error.message);
    return res.status(500).json({ error: "Serverda xatolik yuz berdi." });
  }
};
