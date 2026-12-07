import { useMemo, useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  Calendar,
  Home,
  MessageSquare,
  Receipt,
  Trophy,
} from 'lucide-react';
import type {
  MarketProbability,
  SavedPrediction,
  SportCategory,
  TicketSelection,
  TrackedMatch,
} from '../types';
import { MatchDetailModal } from './MatchDetailModal';

interface Top50PanelProps {
  matches: TrackedMatch[];
  savedPredictions: SavedPrediction[];
  ticketSelections?: TicketSelection[];
  onToggleSavePrediction: (match: TrackedMatch, outcome: MarketProbability) => void;
  onToggleTicketSelection?: (match: TrackedMatch, outcome: MarketProbability) => void;
  onAskBot: (prompt: string) => void;
}

const SPORT_FILTERS: Array<SportCategory | 'Toate'> = [
  'Toate',
  'Fotbal',
  'Baschet',
  'Tenis',
];

function getChisinauYmd(date: Date): string {
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Chisinau',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

interface DayOption {
  id: string;
  label: string;
  count: number;
}

export function Top50Panel({
  matches,
  savedPredictions,
  ticketSelections = [],
  onToggleSavePrediction,
  onToggleTicketSelection,
  onAskBot,
}: Top50PanelProps) {
  const [sportFilter, setSportFilter] = useState<SportCategory | 'Toate'>('Toate');
  const [selectedDay, setSelectedDay] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'all' | 'top50'>('all');
  const [openedSelection, setOpenedSelection] = useState<{
    match: TrackedMatch;
    outcome: MarketProbability;
  } | null>(null);

  const dayOptions = useMemo<DayOption[]>(() => {
    const sportMatches = matches.filter(
      (m) => sportFilter === 'Toate' || m.sport === sportFilter
    );

    const countsByYmd = new Map<string, number>();
    for (const m of sportMatches) {
      const ymd = getChisinauYmd(new Date(m.kickoffIso));
      if (ymd) countsByYmd.set(ymd, (countsByYmd.get(ymd) ?? 0) + 1);
    }

    const now = Date.now();
    const max14Ms = now + 14 * 86400000;
    const within14Matches = sportMatches.filter((m) => {
      if (m.isLive) return true;
      const ts = new Date(m.kickoffIso).getTime();
      return Number.isNaN(ts) || ts <= max14Ms;
    });

    const next7Ymds: string[] = [];
    const options: DayOption[] = [
      { id: 'all', label: 'Toate (max 2 săpt.)', count: within14Matches.length },
    ];

    const perDayTabs: DayOption[] = [];
    for (let offset = 0; offset < 14; offset++) {
      const dt = new Date(now + offset * 86400000);
      const ymd = getChisinauYmd(dt);
      if (offset < 7) next7Ymds.push(ymd);

      const ddmm = dt.toLocaleDateString('ro-RO', {
        day: '2-digit',
        month: '2-digit',
        timeZone: 'Europe/Chisinau',
      });
      const weekdayShort = dt
        .toLocaleDateString('ro-RO', {
          weekday: 'short',
          timeZone: 'Europe/Chisinau',
        })
        .replace('.', '');
      const capDay = weekdayShort.charAt(0).toUpperCase() + weekdayShort.slice(1);

      const label =
        offset === 0
          ? `Azi (${ddmm})`
          : offset === 1
          ? `Mâine (${ddmm})`
          : `${capDay}, ${ddmm}`;

      perDayTabs.push({
        id: ymd,
        label,
        count: countsByYmd.get(ymd) ?? 0,
      });
    }

    const next7Set = new Set(next7Ymds);
    const next7Count = within14Matches.filter((m) =>
      next7Set.has(getChisinauYmd(new Date(m.kickoffIso)))
    ).length;

    options.push({ id: 'next7', label: 'Următoarele 7 zile', count: next7Count });
    options.push(...perDayTabs);

    return options;
  }, [matches, sportFilter]);

  const rankedItems = useMemo(() => {
    const now = Date.now();
    const max14Ms = now + 14 * 86400000;
    const next7Set = new Set<string>();
    for (let offset = 0; offset < 7; offset++) {
      next7Set.add(getChisinauYmd(new Date(now + offset * 86400000)));
    }

    const filteredMatches = matches.filter((m) => {
      if (sportFilter !== 'Toate' && m.sport !== sportFilter) return false;
      const ts = new Date(m.kickoffIso).getTime();
      if (!m.isLive && !Number.isNaN(ts) && ts > max14Ms) return false;
      const ymd = getChisinauYmd(new Date(m.kickoffIso));
      if (selectedDay === 'next7') return next7Set.has(ymd);
      if (selectedDay !== 'all') return ymd === selectedDay;
      return true;
    });

    if (viewMode === 'top50') {
      const candidates = filteredMatches.flatMap((match) =>
        match.outcomes
          .filter((o) => o.probabilityPct < 98)
          .map((outcome) => ({ match, outcome }))
      );
      candidates.sort((a, b) => b.outcome.probabilityPct - a.outcome.probabilityPct);

      const perMatchCount = new Map<string, number>();
      const picked: typeof candidates = [];
      for (const item of candidates) {
        const used = perMatchCount.get(item.match.id) ?? 0;
        if (used >= 2) continue;
        perMatchCount.set(item.match.id, used + 1);
        picked.push(item);
        if (picked.length >= 50) break;
      }
      return picked;
    }

    // All matches mode: show the strongest statistical option for EVERY matching fixture, ordered descending
    const allMatchPicks = filteredMatches
      .map((match) => {
        const sorted = [...match.outcomes].sort(
          (a, b) => b.probabilityPct - a.probabilityPct
        );
        const best = sorted.find((o) => o.probabilityPct < 98) || sorted[0];
        return best ? { match, outcome: best } : null;
      })
      .filter((x): x is { match: TrackedMatch; outcome: TrackedMatch['outcomes'][number] } => Boolean(x));

    allMatchPicks.sort((a, b) => b.outcome.probabilityPct - a.outcome.probabilityPct);
    return allMatchPicks;
  }, [matches, sportFilter, selectedDay, viewMode]);

  const activeDayLabel =
    dayOptions.find((d) => d.id === selectedDay)?.label || 'Toate (max 2 săpt.)';

  return (
    <section className="space-y-4">
      <div className="rounded-xl bg-[#131A26] border border-white/8 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
              <Trophy className="w-4 h-4" />
              Clasament Statistic Oficial · {activeDayLabel}
            </div>
            <h1 className="mt-1 font-display text-xl sm:text-2xl font-semibold text-white">
              Cele mai bune pariuri ({rankedItems.length}{' '}
              {viewMode === 'top50' ? 'top selecții' : 'meciuri'})
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-400">
              Toate meciurile oficiale pe maxim 2 săptămâni (14 zile), ordonate strict descrescător după probabilitatea statistică.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Scope Toggle: Toate meciurile vs Top 50 */}
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B0F17] border border-white/8">
              <button
                type="button"
                onClick={() => setViewMode('all')}
                className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'all'
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Toate meciurile
              </button>
              <button
                type="button"
                onClick={() => setViewMode('top50')}
                className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === 'top50'
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Top 50
              </button>
            </div>

            {/* Sport Filter */}
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B0F17] border border-white/8 overflow-x-auto overscroll-x-contain no-scrollbar">
              {SPORT_FILTERS.map((sport) => (
                <button
                  key={sport}
                  type="button"
                  onClick={() => setSportFilter(sport)}
                  className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    sportFilter === sport
                      ? 'bg-white/15 text-white font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {sport}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 14-Day Selector Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto overscroll-x-contain no-scrollbar pt-1 pb-0.5">
          <Calendar className="w-4 h-4 text-emerald-400 shrink-0 mr-1" />
          {dayOptions.map((day) => {
            const active = selectedDay === day.id;
            return (
              <button
                key={day.id}
                type="button"
                onClick={() => setSelectedDay(day.id)}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300 font-semibold'
                    : 'bg-[#0B0F17] border-white/8 text-slate-300 hover:text-white'
                }`}
              >
                <span>{day.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-emerald-300' : 'text-slate-500'
                  }`}
                >
                  ({day.count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {rankedItems.length === 0 ? (
        <div className="rounded-xl bg-[#131A26] border border-white/8 p-8 text-center text-sm text-slate-400">
          Nu sunt meciuri oficiale programate pentru ziua și sportul selectat.
        </div>
      ) : (
        <div className="divide-y divide-white/8 rounded-xl bg-[#131A26] border border-white/8 overflow-hidden">
          {rankedItems.map(({ match, outcome }, idx) => (
            <div
              key={`${match.id}-${outcome.id}-${idx}`}
              role="button"
              tabIndex={0}
              onClick={() => setOpenedSelection({ match, outcome })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setOpenedSelection({ match, outcome });
                }
              }}
              className={`px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors cursor-pointer ${
                idx < 3 ? 'bg-emerald-500/[0.04]' : ''
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <span
                  className={`mt-0.5 min-w-[2.25rem] px-1.5 h-7 rounded-md font-mono text-xs font-semibold flex items-center justify-center shrink-0 tabular-nums border ${
                    idx < 3
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#0B0F17] border-white/10 text-slate-400'
                  }`}
                >
                  #{idx + 1}
                </span>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                    <span className="font-medium text-emerald-400">{match.sport}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{match.league}</span>
                    <span aria-hidden="true">·</span>
                    <span className={match.isLive ? 'text-amber-400 font-semibold' : ''}>
                      {match.statusText}
                    </span>
                    {match.sport !== 'Tenis' ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-emerald-300/90 font-medium">
                          <Home className="w-3 h-3 shrink-0 text-emerald-400" />
                          Acasă la {match.homeStats.name}
                          {match.venue ? ` (${match.venue})` : ''}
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

                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                    {match.isLive &&
                      match.homeStats.score !== null &&
                      match.awayStats.score !== null && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 font-mono text-[11px] font-bold text-amber-300 tabular-nums shrink-0">
                          LIVE {match.homeStats.score}-{match.awayStats.score}
                        </span>
                      )}
                    <span className="text-sm sm:text-base font-semibold text-white truncate">
                      {match.matchName}
                    </span>
                  </div>

                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-emerald-300">{outcome.label}</span>
                    <span className="text-slate-400 truncate">— {outcome.rationale}</span>
                    <span className="text-[11px] text-emerald-400/80 font-medium">
                      (apasă pentru explicație)
                    </span>
                  </div>
                </div>
              </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pl-11 sm:pl-0">
                  {match.isLive ? (
                    (() => {
                      const winPct = outcome.probabilityPct;
                      const missPct = Math.max(0, 100 - winPct);
                      const origPct = outcome.originalProbabilityPct ?? winPct;
                      return (
                        <div className="mr-1 min-w-[146px] text-right font-mono tabular-nums">
                          <div className="flex items-center justify-end gap-2 text-xs leading-tight">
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
                    <div className="font-mono text-lg font-semibold text-emerald-400 tabular-nums mr-1">
                      {outcome.probabilityPct.toFixed(1)}%
                    </div>
                  )}

                  {onToggleTicketSelection && (() => {
                    const onTicket = ticketSelections.some(
                      (s) =>
                        s.matchId === match.id && s.outcomeLabel === outcome.label
                    );
                    return (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleTicketSelection(match, outcome);
                        }}
                        className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer touch-manipulation select-none active:scale-95 ${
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

                  {(() => {
                    const isSaved = savedPredictions.some(
                      (p) =>
                        p.matchId === match.id && p.outcomeLabel === outcome.label
                    );
                    return (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleSavePrediction(match, outcome);
                        }}
                        className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer touch-manipulation select-none active:scale-95 ${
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
                    );
                  })()}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAskBot(
                        `Explică simplu și prietenos toate numerele pentru opțiunea „${outcome.label}” (${outcome.probabilityPct.toFixed(1)}%, motiv: „${outcome.rationale}”) la ${match.matchName} (${match.league}). Ce înseamnă fiecare cifră (xG, Poisson, medii, linie), ora Chișinăului, 3 argumente PRO și 2 argumente CONTRA cu exemple reale.`
                      );
                    }}
                    className="min-h-[34px] px-2.5 py-1 rounded-md bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 hover:text-emerald-300 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
                    Analiză AI
                  </button>
                </div>
            </div>
          ))}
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
