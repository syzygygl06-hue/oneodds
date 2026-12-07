import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Send } from 'lucide-react';
import type { ChatMessage } from '../types';

interface ChatVoicePanelProps {
  messages: ChatMessage[];
  pendingPrompt: string | null;
  onClearPendingPrompt: () => void;
  onAppendMessage: (msg: ChatMessage) => void;
  onUpdateMessage: (id: string, updater: (msg: ChatMessage) => ChatMessage) => void;
  onSyncNeeded: () => Promise<void>;
}

const QUICK_PROMPTS = ['Ce meciuri sunt azi și au cea mai mare șansă?'];

function renderInlineText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <span key={idx} className="text-slate-300">
          {part.slice(1, -1)}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedBotMessage({ text }: { text: string }) {
  const lines = text.split('\n');

  return (
    <div className="space-y-2 text-[13.5px] leading-relaxed text-slate-200">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-0.5" aria-hidden="true" />;
        }

        const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
        if (headingMatch) {
          return (
            <h4
              key={idx}
              className="font-display text-[13px] font-semibold text-emerald-400 pt-2 pb-1 first:pt-0 border-b border-white/8"
            >
              {headingMatch[1].replace(/\*\*/g, '')}
            </h4>
          );
        }

        const matchRow = line.match(
          /^[-*•]?\s*(\d{2}\.\d{2}):\s*(.+?)\s+\(([VEÎ](?:,\s*[A-Z]+)?)\)\s*$/
        );
        if (matchRow) {
          const [, dateStr, scorePart, resTag] = matchRow;
          const resChar = resTag[0];
          const resColor =
            resChar === 'V'
              ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
              : resChar === 'E'
              ? 'text-amber-300 bg-amber-500/10 border-amber-500/30'
              : 'text-rose-300 bg-rose-500/10 border-rose-500/30';

          return (
            <div
              key={idx}
              className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-md bg-white/[0.025] text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono text-slate-400 shrink-0 tabular-nums">
                  {dateStr}
                </span>
                <span className="text-slate-100 truncate">{scorePart}</span>
              </div>
              <span
                className={`font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${resColor}`}
              >
                {resTag}
              </span>
            </div>
          );
        }

        if (/^(Bilanț|Ultima înfrângere|Opțiunea cea mai probabilă)\b/i.test(line.replace(/\*\*/g, ''))) {
          return (
            <div
              key={idx}
              className="rounded-lg bg-emerald-500/[0.07] border border-emerald-500/20 px-3 py-2 text-xs text-slate-100 leading-relaxed"
            >
              {renderInlineText(line)}
            </div>
          );
        }

        const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5 text-[13px] leading-relaxed">
              <span className="text-emerald-400 mt-1 text-xs shrink-0" aria-hidden="true">
                •
              </span>
              <span className="min-w-0">{renderInlineText(bulletMatch[1])}</span>
            </div>
          );
        }

        const numMatch = line.match(/^(\d+\.)\s+(.+)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 text-[13px] leading-relaxed">
              <span className="font-mono text-emerald-400 font-semibold shrink-0 tabular-nums">
                {numMatch[1]}
              </span>
              <span className="min-w-0">{renderInlineText(numMatch[2])}</span>
            </div>
          );
        }

        return (
          <p key={idx} className="text-[13.5px] leading-relaxed text-slate-200">
            {renderInlineText(line)}
          </p>
        );
      })}
    </div>
  );
}

export function ChatVoicePanel({
  messages,
  pendingPrompt,
  onClearPendingPrompt,
  onAppendMessage,
  onUpdateMessage,
  onSyncNeeded,
}: ChatVoicePanelProps) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    if (pendingPrompt) {
      onClearPendingPrompt();
      void sendMessage(pendingPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt]);

  async function sendMessage(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || loading) return;

    setErrorText(null);
    setInput('');

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };
    onAppendMessage(userMsg);
    setLoading(true);

    const botId = `a-${Date.now()}`;
    let createdBubble = false;
    let accumulatedText = '';
    let finalDonePayload: {
      text?: string;
      sources?: Array<{ title: string; uri: string }>;
      actionsTaken?: string[];
    } | null = null;

    const pushDelta = (delta: string) => {
      if (!delta) return;
      accumulatedText += delta;
      if (!createdBubble) {
        createdBubble = true;
        onAppendMessage({
          id: botId,
          role: 'assistant',
          text: accumulatedText,
          createdAt: new Date().toISOString(),
        });
      } else {
        const snapshotText = accumulatedText;
        onUpdateMessage(botId, (prev) => ({
          ...prev,
          text: snapshotText,
        }));
      }
    };

    try {
      const historyPayload = messages.slice(-8).map((m) => ({
        role: m.role,
        text: m.text,
      }));
      const res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
        }),
      });

      if (!res.ok || !res.body) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Eroare la răspunsul botului.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });

        const frames = sseBuffer.split('\n\n');
        sseBuffer = frames.pop() ?? '';

        for (const frame of frames) {
          if (!frame.trim() || frame.startsWith(':')) continue;
          let eventType = 'message';
          let dataLine = '';
          for (const line of frame.split('\n')) {
            if (line.startsWith('event:')) {
              eventType = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLine += line.slice(5).trim();
            }
          }
          if (!dataLine) continue;

          const parsed = JSON.parse(dataLine) as {
            delta?: string;
            text?: string;
            sources?: Array<{ title: string; uri: string }>;
            actionsTaken?: string[];
            error?: string;
          };

          if (eventType === 'chunk' && parsed.delta) {
            pushDelta(parsed.delta);
          } else if (eventType === 'done') {
            finalDonePayload = parsed;
          } else if (eventType === 'error') {
            throw new Error(parsed.error || 'Eroare la generarea răspunsului.');
          }
        }
      }

      const finalText = finalDonePayload?.text || accumulatedText;
      if (finalText) {
        if (!createdBubble) {
          createdBubble = true;
          onAppendMessage({
            id: botId,
            role: 'assistant',
            text: finalText,
            createdAt: new Date().toISOString(),
            sources: finalDonePayload?.sources,
            actionsTaken: finalDonePayload?.actionsTaken,
          });
        } else {
          onUpdateMessage(botId, (prev) => ({
            ...prev,
            text: finalText,
            sources: finalDonePayload?.sources,
            actionsTaken: finalDonePayload?.actionsTaken,
          }));
        }
      }

      if (finalDonePayload?.actionsTaken && finalDonePayload.actionsTaken.length > 0) {
        await onSyncNeeded();
      }
    } catch (err) {
      const errMessage =
        err instanceof Error ? err.message : 'Eroare neașteptată în chat.';
      setErrorText(errMessage);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="flex flex-col h-[calc(100dvh-10.5rem)] lg:h-[calc(100dvh-7rem)] rounded-xl bg-[#131A26] border border-white/8 overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-white/8 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold text-white truncate">
            Chat AI OneOdds
          </h2>
          <p className="text-xs text-slate-400 truncate">
            Analiză rapidă din date oficiale · Fotbal, Baschet & Tenis
          </p>
        </div>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`rounded-xl text-sm leading-relaxed ${
                  isUser
                    ? 'max-w-[88%] px-3.5 py-2.5 bg-emerald-500 text-slate-950 font-medium'
                    : 'max-w-[96%] px-4 py-3.5 bg-[#0B0F17] border border-white/8 text-slate-100'
                }`}
              >
                {isUser ? (
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                ) : (
                  <FormattedBotMessage text={msg.text} />
                )}

                {!isUser && msg.actionsTaken && msg.actionsTaken.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-white/8 text-[11px] text-emerald-400">
                    {msg.actionsTaken.join(' · ')}
                  </div>
                )}

                {!isUser && msg.sources && msg.sources.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-white/8 flex flex-wrap gap-x-3 gap-y-1">
                    {msg.sources.slice(0, 3).map((s, idx) => (
                      <a
                        key={`${s.uri}-${idx}`}
                        href={s.uri}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-slate-400 hover:text-emerald-300 inline-flex items-center gap-1 underline underline-offset-2"
                      >
                        {s.title.slice(0, 32)}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {loading && (
          <div className="text-xs text-slate-400 px-1">
            Verific rapid datele oficiale...
          </div>
        )}

        <div ref={listEndRef} />
      </div>

      {/* Single Quick Prompt */}
      <div className="px-4 py-2 border-t border-white/6 flex items-center gap-2 overflow-x-auto">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => void sendMessage(q)}
            disabled={loading}
            className="min-h-[32px] px-3 py-1 rounded-md bg-[#0B0F17] hover:bg-white/5 border border-white/8 text-xs text-slate-200 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {errorText && (
        <div className="px-4 py-2 bg-rose-500/10 border-t border-rose-500/20 text-xs text-rose-300">
          {errorText}
        </div>
      )}

      {/* Text Chat Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className="p-3 border-t border-white/8 bg-[#0E141F] flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Întreabă-mă orice despre un meci, statistici sau alerte..."
          className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0B0F17] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
        />

        <button
          type="submit"
          disabled={!input.trim() || loading}
          aria-label="Trimite mesajul"
          className="min-h-[44px] min-w-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-40"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </section>
  );
}
