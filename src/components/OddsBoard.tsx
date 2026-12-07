import { useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  ChevronRight,
  Home,
  MessageSquare,
  Receipt,
  Search,
} from 'lucide-react';
import type {
  FeedConfig,
  MarketProbability,
  SavedPrediction,
  SportCategory,
  TicketSelection,
  TrackedMatch,
} from '../types';
import { MatchDetailModal } from './MatchDetailModal';

interface OddsBoardProps {
  matches: TrackedMatch[];
  feedConfig: FeedConfig;
  savedPredictions: SavedPrediction[];
  ticketSelections?: TicketSelection[];
  onToggleSavePrediction: (match: TrackedMatch, outcome: MarketProbability) => void;
  onToggleTicketSelection?: (match: TrackedMatch, outcome: MarketProbability) => void;
  onAskBot: (prompt: string) => void;
}

const SPORTS: Array<SportCategory | 'Toate'> = [
  'Toate',
  'Fotbal',
  'Baschet',
  'Tenis',
];

export function OddsBoard({
  matches,
  feedConfig,
  savedPredictions,
  ticketSelections = [],
  onToggleSavePrediction,
  onToggleTicketSelection,
  onAskBot,
}: OddsBoardProps) {
  const [selectedSport, setSelectedSport] = useState<SportCategory | 'Toate'>('Toate');
  const [selectedLeague, setSelectedLeague] = useState<string>('Toate');
  const [timeframeFilter, setTimeframeFilter] = useState<'all' | '7d' | 'soon' | 'live'>('all');
  const [onlyHighProb, setOnlyHighProb] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [openedMatch, setOpenedMatch] = useState<TrackedMatch | null>(null);

  const availableLeagues = Array.from(
    new Set(
      matches
        .filter((m) => selectedSport === 'Toate' || m.sport === selectedSport)
        .map((m) => m.league)
    )
  );

  const filteredMatches = matches.filter((m) => {
    const kickoffMs = new Date(m.kickoffIso).getTime();
    if (!m.isLive && !Number.isNaN(kickoffMs) && kickoffMs - Date.now() > 14 * 86400000) {
      return false;
    }
    if (selectedSport !== 'Toate' && m.sport !== selectedSport) return false;
    if (selectedLeague !== 'Toate' && m.league !== selectedLeague) return false;
    if (timeframeFilter === 'live' && !m.isLive) return false;
    if (timeframeFilter === '7d') {
      if (!m.isLive && !Number.isNaN(kickoffMs) && kickoffMs - Date.now() > 7 * 86400000) {
        return false;
      }
    }
    if (timeframeFilter === 'soon') {
      if (!m.isLive && !Number.isNaN(kickoffMs) && kickoffMs - Date.now() > 48 * 3600 * 1000) {
        return false;
      }
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      if (
        !m.matchName.toLowerCase().includes(q) &&
        !m.league.toLowerCase().includes(q) &&
        !m.outcomes.some((o) => o.label.toLowerCase().includes(q))
      ) {
        return false;
      }
    }
    if (onlyHighProb) {
      return m.outcomes.some((o) => o.probabilityPct >= 70);
    }
    return true;
  });

  const highProbPicks = matches.reduce(
    (acc, m) => acc + m.outcomes.filter((o) => o.probabilityPct >= 70).length,
    0
  );

  const topProb = matches.reduce((max, m) => {
    const localMax = m.outcomes.reduce(
      (lm, o) => (o.probabilityPct < 99 ? Math.max(lm, o.probabilityPct) : lm),
      0
    );
    return Math.max(max, localMax);
  }, 0);

  const liveCount = feedConfig.liveCount ?? matches.filter((m) => m.isLive).length;

  const lastSyncLabel = feedConfig.lastSyncAt
    ? new Date(feedConfig.lastSyncAt).toLocaleTimeString('ro-RO', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'În curs';

  return (
    <section className="flex flex-col gap-5">
      {/* Header & Metrics Strip */}
      <div className="flex flex-col gap-4 border-b border-white/8 pb-5">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white [text-wrap:balance]">
            Meciuri Oficiale & Probabilități de Câștig
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Sincronizare automată ({lastSyncLabel}) · Monitorizare live la 25s ({liveCount} live acum)
          </p>
        </div>

        {/* Clean 3-column summary row */}
        <div className="grid grid-cols-3 divide-x divide-white/8 pt-2">
          <div className="pr-4">
            <div className="text-xs text-slate-400">Toate meciurile (max 2 săpt.)</div>
            <div className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
              {filteredMatches.length}
              {filteredMatches.length !== matches.length && (
                <span className="ml-1.5 text-xs font-sans font-normal text-slate-400">
                  / {matches.length}
                </span>
              )}
            </div>
          </div>
          <div className="px-4">
            <div className="text-xs text-slate-400">Selecții cu șansă ≥ 70%</div>
            <div className="mt-1 font-mono text-xl font-semibold text-emerald-400 tabular-nums">
              {highProbPicks}
            </div>
          </div>
          <div className="pl-4">
            <div className="text-xs text-slate-400">Cea mai mare șansă / Live</div>
            <div className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
              {topProb.toFixed(0)}%
              <span className="ml-2 text-xs font-sans font-normal text-slate-400">
                · {liveCount} live
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Search, Sport, League & Timeframe Controls */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#131A26] border border-white/8 overflow-x-auto overscroll-x-contain no-scrollbar">
            {SPORTS.map((sport) => (
              <button
                key={sport}
                type="button"
                onClick={() => {
                  setSelectedSport(sport);
                  setSelectedLeague('Toate');
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedSport === sport
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {sport}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#131A26] border border-white/8 overflow-x-auto overscroll-x-contain no-scrollbar">
            {(
              [
                { id: 'all', label: 'Toate (max 14 zile)' },
                { id: '7d', label: '7 zile' },
                { id: 'soon', label: '48 ore' },
                { id: 'live', label: 'Live' },
              ] as const
            ).map((tf) => (
              <button
                key={tf.id}
                type="button"
                onClick={() => setTimeframeFilter(tf.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  timeframeFilter === tf.id
                    ? 'bg-white/10 text-white font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tf.id === 'live'
                  ? `Live (${matches.filter((m) => m.isLive).length})`
                  : tf.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filtrează după competiție"
            value={selectedLeague}
            onChange={(e) => setSelectedLeague(e.target.value)}
            className="min-h-[40px] px-3 rounded-lg bg-[#131A26] border border-white/8 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
          >
            <option value="Toate">Toate competițiile ({availableLeagues.length})</option>
            {availableLeagues.map((lg) => (
              <option key={lg} value={lg}>
                {lg}
              </option>
            ))}
          </select>

          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Caută echipă sau ligă..."
              className="w-full min-h-[40px] pl-9 pr-3 rounded-lg bg-[#131A26] border border-white/8 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <button
            type="button"
            onClick={() => setOnlyHighProb((v) => !v)}
            className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              onlyHighProb
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                : 'bg-[#131A26] border-white/8 text-slate-300 hover:text-white'
            }`}
          >
            Doar șansă +70%
          </button>
        </div>
      </div>

      {/* Real Official Matches List */}
      {filteredMatches.length === 0 ? (
        <div className="rounded-xl bg-[#131A26] border border-white/8 p-8 text-center">
          <p className="text-sm text-slate-300">
            Niciun meci oficial nu corespunde filtrelor selectate.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedSport('Toate');
              setSelectedLeague('Toate');
              setTimeframeFilter('all');
              setOnlyHighProb(false);
              setSearchQuery('');
            }}
            className="mt-3 min-h-[40px] px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-white cursor-pointer"
          >
            Resetează filtrele
          </button>
        </div>
      ) : (
        <div className="divide-y divide-white/8 rounded-xl bg-[#131A26] border border-white/8 overflow-hidden">
          {filteredMatches.map((match) => {
            const bestPick =
              match.outcomes.find((o) => o.isBestPick) || match.outcomes[0];

            return (
              <div
                key={match.id}
                className="p-4 sm:p-5 hover:bg-white/[0.015] transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="font-medium text-slate-300">{match.sport}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{match.league}</span>
                    <span aria-hidden="true">·</span>
                    <span className={match.isLive ? 'text-amber-400 font-medium' : ''}>
                      {match.statusText}
                    </span>
                    {match.sport !== 'Tenis' ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-emerald-300/90 font-medium truncate max-w-[260px]">
                          <Home className="w-3 h-3 shrink-0 text-emerald-400" />
                          Acasă la {match.homeStats.name}
                          {match.venue ? ` (${match.venue})` : ''}
                        </span>
                      </>
                    ) : (
                      match.venue && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[180px]">{match.venue}</span>
                        </>
                      )
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{match.officialSource}</span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => setOpenedMatch(match)}
                      className="text-xs font-medium text-slate-200 hover:text-emerald-300 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Toate piețele
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAskBot(
                          `Analizează oficial meciul ${match.matchName} (${match.league}): ora Chișinăului, stadionul, ultimele 10 meciuri reale ale fiecărei echipe cu bilanț, cartonașe, faulturi, șuturi pe poartă, marcatori și pasatori decisivi, Wins & Early Payout, plus argumente concrete PRO și CONTRA.`
                        )
                      }
                      className="text-xs font-medium text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Analiză AI
                    </button>
                  </div>
                </div>

                <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setOpenedMatch(match)}
                    className="text-left group cursor-pointer flex flex-wrap items-center gap-2"
                  >
                    {match.isLive && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 font-mono text-[10px] font-bold text-amber-300 uppercase tracking-wider">
                        LIVE
                        {match.homeStats.score !== null && match.awayStats.score !== null
                          ? ` ${match.homeStats.score}-${match.awayStats.score}`
                          : ''}
                      </span>
                    )}
                    <h3 className="font-display text-base sm:text-lg font-semibold text-white group-hover:text-emerald-300 transition-colors">
                      {match.matchName}
                    </h3>
                  </button>
                  {bestPick && (
                    <div className="text-xs text-emerald-400 font-medium tabular-nums">
                      Cea mai probabilă: {bestPick.label} ({bestPick.probabilityPct.toFixed(0)}%)
                    </div>
                  )}
                </div>

                {/* Official Team Form & Standings Summary */}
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

                {/* Statistical Market Probability Preview (sorted descending, click to save in profile) */}
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[...match.outcomes]
                    .sort((a, b) => b.probabilityPct - a.probabilityPct)
                    .slice(0, 4)
                    .map((outcome) => {
                      const isBest = outcome.isBestPick;
                      const isSaved = savedPredictions.some(
                        (p) => p.matchId === match.id && p.outcomeLabel === outcome.label
                      );
                      const onTicket = ticketSelections.some(
                        (s) => s.matchId === match.id && s.outcomeLabel === outcome.label
                      );
                      const winPct = outcome.probabilityPct;
                      const missPct = Math.max(0, 100 - winPct);
                      const origPct = outcome.originalProbabilityPct ?? winPct;
                      return (
                        <div
                          key={outcome.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => onToggleSavePrediction(match, outcome)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onToggleSavePrediction(match, outcome);
                            }
                          }}
                          title={
                            isSaved
                              ? 'Salvat în Profilul meu (apasă pentru a scoate)'
                              : 'Apasă pentru a salva predicția în Profilul meu'
                          }
                          className={`w-full text-left flex flex-col gap-2 px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                            isSaved
                              ? 'bg-emerald-500/20 border-emerald-400'
                              : isBest
                              ? 'bg-emerald-500/[0.11] border-emerald-500/50 hover:border-emerald-400'
                              : 'bg-[#0B0F17]/70 border-white/8 hover:border-white/25'
                          }`}
                        >
                          <div className="w-full flex items-center justify-between gap-2.5">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white truncate">
                                {outcome.label}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                                {outcome.confidenceTier} · {outcome.rationale}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {onToggleTicketSelection && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleTicketSelection(match, outcome);
                                  }}
                                  title={
                                    onTicket
                                      ? 'Scoate din bilet'
                                      : 'Adaugă pe bilet'
                                  }
                                  className={`px-2 py-1 rounded text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                    onTicket
                                      ? 'bg-amber-400 text-slate-950'
                                      : 'bg-white/8 hover:bg-amber-400/20 text-slate-200 hover:text-amber-300'
                                  }`}
                                >
                                  <Receipt className="w-3 h-3" />
                                  {onTicket ? 'Pe bilet' : '+ Bilet'}
                                </button>
                              )}

                              <span
                                className={`text-[10px] font-semibold inline-flex items-center gap-1 ${
                                  isSaved ? 'text-emerald-300' : 'text-slate-400'
                                }`}
                              >
                                {isSaved ? (
                                  <>
                                    <BookmarkCheck className="w-3.5 h-3.5" />
                                    În profil
                                  </>
                                ) : (
                                  <BookmarkPlus className="w-3.5 h-3.5" />
                                )}
                              </span>

                              {match.isLive ? (
                                <div className="text-right font-mono tabular-nums shrink-0 leading-tight">
                                  <div className="text-xs font-bold text-emerald-400">
                                    Iese {winPct.toFixed(1)}%
                                  </div>
                                  <div className="text-[11px] font-semibold text-rose-400">
                                    Nu iese {missPct.toFixed(1)}%
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    Original {origPct.toFixed(1)}%
                                  </div>
                                </div>
                              ) : (
                                <div
                                  className={`font-mono text-base font-semibold tabular-nums shrink-0 ${
                                    isBest
                                      ? 'text-emerald-300'
                                      : outcome.probabilityPct >= 70
                                      ? 'text-emerald-400'
                                      : 'text-slate-200'
                                  }`}
                                >
                                  {outcome.probabilityPct.toFixed(0)}%
                                </div>
                              )}
                            </div>
                          </div>

                          {match.isLive && (
                            <div className="w-full h-1.5 rounded-full bg-rose-500/75 overflow-hidden flex">
                              <div
                                className="h-full bg-emerald-400 transition-all duration-300"
                                style={{ width: `${Math.min(100, Math.max(0, winPct))}%` }}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>

                <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
                  <span>
                    Apasă pe opțiune pentru Profil sau pe „+ Bilet” pentru bilet combinat
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpenedMatch(match)}
                    className="text-emerald-400 hover:text-emerald-300 font-medium whitespace-nowrap ml-2 cursor-pointer"
                  >
                    Toate piețele →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <MatchDetailModal
        match={openedMatch}
        savedPredictions={savedPredictions}
        ticketSelections={ticketSelections}
        onToggleSavePrediction={onToggleSavePrediction}
        onToggleTicketSelection={onToggleTicketSelection}
        onClose={() => setOpenedMatch(null)}
        onAskBot={onAskBot}
      />
    </section>
  );
}
