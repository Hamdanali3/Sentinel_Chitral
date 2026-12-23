"use client";

import { MessageCircle, Send, X } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";

type Message = { role: "user" | "assistant"; text: string };

const STARTERS = ["Which valley has the highest risk this week?", "When did Reshun last flood?", "What should I do if the stream turns muddy?"];

/** Bold and simple lists are all the assistant is asked to use. */
function Formatted({ text }: { text: string }) {
  const inline = (line: string) => line.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : <Fragment key={i}>{part}</Fragment>));
  return text.split(/\n{2,}/).map((block, i) => {
    const lines = block.split("\n").filter((l) => l.trim());
    const at = lines.findIndex((l) => /^\s*[-*•] /.test(l));
    const lead = at < 0 ? lines : lines.slice(0, at), items = at < 0 ? [] : lines.slice(at);
    return (
      <div key={i} className="mt-2 first:mt-0">
        {lead.map((l, k) => <p key={k}>{inline(l.replace(/^#+ /, ""))}</p>)}
        {items.length > 0 && <ul className="mt-1 list-disc space-y-1 pl-5">{items.map((l, k) => <li key={k}>{inline(l.replace(/^\s*[-*•] /, ""))}</li>)}</ul>}
      </div>
    );
  });
}

export default function ChatDock() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const conversation = useRef<string | undefined>(undefined);
  const input = useRef<HTMLInputElement>(null), opener = useRef<HTMLButtonElement>(null), end = useRef<HTMLDivElement>(null);

  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages, busy]);

  const close = () => { setOpen(false); requestAnimationFrame(() => opener.current?.focus()); };

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    const history = messages.slice(-6);
    setMessages((m) => [...m, { role: "user", text: question }]);
    setDraft("");
    setBusy(true);
    let answer: string;
    try {
      const response = await fetch("/api/assistant/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: question, history, conversation: conversation.current }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      conversation.current = body.conversation;
      answer = body.text;
    } catch {
      answer = "The answer did not arrive. Check your connection and ask again. In an emergency call Rescue 1122.";
    }
    setMessages((m) => [...m, { role: "assistant", text: answer }]);
    setBusy(false);
  }

  if (!open) {
    return (
      <button ref={opener} type="button" onClick={() => setOpen(true)} className="btn fixed bottom-4 right-4 z-30 shadow-lg max-sm:!px-4">
        <MessageCircle className="size-5" aria-hidden="true" /><span>Ask<span className="max-sm:sr-only"> a question</span></span>
      </button>
    );
  }
  return (
    <section aria-label="Assistant" onKeyDown={(e) => e.key === "Escape" && close()}
      className="fixed inset-x-2 bottom-2 z-50 flex h-[min(36rem,calc(100dvh-1rem))] flex-col overflow-hidden rounded-xl border border-line bg-white shadow-2xl sm:left-auto sm:right-4 sm:w-[25rem]">
      <div className="flex items-center justify-between bg-brand py-1 pl-4 pr-1 text-white">
        <h2 className="text-lg">Ask about floods in Chitral</h2>
        <button type="button" onClick={close} aria-label="Close the assistant" className="grid size-11 cursor-pointer place-items-center rounded-lg hover:bg-brand-deep"><X className="size-5" /></button>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-4 text-base" aria-live="polite">
        {messages.length === 0 && (
          <>
            <p>Ask about today&apos;s risk, a past flood, the lakes or how the model works. In an emergency call <a className="link font-semibold" href="tel:1122">1122</a> first.</p>
            <ul className="space-y-2">{STARTERS.map((s) => <li key={s}><button type="button" onClick={() => send(s)} className="btn-quiet w-full !justify-start py-2 text-left">{s}</button></li>)}</ul>
          </>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "ml-8 rounded-lg bg-brand px-3 py-2 text-white" : "mr-4 rounded-lg bg-milk/60 px-3 py-2"}><Formatted text={m.text} /></div>
        ))}
        {busy && <p className="text-soft">Reading the data…</p>}
        <div ref={end} />
      </div>
      <form className="flex gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); send(draft); }}>
        <label htmlFor="question" className="sr-only">Your question</label>
        <input id="question" ref={input} className="field" value={draft} maxLength={1000} autoComplete="off" placeholder="Is Golain at risk this week?" onChange={(e) => setDraft(e.target.value)} />
        <button type="submit" className="btn !px-3" disabled={busy || !draft.trim()} aria-label="Send question"><Send className="size-5" /></button>
      </form>
    </section>
  );
}
