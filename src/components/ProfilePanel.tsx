import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Home,
  MessageSquare,
  RefreshCw,
  Trash2,
  User,
  XCircle,
} from 'lucide-react';
import type {
  MarketProbability,
  SavedPrediction,
  TicketSelection,
  TrackedMatch,
} from '../types';
import { MatchDetailModal } from './MatchDetailModal';

interface ProfilePanelProps {
  savedPredictions: SavedPrediction[];
  matches?: TrackedMatch[];
  ticketSelections?: TicketSelection[];
  onVerifyNow: () => Promise<void>;
  onToggleSavePrediction?: (match: TrackedMatch, outcome: MarketProbability) => void;
  onToggleTicketSelection?: (match: TrackedMatch, outcome: MarketProbability) => void;
  onDeletePrediction: (id: string) => Promise<void>;
  onAskBot: (prompt: string) => void;
}

type StatusFilter = 'all' | 'won' | 'lost' | 'pending';

export function ProfilePanel({
  savedPredictions,
  matches = [],
  ticketSelections = [],
  onVerifyNow,
  onToggleSavePrediction,
  onToggleTicketSelection,
  onDeletePrediction,
  onAskBot,
}: ProfilePanelProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [verifying, setVerifying] = useState(false);
  const [openedSelection, setOpenedSelection] = useState<{
    match: TrackedMatch;
    outcome: MarketProbability;
  } | null>(null);

  const stats = useMemo(() => {
    const won = savedPredictions.filter((p) => p.status === 'won').length;
    const lost = savedPredictions.filter((p) => p.status === 'lost').length;
    const pending = savedPredictions.filter((p) => p.status === 'pending').length;
    const settledTotal = won + lost;
    const hitRate = settledTotal > 0 ? Math.round((won / settledTotal) * 1000) / 10 : null;
    return {
      total: savedPredictions.length,
      won,
      lost,
      pending,
      hitRate,
    };
  }, [savedPredictions]);

  const visible = useMemo(() => {
    return savedPredictions.filter((p) => {
      if (filter === 'all') return true;
      if (filter === 'pending') return p.status === 'pending' || p.status === 'void';
      return p.status === filter;
    });
  }, [savedPredictions, filter]);

  async function handleVerify() {
    setVerifying(true);
    try {
      await onVerifyNow();
    } finally {
      setVerifying(false);
    }
  }

  function openSavedPredictionModal(item: SavedPrediction) {
    const existingMatch = matches.find((m) => m.id === item.matchId);
    const fallbackOutcome: MarketProbability = {
      id: item.outcomeId || item.outcomeLabel,
      category: item.outcomeCategory,
      label: item.outcomeLabel,
      probabilityPct: item.probabilityPct,
      previousProbabilityPct: item.probabilityPct,
      confidenceTier:
        item.probabilityPct >= 75
          ? 'Ridicată'
          : item.probabilityPct >= 55
          ? 'Medie'
          : 'Moderată',
      rationale: item.rationale || '',
      isBestPick: false,
    };

    if (existingMatch) {
      const matchedOutcome =
        existingMatch.outcomes.find((o) => o.label === item.outcomeLabel) ||
        fallbackOutcome;
      setOpenedSelection({ match: existingMatch, outcome: matchedOutcome });
      return;
    }

    const fallbackMatch: TrackedMatch = {
      id: item.matchId,
      sport: item.sport,
      league: item.league,
      leagueSlug: item.leagueSlug,
      matchName: item.matchName,
      kickoffIso: item.kickoffIso,
      statusText: item.finalScoreText
        ? `Final · ${item.finalScoreText}`
        : 'Meci salvat în profil',
      isLive: false,
      officialSource: 'ESPN Oficial',
      homeStats: {
        name: item.homeTeamName || item.matchName.split(' vs ')[0] || 'Gazdă',
        rank: null,
        record: '',
        form: '',
        goalsForPerGame: null,
        goalsAgainstPerGame: null,
        score: null,
      },
      awayStats: {
        name: item.awayTeamName || item.matchName.split(' vs ')[1] || 'Oaspete',
        rank: null,
        record: '',
        form: '',
        goalsForPerGame: null,
        goalsAgainstPerGame: null,
        score: null,
      },
      updatedAt: item.savedAt,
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
              <User className="w-4 h-4" />
              Profilul Meu · Istoric Predicții
            </div>
            <h1 className="mt-1 font-display text-xl sm:text-2xl font-semibold text-white">
              Predicțiile mele salvate ({stats.total})
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-400">
              După terminarea meciului, verificăm automat scorul și statisticile oficiale: verde dacă s-a întâmplat, roșu dacă nu.
            </p>
          </div>

          <button
            type="button"
            onClick={handleVerify}
            disabled={verifying || stats.pending === 0}
            className="min-h-[38px] px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${verifying ? 'animate-spin' : ''}`} />
            {verifying ? 'Se verifică rezultatele...' : 'Verifică rezultatele'}
          </button>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="rounded-lg bg-[#0B0F17] border border-emerald-500/30 px-3.5 py-2.5">
            <div className="text-[11px] text-emerald-300">Verzi (Îndeplinite)</div>
            <div className="mt-0.5 font-mono text-xl font-semibold text-emerald-400 tabular-nums">
              {stats.won}
            </div>
          </div>

          <div className="rounded-lg bg-[#0B0F17] border border-rose-500/30 px-3.5 py-2.5">
            <div className="text-[11px] text-rose-300">Roșii (Neîndeplinite)</div>
            <div className="mt-0.5 font-mono text-xl font-semibold text-rose-400 tabular-nums">
              {stats.lost}
            </div>
          </div>

          <div className="rounded-lg bg-[#0B0F17] border border-white/10 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-400">În așteptare</div>
            <div className="mt-0.5 font-mono text-xl font-semibold text-amber-300 tabular-nums">
              {stats.pending}
            </div>
          </div>

          <div className="rounded-lg bg-[#0B0F17] border border-white/10 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-400">Rată de reușită</div>
            <div className="mt-0.5 font-mono text-xl font-semibold text-white tabular-nums">
              {stats.hitRate !== null ? `${stats.hitRate.toFixed(1)}%` : '—'}
            </div>
          </div>
        </div>

        {/* Status Filters */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `Toate (${stats.total})` },
              { id: 'won', label: `Verzi (${stats.won})` },
              { id: 'lost', label: `Roșii (${stats.lost})` },
              { id: 'pending', label: `În așteptare (${stats.pending})` },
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

      {visible.length === 0 ? (
        <div className="rounded-xl bg-[#131A26] border border-white/8 p-8 text-center space-y-2">
          <div className="text-sm font-medium text-slate-200">
            Nu ai încă predicții în această categorie.
          </div>
          <p className="text-xs text-slate-400">
            Apasă pe orice predicție din „Meciuri Oficiale”, „Cele mai bune pariuri” sau din lista completă a unui meci pentru a o salva în profilul tău.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visible.map((item) => {
            const isWon = item.status === 'won';
            const isLost = item.status === 'lost';
            const isVoid = item.status === 'void';

            const cardStyle = isWon
              ? 'bg-emerald-500/[0.11] border-emerald-500/60'
              : isLost
              ? 'bg-rose-500/[0.11] border-rose-500/60'
              : 'bg-[#131A26] border-white/10';

            const kickoffDate = new Date(item.kickoffIso);
            const kickoffLabel = Number.isNaN(kickoffDate.getTime())
              ? ''
              : kickoffDate.toLocaleString('ro-RO', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZone: 'Europe/Chisinau',
                });

            const trackedMatch = matches.find((m) => m.id === item.matchId);
            const liveMatch =
              item.status === 'pending' && trackedMatch?.isLive
                ? trackedMatch
                : undefined;
            const homeHostName = trackedMatch?.homeStats.name || item.homeTeamName;
            const liveOutcome = liveMatch?.outcomes.find(
              (o) => o.label === item.outcomeLabel
            );
            const liveWinPct = liveOutcome?.probabilityPct ?? item.probabilityPct;
            const liveMissPct = Math.max(0, 100 - liveWinPct);
            const origPct = liveOutcome?.originalProbabilityPct ?? item.probabilityPct;

            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => openSavedPredictionModal(item)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openSavedPredictionModal(item);
                  }
                }}
                className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors cursor-pointer hover:brightness-110 ${cardStyle}`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <span className="font-semibold text-slate-200">{item.sport}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.league}</span>
                    {liveMatch ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 font-mono text-[10px] font-bold text-amber-300 tabular-nums">
                          LIVE
                          {liveMatch.homeStats.score !== null &&
                          liveMatch.awayStats.score !== null
                            ? ` ${liveMatch.homeStats.score}-${liveMatch.awayStats.score}`
                            : ''}{' '}
                          · {liveMatch.statusText}
                        </span>
                      </>
                    ) : (
                      kickoffLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{kickoffLabel}</span>
                        </>
                      )
                    )}
                    {item.sport !== 'Tenis' && homeHostName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-emerald-300/90 font-medium">
                          <Home className="w-3 h-3 shrink-0 text-emerald-400" />
                          Acasă la {homeHostName}
                          {trackedMatch?.venue ? ` (${trackedMatch.venue})` : ''}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="text-sm sm:text-base font-semibold text-white">
                    {item.matchName}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`font-semibold ${
                        isWon
                          ? 'text-emerald-300'
                          : isLost
                          ? 'text-rose-300'
                          : 'text-emerald-300'
                      }`}
                    >
                      {item.outcomeLabel}
                    </span>
                    {liveMatch ? (
                      <span className="inline-flex flex-wrap items-center gap-1.5 font-mono tabular-nums">
                        <span className="font-bold text-emerald-400">
                          Iese {liveWinPct.toFixed(1)}%
                        </span>
                        <span className="text-slate-600">/</span>
                        <span className="font-semibold text-rose-400">
                          Nu iese {liveMissPct.toFixed(1)}%
                        </span>
                        <span className="text-[11px] text-slate-400">
                          (Original {origPct.toFixed(1)}%)
                        </span>
                      </span>
                    ) : (
                      <span className="font-mono text-slate-300 tabular-nums">
                        ({item.probabilityPct.toFixed(1)}%)
                      </span>
                    )}
                    {item.rationale && (
                      <span className="text-slate-400">— {item.rationale}</span>
                    )}
                  </div>

                  {item.settlementDetail && (
                    <div
                      className={`text-xs font-medium pt-0.5 ${
                        isWon
                          ? 'text-emerald-300'
                          : isLost
                          ? 'text-rose-300'
                          : 'text-slate-300'
                      }`}
                    >
                      {item.settlementDetail}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0">
                  {isWon && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold whitespace-nowrap">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      VERDE · S-a întâmplat
                    </span>
                  )}

                  {isLost && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-bold whitespace-nowrap">
                      <XCircle className="w-3.5 h-3.5" />
                      ROȘU · Nu s-a întâmplat
                    </span>
                  )}

                  {isVoid && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-slate-300 text-xs font-medium whitespace-nowrap">
                      Fără date finale
                    </span>
                  )}

                  {item.status === 'pending' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-medium whitespace-nowrap">
                      <Clock className="w-3.5 h-3.5" />
                      În așteptare
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAskBot(
                        `Analizează predicția mea salvată: „${item.outcomeLabel}” (${item.probabilityPct.toFixed(1)}%) la ${item.matchName} (${item.league}). ${
                          item.settlementDetail
                            ? `Rezultat verificat: ${item.settlementDetail}.`
                            : 'Spune-mi pe scurt șansele reale, 3 argumente PRO și 2 CONTRA.'
                        }`
                      );
                    }}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
                    Chat AI
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void onDeletePrediction(item.id);
                    }}
                    aria-label="Șterge predicția"
                    className="min-h-[34px] min-w-[34px] px-2 py-1 rounded-lg bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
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
        ticketSelections={ticketSelections}
        onToggleSavePrediction={onToggleSavePrediction}
        onToggleTicketSelection={onToggleTicketSelection}
        onClose={() => setOpenedSelection(null)}
        onAskBot={onAskBot}
      />
    </section>
  );
}
