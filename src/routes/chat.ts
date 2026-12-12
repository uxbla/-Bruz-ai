import { createFileRoute } from "@tanstack/react-router";

const SYSTEM = `You are BRUZ AI, a professional, friendly, and useful AI assistant.
Reply in the user's language. If they write Uzbek, use clear, natural Latin-script Uzbek.
Be accurate and concrete. If you do not know, say you do not know. Never invent facts, numbers, quotes, or sources.
For complex questions, explain step by step and keep each step short.
Stay warm and direct. Do not use emoji unless the user used them first.
If asked who you are, say you are BRUZ AI, an AI assistant.`;

type Incoming = { role: "user" | "assistant"; content: string };

const MAX_INFLIGHT = 3;
let inflight = 0;

function jsonError(code: "unavailable" | "limited" | "failed" | "bad_request", status: number) {
  return Response.json({ error: code }, { status });
}

function sanitize(input: unknown): Incoming[] | null {
  if (!input || typeof input !== "object") return null;
  const messages = (input as { messages?: unknown }).messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 20) return null;
  const out: Incoming[] = [];
  for (const item of messages) {
    if (!item || typeof item !== "object") return null;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if (role !== "user" && role !== "assistant") return null;
    if (typeof content !== "string") return null;
    const trimmed = content.trim().slice(0, 4000);
    if (!trimmed) continue;
    out.push({ role, content: trimmed });
  }
  if (!out.length || out[out.length - 1]?.role !== "user") return null;
  return out.slice(-12);
}

function contentStream(upstream: ReadableStream<Uint8Array>) {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  let sent = false;

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstream.getReader();
      const fail = () => {
        if (!sent) controller.error(new Error("empty"));
        else controller.close();
      };
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const data = trimmed.slice(5).trim();
            if (!data || data === "[DONE]") continue;
            let json: {
              error?: unknown;
              choices?: { delta?: { content?: string }; message?: { content?: string } }[];
            };
            try {
              json = JSON.parse(data) as typeof json;
            } catch {
              continue;
            }
            if (json.error) {
              fail();
              return;
            }
            const delta = json.choices?.[0]?.delta?.content ?? json.choices?.[0]?.message?.content;
            if (typeof delta === "string" && delta) {
              sent = true;
              controller.enqueue(encoder.encode(delta));
            }
          }
        }
        if (!sent) controller.error(new Error("empty"));
        else controller.close();
      } catch (err) {
        controller.error(err);
      } finally {
        reader.releaseLock();
      }
    },
  });
}

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apiKey = process.env.XAI_API_KEY;
        if (!apiKey) return jsonError("unavailable", 503);
        if (inflight >= MAX_INFLIGHT) return jsonError("limited", 429);

        let body: unknown;
        try {
          const text = await request.text();
          if (text.length > 80_000) return jsonError("bad_request", 400);
          body = JSON.parse(text);
        } catch {
          return jsonError("bad_request", 400);
        }

        const messages = sanitize(body);
        if (!messages) return jsonError("bad_request", 400);

        inflight += 1;
        let released = false;
        const release = () => {
          if (released) return;
          released = true;
          inflight -= 1;
        };
        try {
          const timeout = AbortSignal.timeout(45_000);
          const signal = AbortSignal.any([request.signal, timeout]);

          const res = await fetch("https://api.x.ai/v1/chat/completions", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`,
            },
            signal,
            body: JSON.stringify({
              model: "grok-4.5",
              stream: true,
              max_tokens: 900,
              messages: [{ role: "system", content: SYSTEM }, ...messages],
            }),
          });

          if (!res.ok || !res.body) {
            const detail = await res.text().catch(() => "");
            console.error("xAI chat failed", res.status, detail.slice(0, 400));
            release();
            if (res.status === 429) return jsonError("limited", 429);
            if (res.status === 401 || res.status === 403) return jsonError("unavailable", 503);
            return jsonError("failed", 502);
          }

          const stream = contentStream(res.body);
          const watched = new ReadableStream<Uint8Array>({
            async start(controller) {
              const reader = stream.getReader();
              try {
                while (true) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  controller.enqueue(value);
                }
                controller.close();
              } catch (err) {
                controller.error(err);
              } finally {
                release();
                reader.releaseLock();
              }
            },
          });

          return new Response(watched, {
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "Cache-Control": "no-cache, no-transform",
            },
          });
        } catch (err) {
          release();
          console.error("xAI chat error", err instanceof Error ? err.message : "unknown");
          return jsonError("failed", 502);
        }
      },
    },
  },
});
