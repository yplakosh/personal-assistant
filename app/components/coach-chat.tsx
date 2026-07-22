"use client";

import { FormEvent, useEffect, useRef, useState } from "react";

type ChatMessage = { role: "user" | "coach"; text: string; error?: boolean };

export default function CoachChat({ onDataChanged }: { onDataChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "coach", text: "Hey, I'm your coach. Ask me what to focus on, or tell me what's on your mind — I can add goals and tasks for you." },
  ]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setDraft("");
    setMessages((current) => [...current, { role: "user", text }]);
    setSending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const body = await res.json() as { reply?: string; error?: string };
      if (!res.ok || !body.reply) throw new Error(body.error || "The coach didn't answer");
      setMessages((current) => [...current, { role: "coach", text: body.reply! }]);
      onDataChanged();
    } catch (error) {
      setMessages((current) => [
        ...current,
        { role: "coach", text: error instanceof Error ? error.message : "Something went wrong", error: true },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      {open && (
        <section className="coach-panel" aria-label="Coach chat">
          <header className="coach-header">
            <div>
              <p className="eyebrow">Your coach</p>
              <h2>A quiet check-in</h2>
            </div>
            <button className="close-button" type="button" onClick={() => setOpen(false)} aria-label="Close chat">×</button>
          </header>
          <div className="coach-log" ref={logRef} role="log" aria-live="polite">
            {messages.map((message, index) => (
              <p key={index} className={`coach-bubble ${message.role}${message.error ? " error" : ""}`}>
                {message.text}
              </p>
            ))}
            {sending && <p className="coach-bubble coach thinking">Thinking<span>…</span></p>}
          </div>
          <form className="coach-composer" onSubmit={send}>
            <input
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Tell your coach anything…"
              maxLength={1000}
              aria-label="Message to your coach"
            />
            <button className="icon-button" type="submit" disabled={sending || !draft.trim()} aria-label="Send message">↑</button>
          </form>
        </section>
      )}
      <button
        className={`coach-fab ${open ? "open" : ""}`}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={open ? "Close coach chat" : "Open coach chat"}
        aria-expanded={open}
      >
        {open ? "×" : "☾"}
      </button>
    </>
  );
}
