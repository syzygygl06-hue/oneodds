import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Globe,
  RefreshCw,
  Search,
  Trophy,
} from 'lucide-react';
import type {
  LeagueCatalogItem,
  LeagueStandingsPayload,
  MarketProbability,
  SavedPrediction,
  SportCategory,
  TicketSelection,
  TrackedMatch,
} from '../types';
import { MatchDetailModal } from './MatchDetailModal';

interface LeaguesPanelProps {
  matches: TrackedMatch[];
  savedPredictions: SavedPrediction[];
  ticketSelections?: TicketSelection[];
  onToggleSavePrediction: (match: TrackedMatch, outcome: MarketProbability) => void;
  onToggleTicketSelection?: (match: TrackedMatch, outcome: MarketProbability) => void;
  onAskBot: (prompt: string) => void;
}

type TierFilter = 'Toate' | 'Liga 1' | 'Liga 2' | 'Liga 3+' | 'Cupe';

export function LeaguesPanel({
  matches,
  savedPredictions,
  ticketSelections = [],
  onToggleSavePrediction,
  onToggleTicketSelection,
  onAskBot,
}: LeaguesPanelProps) {
  const [leagues, setLeagues] = useState<LeagueCatalogItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [sportFilter, setSportFilter] = useState<SportCategory | 'Toate'>('Toate');
  const [tierFilter, setTierFilter] = useState<TierFilter>('Toate');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLeague, setSelectedLeague] = useState<LeagueCatalogItem | null>(null);
  const [standings, setStandings] = useState<LeagueStandingsPayload | null>(null);
  const [standingsLoading, setStandingsLoading] = useState(false);
  const [standingsError, setStandingsError] = useState<string | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<TrackedMatch | null>(null);
  const standingsCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadCatalog() {
      setCatalogLoading(true);
      try {
        const res = await fetch('/api/leagues');
        if (!res.ok) throw new Error('Nu am putut încărca lista ligilor.');
        const data = (await res.json()) as { leagues?: LeagueCatalogItem[] };
        if (cancelled) return;
        const list = data.leagues || [];
        setLeagues(list);
        if (list.length > 0) {
          setSelectedLeague((prev) => prev || list[0]);
        }
      } catch {
        // Ignore silent fetch errors
      } finally {
        if (!cancelled) setCatalogLoading(false);
      }
    }
    void loadCatalog();
    return () => {
      cancelled = true;
    };
  }, [matches.length]);

  useEffect(() => {
    if (!selectedLeague) return;
    let cancelled = false;
    async function loadStandings(league: LeagueCatalogItem) {
      setStandingsLoading(true);
      setStandingsError(null);
      try {
        const res = await fetch(
          `/api/leagues/${encodeURIComponent(league.sport)}/${encodeURIComponent(
            league.slug
          )}/standings`
        );
        if (!res.ok) throw new Error('Nu am putut încărca clasamentul.');
        const data = (await res.json()) as LeagueStandingsPayload;
        if (!cancelled) {
          setStandings(data);
        }
      } catch (err) {
        if (!cancelled) {
          setStandingsError(
            err instanceof Error ? err.message : 'Eroare la încărcarea clasamentului.'
          );
          setStandings(null);
        }
      } finally {
        if (!cancelled) setStandingsLoading(false);
      }
    }
    void loadStandings(selectedLeague);
    return () => {
      cancelled = true;
    };
  }, [selectedLeague]);

  async function handleRefreshStandings() {
    if (!selectedLeague) return;
    setStandingsLoading(true);
    setStandingsError(null);
    try {
      const res = await fetch(
        `/api/leagues/${encodeURIComponent(selectedLeague.sport)}/${encodeURIComponent(
          selectedLeague.slug
        )}/standings`
      );
      if (!res.ok) throw new Error('Nu am putut reîmprospăta clasamentul.');
      const data = (await res.json()) as LeagueStandingsPayload;
      setStandings(data);
    } catch (err) {
      setStandingsError(
        err instanceof Error ? err.message : 'Eroare la încărcarea clasamentului.'
      );
    } finally {
      setStandingsLoading(false);
    }
  }

  const filteredLeagues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leagues.filter((l) => {
      if (sportFilter !== 'Toate' && l.sport !== sportFilter) return false;
      if (tierFilter === 'Liga 1' && l.tierOrder !== 1) return false;
      if (tierFilter === 'Liga 2' && l.tierOrder !== 2) return false;
      if (tierFilter === 'Liga 3+' && (l.tierOrder < 3 || l.tierOrder > 5)) return false;
      if (tierFilter === 'Cupe' && l.tierOrder < 6) return false;
      if (q) {
        const hay = `${l.label} ${l.countryOrRegion} ${l.tierLabel} ${l.sport}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leagues, sportFilter, tierFilter, searchQuery]);

  const groupedByRegion = useMemo(() => {
    const map = new Map<string, LeagueCatalogItem[]>();
    for (const l of filteredLeagues) {
      const key =
        l.sport === 'Fotbal' ? l.countryOrRegion : `${l.sport} · ${l.countryOrRegion}`;
      const arr = map.get(key) || [];
      arr.push(l);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  }, [filteredLeagues]);

  const leagueMatches = useMemo(() => {
    if (!selectedLeague) return [];
    return matches.filter((m) => {
      if (m.sport !== selectedLeague.sport) return false;
      if (selectedLeague.sport === 'Tenis') {
        return (
          m.leagueSlug === selectedLeague.slug ||
          m.officialSource.toLowerCase().includes(selectedLeague.slug)
        );
      }
      return (
        m.leagueSlug === selectedLeague.slug ||
        m.league.toLowerCase() === selectedLeague.label.toLowerCase()
      );
    });
  }, [matches, selectedLeague]);

  const zoneLegend = useMemo(() => {
    if (!standings) return [];
    const seen = new Map<string, string>();
    for (const g of standings.groups) {
      for (const r of g.rows) {
        if (r.zoneNote && !seen.has(r.zoneNote)) {
          seen.set(r.zoneNote, r.zoneColor || '#10B981');
        }
      }
    }
    return Array.from(seen.entries());
  }, [standings]);

  function handleSelectLeague(league: LeagueCatalogItem) {
    setSelectedLeague(league);
    if (window.innerWidth < 1024 && standingsCardRef.current) {
      setTimeout(() => {
        standingsCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }

  return (
    <section className="space-y-4">
      {/* Top Filters Header */}
      <div className="rounded-xl bg-[#131A26] border border-white/8 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Globe className="w-5 h-5 text-emerald-400" />
              Ligi, Subligi & Clasamente Oficiale
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Toate competițiile monitorizate — inclusiv Liga 2, Liga 3, Liga 4, Liga 5, baschet și clasamente ATP/WTA.
            </p>
          </div>
          <div className="text-xs font-mono text-slate-300 tabular-nums">
            {filteredLeagues.length} competiții afișate
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          {/* Sport filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(['Toate', 'Fotbal', 'Baschet', 'Tenis'] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSportFilter(sp)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  sportFilter === sp
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-[#0B0F17] border border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                {sp}
              </button>
            ))}

            <span className="hidden sm:inline-block w-px h-5 bg-white/10 mx-1" />

            {(['Toate', 'Liga 1', 'Liga 2', 'Liga 3+', 'Cupe'] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTierFilter(tf)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  tierFilter === tf
                    ? 'bg-sky-500/20 border border-sky-400 text-sky-200'
                    : 'bg-[#0B0F17] border border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Caută ligă, țară, divizie..."
              className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-lg bg-[#0B0F17] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
            />
          </div>
        </div>
      </div>

      {/* Main Split View: Leagues Directory + Standings Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Leagues & Subleagues List */}
        <div className="lg:col-span-4 rounded-xl bg-[#131A26] border border-white/8 overflow-hidden">
          <div className="px-4 py-3 border-b border-white/8 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">
              Competiții & Divizii
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              {groupedByRegion.length} regiuni
            </span>
          </div>

          {catalogLoading ? (
            <div className="p-4 space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-11 rounded-lg bg-white/5 animate-pulse" />
              ))}
            </div>
          ) : groupedByRegion.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              Nu am găsit nicio ligă pentru filtrele alese.
            </div>
          ) : (
            <div className="max-h-[540px] lg:max-h-[calc(100vh-240px)] overflow-y-auto divide-y divide-white/5">
              {groupedByRegion.map(([region, items]) => (
                <div key={region} className="p-2.5 space-y-1">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {region}
                  </div>
                  {items.map((l) => {
                    const active =
                      selectedLeague?.slug === l.slug && selectedLeague?.sport === l.sport;
                    return (
                      <button
                        key={`${l.sport}-${l.slug}`}
                        type="button"
                        onClick={() => handleSelectLeague(l)}
                        className={`w-full text-left px-3 py-2 rounded-lg flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-500/15 border border-emerald-500/40 text-white'
                            : 'hover:bg-white/[0.04] border border-transparent text-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{l.label}</div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                                l.tierOrder === 1
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : l.tierOrder === 2
                                  ? 'bg-sky-500/15 text-sky-300'
                                  : l.tierOrder <= 5
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : 'bg-white/10 text-slate-300'
                              }`}
                            >
                              {l.tierLabel}
                            </span>
                            {typeof l.liveOrUpcomingCount === 'number' &&
                              l.liveOrUpcomingCount > 0 && (
                                <span className="font-mono text-[10px] text-slate-400">
                                  {l.liveOrUpcomingCount} meciuri
                                </span>
                              )}
                          </div>
                        </div>
                        <ChevronRight
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-emerald-400' : 'text-slate-500'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Standings & League Fixtures */}
        <div ref={standingsCardRef} className="lg:col-span-8 space-y-4">
          {selectedLeague ? (
            <>
              <div className="rounded-xl bg-[#131A26] border border-white/8 overflow-hidden">
                <div className="px-4 py-3.5 border-b border-white/8 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-base font-bold text-white">
                        {selectedLeague.label}
                      </h2>
                      <span className="px-2 py-0.5 rounded bg-white/10 text-[11px] font-mono text-slate-200">
                        {selectedLeague.countryOrRegion} · {selectedLeague.tierLabel}
                      </span>
                    </div>
                    {standings?.seasonName && (
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {standings.seasonName}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleRefreshStandings}
                    disabled={standingsLoading}
                    className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[#0B0F17] border border-white/10 hover:border-white/25 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${standingsLoading ? 'animate-spin' : ''}`}
                    />
                    Actualizează clasamentul
                  </button>
                </div>

                {standingsLoading && !standings ? (
                  <div className="p-5 space-y-2">
                    {Array.from({ length: 10 }).map((_, i) => (
                      <div key={i} className="h-9 rounded bg-white/5 animate-pulse" />
                    ))}
                  </div>
                ) : standingsError ? (
                  <div className="p-6 text-xs text-rose-300">{standingsError}</div>
                ) : standings && standings.groups.length > 0 ? (
                  <div className="divide-y divide-white/8">
                    {standings.groups.map((grp, gIdx) => (
                      <div key={gIdx} className="p-4 space-y-2.5">
                        {standings.groups.length > 1 && (
                          <h3 className="text-xs font-semibold text-emerald-300">
                            {grp.groupName}
                          </h3>
                        )}

                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-white/10 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                <th className="py-2 pr-2 w-8 text-center">#</th>
                                <th className="py-2 pr-3">
                                  {selectedLeague.sport === 'Tenis'
                                    ? 'Jucător / Jucătoare'
                                    : 'Echipă'}
                                </th>
                                {selectedLeague.sport === 'Fotbal' && (
                                  <>
                                    <th className="py-2 px-2 text-center font-mono">MJ</th>
                                    <th className="py-2 px-2 text-center font-mono">V</th>
                                    <th className="py-2 px-2 text-center font-mono">E</th>
                                    <th className="py-2 px-2 text-center font-mono">Î</th>
                                    <th className="py-2 px-2 text-center font-mono hidden sm:table-cell">
                                      Goluri
                                    </th>
                                    <th className="py-2 px-2 text-center font-mono">GD</th>
                                    <th className="py-2 pl-2 text-right font-mono text-white">
                                      Pct
                                    </th>
                                  </>
                                )}
                                {selectedLeague.sport === 'Baschet' && (
                                  <>
                                    <th className="py-2 px-2 text-center font-mono">MJ</th>
                                    <th className="py-2 px-2 text-center font-mono">V</th>
                                    <th className="py-2 px-2 text-center font-mono">Î</th>
                                    <th className="py-2 px-2 text-center font-mono">PCT%</th>
                                    <th className="py-2 px-2 text-center font-mono hidden sm:table-cell">
                                      DIFF
                                    </th>
                                    <th className="py-2 pl-2 text-right font-mono hidden md:table-cell">
                                      Serie
                                    </th>
                                  </>
                                )}
                                {selectedLeague.sport === 'Tenis' && (
                                  <th className="py-2 pl-2 text-right font-mono text-white">
                                    Puncte
                                  </th>
                                )}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.05] text-xs">
                              {grp.rows.map((row, rIdx) => (
                                <tr
                                  key={`${row.teamName}-${rIdx}`}
                                  className="hover:bg-white/[0.03] transition-colors"
                                >
                                  <td className="py-2 pr-2 text-center font-mono tabular-nums relative">
                                    {row.zoneColor && (
                                      <span
                                        className="absolute left-0 top-1 bottom-1 w-1 rounded-r"
                                        style={{ backgroundColor: row.zoneColor }}
                                        title={row.zoneNote}
                                      />
                                    )}
                                    <span className="text-slate-300 font-semibold">
                                      {row.rank}
                                    </span>
                                  </td>
                                  <td className="py-2 pr-3">
                                    <div className="flex items-center gap-2 min-w-0">
                                      {row.logoUrl && (
                                        <img
                                          src={row.logoUrl}
                                          alt=""
                                          className="w-4 h-4 object-contain shrink-0"
                                          loading="lazy"
                                        />
                                      )}
                                      <span className="font-medium text-white truncate">
                                        {row.teamName}
                                      </span>
                                    </div>
                                  </td>

                                  {selectedLeague.sport === 'Fotbal' && (
                                    <>
                                      <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-300">
                                        {row.gamesPlayed}
                                      </td>
                                      <td className="py-2 px-2 text-center font-mono tabular-nums text-emerald-300">
                                        {row.wins}
                                      </td>
                                      <td className="py-2 px-2 text-center font-mono tabular-nums text-amber-300">
                                        {row.draws}
                                      </td>
                                      <td className="py-2 px-2 text-center font-mono tabular-nums text-rose-300">
                                        {row.losses}
                                      </td>
                                      <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-400 hidden sm:table-cell">
                                        {row.goalsFor}:{row.goalsAgainst}
                                      </td>
                                      <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-200">
                                        {row.goalDiff}
                                      </td>
                                      <td className="py-2 pl-2 text-right font-mono font-bold tabular-nums text-white">
                                        {row.points}
                                      </td>
                                    </>
                                  )}

                                  {selectedLeague.sport === 'Baschet' && (
                                    <>
                                      <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-300">
                                        {row.gamesPlayed}
                                      </td>
                                      <td className="py-2 px-2 text-center font-mono tabular-nums text-emerald-300">
                                        {row.wins}
                                      </td>
                                      <td className="py-2 px-2 text-center font-mono tabular-nums text-rose-300">
                                        {row.losses}
                                      </td>
                                      <td className="py-2 px-2 text-center font-mono font-bold tabular-nums text-white">
                                        {row.points}
                                      </td>
                                      <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-300 hidden sm:table-cell">
                                        {row.goalDiff}
                                      </td>
                                      <td className="py-2 pl-2 text-right font-mono tabular-nums text-[11px] text-slate-400 hidden md:table-cell">
                                        {row.streakOrLast10 || '—'}
                                      </td>
                                    </>
                                  )}

                                  {selectedLeague.sport === 'Tenis' && (
                                    <td className="py-2 pl-2 text-right font-mono font-bold tabular-nums text-emerald-300">
                                      {row.points}
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}

                    {zoneLegend.length > 0 && (
                      <div className="px-4 py-3 bg-[#0B0F17]/60 flex flex-wrap gap-3">
                        {zoneLegend.map(([desc, color]) => (
                          <div key={desc} className="flex items-center gap-1.5 text-[11px] text-slate-300">
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: color }}
                            />
                            <span>{desc}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-6 text-xs text-slate-300 leading-relaxed">
                    {standings?.note ||
                      'Clasamentul nu este disponibil momentan pentru această competiție.'}
                  </div>
                )}
              </div>

              {/* Upcoming / Live Matches in this League */}
              <div className="rounded-xl bg-[#131A26] border border-white/8 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-emerald-400" />
                    Meciuri programate & Live în {selectedLeague.label}
                  </h3>
                  <span className="font-mono text-[11px] text-slate-400">
                    {leagueMatches.length} găsite
                  </span>
                </div>

                {leagueMatches.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Nu sunt meciuri programate în următoarele 14 zile pentru această ligă.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {leagueMatches.map((m) => {
                      const topPick = m.outcomes[0];
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSelectedMatch(m)}
                          className="text-left rounded-lg bg-[#0B0F17] border border-white/8 hover:border-emerald-500/40 p-3 transition-colors cursor-pointer space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span
                              className={
                                m.isLive
                                  ? 'text-rose-400 font-semibold'
                                  : 'text-slate-400'
                              }
                            >
                              {m.statusText}
                            </span>
                            {topPick && (
                              <span className="font-mono font-bold text-emerald-400 tabular-nums">
                                {topPick.probabilityPct.toFixed(1)}%
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-semibold text-white truncate">
                            {m.matchName}
                          </div>
                          {topPick && (
                            <div className="text-[11px] text-slate-300 truncate">
                              Top: {topPick.label}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-xl bg-[#131A26] border border-white/8 p-6 text-xs text-slate-400">
              Selectează o ligă din listă pentru a vedea clasamentul și meciurile.
            </div>
          )}
        </div>
      </div>

      {selectedMatch && (
        <MatchDetailModal
          match={selectedMatch}
          savedPredictions={savedPredictions}
          ticketSelections={ticketSelections}
          onToggleSavePrediction={onToggleSavePrediction}
          onToggleTicketSelection={onToggleTicketSelection}
          onClose={() => setSelectedMatch(null)}
          onAskBot={onAskBot}
        />
      )}
    </section>
  );
}
