import { useEffect, useMemo, useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  HelpCircle,
  Home,
  MessageSquare,
  Receipt,
  Search,
  Users,
  X,
} from 'lucide-react';
import type {
  MarketProbability,
  MatchFullMarketsPayload,
  SavedPrediction,
  SportCategory,
  TicketSelection,
  TrackedMatch,
} from '../types';
import { explainOutcomeNumbers } from '../utils/explainMarket';

function parseMatchTotal(scoreStr: string, sport: SportCategory): number | null {
  if (!scoreStr) return null;
  if (sport === 'Tenis') {
    const cleaned = scoreStr.replace(/\([^)]*\)/g, '');
    const sets = Array.from(cleaned.matchAll(/(\d+)\s*-\s*(\d+)/g));
    if (sets.length === 0) return null;
    return sets.reduce((sum, m) => sum + parseInt(m[1], 10) + parseInt(m[2], 10), 0);
  }
  const m = scoreStr.match(/(\d+)\s*-\s*(\d+)/);
  if (!m) return null;
  return parseInt(m[1], 10) + parseInt(m[2], 10);
}

function evaluateTotals(
  totals: number[],
  direction: 'over' | 'under',
  line: number
): { hits: number; pushes: number; total: number; pct: number } {
  const total = totals.length;
  if (total === 0) return { hits: 0, pushes: 0, total: 0, pct: 0 };
  let hits = 0;
  let pushes = 0;
  for (const val of totals) {
    if (val === line) {
      pushes += 1;
    } else if (direction === 'over' ? val > line : val < line) {
      hits += 1;
    }
  }
  return {
    hits,
    pushes,
    total,
    pct: Math.round((hits / total) * 100),
  };
}

interface MatchDetailModalProps {
  match: TrackedMatch | null;
  focusedOutcome?: MarketProbability | null;
  savedPredictions?: SavedPrediction[];
  ticketSelections?: TicketSelection[];
  onToggleSavePrediction?: (match: TrackedMatch, outcome: MarketProbability) => void;
  onToggleTicketSelection?: (match: TrackedMatch, outcome: MarketProbability) => void;
  onClose: () => void;
  onAskBot: (prompt: string) => void;
}

export function MatchDetailModal({
  match,
  focusedOutcome,
  savedPredictions = [],
  ticketSelections = [],
  onToggleSavePrediction,
  onToggleTicketSelection,
  onClose,
  onAskBot,
}: MatchDetailModalProps) {
  const [data, setData] = useState<MatchFullMarketsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('Toate');
  const [marketSearch, setMarketSearch] = useState('');
  const [selectedOutcomeId, setSelectedOutcomeId] = useState<string | null>(null);
  const [lineDirection, setLineDirection] = useState<'over' | 'under'>('over');
  const [selectedLine, setSelectedLine] = useState<number>(2.5);
  const [customLineInput, setCustomLineInput] = useState<string>('');

  useEffect(() => {
    if (!match) {
      setData(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    setSelectedCategory('Toate');
    setMarketSearch('');
    setSelectedOutcomeId(focusedOutcome?.id ?? null);
    setCustomLineInput('');

    // Pre-select matching Over/Under line from focusedOutcome or sport default
    const focusedLabel = focusedOutcome?.label || '';
    const overNum = focusedLabel.match(/Peste\s+(\d+(?:\.\d+)?)\s+(?:Goluri|Puncte|Game-uri)/i);
    const underNum = focusedLabel.match(/Sub\s+(\d+(?:\.\d+)?)\s+(?:Goluri|Puncte|Game-uri)/i);
    if (overNum) {
      setLineDirection('over');
      setSelectedLine(parseFloat(overNum[1]));
    } else if (underNum) {
      setLineDirection('under');
      setSelectedLine(parseFloat(underNum[1]));
    } else if (match.sport === 'Baschet') {
      setLineDirection('over');
      setSelectedLine(216.5);
    } else if (match.sport === 'Tenis') {
      setLineDirection('over');
      setSelectedLine(21.5);
    } else {
      setLineDirection('over');
      setSelectedLine(2.5);
    }

    fetch(`/api/matches/${encodeURIComponent(match.id)}/markets`)
      .then(async (res) => {
        const json = (await res.json()) as MatchFullMarketsPayload & { error?: string };
        if (!res.ok) {
          throw new Error(json.error || 'Eroare la încărcarea piețelor.');
        }
        if (active) setData(json);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Nu am putut încărca piețele oficiale ale meciului.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [match]);

  useEffect(() => {
    if (!match) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [match, onClose]);

  const allMarkets = data?.allMarkets ?? match?.outcomes ?? [];
  const categories = [
    'Toate',
    ...Array.from(
      new Set(allMarkets.map((m) => m.category || 'Altele'))
    ),
  ];

  const visibleMarkets = allMarkets
    .filter((m) => {
      if (selectedCategory !== 'Toate' && (m.category || 'Altele') !== selectedCategory) {
        return false;
      }
      if (marketSearch.trim()) {
        const q = marketSearch.toLowerCase();
        return (
          m.label.toLowerCase().includes(q) ||
          (m.category || '').toLowerCase().includes(q) ||
          m.rationale.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => b.probabilityPct - a.probabilityPct);

  const activeExplainOutcome = useMemo(() => {
    if (selectedOutcomeId) {
      const byId = allMarkets.find((m) => m.id === selectedOutcomeId);
      if (byId) return byId;
      if (focusedOutcome && focusedOutcome.id === selectedOutcomeId) {
        return focusedOutcome;
      }
    }
    if (focusedOutcome) {
      return (
        allMarkets.find((m) => m.label === focusedOutcome.label) || focusedOutcome
      );
    }
    const sorted = [...allMarkets].sort((a, b) => b.probabilityPct - a.probabilityPct);
    return sorted.find((m) => m.probabilityPct < 98) || sorted[0] || null;
  }, [allMarkets, focusedOutcome, selectedOutcomeId]);

  const explanation = useMemo(() => {
    if (!match || !activeExplainOutcome) return null;
    return explainOutcomeNumbers(match, activeExplainOutcome, data?.boxscoreAverages);
  }, [match, activeExplainOutcome, data?.boxscoreAverages]);

  const teamWinSummary = useMemo(() => {
    if (!match) return null;

    const findByIdOrLabel = (ids: string[], labelRegex: RegExp) =>
      allMarkets.find((m) => ids.includes(m.id)) ||
      allMarkets.find((m) => labelRegex.test(m.label));

    if (match.sport === 'Fotbal') {
      const homeMkt = findByIdOrLabel(['m-w1', 'o-w1'], /^1\s*-\s*Victorie/i);
      const awayMkt = findByIdOrLabel(['m-w2', 'o-w2'], /^2\s*-\s*Victorie/i);
      const drawMkt = findByIdOrLabel(['m-wx', 'o-wx'], /^X\s*-\s*Rezultat de Egalitate/i);

      const homePct = homeMkt?.probabilityPct ?? null;
      const awayPct = awayMkt?.probabilityPct ?? null;
      const drawPct =
        drawMkt?.probabilityPct ??
        (homePct !== null && awayPct !== null
          ? Math.max(5, Math.round((100 - homePct - awayPct) * 10) / 10)
          : null);

      if (homePct === null || awayPct === null) return null;
      return {
        hasDraw: true,
        home: {
          name: match.homeStats.name,
          pct: homePct,
          origPct: homeMkt?.originalProbabilityPct ?? homePct,
          market: homeMkt ?? null,
        },
        draw:
          drawPct !== null
            ? {
                name: 'Egal (X)',
                pct: drawPct,
                origPct: drawMkt?.originalProbabilityPct ?? drawPct,
                market: drawMkt ?? null,
              }
            : null,
        away: {
          name: match.awayStats.name,
          pct: awayPct,
          origPct: awayMkt?.originalProbabilityPct ?? awayPct,
          market: awayMkt ?? null,
        },
      };
    }

    if (match.sport === 'Baschet') {
      const escapedHome = match.homeStats.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const escapedAway = match.awayStats.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const homeMkt = findByIdOrLabel(
        ['nba-w1'],
        new RegExp(`Câștigător meci.*${escapedHome}`, 'i')
      );
      const awayMkt = findByIdOrLabel(
        ['nba-w2'],
        new RegExp(`Câștigător meci.*${escapedAway}`, 'i')
      );

      let homePct = homeMkt?.probabilityPct ?? null;
      let awayPct = awayMkt?.probabilityPct ?? null;
      if (homePct === null || awayPct === null) {
        const hHome = allMarkets.find((m) => m.id === 'nba-hhome');
        const hAway = allMarkets.find((m) => m.id === 'nba-haway');
        if (hHome && hAway) {
          const diff = hHome.probabilityPct - hAway.probabilityPct;
          homePct = Math.round(Math.min(92, Math.max(8, 52 + diff * 0.85)) * 10) / 10;
          awayPct = Math.round((100 - homePct) * 10) / 10;
        }
      }
      if (homePct === null || awayPct === null) return null;
      return {
        hasDraw: false,
        home: {
          name: match.homeStats.name,
          pct: homePct,
          origPct: homeMkt?.originalProbabilityPct ?? homePct,
          market: homeMkt ?? null,
        },
        draw: null,
        away: {
          name: match.awayStats.name,
          pct: awayPct,
          origPct: awayMkt?.originalProbabilityPct ?? awayPct,
          market: awayMkt ?? null,
        },
      };
    }

    const p1Mkt = findByIdOrLabel(['t-w1'], /^1\s*-\s*Victorie/i);
    const p2Mkt = findByIdOrLabel(['t-w2'], /^2\s*-\s*Victorie/i);
    if (!p1Mkt || !p2Mkt) return null;
    return {
      hasDraw: false,
      home: {
        name: match.homeStats.name,
        pct: p1Mkt.probabilityPct,
        origPct: p1Mkt.originalProbabilityPct ?? p1Mkt.probabilityPct,
        market: p1Mkt,
      },
      draw: null,
      away: {
        name: match.awayStats.name,
        pct: p2Mkt.probabilityPct,
        origPct: p2Mkt.originalProbabilityPct ?? p2Mkt.probabilityPct,
        market: p2Mkt,
      },
    };
  }, [match, allMarkets]);

  const lineStats = useMemo(() => {
    if (!match) return null;
    const h2hTotals = (data?.headToHead || []).map((h) => h.homeScore + h.awayScore);
    const homeTotals = (data?.homeForm?.matches || [])
      .map((m) => parseMatchTotal(m.scoreStr, match.sport))
      .filter((n): n is number => n !== null);
    const awayTotals = (data?.awayForm?.matches || [])
      .map((m) => parseMatchTotal(m.scoreStr, match.sport))
      .filter((n): n is number => n !== null);
    const combinedTotals = [...homeTotals, ...awayTotals];

    return {
      h2h: evaluateTotals(h2hTotals, lineDirection, selectedLine),
      home: evaluateTotals(homeTotals, lineDirection, selectedLine),
      away: evaluateTotals(awayTotals, lineDirection, selectedLine),
      combined: evaluateTotals(combinedTotals, lineDirection, selectedLine),
    };
  }, [match, data?.headToHead, data?.homeForm?.matches, data?.awayForm?.matches, lineDirection, selectedLine]);

  if (!match) return null;

  const presetLines =
    match.sport === 'Baschet'
      ? [195.5, 205.5, 210.5, 216.5, 220.5, 226.5, 230.5, 240.5]
      : match.sport === 'Tenis'
      ? [18.5, 19.5, 20.5, 21.5, 22.5, 23.5, 25.5]
      : [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5.5];
  const unitShort =
    match.sport === 'Baschet' ? 'pct' : match.sport === 'Tenis' ? 'gm' : 'gol';

  const avg = data?.boxscoreAverages;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="match-detail-title"
        className="w-full sm:max-w-3xl max-h-[92dvh] sm:max-h-[88dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[#131A26] border border-white/10 shadow-2xl overflow-hidden"
      >
        {/* Sticky Header */}
        <div className="px-5 py-4 border-b border-white/8 flex items-start justify-between gap-4 bg-[#131A26]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
              <span className="font-medium text-emerald-400">{match.league}</span>
              <span aria-hidden="true">·</span>
              <span>{data?.kickoffChisinau || match.statusText}</span>
              {match.sport !== 'Tenis' ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                    <Home className="w-3 h-3 shrink-0 text-emerald-400" />
                    Acasă la {match.homeStats.name}
                    {match.venue ? ` · ${match.venue}` : ''}
                  </span>
                </>
              ) : (
                match.venue && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{match.venue}</span>
                  </>
                )
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {match.isLive && (
                <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 font-mono text-xs font-bold text-amber-300 tabular-nums">
                  LIVE
                  {match.homeStats.score !== null && match.awayStats.score !== null
                    ? ` ${match.homeStats.score}-${match.awayStats.score}`
                    : ''}
                </span>
              )}
              <h2
                id="match-detail-title"
                className="font-display text-lg sm:text-xl font-semibold text-white"
              >
                {match.matchName}
              </h2>
            </div>
            <div className="mt-1 text-xs text-slate-400 font-mono tabular-nums">
              {match.homeStats.name}
              {match.sport !== 'Tenis' ? ' (Acasă)' : ''}
              {match.homeStats.rank ? ` (#${match.homeStats.rank})` : ''}
              {match.homeStats.record ? ` ${match.homeStats.record}` : ''}
              {match.homeStats.form ? ` [${match.homeStats.form}]` : ''}
              <span className="mx-1.5 text-slate-500">vs</span>
              {match.awayStats.name}
              {match.sport !== 'Tenis' ? ' (Deplasare)' : ''}
              {match.awayStats.rank ? ` (#${match.awayStats.rank})` : ''}
              {match.awayStats.record ? ` ${match.awayStats.record}` : ''}
              {match.awayStats.form ? ` [${match.awayStats.form}]` : ''}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onAskBot(
                  match.sport === 'Tenis'
                    ? `Analizează oficial meciul de tenis ${match.matchName} (${match.league}): ora Chișinăului, terenul, clasamentul ATP/WTA și rezultatele recente din turneu, top probabilități (Wins, Seturi, Total Game-uri, Tie-break) și argumente concrete PRO și CONTRA cu exemple reale.`
                    : `Analizează oficial meciul ${match.matchName} (${match.league}): ora Chișinăului, stadionul, ultimele 10 meciuri reale, cartonașe, faulturi, șuturi pe poartă, marcatori și pasatori decisivi reali, Wins & Early Payout, plus argumente concrete PRO și CONTRA.`
                );
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Analiză AI
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Închide fereastra meciului"
              className="min-h-[36px] min-w-[36px] rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Team Win Chances Strip */}
          {teamWinSummary && (() => {
            const totalSum =
              teamWinSummary.home.pct +
              (teamWinSummary.draw?.pct ?? 0) +
              teamWinSummary.away.pct;
            const safeSum = totalSum > 0 ? totalSum : 100;
            const homeBarPct = (teamWinSummary.home.pct / safeSum) * 100;
            const drawBarPct = teamWinSummary.draw
              ? (teamWinSummary.draw.pct / safeSum) * 100
              : 0;
            const awayBarPct = Math.max(0, 100 - homeBarPct - drawBarPct);

            return (
              <div className="rounded-xl bg-[#0B0F17]/90 border border-white/10 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">
                    Șanse de câștig {match.sport === 'Fotbal' ? '(1 / X / 2)' : '(1 / 2)'}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Apasă pe echipă pentru explicație sau salvare
                  </span>
                </div>

                <div
                  className={`grid gap-2 ${
                    teamWinSummary.hasDraw && teamWinSummary.draw
                      ? 'grid-cols-3'
                      : 'grid-cols-2'
                  }`}
                >
                  {/* Home / Player 1 */}
                  <button
                    type="button"
                    onClick={() => {
                      if (teamWinSummary.home.market) {
                        setSelectedOutcomeId(teamWinSummary.home.market.id);
                      }
                    }}
                    disabled={!teamWinSummary.home.market}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                      teamWinSummary.home.market
                        ? 'cursor-pointer hover:border-emerald-400/60'
                        : 'cursor-default'
                    } ${
                      teamWinSummary.home.market &&
                      activeExplainOutcome?.id === teamWinSummary.home.market.id
                        ? 'bg-emerald-500/15 border-emerald-400'
                        : 'bg-[#131A26] border-white/8'
                    }`}
                  >
                    <div className="text-[11px] text-slate-400 truncate">
                      1 · {teamWinSummary.home.name}
                      {match.sport !== 'Tenis' ? ' (Acasă)' : ''}
                    </div>
                    <div className="mt-0.5 flex items-baseline justify-between gap-1 font-mono tabular-nums">
                      <span className="text-base sm:text-lg font-bold text-emerald-400">
                        {teamWinSummary.home.pct.toFixed(1)}%
                      </span>
                      {match.isLive && (
                        <span className="text-[10px] text-slate-400">
                          Orig {teamWinSummary.home.origPct.toFixed(0)}%
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Draw (Fotbal) */}
                  {teamWinSummary.hasDraw && teamWinSummary.draw && (
                    <button
                      type="button"
                      onClick={() => {
                        if (teamWinSummary.draw?.market) {
                          setSelectedOutcomeId(teamWinSummary.draw.market.id);
                        }
                      }}
                      disabled={!teamWinSummary.draw.market}
                      className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                        teamWinSummary.draw.market
                          ? 'cursor-pointer hover:border-amber-400/60'
                          : 'cursor-default'
                      } ${
                        teamWinSummary.draw.market &&
                        activeExplainOutcome?.id === teamWinSummary.draw.market.id
                          ? 'bg-amber-500/15 border-amber-400'
                          : 'bg-[#131A26] border-white/8'
                      }`}
                    >
                      <div className="text-[11px] text-slate-400 truncate">
                        X · Egal
                      </div>
                      <div className="mt-0.5 flex items-baseline justify-between gap-1 font-mono tabular-nums">
                        <span className="text-base sm:text-lg font-bold text-amber-300">
                          {teamWinSummary.draw.pct.toFixed(1)}%
                        </span>
                        {match.isLive && (
                          <span className="text-[10px] text-slate-400">
                            Orig {teamWinSummary.draw.origPct.toFixed(0)}%
                          </span>
                        )}
                      </div>
                    </button>
                  )}

                  {/* Away / Player 2 */}
                  <button
                    type="button"
                    onClick={() => {
                      if (teamWinSummary.away.market) {
                        setSelectedOutcomeId(teamWinSummary.away.market.id);
                      }
                    }}
                    disabled={!teamWinSummary.away.market}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                      teamWinSummary.away.market
                        ? 'cursor-pointer hover:border-sky-400/60'
                        : 'cursor-default'
                    } ${
                      teamWinSummary.away.market &&
                      activeExplainOutcome?.id === teamWinSummary.away.market.id
                        ? 'bg-sky-500/15 border-sky-400'
                        : 'bg-[#131A26] border-white/8'
                    }`}
                  >
                    <div className="text-[11px] text-slate-400 truncate">
                      2 · {teamWinSummary.away.name}
                      {match.sport !== 'Tenis' ? ' (Deplasare)' : ''}
                    </div>
                    <div className="mt-0.5 flex items-baseline justify-between gap-1 font-mono tabular-nums">
                      <span className="text-base sm:text-lg font-bold text-sky-400">
                        {teamWinSummary.away.pct.toFixed(1)}%
                      </span>
                      {match.isLive && (
                        <span className="text-[10px] text-slate-400">
                          Orig {teamWinSummary.away.origPct.toFixed(0)}%
                        </span>
                      )}
                    </div>
                  </button>
                </div>

                {/* Proportional Bar */}
                <div className="h-2 w-full rounded-full overflow-hidden flex bg-white/10">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-300"
                    style={{ width: `${homeBarPct}%` }}
                  />
                  {drawBarPct > 0 && (
                    <div
                      className="h-full bg-amber-400 transition-all duration-300"
                      style={{ width: `${drawBarPct}%` }}
                    />
                  )}
                  <div
                    className="h-full bg-sky-400 transition-all duration-300"
                    style={{ width: `${awayBarPct}%` }}
                  />
                </div>
              </div>
            );
          })()}

          {/* Plain-Romanian Explanation of the Numbers */}
          {explanation && activeExplainOutcome && (
            <div className="rounded-xl bg-emerald-500/[0.07] border border-emerald-500/35 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <HelpCircle className="w-4 h-4 shrink-0" />
                  Explicația numerelor pe înțelesul tău
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onToggleTicketSelection && (() => {
                    const onTicket = ticketSelections.some(
                      (s) =>
                        s.matchId === match.id &&
                        s.outcomeLabel === activeExplainOutcome.label
                    );
                    return (
                      <button
                        type="button"
                        onClick={() => onToggleTicketSelection(match, activeExplainOutcome)}
                        className={`min-h-[30px] px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                          onTicket
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-white/10 hover:bg-amber-400/20 text-white hover:text-amber-300'
                        }`}
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        {onTicket ? 'Pe bilet ✓' : '+ Bilet'}
                      </button>
                    );
                  })()}
                  {onToggleSavePrediction && (() => {
                    const isSaved = savedPredictions.some(
                      (p) =>
                        p.matchId === match.id &&
                        p.outcomeLabel === activeExplainOutcome.label
                    );
                    return (
                      <button
                        type="button"
                        onClick={() => onToggleSavePrediction(match, activeExplainOutcome)}
                        className={`min-h-[30px] px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                          isSaved
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-white/10 hover:bg-emerald-500/20 text-white'
                        }`}
                      >
                        {isSaved ? (
                          <>
                            <BookmarkCheck className="w-3.5 h-3.5" />
                            Salvat în Profil
                          </>
                        ) : (
                          <>
                            <BookmarkPlus className="w-3.5 h-3.5" />
                            Pune în Profil
                          </>
                        )}
                      </button>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onAskBot(
                        `Explică-mi simplu și prietenos toate numerele pentru opțiunea „${activeExplainOutcome.label}” (${activeExplainOutcome.probabilityPct.toFixed(1)}%, motiv: „${activeExplainOutcome.rationale}”) la meciul ${match.matchName} (${match.league}). Ce înseamnă fiecare cifră (xG, Poisson, medii, linie), plus 3 argumente PRO și 2 CONTRA cu exemple reale.`
                      );
                    }}
                    className="text-[11px] font-semibold text-emerald-300 hover:text-white underline underline-offset-2 cursor-pointer"
                  >
                    Explică și în Chat →
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="text-sm font-semibold text-white">
                  {explanation.title}
                </div>
                <div className="text-xs font-mono text-slate-300">
                  {explanation.headline}
                </div>
              </div>

              {match.isLive && (
                <div className="rounded-lg bg-[#0B0F17]/90 border border-white/10 px-3 py-2 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
                    <span className="text-slate-300">
                      Original (pre-meci):{' '}
                      <strong className="text-white">
                        {(
                          activeExplainOutcome.originalProbabilityPct ??
                          activeExplainOutcome.probabilityPct
                        ).toFixed(1)}
                        %
                      </strong>
                    </span>
                    <span className="font-bold text-emerald-400">
                      Șanse să iasă: {activeExplainOutcome.probabilityPct.toFixed(1)}%
                    </span>
                    <span className="font-bold text-rose-400">
                      Șanse să nu iasă: {Math.max(0, 100 - activeExplainOutcome.probabilityPct).toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-rose-500/80 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.max(0, activeExplainOutcome.probabilityPct))}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                {explanation.points.map((pt, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg bg-[#0B0F17]/80 border border-white/8 px-3 py-2"
                  >
                    <div className="text-[11px] font-semibold text-emerald-300">
                      {pt.term}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-300 leading-relaxed">
                      {pt.meaning}
                    </p>
                  </div>
                ))}
              </div>

              {/* Ultimele 5 dueluri directe + Ultimele 10 meciuri ale fiecărei echipe */}
              <div className="pt-2 border-t border-white/10 space-y-3">
                {loading && !data ? (
                  <div className="text-[11px] text-slate-400">
                    Se încarcă ultimele 10 meciuri pentru fiecare echipă și duelurile directe...
                  </div>
                ) : (
                  <>
                    {/* Selector interactiv Over / Under pe ultimele meciuri */}
                    {lineStats && (
                      <div className="rounded-lg bg-[#0B0F17]/90 border border-emerald-500/25 p-3 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-emerald-300">
                            Câte din câte meciuri au {lineDirection === 'over' ? 'Over' : 'Under'}{' '}
                            {selectedLine}
                          </span>
                          <div className="inline-flex rounded-md bg-[#131A26] border border-white/10 p-0.5">
                            <button
                              type="button"
                              onClick={() => setLineDirection('over')}
                              className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                                lineDirection === 'over'
                                  ? 'bg-emerald-500 text-slate-950'
                                  : 'text-slate-300 hover:text-white'
                              }`}
                            >
                              Over (Peste)
                            </button>
                            <button
                              type="button"
                              onClick={() => setLineDirection('under')}
                              className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                                lineDirection === 'under'
                                  ? 'bg-rose-500 text-white'
                                  : 'text-slate-300 hover:text-white'
                              }`}
                            >
                              Under (Sub)
                            </button>
                          </div>
                        </div>

                        {/* Line Preset Chips + Custom Input */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {presetLines.map((ln) => {
                            const active = selectedLine === ln;
                            return (
                              <button
                                key={ln}
                                type="button"
                                onClick={() => {
                                  setSelectedLine(ln);
                                  setCustomLineInput('');
                                }}
                                className={`px-2 py-1 rounded font-mono text-[11px] font-semibold border cursor-pointer tabular-nums ${
                                  active
                                    ? lineDirection === 'over'
                                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                                      : 'bg-rose-500/25 border-rose-400 text-rose-200'
                                    : 'bg-[#131A26] border-white/10 text-slate-300 hover:text-white'
                                }`}
                              >
                                {ln}
                              </button>
                            );
                          })}
                          <input
                            type="number"
                            step="0.5"
                            min="0.5"
                            value={customLineInput}
                            onChange={(e) => {
                              const rawVal = e.target.value;
                              setCustomLineInput(rawVal);
                              const num = parseFloat(rawVal);
                              if (Number.isFinite(num) && num > 0) {
                                setSelectedLine(num);
                              }
                            }}
                            placeholder="Altă linie..."
                            aria-label="Altă linie Over/Under"
                            className="w-24 px-2 py-1 rounded bg-[#131A26] border border-white/10 font-mono text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                          />
                        </div>

                        {/* Exact Counts Grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {[
                            { label: 'Directe (H2H)', stat: lineStats.h2h },
                            { label: match.homeStats.name, stat: lineStats.home },
                            { label: match.awayStats.name, stat: lineStats.away },
                            { label: 'Combinat (ambele)', stat: lineStats.combined },
                          ].map((box, bIdx) => (
                            <div
                              key={bIdx}
                              className="rounded-md bg-[#131A26] border border-white/8 px-2.5 py-2"
                            >
                              <div className="text-[10px] text-slate-400 truncate">
                                {box.label}
                              </div>
                              <div className="mt-0.5 flex items-baseline justify-between gap-1 font-mono tabular-nums">
                                <span className="text-sm font-bold text-white">
                                  {box.stat.total > 0
                                    ? `${box.stat.hits} / ${box.stat.total}`
                                    : '—'}
                                </span>
                                {box.stat.total > 0 && (
                                  <span
                                    className={`text-[11px] font-semibold ${
                                      box.stat.pct >= 60
                                        ? 'text-emerald-400'
                                        : box.stat.pct <= 40
                                        ? 'text-rose-400'
                                        : 'text-amber-300'
                                    }`}
                                  >
                                    {box.stat.pct}%
                                  </span>
                                )}
                              </div>
                              {box.stat.pushes > 0 && (
                                <div className="text-[9px] text-amber-300 font-mono">
                                  ({box.stat.pushes} egal la {selectedLine})
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Ultimele 5 meciuri directe dintre ele */}
                    <div className="rounded-lg bg-[#0B0F17]/80 border border-white/8 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-amber-300">
                          Ultimele 5 meciuri directe dintre ele (H2H)
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          {data?.headToHead?.length ?? 0} găsite
                        </span>
                      </div>
                      {data?.headToHead && data.headToHead.length > 0 ? (
                        <div className="space-y-1.5">
                          {data.headToHead.map((h, i) => {
                            const totalPts = h.homeScore + h.awayScore;
                            const isPush = totalPts === selectedLine;
                            const isHit =
                              lineDirection === 'over'
                                ? totalPts > selectedLine
                                : totalPts < selectedLine;
                            return (
                              <div
                                key={i}
                                className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums px-2.5 py-1.5 rounded bg-white/[0.03] border border-white/5"
                              >
                                <span className="text-slate-400 text-[11px] shrink-0">
                                  {h.dateLabel}
                                  {h.competitionTag ? ` · ${h.competitionTag}` : ''}
                                </span>
                                <div className="flex items-center gap-2">
                                  <span className="text-white font-medium text-right">
                                    {h.homeName}{' '}
                                    <strong className="text-emerald-300">
                                      {h.homeScore}-{h.awayScore}
                                    </strong>{' '}
                                    {h.awayName}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                      isPush
                                        ? 'bg-amber-500/20 text-amber-300'
                                        : isHit
                                        ? 'bg-emerald-500/20 text-emerald-300'
                                        : 'bg-rose-500/20 text-rose-300'
                                    }`}
                                  >
                                    {totalPts} {unitShort} · {isPush ? '=' : isHit ? '✓' : '✗'}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-400">
                          Nu au fost găsite întâlniri directe oficiale recente între aceste două adversare.
                        </p>
                      )}
                    </div>

                    {/* Ultimele 10 meciuri pentru fiecare echipă în parte */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {[
                        {
                          label: match.homeStats.name,
                          form: data?.homeForm,
                        },
                        {
                          label: match.awayStats.name,
                          form: data?.awayForm,
                        },
                      ].map((side, sIdx) => (
                        <div
                          key={sIdx}
                          className="rounded-lg bg-[#0B0F17]/80 border border-white/8 p-3 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-[11px] font-semibold text-emerald-300 truncate">
                              Ultimele 10: {side.label}
                            </span>
                            {side.form && side.form.matches.length > 0 && (
                              <span className="font-mono text-[10px] text-slate-300 tabular-nums">
                                {side.form.wins}V-{side.form.draws}E-{side.form.losses}Î ·{' '}
                                {side.form.goalsFor}:{side.form.goalsAgainst}
                              </span>
                            )}
                          </div>

                          {side.form && side.form.matches.length > 0 ? (
                            <div className="space-y-1">
                              {side.form.matches.map((rm, rIdx) => {
                                const badgeClass =
                                  rm.result === 'V'
                                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                    : rm.result === 'E'
                                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                    : 'bg-rose-500/20 text-rose-300 border-rose-500/40';
                                const mTotal = parseMatchTotal(rm.scoreStr, match.sport);
                                const isPush = mTotal !== null && mTotal === selectedLine;
                                const isHit =
                                  mTotal !== null &&
                                  (lineDirection === 'over'
                                    ? mTotal > selectedLine
                                    : mTotal < selectedLine);
                                return (
                                  <div
                                    key={rIdx}
                                    className="flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded bg-white/[0.02] border border-white/5"
                                  >
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span
                                        className={`w-5 h-5 rounded border font-mono text-[10px] font-bold flex items-center justify-center shrink-0 ${badgeClass}`}
                                      >
                                        {rm.result}
                                      </span>
                                      <span className="font-mono text-[10px] text-slate-400 shrink-0">
                                        {rm.dateDdMm}
                                      </span>
                                      <span className="text-slate-200 truncate">
                                        vs {rm.opponentName || 'Adversar'}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <span className="font-mono text-[11px] font-semibold text-white tabular-nums">
                                        {rm.scoreStr}
                                      </span>
                                      {mTotal !== null && (
                                        <span
                                          className={`px-1 py-0.5 rounded font-mono text-[10px] font-bold tabular-nums ${
                                            isPush
                                              ? 'bg-amber-500/20 text-amber-300'
                                              : isHit
                                              ? 'bg-emerald-500/20 text-emerald-300'
                                              : 'bg-rose-500/20 text-rose-400'
                                          }`}
                                          title={`Total ${mTotal} ${unitShort}`}
                                        >
                                          {isPush ? '=' : isHit ? '✓' : '✗'}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-[11px] text-slate-400">
                              Nu sunt disponibile meciuri oficiale recente pentru această echipă.
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Analiză Jucători care joacă, care nu joacă & Accidentări */}
          {data?.playerAnalysis && (
            <div className="rounded-xl bg-[#0B0F17]/90 border border-sky-500/25 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
                  <Users className="w-4 h-4 shrink-0" />
                  Jucători care joacă, care nu joacă și accidentări
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  {data.playerAnalysis.home.lineupConfirmed ||
                  data.playerAnalysis.away.lineupConfirmed
                    ? 'Echipe oficiale de start confirmate'
                    : 'Lot activ oficial · Lideri & Accidentări'}
                </span>
              </div>

              {data.playerAnalysis.impactSummary && (
                <p className="text-xs text-slate-200 leading-relaxed bg-white/[0.03] border border-white/8 rounded-lg px-3 py-2">
                  {data.playerAnalysis.impactSummary}
                </p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[data.playerAnalysis.home, data.playerAnalysis.away].map(
                  (teamCtx, idx) => {
                    const absenceNameSet = new Set(
                      teamCtx.absences.map((ab) => ab.name.toLowerCase())
                    );
                    const notPlayingAll = (teamCtx.notPlaying || []).filter(
                      (np) => !absenceNameSet.has(np.name.toLowerCase())
                    );
                    const hasAnyPlayers =
                      teamCtx.keyLeaders.length > 0 ||
                      teamCtx.starters.length > 0 ||
                      notPlayingAll.length > 0 ||
                      teamCtx.absences.length > 0;
                    return (
                      <div
                        key={idx}
                        className="rounded-lg bg-[#131A26]/85 border border-white/8 p-3 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`text-xs font-bold truncate ${
                                idx === 0 ? 'text-emerald-300' : 'text-sky-300'
                              }`}
                            >
                              {teamCtx.teamName}
                            </span>
                            {teamCtx.formation && (
                              <span className="px-1.5 py-0.5 rounded bg-white/10 font-mono text-[10px] text-slate-200">
                                {teamCtx.formation}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {typeof teamCtx.attackBoostPct === 'number' &&
                              teamCtx.attackBoostPct !== 0 && (
                                <span
                                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold tabular-nums ${
                                    teamCtx.attackBoostPct > 0
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : 'bg-rose-500/20 text-rose-300'
                                  }`}
                                >
                                  {teamCtx.attackBoostPct > 0 ? '+' : ''}
                                  {teamCtx.attackBoostPct}% impact
                                </span>
                              )}
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                teamCtx.lineupConfirmed
                                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-white/5 text-slate-400 border border-white/10'
                              }`}
                            >
                              {teamCtx.lineupConfirmed
                                ? 'Primul 11 confirmat'
                                : 'Lot oficial'}
                            </span>
                          </div>
                        </div>

                        {!hasAnyPlayers ? (
                          <p className="text-[11px] text-slate-400">
                            Lista jucătorilor și raportul de accidentări vor apărea pe măsură ce sunt publicate oficial pentru această competiție.
                          </p>
                        ) : (
                          <>
                            {/* Status explicit Accidentări */}
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`text-[10px] font-semibold uppercase tracking-wide ${
                                    teamCtx.absences.length > 0
                                      ? 'text-rose-300'
                                      : teamCtx.injuryReportAvailable
                                      ? 'text-emerald-300'
                                      : 'text-amber-300/90'
                                  }`}
                                >
                                  {teamCtx.absences.length > 0
                                    ? `Accidentați / Incerți (${teamCtx.absences.length})`
                                    : teamCtx.injuryReportAvailable
                                    ? 'Verificat oficial: Niciun jucător accidentat'
                                    : 'Raport accidentări indisponibil pe ESPN (verificat pe ultimul 11 & apariții)'}
                                </span>
                              </div>
                              {teamCtx.absences.length > 0 && (
                                <div className="space-y-1">
                                  {teamCtx.absences.map((ab, aIdx) => (
                                    <div
                                      key={aIdx}
                                      className={`flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded border ${
                                        ab.status === 'Accidentat'
                                          ? 'bg-rose-500/10 border-rose-500/30 text-rose-100'
                                          : 'bg-amber-500/10 border-amber-500/30 text-amber-100'
                                      }`}
                                    >
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <span className="font-semibold truncate">
                                          {ab.name}
                                        </span>
                                        {ab.position && (
                                          <span className="font-mono text-[9px] text-slate-300">
                                            {ab.position}
                                          </span>
                                        )}
                                        {ab.roleStat && (
                                          <span className="text-[10px] text-slate-300 truncate">
                                            · {ab.roleStat}
                                          </span>
                                        )}
                                      </div>
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                                          ab.status === 'Accidentat'
                                            ? 'bg-rose-500/25 text-rose-200'
                                            : 'bg-amber-500/25 text-amber-200'
                                        }`}
                                      >
                                        {ab.status}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* Jucători care joacă */}
                            {teamCtx.starters.length > 0 && (
                              <div className="space-y-1">
                                <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                                  {teamCtx.lineupConfirmed
                                    ? `Jucători care joacă · Titulari (${teamCtx.starters.length})`
                                    : `Jucători care joacă · Titulari de bază (${teamCtx.starters.length})`}
                                </div>
                                <div className="flex flex-wrap gap-1">
                                  {teamCtx.starters.slice(0, 15).map((st, sIdx) => (
                                    <span
                                      key={sIdx}
                                      className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-100"
                                      title={st.roleStat || st.status}
                                    >
                                      {st.name}
                                      {st.position ? (
                                        <span className="ml-1 font-mono text-[9px] text-emerald-300/80">
                                          {st.position}
                                        </span>
                                      ) : null}
                                      {st.roleStat ? (
                                        <span className="ml-1 font-mono text-[9px] text-slate-300">
                                          ({st.roleStat})
                                        </span>
                                      ) : null}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Jucători care nu joacă (rezerve / indisponibili / accidentați) */}
                            {notPlayingAll.length > 0 && (
                              <div className="space-y-1">
                                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                  Jucători care nu joacă / Rezerve ({notPlayingAll.length})
                                </div>
                                <div className="flex flex-wrap gap-1">
                                  {notPlayingAll.slice(0, 14).map((np, nIdx) => {
                                    const badgeCls =
                                      np.status === 'Accidentat'
                                        ? 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                                        : np.status === 'Incert'
                                        ? 'bg-amber-500/15 border-amber-500/35 text-amber-200'
                                        : 'bg-white/[0.04] border-white/10 text-slate-300';
                                    return (
                                      <span
                                        key={nIdx}
                                        className={`px-2 py-0.5 rounded border text-[11px] ${badgeCls}`}
                                        title={np.roleStat || np.status}
                                      >
                                        {np.name}
                                        {np.position ? (
                                          <span className="ml-1 font-mono text-[9px] opacity-75">
                                            {np.position}
                                          </span>
                                        ) : null}
                                        <span className="ml-1 text-[9px] font-semibold opacity-90">
                                          · {np.roleStat ? `${np.status} (${np.roleStat})` : np.status}
                                        </span>
                                      </span>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Jucători cheie / Lideri de sezon */}
                            {teamCtx.keyLeaders.length > 0 && (
                              <div className="space-y-1">
                                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                  Lideri statistici
                                </div>
                                <div className="space-y-1">
                                  {teamCtx.keyLeaders.slice(0, 6).map((ld, lIdx) => {
                                    const statusBadge =
                                      ld.status === 'Titular' || ld.status === 'Activ'
                                        ? 'bg-emerald-500/20 text-emerald-300'
                                        : ld.status === 'Rezervă'
                                        ? 'bg-amber-500/20 text-amber-300'
                                        : ld.status === 'Accidentat'
                                        ? 'bg-rose-500/20 text-rose-300'
                                        : ld.status === 'Incert'
                                        ? 'bg-amber-500/20 text-amber-200'
                                        : 'bg-sky-500/20 text-sky-300';
                                    return (
                                      <div
                                        key={lIdx}
                                        className="flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded bg-white/[0.03] border border-white/5"
                                      >
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <span className="font-medium text-white truncate">
                                            {ld.name}
                                          </span>
                                          {ld.roleStat && (
                                            <span className="font-mono text-[10px] text-slate-400 shrink-0">
                                              {ld.roleStat}
                                            </span>
                                          )}
                                        </div>
                                        <span
                                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${statusBadge}`}
                                        >
                                          {ld.status}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  }
                )}
              </div>
            </div>
          )}

          {/* Real Official Averages Strip */}
          {avg &&
            (avg.avgTotalYellowCards !== null ||
              avg.avgTotalFouls !== null ||
              avg.avgTotalShotsOnTarget !== null ||
              avg.avgTotalCorners !== null) && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {avg.avgTotalYellowCards !== null && (
                  <div className="rounded-lg bg-[#0B0F17] border border-white/8 px-3 py-2.5">
                    <div className="text-[11px] text-slate-400">Medie Cartonașe</div>
                    <div className="mt-0.5 font-mono text-base font-semibold text-amber-300 tabular-nums">
                      {avg.avgTotalYellowCards}/meci
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                      {avg.homeAvgYellowCards} + {avg.awayAvgYellowCards}
                    </div>
                  </div>
                )}
                {avg.avgTotalFouls !== null && (
                  <div className="rounded-lg bg-[#0B0F17] border border-white/8 px-3 py-2.5">
                    <div className="text-[11px] text-slate-400">Medie Faulturi</div>
                    <div className="mt-0.5 font-mono text-base font-semibold text-white tabular-nums">
                      {avg.avgTotalFouls}/meci
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                      {avg.homeAvgFouls} + {avg.awayAvgFouls}
                    </div>
                  </div>
                )}
                {avg.avgTotalShotsOnTarget !== null && (
                  <div className="rounded-lg bg-[#0B0F17] border border-white/8 px-3 py-2.5">
                    <div className="text-[11px] text-slate-400">Șuturi pe Poartă</div>
                    <div className="mt-0.5 font-mono text-base font-semibold text-emerald-300 tabular-nums">
                      {avg.avgTotalShotsOnTarget}/meci
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                      {avg.homeAvgShotsOnTarget} + {avg.awayAvgShotsOnTarget}
                    </div>
                  </div>
                )}
                {avg.avgTotalCorners !== null && (
                  <div className="rounded-lg bg-[#0B0F17] border border-white/8 px-3 py-2.5">
                    <div className="text-[11px] text-slate-400">Medie Cornere</div>
                    <div className="mt-0.5 font-mono text-base font-semibold text-white tabular-nums">
                      {avg.avgTotalCorners}/meci
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                      {avg.homeAvgCorners} + {avg.awayAvgCorners}
                    </div>
                  </div>
                )}
              </div>
            )}

          {/* Category Filter + Market Search */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-emerald-500 text-slate-950 border-emerald-500 font-semibold'
                      : 'bg-[#0B0F17] border-white/8 text-slate-300 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={marketSearch}
                  onChange={(e) => setMarketSearch(e.target.value)}
                  placeholder={
                    match.sport === 'Tenis'
                      ? 'Caută piață: wins, seturi, game-uri, tie-break, handicap...'
                      : 'Caută piață, jucător, cartonașe, faulturi, early payout...'
                  }
                  className="w-full min-h-[38px] pl-9 pr-3 rounded-lg bg-[#0B0F17] border border-white/8 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                Ordonat: cea mai probabilă → cea mai neprobabilă
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/20 px-4 py-3 text-xs text-rose-300">
              {error}
            </div>
          )}

          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-14 rounded-lg bg-[#0B0F17] border border-white/6 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="divide-y divide-white/8 rounded-xl bg-[#0B0F17] border border-white/8 overflow-hidden">
              {visibleMarkets.map((mkt, index) => {
                const isExplained = activeExplainOutcome?.id === mkt.id;
                const isSaved = savedPredictions.some(
                  (p) => p.matchId === match.id && p.outcomeLabel === mkt.label
                );
                return (
                  <div
                    key={mkt.id}
                    className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                      isExplained
                        ? 'bg-emerald-500/[0.12]'
                        : mkt.isBestPick
                        ? 'bg-emerald-500/[0.05] hover:bg-white/[0.03]'
                        : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedOutcomeId(mkt.id)}
                      className="flex items-start gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span className="mt-0.5 font-mono text-[11px] text-slate-500 w-6 shrink-0 tabular-nums">
                        #{index + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-medium text-emerald-400">
                            {mkt.category || 'Statistică'}
                          </span>
                          <span className="text-xs sm:text-sm font-semibold text-white">
                            {mkt.label}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {mkt.rationale}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {match.isLive ? (
                        (() => {
                          const winPct = mkt.probabilityPct;
                          const missPct = Math.max(0, 100 - winPct);
                          const origPct = mkt.originalProbabilityPct ?? winPct;
                          return (
                            <div className="min-w-[140px] text-right font-mono tabular-nums">
                              <div className="flex items-center justify-end gap-1.5 text-xs leading-tight">
                                <span className="font-bold text-emerald-400">
                                  Iese {winPct.toFixed(1)}%
                                </span>
                                <span className="text-slate-600">/</span>
                                <span className="font-semibold text-rose-400">
                                  Nu {missPct.toFixed(1)}%
                                </span>
                              </div>
                              <div className="mt-0.5 text-[10px] text-slate-400 leading-tight">
                                Original {origPct.toFixed(1)}%
                              </div>
                              <div className="mt-1 h-1.5 w-full rounded-full bg-rose-500/75 overflow-hidden">
                                <div
                                  className="h-full bg-emerald-400"
                                  style={{ width: `${Math.min(100, Math.max(0, winPct))}%` }}
                                />
                              </div>
                            </div>
                          );
                        })()
                      ) : (
                        <div
                          className={`font-mono text-base font-semibold tabular-nums ${
                            mkt.probabilityPct >= 70
                              ? 'text-emerald-400'
                              : mkt.probabilityPct >= 45
                              ? 'text-slate-100'
                              : 'text-slate-400'
                          }`}
                        >
                          {mkt.probabilityPct.toFixed(1)}%
                        </div>
                      )}

                      {onToggleTicketSelection && (() => {
                        const onTicket = ticketSelections.some(
                          (s) => s.matchId === match.id && s.outcomeLabel === mkt.label
                        );
                        return (
                          <button
                            type="button"
                            onClick={() => onToggleTicketSelection(match, mkt)}
                            title={onTicket ? 'Scoate din bilet' : 'Adaugă pe bilet'}
                            className={`min-h-[32px] px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                              onTicket
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-white/5 hover:bg-amber-400/20 text-slate-200 hover:text-amber-300'
                            }`}
                          >
                            <Receipt className="w-3.5 h-3.5" />
                            {onTicket ? 'Pe bilet ✓' : '+ Bilet'}
                          </button>
                        );
                      })()}

                      {onToggleSavePrediction && (
                        <button
                          type="button"
                          onClick={() => onToggleSavePrediction(match, mkt)}
                          title={isSaved ? 'Scoate din profil' : 'Salvează în profilul meu'}
                          className={`min-h-[32px] px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                            isSaved
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-white/5 hover:bg-emerald-500/20 text-slate-200 hover:text-emerald-300'
                          }`}
                        >
                          {isSaved ? (
                            <>
                              <BookmarkCheck className="w-3.5 h-3.5" />
                              În Profil
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="w-3.5 h-3.5" />
                              Profil
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {data?.dataSourceNote && (
            <p className="text-[11px] text-slate-500 pb-1">
              {data.dataSourceNote} Probabilitățile sunt estimări statistice, nu garanții.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
