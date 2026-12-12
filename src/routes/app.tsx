import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Monitor,
  Moon,
  Plus,
  Send,
  Smartphone,
  Square,
  Sun,
  Tablet,
  Trash2,
  Tv,
  Menu,
  Copy,
  Settings,
} from "lucide-react";
import { apiUrl } from "@/lib/api-url";
import { useBrus, type Mode, type Thread } from "@/lib/brus-store";
import { AssistantText } from "@/components/brus/markdown";
import { SettingsPanel } from "@/components/brus/settings";

const PROMPTS = [
  {
    title: "Bugungi reja",
    detail: "5 ta aniq band",
    text: "Bugungi ishlarim uchun aniq, 5 bandlik reja tuzib ber. Har band qisqa bo‘lsin.",
  },
  {
    title: "Iliq xat",
    detail: "Qisqa minnatdorchilik",
    text: "Do‘stimga minnatdorchilik xatini o‘zbek tilida, iliq va qisqa qilib yozib ber.",
  },
  {
    title: "Oddiy tushuntirish",
    detail: "Qisqa misollar bilan",
    text: "Quyosh tizimini bolaga tushunarli qilib, qisqa misollar bilan tushuntir.",
  },
  {
    title: "Tarjima",
    detail: "Tabiiy o‘zbek tiliga",
    text: "Shu gapni tabiiy o‘zbek tiliga tarjima qil: “Small steps, done daily, beat perfect plans that never start.”",
  },
] as const;

const LAYOUTS: { id: Exclude<Mode, "auto">; label: string; icon: typeof Smartphone }[] = [
  { id: "phone", label: "Telefon", icon: Smartphone },
  { id: "tablet", label: "Planshet", icon: Tablet },
  { id: "desktop", label: "Kompyuter", icon: Monitor },
  { id: "tv", label: "Televizor", icon: Tv },
];

const ERRORS: Record<string, string> = {
  unavailable: "Sun’iy intellekt hozir bu muhitda yoqilmagan.",
  limited: "So‘rovlar chegarasi to‘ldi. Birozdan so‘ng qayta urinib ko‘ring.",
  failed: "Javob olinmadi. Qayta urinib ko‘ring.",
  bad_request: "Xabar yuborilmadi. Qisqaroq qilib qayta yozing.",
  empty: "Javob bo‘sh keldi. Qayta urinib ko‘ring.",
};

function whenLabel(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return "Hozir";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} daq`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} soat`;
  return new Intl.DateTimeFormat("uz", { day: "numeric", month: "short" }).format(ts);
}

function detect(width: number): Exclude<Mode, "auto"> {
  if (width >= 1100) return "desktop";
  if (width >= 700) return "tablet";
  return "phone";
}

export function BrusApp() {
  const threads = useBrus((s) => s.threads);
  const activeId = useBrus((s) => s.activeId);
  const mode = useBrus((s) => s.mode);
  const theme = useBrus((s) => s.theme);
  const hydrate = useBrus((s) => s.hydrate);
  const setMode = useBrus((s) => s.setMode);
  const setTheme = useBrus((s) => s.setTheme);
  const newChat = useBrus((s) => s.newChat);
  const selectThread = useBrus((s) => s.selectThread);
  const deleteThread = useBrus((s) => s.deleteThread);
  const beginReply = useBrus((s) => s.beginReply);
  const setAssistant = useBrus((s) => s.setAssistant);
  const commit = useBrus((s) => s.commit);

  const [vw, setVw] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    hydrate();
    const onResize = () => setVw(window.innerWidth);
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [hydrate]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "n") {
        event.preventDefault();
        newChat();
        setOpen(false);
      }
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [newChat]);

  useEffect(() => {
    if (!streaming) return;
    const id = window.setInterval(() => commit(), 1000);
    return () => window.clearInterval(id);
  }, [streaming, commit]);

  const active = threads.find((thread) => thread.id === activeId) ?? null;
  const ordered = useMemo(
    () => [...threads].sort((a, b) => b.updatedAt - a.updatedAt),
    [threads],
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [active?.messages, activeId, streaming]);

  const highlighted: Exclude<Mode, "auto"> | null =
    mode === "auto" ? (vw == null ? null : detect(vw)) : mode;

  const framed =
    mode === "phone" && vw != null && vw >= 700
      ? "phone"
      : mode === "tablet" && vw != null && vw >= 1040
        ? "tablet"
        : "none";

  function resize(el: HTMLTextAreaElement) {
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || streaming) return;
    const started = beginReply(trimmed);
    if (!started) return;
    commit();
    setDraft("");
    if (boxRef.current) {
      boxRef.current.style.height = "auto";
    }
    setOpen(false);
    setStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;
    let received = "";

    try {
      const history = useBrus
        .getState()
        .threads.find((thread) => thread.id === started.threadId)
        ?.messages.filter((message) => message.id !== started.assistantId)
        .map((message) => ({ role: message.role, content: message.content }));

      const res = await fetch(apiUrl("/api/chat"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
        signal: controller.signal,
      });

      const type = res.headers.get("content-type") ?? "";
      if (!res.ok || type.includes("application/json")) {
        const data = (await res.json().catch(() => ({ error: "failed" }))) as { error?: string };
        received = ERRORS[data.error ?? ""] ?? ERRORS.failed;
        setAssistant(started.threadId, started.assistantId, received);
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) {
        setAssistant(started.threadId, started.assistantId, ERRORS.failed);
        return;
      }
      const decoder = new TextDecoder();
      let last = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        received += decoder.decode(value, { stream: true });
        const now = performance.now();
        if (now - last > 40) {
          last = now;
          setAssistant(started.threadId, started.assistantId, received);
        }
      }
      if (!received.trim()) received = ERRORS.empty;
      setAssistant(started.threadId, started.assistantId, received);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        if (!received.trim()) {
          setAssistant(started.threadId, started.assistantId, "To‘xtatildi.");
        }
        return;
      }
      setAssistant(started.threadId, started.assistantId, received.trim() ? received : ERRORS.failed);
    } finally {
      setStreaming(false);
      abortRef.current = null;
      commit();
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  async function copy(messageId: string, content: string) {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(messageId);
      window.setTimeout(() => setCopiedId((current) => (current === messageId ? null : current)), 1600);
    } catch {
      setCopiedId(null);
    }
  }

  return (
    <div className="stage" data-force={mode} data-framed={framed}>
      <div className="device">
        <div className="island" aria-hidden="true" />
        <Sidebar
          threads={ordered}
          activeId={activeId}
          open={open}
          confirmId={confirmId}
          onNew={() => {
            newChat();
            setOpen(false);
          }}
          onSelect={(id) => {
            selectThread(id);
            setOpen(false);
            setConfirmId(null);
          }}
          onDelete={(id) => {
            if (confirmId === id) {
              deleteThread(id);
              setConfirmId(null);
            } else {
              setConfirmId(id);
            }
          }}
        />
        <div className="main">
          <button className="scrim" data-open={open} aria-label="Yopish" onClick={() => setOpen(false)} />
          <header className="topbar">
            <button className="icon-btn menu-btn" type="button" aria-label="Suhbatlar" onClick={() => setOpen(true)}>
              <Menu size={20} strokeWidth={1.75} />
            </button>
            <div className="title-block">
              <h1>{active?.title ?? "BRUZ AI"}</h1>
              <p className={streaming ? "top-sub shimmer" : "top-sub"}>
                {streaming ? "Javob yozilmoqda" : "BRUZ AI yordamchisi"}
              </p>
            </div>
            <div className="tools">
              <div className="seg" role="radiogroup" aria-label="Ko‘rinish">
                {LAYOUTS.map((layout) => {
                  const Icon = layout.icon;
                  const on = highlighted === layout.id;
                  return (
                    <button
                      key={layout.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      data-on={on}
                      aria-label={layout.label}
                      onClick={() => setMode(highlighted === layout.id ? "auto" : layout.id)}
                    >
                      <Icon className="seg-icon" size={18} strokeWidth={1.75} />
                      <span className="seg-label">{layout.label}</span>
                    </button>
                  );
                })}
              </div>
              <button
                className="theme-btn"
                type="button"
                aria-label={theme === "dark" ? "Yorug‘ mavzu" : "Qorong‘i mavzu"}
                aria-pressed={theme === "dark"}
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              >
                {theme === "dark" ? <Sun size={18} strokeWidth={1.75} /> : <Moon size={18} strokeWidth={1.75} />}
              </button>
              <button
                className="theme-btn"
                type="button"
                aria-label="Sozlamalar"
                onClick={() => setSettingsOpen(true)}
              >
                <Settings size={18} strokeWidth={1.75} />
              </button>
            </div>
          </header>

          <div className="transcript">
            {!active ? (
              <Welcome
                disabled={streaming}
                onPick={(text) => {
                  void send(text);
                }}
              />
            ) : (
              <div className="column">
                {active.messages.map((message) => {
                  const pending = streaming && message.role === "assistant" && message.content === "" && message.id === active.messages.at(-1)?.id;
                  return (
                    <div key={message.id} className="msg-row" data-role={message.role}>
                      <div className="bubble-wrap">
                        {pending ? (
                          <div className="bubble bubble-assistant" aria-label="Javob yozilmoqda">
                            <span className="dots" aria-hidden="true">
                              <i />
                              <i />
                              <i />
                            </span>
                          </div>
                        ) : message.role === "user" ? (
                          <div className="bubble bubble-user">{message.content}</div>
                        ) : (
                          <div className="bubble bubble-assistant">
                            <AssistantText text={message.content} />
                          </div>
                        )}
                        {message.role === "assistant" && message.content && !pending ? (
                          <button
                            className="copy-btn"
                            type="button"
                            onClick={() => {
                              void copy(message.id, message.content);
                            }}
                          >
                            {copiedId === message.id ? <Check size={14} /> : <Copy size={14} />}
                            {copiedId === message.id ? "Nusxa olindi" : "Nusxa"}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>
            )}
          </div>

          <form
            className="composer"
            onSubmit={(event) => {
              event.preventDefault();
              void send(draft);
            }}
          >
            <div className="composer-box">
              <label className="sr-only" htmlFor="brus-draft">
                Xabar
              </label>
              <textarea
                id="brus-draft"
                ref={boxRef}
                rows={1}
                value={draft}
                placeholder="Xabar yozing"
                disabled={streaming}
                onChange={(event) => {
                  setDraft(event.target.value);
                  resize(event.target);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void send(draft);
                  }
                }}
              />
              {streaming ? (
                <button className="send-btn" data-stop="true" type="button" aria-label="To‘xtatish" onClick={stop}>
                  <Square size={14} fill="currentColor" />
                </button>
              ) : (
                <button className="send-btn" type="submit" aria-label="Yuborish" disabled={!draft.trim()}>
                  <Send size={18} strokeWidth={1.75} />
                </button>
              )}
            </div>
            <p className="fine">Muhim ma’lumotni tekshiring. BRUZ AI xato qilishi mumkin.</p>
          </form>
          <p className="sr-only" aria-live="polite">
            {streaming ? "Javob yozilmoqda" : ""}
          </p>
        </div>
        <SettingsPanel
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          theme={theme}
          onThemeChange={setTheme}
        />
        <div className="home-ind" aria-hidden="true" />
      </div>
    </div>
  );
}

function Welcome({ disabled, onPick }: { disabled: boolean; onPick: (text: string) => void }) {
  return (
    <div className="welcome">
      <div className="welcome-copy">
        <div className="mark mark-lg" aria-hidden="true">
          B
        </div>
        <h2>Nima haqida gaplashamiz?</h2>
        <p>Aniq, qisqa va tushunarli javob beraman. Qaysi tilda yozsangiz, o‘sha tilda javob qaytadi.</p>
      </div>
      <div className="prompt-list">
        {PROMPTS.map((prompt) => (
          <button key={prompt.title} className="prompt-row" type="button" disabled={disabled} onClick={() => onPick(prompt.text)}>
            <strong>{prompt.title}</strong>
            <span>{prompt.detail}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Sidebar({
  threads,
  activeId,
  open,
  confirmId,
  onNew,
  onSelect,
  onDelete,
}: {
  threads: Thread[];
  activeId: string | null;
  open: boolean;
  confirmId: string | null;
  onNew: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <aside className="sidebar" data-open={open} aria-label="Suhbatlar">
      <div className="side-head">
        <div className="brand">
          <div className="mark" aria-hidden="true">
            B
          </div>
          <div>
            <div className="brand-name">BRUZ AI</div>
            <div className="brand-sub">Sun’iy intellekt</div>
          </div>
        </div>
        <button className="new-chat" type="button" onClick={onNew}>
          <Plus size={18} strokeWidth={1.75} />
          Yangi suhbat
        </button>
      </div>
      <div className="thread-list">
        {threads.length === 0 ? (
          <p className="thread-empty">Hozircha suhbat yo‘q.</p>
        ) : (
          threads.map((thread) => {
            const preview = [...thread.messages].reverse().find((message) => message.content.trim())?.content ?? "";
            return (
              <div key={thread.id} className="thread-row" data-active={thread.id === activeId}>
                <button className="thread-open" type="button" onClick={() => onSelect(thread.id)}>
                  <span className="thread-title-row">
                    <span className="thread-title">{thread.title}</span>
                    <span className="thread-time">{whenLabel(thread.updatedAt)}</span>
                  </span>
                  <span className="thread-preview">{preview.replace(/\s+/g, " ")}</span>
                </button>
                <button
                  className="thread-delete"
                  type="button"
                  data-hot={confirmId === thread.id}
                  aria-label={confirmId === thread.id ? "O‘chirishni tasdiqlash" : "O‘chirish"}
                  onClick={() => onDelete(thread.id)}
                >
                  {confirmId === thread.id ? "Ha" : <Trash2 size={16} strokeWidth={1.75} />}
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
