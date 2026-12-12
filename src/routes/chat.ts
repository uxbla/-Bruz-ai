
import { createFileRoute } from "@tanstack/react-router";

const MODEL = "gemini-2.5-flash";
const SYSTEM =
  "Sen BRUZ AI yordamchisisan. Foydalanuvchiga o‘zbek tilida, qisqa, aniq va foydali javob ber. Zarur bo‘lsa kodni to‘liq va tartibli yoz.";
const MAX_INFLIGHT = 8;
let inflight = 0;

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

function jsonError(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function extractText(value: unknown): string {
  if (!value || typeof value !== "object") return "";
  const data = value as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  return (
    data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("") ?? ""
  );
}

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apiKey = process.env.GEMINI_KEY;
        if (!apiKey) return jsonError("Gemini API kaliti sozlanmagan.", 503);
        if (inflight >= MAX_INFLIGHT) {
          return jsonError("Server band. Birozdan keyin urinib ko‘ring.", 429);
        }

        let body: { messages?: ChatMessage[] };
        try {
          body = await request.json();
        } catch {
          return jsonError("So‘rov formati noto‘g‘ri.", 400);
        }

        if (!Array.isArray(body.messages) || body.messages.length === 0) {
          return jsonError("Xabarlar topilmadi.", 400);
        }

        const messages = body.messages
          .filter(
            (item): item is ChatMessage =>
              !!item &&
              (item.role === "user" || item.role === "assistant") &&
              typeof item.content === "string",
          )
          .map((item) => ({
            role: item.role === "assistant" ? "model" : "user",
            parts: [{ text: item.content.trim().slice(0, 12000) }],
          }))
          .filter((item) => item.parts[0].text.length > 0)
          .slice(-20);

        if (!messages.length) {
          return jsonError("Yuborish uchun matn yo‘q.", 400);
        }

        inflight += 1;
        let upstream: Response;
        try {
          upstream = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:streamGenerateContent?alt=sse&key=${apiKey}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: SYSTEM }] },
                contents: messages,
                generationConfig: { temperature: 0.7, maxOutputTokens: 4096 },
              }),
              signal: request.signal,
            },
          );
        } catch {
          inflight -= 1;
          return jsonError("Gemini serveriga ulanib bo‘lmadi.", 502);
        }

        if (!upstream.ok || !upstream.body) {
          inflight -= 1;
          const status = upstream.status === 429 ? 429 : 502;
          const message =
            upstream.status === 429
              ? "Gemini so‘rov limiti tugadi. Keyinroq urinib ko‘ring."
              : "Gemini API xatolik qaytardi. API kalitini tekshiring.";
          return jsonError(message, status);
        }

        const reader = upstream.body.getReader();
        const decoder = new TextDecoder();
        const encoder = new TextEncoder();
        let buffer = "";
        let released = false;

        const release = () => {
          if (!released) {
            released = true;
            inflight = Math.max(0, inflight - 1);
          }
        };

        const stream = new ReadableStream<Uint8Array>({
          async pull(controller) {
            try {
              while (true) {
                const { value, done } = await reader.read();
                buffer += decoder.decode(value, { stream: !done });

                const lines = buffer.split("\n");
                buffer = lines.pop() ?? "";

                for (const line of lines) {
                  if (!line.startsWith("data:")) continue;
                  const raw = line.slice(5).trim();
                  if (!raw || raw === "[DONE]") continue;
                  try {
                    const text = extractText(JSON.parse(raw));
                    if (text) controller.enqueue(encoder.encode(text));
                  } catch {
                    // Noto‘g‘ri SSE bo‘lagi e’tiborsiz qoldiriladi.
                  }
                }

                if (done) {
                  if (buffer.startsWith("data:")) {
                    try {
                      const text = extractText(JSON.parse(buffer.slice(5).trim()));
                      if (text) controller.enqueue(encoder.encode(text));
                    } catch {
                      // Yakuniy SSE bo‘lagi noto‘g‘ri bo‘lsa, tashlab ketiladi.
                    }
                  }
                  release();
                  controller.close();
                  return;
                }

                if (lines.length > 0) return;
              }
            } catch {
              release();
              controller.error(new Error("Gemini oqimi uzildi."));
            }
          },
          async cancel() {
            await reader.cancel();
            release();
          },
        });

        return new Response(stream, {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            "X-Content-Type-Options": "nosniff",
          },
        });
      },
    },
  },
});
