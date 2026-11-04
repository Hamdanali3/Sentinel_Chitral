'use client';

import React, { useState, useRef, useEffect } from 'react';
import { ShieldAlert, Send, Sparkles, X } from 'lucide-react';
import { SentinelVisuals, SentinelBotData } from './SentinelVisuals';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  data?: SentinelBotData;
}

export function SentinelBotDock() {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Salam! I am SentinelBot, your Hindu Kush early warning & mountain corridor copilot. Ask me about road safety, live glacier melt rates, or satellite alerts across Chitral.'
    }
  ]);
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, isOpen]);

  const handleSend = async (queryText?: string) => {
    const textToSend = (queryText || input).trim();
    if (!textToSend || loading) return;

    const newMessages: ChatMessage[] = [...messages, { role: 'user', text: textToSend }];
    setMessages(newMessages);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: textToSend,
          history: newMessages.slice(-6).map((m) => ({ role: m.role, text: m.text }))
        })
      });

      if (!res.ok) {
        throw new Error(`API returned status ${res.status}`);
      }

      // Check if response is plain JSON fallback
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = await res.json();
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: json.summary || 'Response received from Sentinel Chitral AI.',
            data: json
          }
        ]);
        setLoading(false);
        return;
      }

      // Parse Server-Sent Events (SSE) stream
      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let assistantResponse = '';
      let parsedData: SentinelBotData | null = null;

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunkStr = decoder.decode(value);
          const lines = chunkStr.split('\n');
          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const payload = JSON.parse(line.replace('data: ', ''));
                if (payload.text) {
                  assistantResponse += payload.text;
                }
                if (payload.data) {
                  parsedData = payload.data as SentinelBotData;
                }
              } catch {
                // partial chunk or keep-alive
              }
            }
          }
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: parsedData?.summary || assistantResponse || 'Verified Sentinel Chitral intelligence received.',
          data: parsedData || undefined
        }
      ]);
    } catch (err) {
      console.error('[SentinelBot client error]:', err);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: 'Temporary network connection issue. If you are in immediate flood danger, please call Rescue 1122 Chitral (1122 / 0943-412952) or PDMA KP (1700).'
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Floating Action Pill */}
      {!isOpen && (
        <button
          onClick={() => {
            setIsOpen(true);
            setTimeout(() => inputRef.current?.focus(), 150);
          }}
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 bg-[#0F4C5C] text-white rounded-full shadow-2xl hover:bg-[#0A303B] hover:scale-105 transition-all duration-300 border border-teal-400/30"
          aria-label="Ask AI SentinelBot Copilot"
        >
          <ShieldAlert className="w-5 h-5 text-teal-300 animate-pulse" />
          <span className="font-semibold text-sm tracking-wide">Ask AI · SentinelBot</span>
          <span className="bg-teal-500/30 text-teal-200 text-xs px-2 py-0.5 rounded-full border border-teal-300/20">
            Copernicus Live
          </span>
        </button>
      )}

      {/* Slide-in Assistant Window */}
      {isOpen && (
        <div className="fixed bottom-4 sm:bottom-6 right-3 sm:right-6 z-50 w-[95vw] sm:w-[460px] h-[640px] max-h-[85vh] bg-[#0A1A1F] text-gray-100 rounded-3xl shadow-2xl flex flex-col border border-teal-800/40 overflow-hidden backdrop-blur-xl">
          {/* Header */}
          <div className="bg-gradient-to-r from-[#093541] to-[#0F4C5C] p-4 flex items-center justify-between border-b border-teal-700/30 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-500/20 flex items-center justify-center border border-teal-400/30">
                <ShieldAlert className="w-5 h-5 text-teal-300" />
              </div>
              <div>
                <h3 className="font-bold text-sm tracking-wide text-white flex items-center gap-2">
                  SentinelBot AI Copilot
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                </h3>
                <p className="text-xs text-teal-200/80">Hindu Kush Glacier &amp; Early Warning System</p>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="p-1.5 rounded-lg text-gray-300 hover:text-white hover:bg-white/10 transition"
              aria-label="Close SentinelBot"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-sm">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[92%] p-3.5 rounded-2xl ${
                    m.role === 'user'
                      ? 'bg-teal-700 text-white rounded-br-none'
                      : 'bg-[#122A30] text-gray-200 border border-teal-800/50 rounded-bl-none shadow-md'
                  }`}
                >
                  <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                </div>

                {/* Render Visual Artifacts (KPIs, Charts, Hotlines) */}
                {m.data && (
                  <div className="w-full mt-3">
                    <SentinelVisuals data={m.data} onFollowupClick={handleSend} />
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-teal-300 text-xs p-2 bg-[#0E252C] rounded-xl border border-teal-800/30">
                <Sparkles className="w-4 h-4 animate-spin text-teal-400 shrink-0" />
                <span>Checking Copernicus Sentinel-2 passes &amp; valley sensors…</span>
              </div>
            )}
            <div ref={scrollRef} />
          </div>

          {/* Starter Prompts */}
          <div className="px-4 py-2 bg-[#091E24]/60 border-t border-teal-900/40 flex gap-2 overflow-x-auto text-xs scrollbar-none shrink-0">
            <button
              type="button"
              onClick={() => handleSend('Is the road to Bumburet Kalash safe right now?')}
              className="whitespace-nowrap px-3 py-1.5 rounded-full bg-[#133038] hover:bg-teal-800/50 text-teal-200 border border-teal-700/40 transition"
            >
              🚗 Bumburet Road Status
            </button>
            <button
              type="button"
              onClick={() => handleSend('What is the status of Chiantar Glacier lake?')}
              className="whitespace-nowrap px-3 py-1.5 rounded-full bg-[#133038] hover:bg-teal-800/50 text-teal-200 border border-teal-700/40 transition"
            >
              🏔️ Chiantar Glacier
            </button>
            <button
              type="button"
              onClick={() => handleSend('Show active hotlines for flash flood rescue')}
              className="whitespace-nowrap px-3 py-1.5 rounded-full bg-[#133038] hover:bg-teal-800/50 text-teal-200 border border-teal-700/40 transition"
            >
              🚨 1122 Hotlines
            </button>
          </div>

          {/* Input Box */}
          <div className="p-3 bg-[#091E24] border-t border-teal-900/60 flex items-center gap-2 shrink-0">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder="Ask about Chitral valley floods, glaciers, or road safety…"
              className="flex-1 bg-[#10272E] text-white placeholder-gray-400 text-sm px-4 py-2.5 rounded-xl border border-teal-800/50 focus:outline-none focus:ring-1 focus:ring-teal-400"
            />
            <button
              type="button"
              onClick={() => handleSend()}
              disabled={loading || !input.trim()}
              className="p-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white disabled:opacity-40 transition shadow-md"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default SentinelBotDock;

