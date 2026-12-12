
const MODEL = "gemini-3.8-flash";
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

module.exports = async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Faqat POST so‘rovi qabul qilinadi." });
  }

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return res.status(500).json({ error: "GEMINI_API_KEY sozlanmagan." });
  }

  try {
    const incoming = Array.isArray(req.body?.messages) ? req.body.messages : [];

    const messages = incoming
      .filter(item =>
        item &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string" &&
        item.content.trim()
      )
      .slice(-20);

    if (!messages.length || messages[messages.length - 1].role !== "user") {
      return res.status(400).json({ error: "Xabar topilmadi." });
    }

    const contents = messages.map(item => ({
      role: item.role === "assistant" ? "model" : "user",
      parts: [{ text: item.content.slice(0, 12000) }]
    }));

    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{
            text: "Sen BRUZ AI nomli foydali, aniq va xavfsiz sun’iy intellekt yordamchisisan. Foydalanuvchiga uning tilida sodda javob ber. Bilmagan narsangni to‘qib chiqarmagin."
          }]
        },
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 2048
        }
      })
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API error:", data);
      return res.status(502).json({
        error: data?.error?.message || "Gemini AI javob bera olmadi."
      });
    }

    const answer = (data.candidates?.[0]?.content?.parts || [])
      .map(part => part.text || "")
      .join("")
      .trim();

    if (!answer) {
      return res.status(502).json({ error: "AI bo‘sh javob qaytardi." });
    }

    return res.status(200).json({ answer });

  } catch (error) {
    console.error("BRUZ AI server error:", error);
    return res.status(500).json({
      error: "Serverda xatolik yuz berdi."
    });
  }
};
