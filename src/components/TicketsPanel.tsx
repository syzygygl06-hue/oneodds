import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  DollarSign,
  Home,
  MessageSquare,
  Receipt,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  MarketProbability,
  SavedPrediction,
  SavedTicket,
  TicketSelection,
  TrackedMatch,
} from '../types';
import { evaluateTicket } from '../utils/ticketMetrics';
import { MatchDetailModal } from './MatchDetailModal';

interface TicketsPanelProps {
  savedTickets: SavedTicket[];
  draftSelections: TicketSelection[];
  matches: TrackedMatch[];
  savedPredictions: SavedPrediction[];
  onVerifyNow: () => Promise<void>;
  onCashOutTicket: (id: string, probabilityPct: number) => Promise<void>;
  onDeleteTicket: (id: string) => Promise<void>;
  onRemoveDraftSelection: (matchId: string, outcomeLabel: string) => void;
  onClearDraft: () => void;
  onSaveDraftTicket: (name?: string) => void;
  onToggleSavePrediction: (match: TrackedMatch, outcome: MarketProbability) => void;
  onToggleTicketSelection: (match: TrackedMatch, outcome: MarketProbability) => void;
  onAskBot: (prompt: string) => void;
}

type TicketFilter = 'all' | 'pending' | 'won' | 'lost' | 'cashed_out';

export function TicketsPanel({
  savedTickets,
  draftSelections,
  matches,
  savedPredictions,
  onVerifyNow,
  onCashOutTicket,
  onDeleteTicket,
  onRemoveDraftSelection,
  onClearDraft,
  onSaveDraftTicket,
  onToggleSavePrediction,
  onToggleTicketSelection,
  onAskBot,
}: TicketsPanelProps) {
  const [filter, setFilter] = useState<TicketFilter>('all');
  const [verifying, setVerifying] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [openedSelection, setOpenedSelection] = useState<{
    match: TrackedMatch;
    outcome: MarketProbability;
  } | null>(null);

  const stats = useMemo(() => {
    const won = savedTickets.filter((t) => t.status === 'won').length;
    const lost = savedTickets.filter((t) => t.status === 'lost').length;
    const cashedOut = savedTickets.filter((t) => t.status === 'cashed_out').length;
    const pending = savedTickets.filter(
      (t) => t.status === 'pending' || t.status === 'void'
    ).length;
    return {
      total: savedTickets.length,
      won,
      lost,
      cashedOut,
      pending,
    };
  }, [savedTickets]);

  const visibleTickets = useMemo(() => {
    return savedTickets.filter((t) => {
      if (filter === 'all') return true;
      if (filter === 'pending') return t.status === 'pending' || t.status === 'void';
      return t.status === filter;
    });
  }, [savedTickets, filter]);

  const draftEval = useMemo(
    () => evaluateTicket(draftSelections, matches, 'pending'),
    [draftSelections, matches]
  );

  async function handleVerify() {
    setVerifying(true);
    try {
      await onVerifyNow();
    } finally {
      setVerifying(false);
    }
  }

  function openLegModal(leg: TicketSelection) {
    const existingMatch = matches.find((m) => m.id === leg.matchId);
    const fallbackOutcome: MarketProbability = {
      id: leg.outcomeId || leg.outcomeLabel,
      category: leg.outcomeCategory,
      label: leg.outcomeLabel,
      probabilityPct: leg.initialProbabilityPct,
      previousProbabilityPct: leg.initialProbabilityPct,
      confidenceTier:
        leg.initialProbabilityPct >= 75
          ? 'Ridicată'
          : leg.initialProbabilityPct >= 55
          ? 'Medie'
          : 'Moderată',
      rationale: leg.rationale || '',
      isBestPick: false,
    };

    if (existingMatch) {
      const matchedOutcome =
        existingMatch.outcomes.find((o) => o.label === leg.outcomeLabel) ||
        fallbackOutcome;
      setOpenedSelection({ match: existingMatch, outcome: matchedOutcome });
      return;
    }

    const fallbackMatch: TrackedMatch = {
      id: leg.matchId,
      sport: leg.sport,
      league: leg.league,
      leagueSlug: leg.leagueSlug,
      matchName: leg.matchName,
      kickoffIso: leg.kickoffIso,
      statusText: leg.finalScoreText
        ? `Final · ${leg.finalScoreText}`
        : 'Meci de pe bilet',
      isLive: false,
      officialSource: 'ESPN Oficial',
      homeStats: {
        name: leg.homeTeamName || leg.matchName.split(' vs ')[0] || 'Gazdă',
        rank: null,
        record: '',
        form: '',
        goalsForPerGame: null,
        goalsAgainstPerGame: null,
        score: null,
      },
      awayStats: {
        name: leg.awayTeamName || leg.matchName.split(' vs ')[1] || 'Oaspete',
        rank: null,
        record: '',
        form: '',
        goalsForPerGame: null,
        goalsAgainstPerGame: null,
        score: null,
      },
      updatedAt: leg.settledAt || leg.kickoffIso,
      source: 'official',
      outcomes: [fallbackOutcome],
    };

    setOpenedSelection({ match: fallbackMatch, outcome: fallbackOutcome });
  }

  return (
    <section className="space-y-4">
      <div className="rounded-xl bg-[#131A26] border border-white/8 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
              <Receipt className="w-4 h-4" />
              Biletele Mele · Probabilitate Combinată & Cash Out
            </div>
            <h1 className="mt-1 font-display text-xl sm:text-2xl font-semibold text-white">
              Biletele mele ({stats.total})
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-400">
              Combină mai multe selecții cu „+ Bilet”. Vezi live șansa ca biletul să iasă sau să nu iasă, recomandarea de Cash Out (DA / NU) și rezultatul final verificat oficial.
            </p>
          </div>

          <button
            type="button"
            onClick={handleVerify}
            disabled={verifying || stats.pending === 0}
            className="min-h-[38px] px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${verifying ? 'animate-spin' : ''}`} />
            {verifying ? 'Se verifică biletele...' : 'Verifică biletele'}
          </button>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="rounded-lg bg-[#0B0F17] border border-emerald-500/30 px-3.5 py-2.5">
            <div className="text-[11px] text-emerald-300">Ieșite (Verzi)</div>
            <div className="mt-0.5 font-mono text-xl font-semibold text-emerald-400 tabular-nums">
              {stats.won}
            </div>
          </div>

          <div className="rounded-lg bg-[#0B0F17] border border-rose-500/30 px-3.5 py-2.5">
            <div className="text-[11px] text-rose-300">Picate (Roșii)</div>
            <div className="mt-0.5 font-mono text-xl font-semibold text-rose-400 tabular-nums">
              {stats.lost}
            </div>
          </div>

          <div className="rounded-lg bg-[#0B0F17] border border-amber-500/30 px-3.5 py-2.5">
            <div className="text-[11px] text-amber-300">Cash Out încasat</div>
            <div className="mt-0.5 font-mono text-xl font-semibold text-amber-300 tabular-nums">
              {stats.cashedOut}
            </div>
          </div>

          <div className="rounded-lg bg-[#0B0F17] border border-white/10 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-400">În desfășurare</div>
            <div className="mt-0.5 font-mono text-xl font-semibold text-white tabular-nums">
              {stats.pending}
            </div>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `Toate (${stats.total})` },
              { id: 'pending', label: `În desfășurare (${stats.pending})` },
              { id: 'won', label: `Ieșite (${stats.won})` },
              { id: 'lost', label: `Picate (${stats.lost})` },
              { id: 'cashed_out', label: `Cash Out (${stats.cashedOut})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-white/15 border-white/25 text-white font-semibold'
                  : 'bg-[#0B0F17] border-white/8 text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Active Draft Ticket Builder Card */}
      {draftSelections.length > 0 && (
        <div className="rounded-xl bg-emerald-500/[0.06] border border-emerald-500/45 p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-emerald-300">
                Bilet nou în construcție ({draftSelections.length}{' '}
                {draftSelections.length === 1 ? 'selecție' : 'selecții'})
              </div>
              <div className="mt-0.5 font-mono text-sm tabular-nums">
                <span className="font-bold text-emerald-400">
                  Șansă să iasă: {draftEval.currentWinPct.toFixed(1)}%
                </span>
                <span className="text-slate-500 mx-2">/</span>
                <span className="font-semibold text-rose-400">
                  Nu iese: {draftEval.currentMissPct.toFixed(1)}%
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClearDraft}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 text-xs font-medium text-slate-300 hover:text-rose-300 cursor-pointer"
              >
                Golește
              </button>
              <button
                type="button"
                onClick={() => {
                  const chosen = draftName.trim() || undefined;
                  setDraftName('');
                  onSaveDraftTicket(chosen);
                }}
                className="min-h-[36px] px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5" />
                Salvează biletul
              </button>
            </div>
          </div>

          <div className="w-full h-2 rounded-full bg-rose-500/75 overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.max(0, draftEval.currentWinPct))}%`,
              }}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {draftEval.legs.map((leg) => (
              <div
                key={`draft-${leg.selection.matchId}-${leg.selection.outcomeLabel}`}
                className="rounded-lg bg-[#0B0F17] border border-white/10 px-3 py-2 flex items-center justify-between gap-2"
              >
                <button
                  type="button"
                  onClick={() => openLegModal(leg.selection)}
                  className="min-w-0 text-left flex-1 cursor-pointer hover:opacity-90"
                >
                  <div className="text-xs font-semibold text-white truncate">
                    {leg.selection.matchName}
                  </div>
                  {leg.selection.sport !== 'Tenis' && leg.selection.homeTeamName && (
                    <div className="text-[10px] text-emerald-300/85 inline-flex items-center gap-1 truncate max-w-full">
                      <Home className="w-2.5 h-2.5 shrink-0 text-emerald-400" />
                      Acasă la {leg.selection.homeTeamName}
                    </div>
                  )}
                  <div className="text-[11px] text-emerald-300 truncate">
                    {leg.selection.outcomeLabel}
                  </div>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-xs font-semibold text-emerald-400 tabular-nums">
                    {leg.currentProbabilityPct.toFixed(1)}%
                  </span>
                  <button
                    type="button"
                    aria-label="Elimină din bilet"
                    onClick={() =>
                      onRemoveDraftSelection(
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

          <input
            type="text"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            placeholder="Nume bilet (opțional, ex: Bilet Premier League + NBA)"
            className="w-full min-h-[36px] px-3 rounded-lg bg-[#0B0F17] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>
      )}

      {/* Saved Tickets List */}
      {visibleTickets.length === 0 ? (
        <div className="rounded-xl bg-[#131A26] border border-white/8 p-8 text-center space-y-2">
          <div className="text-sm font-medium text-slate-200">
            Nu ai încă bilete în această categorie.
          </div>
          <p className="text-xs text-slate-400">
            Apasă butonul „+ Bilet” de pe orice opțiune din „Meciuri Oficiale”, „Cele mai bune pariuri” sau din meniul unui meci pentru a combina mai multe probabilități pe un bilet.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {visibleTickets.map((ticket) => {
            const evalData = evaluateTicket(
              ticket.selections,
              matches,
              ticket.status
            );
            const effStatus = evalData.effectiveStatus;
            const isWon = effStatus === 'won';
            const isLost = effStatus === 'lost';
            const isCashedOut = effStatus === 'cashed_out';

            const cardBorder = isWon
              ? 'bg-emerald-500/[0.08] border-emerald-500/60'
              : isLost
              ? 'bg-rose-500/[0.08] border-rose-500/60'
              : isCashedOut
              ? 'bg-amber-500/[0.08] border-amber-500/60'
              : 'bg-[#131A26] border-white/10';

            const cashOutBoxStyle =
              evalData.cashOut.decision === 'cashout'
                ? 'bg-rose-500/15 border-rose-500/45 text-rose-200'
                : evalData.cashOut.decision === 'wait'
                ? 'bg-amber-500/15 border-amber-500/45 text-amber-200'
                : evalData.cashOut.decision === 'hold'
                ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-200'
                : isWon
                ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-200'
                : isLost
                ? 'bg-rose-500/15 border-rose-500/45 text-rose-200'
                : 'bg-amber-500/15 border-amber-500/45 text-amber-200';

            const createdLabel = new Date(ticket.createdAt).toLocaleString('ro-RO', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
              timeZone: 'Europe/Chisinau',
            });

            return (
              <div
                key={ticket.id}
                className={`rounded-xl border p-4 sm:p-5 space-y-3.5 ${cardBorder}`}
              >
                {/* Ticket Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      <span>{createdLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {ticket.selections.length}{' '}
                        {ticket.selections.length === 1 ? 'eveniment' : 'evenimente'}
                      </span>
                      {evalData.wonCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-400 font-semibold">
                            {evalData.wonCount} ieșite
                          </span>
                        </>
                      )}
                      {evalData.lostCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-rose-400 font-semibold">
                            {evalData.lostCount} picate
                          </span>
                        </>
                      )}
                      {evalData.livePendingCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-300 font-semibold">
                            {evalData.livePendingCount} LIVE
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="mt-0.5 font-display text-base sm:text-lg font-semibold text-white">
                      {ticket.name}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isWon && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold whitespace-nowrap">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        VERDE · Biletul a ieșit
                      </span>
                    )}

                    {isLost && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-bold whitespace-nowrap">
                        <XCircle className="w-3.5 h-3.5" />
                        ROȘU · Biletul nu a ieșit
                      </span>
                    )}

                    {isCashedOut && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap">
                        <DollarSign className="w-3.5 h-3.5" />
                        CASH OUT ÎNCASAT
                        {typeof ticket.cashedOutProbabilityPct === 'number'
                          ? ` (${ticket.cashedOutProbabilityPct.toFixed(1)}%)`
                          : ''}
                      </span>
                    )}

                    {effStatus === 'pending' && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-medium whitespace-nowrap">
                        <Clock className="w-3.5 h-3.5" />
                        În desfășurare
                      </span>
                    )}

                    {effStatus === 'pending' && (
                      <button
                        type="button"
                        onClick={() =>
                          void onCashOutTicket(ticket.id, evalData.currentWinPct)
                        }
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <DollarSign className="w-3.5 h-3.5" />
                        Dau Cash Out
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const summary = evalData.legs
                          .map(
                            (l) =>
                              `${l.selection.matchName}: ${l.selection.outcomeLabel} (${l.currentProbabilityPct.toFixed(1)}%, status: ${l.selection.status})`
                          )
                          .join('; ');
                        onAskBot(
                          `Analizează biletul meu „${ticket.name}” (${summary}). Șansă combinată să iasă: ${evalData.currentWinPct.toFixed(1)}%, șansă să nu iasă: ${evalData.currentMissPct.toFixed(1)}%. Recomandare actuală: ${evalData.cashOut.badge}. Spune-mi pe scurt ce riscuri sunt și dacă merită Cash Out sau să îl țin.`
                        );
                      }}
                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
                      Chat AI
                    </button>

                    <button
                      type="button"
                      onClick={() => void onDeleteTicket(ticket.id)}
                      aria-label="Șterge biletul"
                      className="min-h-[34px] min-w-[34px] px-2 py-1 rounded-lg bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Ticket Probability + Cash Out Panel */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-lg bg-[#0B0F17] border border-white/10 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Probabilitatea biletului</span>
                      <span className="font-mono tabular-nums">
                        Inițial: {evalData.initialWinPct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between font-mono text-sm tabular-nums">
                      <span className="font-bold text-emerald-400">
                        Să iasă: {evalData.currentWinPct.toFixed(1)}%
                      </span>
                      <span className="font-semibold text-rose-400">
                        Să nu iasă: {evalData.currentMissPct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-rose-500/75 overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-300"
                        style={{
                          width: `${Math.min(100, Math.max(0, evalData.currentWinPct))}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className={`rounded-lg border p-3.5 space-y-1 ${cashOutBoxStyle}`}>
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      {evalData.cashOut.decision === 'hold' || isWon ? (
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 shrink-0" />
                      )}
                      Recomandare Cash Out: {evalData.cashOut.badge}
                    </div>
                    <p className="text-xs opacity-90 leading-relaxed">
                      {evalData.cashOut.reason}
                    </p>
                  </div>
                </div>

                {/* Selections List inside Ticket */}
                <div className="divide-y divide-white/8 rounded-lg bg-[#0B0F17] border border-white/8 overflow-hidden">
                  {evalData.legs.map((leg) => {
                    const sel = leg.selection;
                    const legWon = sel.status === 'won';
                    const legLost = sel.status === 'lost';
                    const legMiss = Math.max(0, 100 - leg.currentProbabilityPct);

                    return (
                      <div
                        key={sel.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => openLegModal(sel)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openLegModal(sel);
                          }
                        }}
                        className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-white/[0.03] transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                            <span className="font-medium text-slate-200">{sel.sport}</span>
                            <span aria-hidden="true">·</span>
                            <span>{sel.league}</span>
                            {sel.sport !== 'Tenis' && sel.homeTeamName && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 text-emerald-300/90 font-medium">
                                  <Home className="w-3 h-3 shrink-0 text-emerald-400" />
                                  Acasă la {sel.homeTeamName}
                                  {leg.liveMatch?.venue
                                    ? ` (${leg.liveMatch.venue})`
                                    : matches.find((m) => m.id === sel.matchId)?.venue
                                    ? ` (${matches.find((m) => m.id === sel.matchId)?.venue})`
                                    : ''}
                                </span>
                              </>
                            )}
                            {leg.isLive && leg.liveMatch && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 font-mono text-[10px] font-bold text-amber-300 tabular-nums">
                                  LIVE
                                  {leg.liveMatch.homeStats.score !== null &&
                                  leg.liveMatch.awayStats.score !== null
                                    ? ` ${leg.liveMatch.homeStats.score}-${leg.liveMatch.awayStats.score}`
                                    : ''}{' '}
                                  · {leg.liveMatch.statusText}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="text-xs sm:text-sm font-semibold text-white">
                            {sel.matchName}
                          </div>

                          <div className="text-xs flex flex-wrap items-center gap-2">
                            <span
                              className={`font-semibold ${
                                legLost ? 'text-rose-300' : 'text-emerald-300'
                              }`}
                            >
                              {sel.outcomeLabel}
                            </span>
                            {sel.settlementDetail && (
                              <span
                                className={`text-[11px] ${
                                  legWon
                                    ? 'text-emerald-300'
                                    : legLost
                                    ? 'text-rose-300'
                                    : 'text-slate-300'
                                }`}
                              >
                                — {sel.settlementDetail}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                          {leg.isLive ? (
                            <div className="text-right font-mono tabular-nums text-[11px]">
                              <span className="font-bold text-emerald-400">
                                Iese {leg.currentProbabilityPct.toFixed(1)}%
                              </span>
                              <span className="text-slate-600 mx-1">/</span>
                              <span className="font-semibold text-rose-400">
                                Nu {legMiss.toFixed(1)}%
                              </span>
                              <span className="text-slate-400 ml-1.5">
                                (Orig {leg.originalProbabilityPct.toFixed(1)}%)
                              </span>
                            </div>
                          ) : (
                            <span className="font-mono text-xs font-semibold text-slate-300 tabular-nums">
                              {leg.originalProbabilityPct.toFixed(1)}%
                            </span>
                          )}

                          {legWon && (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              Ieșit
                            </span>
                          )}
                          {legLost && (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[11px] font-bold">
                              <XCircle className="w-3 h-3" />
                              Picat
                            </span>
                          )}
                          {sel.status === 'pending' && (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/5 border border-white/10 text-slate-300 text-[11px]">
                              <Clock className="w-3 h-3" />
                              În așteptare
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <MatchDetailModal
        match={openedSelection?.match ?? null}
        focusedOutcome={openedSelection?.outcome ?? null}
        savedPredictions={savedPredictions}
        ticketSelections={draftSelections}
        onToggleSavePrediction={onToggleSavePrediction}
        onToggleTicketSelection={onToggleTicketSelection}
        onClose={() => setOpenedSelection(null)}
        onAskBot={onAskBot}
      />
    </section>
  );
}
