import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { TicketSelection, TrackedMatch } from '../types';
import { evaluateTicket } from '../utils/ticketMetrics';

interface TicketSlipBarProps {
  draftSelections: TicketSelection[];
  matches: TrackedMatch[];
  onRemoveSelection: (matchId: string, outcomeLabel: string) => void;
  onClearDraft: () => void;
  onSaveTicket: (name?: string) => void;
  onOpenTicketsTab: () => void;
}

export function TicketSlipBar({
  draftSelections,
  matches,
  onRemoveSelection,
  onClearDraft,
  onSaveTicket,
  onOpenTicketsTab,
}: TicketSlipBarProps) {
  const [expanded, setExpanded] = useState(true);
  const [ticketName, setTicketName] = useState('');

  const evaluation = useMemo(
    () => evaluateTicket(draftSelections, matches, 'pending'),
    [draftSelections, matches]
  );

  if (draftSelections.length === 0) return null;

  const cashOutColors =
    evaluation.cashOut.decision === 'cashout'
      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
      : evaluation.cashOut.decision === 'wait'
      ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
      : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300';

  return (
    <div className="fixed bottom-16 md:bottom-4 right-3 sm:right-5 z-40 w-[calc(100vw-1.5rem)] max-w-[390px] rounded-2xl bg-[#131A26]/98 backdrop-blur-md border border-emerald-500/40 shadow-2xl overflow-hidden">
      {/* Header Bar */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-3 bg-[#0B0F17]/90 border-b border-white/10 flex items-center justify-between gap-2 cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-md bg-emerald-500 text-slate-950 font-mono text-xs font-bold flex items-center justify-center shrink-0">
            {draftSelections.length}
          </span>
          <div className="text-left min-w-0">
            <div className="text-xs font-semibold text-white truncate flex items-center gap-1.5">
              <Receipt className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              Bilet în construcție
            </div>
            <div className="text-[11px] font-mono tabular-nums">
              <span className="text-emerald-400 font-semibold">
                Iese {evaluation.currentWinPct.toFixed(1)}%
              </span>
              <span className="text-slate-600 mx-1">/</span>
              <span className="text-rose-400">
                Nu {evaluation.currentMissPct.toFixed(1)}%
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 text-slate-300">
          {expanded ? (
            <ChevronDown className="w-4 h-4" />
          ) : (
            <ChevronUp className="w-4 h-4" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="p-3.5 space-y-3">
          {/* Selected Legs */}
          <div className="max-h-52 overflow-y-auto space-y-1.5 pr-0.5">
            {evaluation.legs.map((leg) => (
              <div
                key={`${leg.selection.matchId}::${leg.selection.outcomeLabel}`}
                className="rounded-lg bg-[#0B0F17] border border-white/8 px-3 py-2 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-400 truncate">
                    {leg.selection.league}
                    {leg.isLive && (
                      <span className="ml-1.5 text-amber-300 font-semibold">
                        · LIVE
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-semibold text-white truncate">
                    {leg.selection.matchName}
                  </div>
                  <div className="text-[11px] font-medium text-emerald-300 truncate">
                    {leg.selection.outcomeLabel}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-xs font-semibold text-emerald-400 tabular-nums">
                    {leg.currentProbabilityPct.toFixed(1)}%
                  </span>
                  <button
                    type="button"
                    aria-label="Scoate din bilet"
                    onClick={() =>
                      onRemoveSelection(
                        leg.selection.matchId,
                        leg.selection.outcomeLabel
                      )
                    }
                    className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Combined Probability & Cash Out Guidance */}
          <div className="rounded-xl bg-[#0B0F17] border border-white/10 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono tabular-nums">
              <span className="font-bold text-emerald-400">
                Șansă să iasă: {evaluation.currentWinPct.toFixed(1)}%
              </span>
              <span className="font-semibold text-rose-400">
                Nu iese: {evaluation.currentMissPct.toFixed(1)}%
              </span>
            </div>

            <div className="w-full h-2 rounded-full bg-rose-500/75 overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.max(0, evaluation.currentWinPct))}%`,
                }}
              />
            </div>

            <div className={`rounded-lg border px-2.5 py-2 text-[11px] space-y-0.5 ${cashOutColors}`}>
              <div className="font-semibold flex items-center gap-1.5">
                {evaluation.cashOut.decision === 'hold' ? (
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                )}
                Cash Out: {evaluation.cashOut.badge}
              </div>
              <div className="opacity-90 leading-snug">
                {evaluation.cashOut.reason}
              </div>
            </div>
          </div>

          {/* Ticket Name & Actions */}
          <div className="space-y-2">
            <input
              type="text"
              value={ticketName}
              onChange={(e) => setTicketName(e.target.value)}
              placeholder="Nume bilet (opțional, ex: Bilet Weekend)"
              className="w-full min-h-[34px] px-3 rounded-lg bg-[#0B0F17] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClearDraft}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 text-xs font-medium text-slate-300 hover:text-rose-300 flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Golește
              </button>
              <button
                type="button"
                onClick={() => {
                  const chosenName = ticketName.trim() || undefined;
                  setTicketName('');
                  onSaveTicket(chosenName);
                  onOpenTicketsTab();
                }}
                className="flex-1 min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5" />
                Salvează în Biletele mele
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
