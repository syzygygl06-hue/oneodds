import { calibrationEngine } from './calibrationEngine.ts';
import type {
  HeadToHeadMatchItem,
  LeagueCatalogItem,
  LeagueStandingsPayload,
  MarketProbability,
  MatchBoxscoreAverages,
  MatchFullMarketsPayload,
  MatchPlayerAnalysis,
  PlayerSquadMember,
  SportCategory,
  StandingGroup,
  StandingTableRow,
  TeamOfficialStats,
  TeamPlayersContext,
  TeamRecentSummary,
  TrackedMatch,
} from './types.ts';

interface StandingsTeamData {
  rank: number | null;
  gamesPlayed: number;
  goalsFor: number;
  goalsAgainst: number;
}

export interface RecentMatchSummary {
  dateDdMm: string;
  line: string;
  result: 'V' | 'E' | 'Î';
  competitionTag: string;
  goalsFor: number;
  goalsAgainst: number;
  opponentId: string;
  opponentName: string;
  scoreStr: string;
}

export interface TeamDeepForm {
  teamName: string;
  matchesCount: number;
  last10: RecentMatchSummary[];
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  over15Count: number;
  over25Count: number;
  ggCount: number;
  cleanSheets: number;
  concededCount: number;
  lastDefeat: string | null;
}

interface SoccerLeagueMeta {
  slug: string;
  label: string;
  countryOrRegion: string;
  tierLabel: string;
  tierOrder: number;
  hasStandings: boolean;
}

const SOCCER_LEAGUES: SoccerLeagueMeta[] = [
  // Anglia (Liga 1 -> Liga 5)
  { slug: 'eng.1', label: 'Premier League', countryOrRegion: 'Anglia', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'eng.2', label: 'EFL Championship', countryOrRegion: 'Anglia', tierLabel: 'Liga 2', tierOrder: 2, hasStandings: true },
  { slug: 'eng.3', label: 'EFL League One', countryOrRegion: 'Anglia', tierLabel: 'Liga 3', tierOrder: 3, hasStandings: true },
  { slug: 'eng.4', label: 'EFL League Two', countryOrRegion: 'Anglia', tierLabel: 'Liga 4', tierOrder: 4, hasStandings: true },
  { slug: 'eng.5', label: 'National League', countryOrRegion: 'Anglia', tierLabel: 'Liga 5', tierOrder: 5, hasStandings: true },

  // Spania (Liga 1 -> Liga 2)
  { slug: 'esp.1', label: 'La Liga', countryOrRegion: 'Spania', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'esp.2', label: 'LaLiga 2', countryOrRegion: 'Spania', tierLabel: 'Liga 2', tierOrder: 2, hasStandings: true },

  // Italia (Liga 1 -> Liga 2)
  { slug: 'ita.1', label: 'Serie A', countryOrRegion: 'Italia', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'ita.2', label: 'Serie B', countryOrRegion: 'Italia', tierLabel: 'Liga 2', tierOrder: 2, hasStandings: true },

  // Germania (Liga 1 -> Liga 2)
  { slug: 'ger.1', label: 'Bundesliga', countryOrRegion: 'Germania', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'ger.2', label: '2. Bundesliga', countryOrRegion: 'Germania', tierLabel: 'Liga 2', tierOrder: 2, hasStandings: true },

  // Franța (Liga 1 -> Liga 2)
  { slug: 'fra.1', label: 'Ligue 1', countryOrRegion: 'Franța', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'fra.2', label: 'Ligue 2', countryOrRegion: 'Franța', tierLabel: 'Liga 2', tierOrder: 2, hasStandings: true },

  // Olanda (Liga 1 -> Liga 2)
  { slug: 'ned.1', label: 'Eredivisie', countryOrRegion: 'Olanda', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'ned.2', label: 'Keuken Kampioen Divisie', countryOrRegion: 'Olanda', tierLabel: 'Liga 2', tierOrder: 2, hasStandings: true },

  // Scoția (Liga 1 -> Liga 4)
  { slug: 'sco.1', label: 'Scottish Premiership', countryOrRegion: 'Scoția', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'sco.2', label: 'Scottish Championship', countryOrRegion: 'Scoția', tierLabel: 'Liga 2', tierOrder: 2, hasStandings: true },
  { slug: 'sco.3', label: 'Scottish League One', countryOrRegion: 'Scoția', tierLabel: 'Liga 3', tierOrder: 3, hasStandings: true },
  { slug: 'sco.4', label: 'Scottish League Two', countryOrRegion: 'Scoția', tierLabel: 'Liga 4', tierOrder: 4, hasStandings: true },

  // România & Europa
  { slug: 'rou.1', label: 'SuperLiga', countryOrRegion: 'România', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: false },
  { slug: 'por.1', label: 'Liga Portugal', countryOrRegion: 'Portugalia', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'tur.1', label: 'Süper Lig', countryOrRegion: 'Turcia', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'bel.1', label: 'Jupiler Pro League', countryOrRegion: 'Belgia', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'aut.1', label: 'Bundesliga Austria', countryOrRegion: 'Austria', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'gre.1', label: 'Super League Grecia', countryOrRegion: 'Grecia', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'sui.1', label: 'Super League Elveția', countryOrRegion: 'Elveția', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: false },
  { slug: 'den.1', label: 'Superliga Danemarca', countryOrRegion: 'Danemarca', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'nor.1', label: 'Eliteserien Norvegia', countryOrRegion: 'Norvegia', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'swe.1', label: 'Allsvenskan Suedia', countryOrRegion: 'Suedia', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },

  // America & Restul Lumii (Liga 1 -> Liga 2)
  { slug: 'bra.1', label: 'Brasileirão', countryOrRegion: 'Brazilia', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'bra.2', label: 'Brasileirão Série B', countryOrRegion: 'Brazilia', tierLabel: 'Liga 2', tierOrder: 2, hasStandings: true },
  { slug: 'arg.1', label: 'Liga Profesional Argentina', countryOrRegion: 'Argentina', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'arg.2', label: 'Primera Nacional Argentina', countryOrRegion: 'Argentina', tierLabel: 'Liga 2', tierOrder: 2, hasStandings: true },
  { slug: 'usa.1', label: 'MLS', countryOrRegion: 'SUA', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'usa.usl.1', label: 'USL Championship', countryOrRegion: 'SUA', tierLabel: 'Liga 2', tierOrder: 2, hasStandings: true },
  { slug: 'mex.1', label: 'Liga MX', countryOrRegion: 'Mexic', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'ksa.1', label: 'Saudi Pro League', countryOrRegion: 'Arabia Saudită', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'jpn.1', label: 'J1 League', countryOrRegion: 'Japonia', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },
  { slug: 'aus.1', label: 'A-League', countryOrRegion: 'Australia', tierLabel: 'Liga 1', tierOrder: 1, hasStandings: true },

  // Competiții Europene
  { slug: 'uefa.champions', label: 'UEFA Champions League', countryOrRegion: 'Europa', tierLabel: 'Cupe Europene', tierOrder: 6, hasStandings: true },
  { slug: 'uefa.europa', label: 'UEFA Europa League', countryOrRegion: 'Europa', tierLabel: 'Cupe Europene', tierOrder: 6, hasStandings: true },
  { slug: 'uefa.europa.conf', label: 'UEFA Conference League', countryOrRegion: 'Europa', tierLabel: 'Cupe Europene', tierOrder: 6, hasStandings: true },

  // Cupe Naționale
  { slug: 'eng.fa', label: 'FA Cup', countryOrRegion: 'Anglia', tierLabel: 'Cupe', tierOrder: 7, hasStandings: false },
  { slug: 'eng.league_cup', label: 'EFL Carabao Cup', countryOrRegion: 'Anglia', tierLabel: 'Cupe', tierOrder: 7, hasStandings: false },
  { slug: 'esp.copa_del_rey', label: 'Copa del Rey', countryOrRegion: 'Spania', tierLabel: 'Cupe', tierOrder: 7, hasStandings: false },
  { slug: 'ita.coppa_italia', label: 'Coppa Italia', countryOrRegion: 'Italia', tierLabel: 'Cupe', tierOrder: 7, hasStandings: false },
  { slug: 'ger.dfb_pokal', label: 'DFB-Pokal', countryOrRegion: 'Germania', tierLabel: 'Cupe', tierOrder: 7, hasStandings: false },
  { slug: 'fra.coupe_de_france', label: 'Coupe de France', countryOrRegion: 'Franța', tierLabel: 'Cupe', tierOrder: 7, hasStandings: false },
];

const EXTRA_CATALOG_LEAGUES: LeagueCatalogItem[] = [
  {
    slug: 'nba',
    label: 'NBA',
    sport: 'Baschet',
    countryOrRegion: 'SUA / Internațional',
    tierLabel: 'Liga 1',
    tierOrder: 1,
    hasStandings: true,
  },
  {
    slug: 'wnba',
    label: 'WNBA',
    sport: 'Baschet',
    countryOrRegion: 'SUA / Internațional',
    tierLabel: 'Liga 1 Feminin',
    tierOrder: 2,
    hasStandings: true,
  },
  {
    slug: 'fiba',
    label: 'FIBA International',
    sport: 'Baschet',
    countryOrRegion: 'Internațional',
    tierLabel: 'Cupe / Naționale',
    tierOrder: 6,
    hasStandings: false,
  },
  {
    slug: 'mens-college-basketball',
    label: 'NCAA Baschet Masculin',
    sport: 'Baschet',
    countryOrRegion: 'SUA (Universitar)',
    tierLabel: 'Conferințe NCAA',
    tierOrder: 3,
    hasStandings: true,
  },
  {
    slug: 'atp',
    label: 'ATP Tour (Clasament Mondial)',
    sport: 'Tenis',
    countryOrRegion: 'Internațional',
    tierLabel: 'Circuit ATP',
    tierOrder: 1,
    hasStandings: true,
  },
  {
    slug: 'wta',
    label: 'WTA Tour (Clasament Mondial)',
    sport: 'Tenis',
    countryOrRegion: 'Internațional',
    tierLabel: 'Circuit WTA',
    tierOrder: 1,
    hasStandings: true,
  },
];

const leagueStandingsPayloadCache = new Map<
  string,
  { fetchedAt: number; payload: LeagueStandingsPayload }
>();

const standingsCache = new Map<
  string,
  { fetchedAt: number; teams: Map<string, StandingsTeamData>; leagueAvgGoalsPerTeam: number }
>();

const deepFormCache = new Map<string, { fetchedAt: number; data: TeamDeepForm }>();
const h2hCache = new Map<string, { fetchedAt: number; data: HeadToHeadMatchItem[] }>();
interface RosterPlayerEntry {
  id: string;
  name: string;
  position: string;
  isActive: boolean;
  appearances: number;
  subIns: number;
  starts: number;
  goals: number;
  assists: number;
  redCards: number;
  injuryStatus?: 'Accidentat' | 'Incert';
  injuryDetail?: string;
}

const teamRosterCache = new Map<
  string,
  { fetchedAt: number; players: RosterPlayerEntry[] }
>();

const nbaLeagueInjuriesCache = new Map<
  string,
  {
    fetchedAt: number;
    available: boolean;
    byTeamId: Map<string, PlayerSquadMember[]>;
    byTeamName: Map<string, PlayerSquadMember[]>;
  }
>();

interface PrevMatchParticipation {
  formation?: string;
  starters: string[];
  played: string[];
  bench: string[];
  dnp: Array<{ name: string; reason: string }>;
}

const prevMatchLineupCache = new Map<
  string,
  { fetchedAt: number; data: PrevMatchParticipation | null }
>();

interface TeamBoxscoreSnapshot {
  yellowCards: number;
  redCards: number;
  fouls: number;
  shotsOnTarget: number;
  totalShots: number;
  corners: number;
}

const eventBoxscoreCache = new Map<
  string,
  { fetchedAt: number; teams: Map<string, TeamBoxscoreSnapshot> }
>();

const fullMarketsCache = new Map<
  string,
  { fetchedAt: number; data: MatchFullMarketsPayload }
>();

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function clampProb(p: number): number {
  return Math.min(97, Math.max(3, round1(p)));
}

function poissonPmf(k: number, lambda: number): number {
  if (lambda <= 0) return k === 0 ? 1 : 0;
  let fact = 1;
  for (let i = 2; i <= k; i++) fact *= i;
  return (Math.exp(-lambda) * Math.pow(lambda, k)) / fact;
}

function poissonAtLeast(k: number, lambda: number): number {
  if (k <= 0) return 1;
  let cdfBelow = 0;
  for (let i = 0; i < k; i++) cdfBelow += poissonPmf(i, lambda);
  return Math.max(0, Math.min(1, 1 - cdfBelow));
}

function poissonAtMost(k: number, lambda: number): number {
  if (k < 0) return 0;
  let cdf = 0;
  for (let i = 0; i <= k; i++) cdf += poissonPmf(i, lambda);
  return Math.max(0, Math.min(1, cdf));
}

function normalCdf(x: number, mean: number, std: number): number {
  if (std <= 0) return x >= mean ? 1 : 0;
  const z = (x - mean) / std;
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p =
    d *
    t *
    (0.3193815 +
      t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

function confidenceFromProb(p: number): MarketProbability['confidenceTier'] {
  if (p >= 70) return 'Ridicată';
  if (p >= 55) return 'Medie';
  return 'Moderată';
}

function formatYmd(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

function formStrength(form: string): number {
  if (!form) return 1.0;
  let pts = 0;
  for (const ch of form.slice(-5)) {
    if (ch === 'W') pts += 3;
    else if (ch === 'D') pts += 1;
  }
  return 0.9 + (pts / 15) * 0.2;
}

function formatKickoffRo(isoDate: string, state: string, detail: string): string {
  if (state === 'in') return `Live · ${detail || 'În desfășurare'}`;
  if (state === 'post') return `Final · ${detail || 'Terminat'}`;

  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return detail || 'Programat';
  const chisinauDateFmt = (dt: Date) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Chisinau',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dt);
  const now = new Date();
  const todayStr = chisinauDateFmt(now);
  const tomorrow = chisinauDateFmt(new Date(now.getTime() + 86400000));
  const dateStr = chisinauDateFmt(d);
  const timeStr = d.toLocaleTimeString('ro-RO', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Chisinau',
  });

  if (dateStr === todayStr) return `Astăzi ${timeStr}`;
  if (dateStr === tomorrow) return `Mâine ${timeStr}`;
  const dayLabel = d.toLocaleDateString('ro-RO', {
    day: '2-digit',
    month: 'short',
    timeZone: 'Europe/Chisinau',
  });
  return `${dayLabel} ${timeStr}`;
}

export function formatChisinauDateTime(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  const weekday = d.toLocaleDateString('ro-RO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Europe/Chisinau',
  });
  const time = d.toLocaleTimeString('ro-RO', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Chisinau',
  });
  return `${weekday}, ora ${time} (ora Chișinăului)`;
}

async function getSoccerStandings(slug: string) {
  const cached = standingsCache.get(slug);
  if (cached && Date.now() - cached.fetchedAt < 5 * 60 * 1000) {
    return cached;
  }

  const teams = new Map<string, StandingsTeamData>();
  let totalGoals = 0;
  let totalGames = 0;

  try {
    const res = await fetch(
      `https://site.web.api.espn.com/apis/v2/sports/soccer/${slug}/standings`,
      { headers: ESPN_HEADERS, signal: AbortSignal.timeout(4500) }
    );
    if (res.ok) {
      const json = (await res.json()) as {
        children?: Array<{
          standings?: {
            entries?: Array<{
              team?: { displayName?: string };
              stats?: Array<{ name?: string; value?: number }>;
            }>;
          };
        }>;
      };
      const entries = (json.children || []).flatMap(
        (child) => child.standings?.entries || []
      );
      for (const entry of entries) {
        const name = entry.team?.displayName;
        if (!name) continue;
        const statMap = new Map<string, number>();
        for (const s of entry.stats || []) {
          if (s.name && typeof s.value === 'number') {
            statMap.set(s.name, s.value);
          }
        }
        const gp = Math.max(1, statMap.get('gamesPlayed') ?? 1);
        const gf = statMap.get('pointsFor') ?? gp * 1.3;
        const ga = statMap.get('pointsAgainst') ?? gp * 1.3;
        const rank = statMap.get('rank') ?? null;

        teams.set(name.toLowerCase(), {
          rank,
          gamesPlayed: gp,
          goalsFor: gf,
          goalsAgainst: ga,
        });
        totalGoals += gf;
        totalGames += gp;
      }
    }
  } catch {
    // Fallback to league average
  }

  const leagueAvg = totalGames > 0 ? totalGoals / totalGames : 1.35;
  const result = { fetchedAt: Date.now(), teams, leagueAvgGoalsPerTeam: leagueAvg };
  standingsCache.set(slug, result);
  return result;
}

function parseRecordGoalsFallback(recordSummary: string): { winPct: number } {
  const parts = recordSummary.split('-').map((x) => parseInt(x, 10));
  if (parts.length >= 2 && parts.every((n) => !Number.isNaN(n))) {
    const total = parts.reduce((a, b) => a + b, 0);
    if (total > 0) {
      return { winPct: parts[0] / total };
    }
  }
  return { winPct: 0.45 };
}

function computeSoccerPoissonRates(params: {
  homeStats: TeamOfficialStats;
  awayStats: TeamOfficialStats;
  leagueAvg: number;
  leagueSlug?: string;
  isLive: boolean;
  liveMinuteEstimate: number;
  homePlayerBoost?: number;
  awayPlayerBoost?: number;
  _skipCalibration?: boolean;
}) {
  const {
    homeStats,
    awayStats,
    leagueAvg,
    leagueSlug,
    isLive,
    liveMinuteEstimate,
    homePlayerBoost = 1,
    awayPlayerBoost = 1,
    _skipCalibration,
  } = params;
  const avg = Math.max(0.95, leagueAvg);

  let effectiveHomeFor =
    homeStats.goalsForPerGame ??
    avg * (0.9 + parseRecordGoalsFallback(homeStats.record).winPct * 0.45);
  let effectiveHomeAgainst = homeStats.goalsAgainstPerGame ?? avg;
  let effectiveAwayFor =
    awayStats.goalsForPerGame ??
    avg * (0.88 + parseRecordGoalsFallback(awayStats.record).winPct * 0.45);
  let effectiveAwayAgainst = awayStats.goalsAgainstPerGame ?? avg;

  if (!_skipCalibration) {
    const homeLearned = calibrationEngine.getTeamLearnedForm('Fotbal', homeStats.name);
    if (homeLearned) {
      effectiveHomeFor = effectiveHomeFor * 0.72 + homeLearned.emaFor * 0.28;
      effectiveHomeAgainst = effectiveHomeAgainst * 0.72 + homeLearned.emaAgainst * 0.28;
    }
    const awayLearned = calibrationEngine.getTeamLearnedForm('Fotbal', awayStats.name);
    if (awayLearned) {
      effectiveAwayFor = effectiveAwayFor * 0.72 + awayLearned.emaFor * 0.28;
      effectiveAwayAgainst = effectiveAwayAgainst * 0.72 + awayLearned.emaAgainst * 0.28;
    }
  }

  const homeAtt = effectiveHomeFor / avg;
  const homeDef = effectiveHomeAgainst / avg;
  const awayAtt = effectiveAwayFor / avg;
  const awayDef = effectiveAwayAgainst / avg;

  const homeFormBoost = formStrength(homeStats.form);
  const awayFormBoost = formStrength(awayStats.form);
  const safeHomePlayerBoost = Math.min(1.15, Math.max(0.85, homePlayerBoost));
  const safeAwayPlayerBoost = Math.min(1.15, Math.max(0.85, awayPlayerBoost));

  const leagueFactors = _skipCalibration
    ? { goalMultiplier: 1, homeGoalMultiplier: 1, awayGoalMultiplier: 1 }
    : calibrationEngine.getLeagueFactors('Fotbal', leagueSlug);

  let lambdaHome = Math.min(
    3.15,
    Math.max(
      0.5,
      homeAtt *
        awayDef *
        avg *
        1.09 *
        homeFormBoost *
        safeHomePlayerBoost *
        leagueFactors.goalMultiplier *
        leagueFactors.homeGoalMultiplier
    )
  );
  let lambdaAway = Math.min(
    2.85,
    Math.max(
      0.42,
      awayAtt *
        homeDef *
        avg *
        0.93 *
        awayFormBoost *
        safeAwayPlayerBoost *
        leagueFactors.goalMultiplier *
        leagueFactors.awayGoalMultiplier
    )
  );

  const currentHomeGoals = isLive && homeStats.score ? parseInt(homeStats.score, 10) || 0 : 0;
  const currentAwayGoals = isLive && awayStats.score ? parseInt(awayStats.score, 10) || 0 : 0;

  if (isLive) {
    const remainingFraction = Math.max(0.08, (90 - liveMinuteEstimate) / 90);
    lambdaHome = lambdaHome * remainingFraction;
    lambdaAway = lambdaAway * remainingFraction;
  }

  return {
    lambdaHome,
    lambdaAway,
    currentHomeGoals,
    currentAwayGoals,
    currentTotalGoals: currentHomeGoals + currentAwayGoals,
  };
}

function computeBivariateGoalMetrics(params: {
  lambdaHome: number;
  lambdaAway: number;
  currentHomeGoals: number;
  currentAwayGoals: number;
}) {
  const { lambdaHome, lambdaAway, currentHomeGoals, currentAwayGoals } = params;
  let probHomeWin = 0;
  let probDraw = 0;
  let probAwayWin = 0;
  let probHomeLead1DrawBonus = 0;
  let probHomeLead1LossBonus = 0;
  let probAwayLead1DrawBonus = 0;
  let probAwayLead1LossBonus = 0;
  let probHomeLead2FT = 0;
  let probHomeLead2PathBonus = 0;
  let probAwayLead2FT = 0;
  let probAwayLead2PathBonus = 0;
  let probHomeLead3FT = 0;
  let probHomeLead3PathBonus = 0;
  let probAwayLead3FT = 0;
  let probAwayLead3PathBonus = 0;
  let probHomePlus15 = 0;
  let probAwayPlus15 = 0;

  const exactScores: Array<{ score: string; prob: number }> = [];

  for (let dh = 0; dh <= 8; dh++) {
    const ph = poissonPmf(dh, lambdaHome);
    for (let da = 0; da <= 8; da++) {
      const pa = poissonPmf(da, lambdaAway);
      const p = ph * pa;
      const fh = currentHomeGoals + dh;
      const fa = currentAwayGoals + da;

      if (fh > fa) probHomeWin += p;
      else if (fh === fa) probDraw += p;
      else probAwayWin += p;

      if (fh === fa && fh >= 1) probHomeLead1DrawBonus += p;
      else if (fa > fh && fh >= 1) probHomeLead1LossBonus += p;

      if (fh === fa && fa >= 1) probAwayLead1DrawBonus += p;
      else if (fh > fa && fa >= 1) probAwayLead1LossBonus += p;

      if (fh - fa >= 2) probHomeLead2FT += p;
      else if (fh >= 2 && (fh - fa === 1 || fh - fa === 0)) probHomeLead2PathBonus += p;

      if (fa - fh >= 2) probAwayLead2FT += p;
      else if (fa >= 2 && (fa - fh === 1 || fa - fh === 0)) probAwayLead2PathBonus += p;

      if (fh - fa >= 3) probHomeLead3FT += p;
      else if (fh >= 3 && fh - fa >= 0 && fh - fa <= 2) probHomeLead3PathBonus += p;

      if (fa - fh >= 3) probAwayLead3FT += p;
      else if (fa >= 3 && fa - fh >= 0 && fa - fh <= 2) probAwayLead3PathBonus += p;

      if (fh + 1.5 > fa) probHomePlus15 += p;
      if (fa + 1.5 > fh) probAwayPlus15 += p;

      if (fh <= 4 && fa <= 4) {
        exactScores.push({ score: `${fh}-${fa}`, prob: p });
      }
    }
  }

  exactScores.sort((a, b) => b.prob - a.prob);

  const probEarlyPayoutHome1 = clampProb(
    (currentHomeGoals - currentAwayGoals >= 1
      ? 0.99
      : probHomeWin + 0.56 * probHomeLead1DrawBonus + 0.24 * probHomeLead1LossBonus) * 100
  );
  const probEarlyPayoutAway1 = clampProb(
    (currentAwayGoals - currentHomeGoals >= 1
      ? 0.99
      : probAwayWin + 0.56 * probAwayLead1DrawBonus + 0.24 * probAwayLead1LossBonus) * 100
  );

  const probEarlyPayoutHome2 = clampProb(
    (currentHomeGoals - currentAwayGoals >= 2
      ? 0.99
      : probHomeLead2FT + 0.22 * probHomeLead2PathBonus) * 100
  );
  const probEarlyPayoutAway2 = clampProb(
    (currentAwayGoals - currentHomeGoals >= 2
      ? 0.99
      : probAwayLead2FT + 0.22 * probAwayLead2PathBonus) * 100
  );

  const probEarlyPayoutHome3 = clampProb(
    (currentHomeGoals - currentAwayGoals >= 3
      ? 0.99
      : probHomeLead3FT + 0.16 * probHomeLead3PathBonus) * 100
  );
  const probEarlyPayoutAway3 = clampProb(
    (currentAwayGoals - currentHomeGoals >= 3
      ? 0.99
      : probAwayLead3FT + 0.16 * probAwayLead3PathBonus) * 100
  );

  return {
    probHomeWin: clampProb(probHomeWin * 100),
    probDraw: clampProb(probDraw * 100),
    probAwayWin: clampProb(probAwayWin * 100),
    prob1X: clampProb((probHomeWin + probDraw) * 100),
    probX2: clampProb((probAwayWin + probDraw) * 100),
    prob12: clampProb((probHomeWin + probAwayWin) * 100),
    probEarlyPayoutHome: probEarlyPayoutHome2,
    probEarlyPayoutAway: probEarlyPayoutAway2,
    probEarlyPayoutHome1,
    probEarlyPayoutAway1,
    probEarlyPayoutHome2,
    probEarlyPayoutAway2,
    probEarlyPayoutHome3,
    probEarlyPayoutAway3,
    probHomePlus15: clampProb(probHomePlus15 * 100),
    probAwayPlus15: clampProb(probAwayPlus15 * 100),
    topExactScores: exactScores.slice(0, 3).map((s) => ({
      score: s.score,
      prob: clampProb(s.prob * 100),
    })),
  };
}

function buildFootballProbabilities(params: {
  homeStats: TeamOfficialStats;
  awayStats: TeamOfficialStats;
  leagueAvg: number;
  leagueSlug?: string;
  isLive: boolean;
  liveMinuteEstimate: number;
  previousMap?: Map<string, number>;
  _skipOriginal?: boolean;
  _skipCalibration?: boolean;
}): MarketProbability[] {
  const {
    homeStats,
    awayStats,
    leagueAvg,
    leagueSlug,
    isLive,
    liveMinuteEstimate,
    previousMap,
    _skipOriginal,
    _skipCalibration,
  } = params;
  const rates = computeSoccerPoissonRates({
    homeStats,
    awayStats,
    leagueAvg,
    leagueSlug,
    isLive,
    liveMinuteEstimate,
    _skipCalibration,
  });
  const { lambdaHome, lambdaAway, currentHomeGoals, currentAwayGoals, currentTotalGoals } = rates;

  const totalRemLambda = lambdaHome + lambdaAway;
  const remP0 = poissonPmf(0, totalRemLambda);
  const remP1 = poissonPmf(1, totalRemLambda);
  const remP2 = poissonPmf(2, totalRemLambda);
  const remP3 = poissonPmf(3, totalRemLambda);

  const probOver15 =
    currentTotalGoals >= 2
      ? 99
      : currentTotalGoals === 1
      ? clampProb((1 - remP0) * 100)
      : clampProb((1 - remP0 - remP1) * 100);

  const probOver25 =
    currentTotalGoals >= 3
      ? 99
      : currentTotalGoals === 2
      ? clampProb((1 - remP0) * 100)
      : currentTotalGoals === 1
      ? clampProb((1 - remP0 - remP1) * 100)
      : clampProb((1 - remP0 - remP1 - remP2) * 100);

  const probUnder35 =
    currentTotalGoals >= 4
      ? 3
      : currentTotalGoals === 3
      ? clampProb(remP0 * 100)
      : currentTotalGoals === 2
      ? clampProb((remP0 + remP1) * 100)
      : currentTotalGoals === 1
      ? clampProb((remP0 + remP1 + remP2) * 100)
      : clampProb((remP0 + remP1 + remP2 + remP3) * 100);

  const homeScoresProb = currentHomeGoals >= 1 ? 1 : 1 - Math.exp(-lambdaHome);
  const awayScoresProb = currentAwayGoals >= 1 ? 1 : 1 - Math.exp(-lambdaAway);
  const probGG =
    currentHomeGoals >= 1 && currentAwayGoals >= 1
      ? 99
      : clampProb(homeScoresProb * awayScoresProb * 100);

  const bi = computeBivariateGoalMetrics({
    lambdaHome,
    lambdaAway,
    currentHomeGoals,
    currentAwayGoals,
  });

  const expectedTotal = round1(currentTotalGoals + totalRemLambda);
  const avgGfSummary =
    homeStats.goalsForPerGame !== null && awayStats.goalsForPerGame !== null
      ? `xG estimat ${expectedTotal.toFixed(1)} goluri · Medie marcat ${(
          homeStats.goalsForPerGame + awayStats.goalsForPerGame
        ).toFixed(1)}/meci`
      : `xG estimat ${expectedTotal.toFixed(1)} goluri din forma oficială`;

  const rawOptions: Array<{
    id: string;
    category: string;
    label: string;
    prob: number;
    rationale: string;
  }> = [
    {
      id: 'o-over15',
      category: 'Goluri',
      label: 'Peste 1.5 Goluri (Over 1.5)',
      prob: probOver15,
      rationale: avgGfSummary,
    },
    {
      id: 'o-under35',
      category: 'Goluri',
      label: 'Sub 3.5 Goluri (Under 3.5)',
      prob: probUnder35,
      rationale: `Distribuție Poisson ≤3 goluri la xG ${expectedTotal.toFixed(1)}`,
    },
    {
      id: 'o-gg',
      category: 'Ambele Marchează',
      label: 'Ambele Marchează (GG)',
      prob: probGG,
      rationale: `Șanse gol: ${homeStats.name} ${Math.round(homeScoresProb * 100)}% · ${awayStats.name} ${Math.round(awayScoresProb * 100)}%`,
    },
    {
      id: 'o-over25',
      category: 'Goluri',
      label: 'Peste 2.5 Goluri (Over 2.5)',
      prob: probOver25,
      rationale: avgGfSummary,
    },
    {
      id: 'o-1x',
      category: 'Șansă Dublă',
      label: `1X (${homeStats.name} sau Egal)`,
      prob: bi.prob1X,
      rationale: `Win ${bi.probHomeWin.toFixed(0)}% + Egal ${bi.probDraw.toFixed(0)}%`,
    },
    {
      id: 'o-w1',
      category: 'Wins & Early Payout',
      label: `1 - Victorie ${homeStats.name}`,
      prob: bi.probHomeWin,
      rationale: `Model Poisson xG ${lambdaHome.toFixed(2)} vs ${lambdaAway.toFixed(2)}`,
    },
    {
      id: 'o-ep1g-home',
      category: 'Wins & Early Payout',
      label: `Early Payout (+1 gol avans): ${homeStats.name}`,
      prob: bi.probEarlyPayoutHome1,
      rationale: `Plată anticipată dacă ${homeStats.name} conduce cu minim 1 gol oricând`,
    },
    {
      id: 'o-ep1',
      category: 'Wins & Early Payout',
      label: `Early Payout (+2 goluri): ${homeStats.name}`,
      prob: bi.probEarlyPayoutHome2,
      rationale: `Plată anticipată la avantaj de 2 goluri oricând în meci`,
    },
    {
      id: 'o-ep3g-home',
      category: 'Wins & Early Payout',
      label: `Early Payout (+3 goluri): ${homeStats.name}`,
      prob: bi.probEarlyPayoutHome3,
      rationale: `Plată anticipată la avantaj de 3 goluri oricând în meci`,
    },
    {
      id: 'o-ep1g-away',
      category: 'Wins & Early Payout',
      label: `Early Payout (+1 gol avans): ${awayStats.name}`,
      prob: bi.probEarlyPayoutAway1,
      rationale: `Plată anticipată dacă ${awayStats.name} conduce cu minim 1 gol oricând`,
    },
    {
      id: 'o-w2',
      category: 'Wins & Early Payout',
      label: `2 - Victorie ${awayStats.name}`,
      prob: bi.probAwayWin,
      rationale: `Model Poisson xG ${lambdaHome.toFixed(2)} vs ${lambdaAway.toFixed(2)}`,
    },
  ];

  const calibratedOptions = _skipCalibration
    ? rawOptions
    : rawOptions.map((opt) => ({
        ...opt,
        prob: calibrationEngine.calibrateProbability({
          sport: 'Fotbal',
          leagueSlug,
          label: opt.label,
          rawProbPct: opt.prob,
        }),
      }));

  const origById = new Map<string, number>();
  if (isLive && !_skipOriginal) {
    const preMatch = buildFootballProbabilities({
      homeStats,
      awayStats,
      leagueAvg,
      leagueSlug,
      isLive: false,
      liveMinuteEstimate: 0,
      _skipOriginal: true,
      _skipCalibration,
    });
    for (const m of preMatch) origById.set(m.id, m.probabilityPct);
  }

  const candidates = calibratedOptions.filter((o) => o.prob < 98);
  const bestPool = candidates.length > 0 ? candidates : calibratedOptions;
  const bestId = bestPool.reduce((best, cur) => (cur.prob > best.prob ? cur : best), bestPool[0]).id;

  return calibratedOptions
    .map((opt) => ({
      id: opt.id,
      category: opt.category,
      label: opt.label,
      probabilityPct: opt.prob,
      originalProbabilityPct: origById.get(opt.id) ?? opt.prob,
      previousProbabilityPct: previousMap?.get(opt.label) ?? opt.prob,
      confidenceTier: confidenceFromProb(opt.prob),
      rationale: opt.rationale,
      isBestPick: opt.id === bestId,
    }))
    .sort((a, b) => Number(b.isBestPick) - Number(a.isBestPick) || b.probabilityPct - a.probabilityPct);
}

function buildNbaProbabilities(params: {
  homeStats: TeamOfficialStats;
  awayStats: TeamOfficialStats;
  leagueSlug?: string;
  previousMap?: Map<string, number>;
  _skipOriginal?: boolean;
  _skipCalibration?: boolean;
}): MarketProbability[] {
  const { homeStats, awayStats, leagueSlug, previousMap, _skipOriginal, _skipCalibration } = params;
  let homeWinPct = parseRecordGoalsFallback(homeStats.record).winPct;
  let awayWinPct = parseRecordGoalsFallback(awayStats.record).winPct;

  let learnedTotalOffset = 0;
  if (!_skipCalibration) {
    const leagueFactors = calibrationEngine.getLeagueFactors('Baschet', leagueSlug || 'nba');
    learnedTotalOffset += leagueFactors.nbaTotalOffset;

    const homeLearned = calibrationEngine.getTeamLearnedForm('Baschet', homeStats.name);
    if (homeLearned) {
      homeWinPct = homeWinPct * 0.78 + homeLearned.emaWinRate * 0.22;
      learnedTotalOffset += (homeLearned.emaFor + homeLearned.emaAgainst - 220) * 0.14;
    }
    const awayLearned = calibrationEngine.getTeamLearnedForm('Baschet', awayStats.name);
    if (awayLearned) {
      awayWinPct = awayWinPct * 0.78 + awayLearned.emaWinRate * 0.22;
      learnedTotalOffset += (awayLearned.emaFor + awayLearned.emaAgainst - 220) * 0.14;
    }
  }

  const isLive = homeStats.score !== null && awayStats.score !== null;
  const hScore = Number(homeStats.score ?? 0) || 0;
  const aScore = Number(awayStats.score ?? 0) || 0;
  const liveDiff = hScore - aScore;
  const liveTotal = hScore + aScore;

  const combinedPaceFactor = (homeWinPct + awayWinPct) / 2;
  const livePaceBoost = isLive && liveTotal > 80 ? (liveTotal - 110) * 0.14 : 0;
  const probOver216 = clampProb(
    58 + (combinedPaceFactor - 0.5) * 18 + learnedTotalOffset * 1.1 + livePaceBoost
  );
  const probHomeHandicap = clampProb(
    55 + (homeWinPct - awayWinPct) * 24 + 4 + (isLive ? liveDiff * 1.4 : 0)
  );
  const probAwayHandicap = clampProb(
    55 + (awayWinPct - homeWinPct) * 24 - 2 + (isLive ? -liveDiff * 1.4 : 0)
  );
  const probOver226 = clampProb(
    45 + (combinedPaceFactor - 0.5) * 16 + learnedTotalOffset * 1.1 + livePaceBoost
  );

  const scoreContext = isLive
    ? `Scor live ${hScore}-${aScore} · Bilanț ${homeStats.record || 'N/A'} vs ${awayStats.record || 'N/A'}`
    : `Bilanț oficial: ${homeStats.record || 'N/A'} vs ${awayStats.record || 'N/A'}`;

  const rawOptions = [
    {
      id: 'nba-o216',
      label: 'Total Peste 216.5 Puncte',
      prob: probOver216,
      rationale: scoreContext,
    },
    {
      id: 'nba-hhome',
      label: `${homeStats.name} +6.5 Handicap`,
      prob: probHomeHandicap,
      rationale: isLive ? `Scor live ${hScore}-${aScore} · ${homeStats.record || 'N/A'}` : `Avantaj teren propriu + bilanț ${homeStats.record || 'N/A'}`,
    },
    {
      id: 'nba-haway',
      label: `${awayStats.name} +6.5 Handicap`,
      prob: probAwayHandicap,
      rationale: isLive ? `Scor live ${hScore}-${aScore} · ${awayStats.record || 'N/A'}` : `Bilanț oficial deplasare ${awayStats.record || 'N/A'}`,
    },
    {
      id: 'nba-o226',
      label: 'Total Peste 226.5 Puncte',
      prob: probOver226,
      rationale: isLive ? `Scor live ${hScore}-${aScore} · Ritm ofensiv combinat` : 'Proiecție ritm ofensiv combinat',
    },
    {
      id: 'nba-ep10-home',
      label: `Early Payout (+10 puncte avans): ${homeStats.name}`,
      prob: clampProb(
        isLive && liveDiff >= 10
          ? 99
          : 54 + (homeWinPct - awayWinPct) * 32 + (isLive ? liveDiff * 1.6 : 0)
      ),
      rationale: `Plată anticipată la avantaj de 10+ puncte oricând`,
    },
    {
      id: 'nba-ep20-home',
      label: `Early Payout (+20 puncte avans): ${homeStats.name}`,
      prob: clampProb(
        isLive && liveDiff >= 20
          ? 99
          : 34 + (homeWinPct - awayWinPct) * 28 + (isLive ? liveDiff * 1.3 : 0)
      ),
      rationale: `Plată anticipată la avantaj de 20+ puncte oricând`,
    },
  ];

  const calibratedOptions = _skipCalibration
    ? rawOptions
    : rawOptions.map((o) => ({
        ...o,
        prob: calibrationEngine.calibrateProbability({
          sport: 'Baschet',
          leagueSlug: leagueSlug || 'nba',
          label: o.label,
          rawProbPct: o.prob,
        }),
      }));

  const origById = new Map<string, number>();
  if (isLive && !_skipOriginal) {
    const preMatch = buildNbaProbabilities({
      homeStats: { ...homeStats, score: null },
      awayStats: { ...awayStats, score: null },
      leagueSlug,
      _skipOriginal: true,
      _skipCalibration,
    });
    for (const m of preMatch) origById.set(m.id, m.probabilityPct);
  }

  const bestId = calibratedOptions.reduce(
    (b, c) => (c.prob > b.prob ? c : b),
    calibratedOptions[0]
  ).id;

  return calibratedOptions
    .map((o) => ({
      id: o.id,
      label: o.label,
      probabilityPct: o.prob,
      originalProbabilityPct: origById.get(o.id) ?? o.prob,
      previousProbabilityPct: previousMap?.get(o.label) ?? o.prob,
      confidenceTier: confidenceFromProb(o.prob),
      rationale: o.rationale,
      isBestPick: o.id === bestId,
    }))
    .sort((a, b) => Number(b.isBestPick) - Number(a.isBestPick) || b.probabilityPct - a.probabilityPct);
}

interface TennisRankEntry {
  rank: number;
  points: number;
}

const tennisRankingsCache = new Map<
  string,
  { fetchedAt: number; byId: Map<string, TennisRankEntry>; byName: Map<string, TennisRankEntry> }
>();

const tennisTournamentHistoryCache = new Map<string, RecentMatchSummary[]>();

async function getTennisRankings(tour: 'atp' | 'wta') {
  const cached = tennisRankingsCache.get(tour);
  if (cached && Date.now() - cached.fetchedAt < 15 * 60 * 1000) {
    return cached;
  }

  const byId = new Map<string, TennisRankEntry>();
  const byName = new Map<string, TennisRankEntry>();

  const json = await fetchJsonSafe<{
    rankings?: Array<{
      ranks?: Array<{
        current?: number;
        points?: number;
        athlete?: { id?: string; displayName?: string };
      }>;
    }>;
  }>(`https://site.web.api.espn.com/apis/site/v2/sports/tennis/${tour}/rankings`, 4500);

  for (const r of json?.rankings?.[0]?.ranks || []) {
    if (typeof r.current !== 'number') continue;
    const entry: TennisRankEntry = { rank: r.current, points: r.points ?? 0 };
    if (r.athlete?.id) byId.set(r.athlete.id, entry);
    if (r.athlete?.displayName) byName.set(r.athlete.displayName.toLowerCase(), entry);
  }

  const result = { fetchedAt: Date.now(), byId, byName };
  tennisRankingsCache.set(tour, result);
  return result;
}

function buildTennisMarkets(params: {
  p1Name: string;
  p2Name: string;
  p1Rank: number | null;
  p2Rank: number | null;
  p1Seed: number | null;
  p2Seed: number | null;
  tour?: 'atp' | 'wta';
  bestOfSets: number;
  isLive: boolean;
  p1SetsWon: number;
  p2SetsWon: number;
  previousMap?: Map<string, number>;
  _skipOriginal?: boolean;
  _skipCalibration?: boolean;
}): MarketProbability[] {
  const {
    p1Name,
    p2Name,
    p1Rank,
    p2Rank,
    p1Seed,
    p2Seed,
    tour,
    bestOfSets,
    isLive,
    p1SetsWon,
    p2SetsWon,
    previousMap,
    _skipOriginal,
    _skipCalibration,
  } = params;

  // Estimate match win probability from official ATP/WTA world ranking or tournament seed
  const r1 = p1Rank ?? (p1Seed ? 120 + p1Seed * 8 : 200);
  const r2 = p2Rank ?? (p2Seed ? 120 + p2Seed * 8 : 200);
  const logDiff = Math.log(r2 + 10) - Math.log(r1 + 10);
  let p1Win = 1 / (1 + Math.exp(-1.1 * logDiff));

  if (!_skipCalibration) {
    const p1Form = calibrationEngine.getTeamLearnedForm('Tenis', p1Name);
    const p2Form = calibrationEngine.getTeamLearnedForm('Tenis', p2Name);
    if (p1Form || p2Form) {
      const formDiff = (p1Form?.emaWinRate ?? 0.5) - (p2Form?.emaWinRate ?? 0.5);
      p1Win = Math.min(0.94, Math.max(0.06, p1Win + formDiff * 0.12));
    }
  }

  if (isLive && p1SetsWon !== p2SetsWon) {
    const setsDiff = p1SetsWon - p2SetsWon;
    p1Win = Math.min(0.95, Math.max(0.05, p1Win + setsDiff * 0.24));
  }
  const p2Win = 1 - p1Win;

  // Map match win prob into single-set win probability
  const closeness = 1 - Math.min(0.8, Math.abs(p1Win - 0.5) * 1.85);
  const pSet1 = Math.min(0.84, Math.max(0.16, 0.5 + (p1Win - 0.5) * 0.78));
  const qSet2 = 1 - pSet1;

  // Exact set probabilities in Best of 3
  const prob20 = clampProb(pSet1 * pSet1 * 100);
  const prob02 = clampProb(qSet2 * qSet2 * 100);
  const prob3Sets =
    bestOfSets >= 5
      ? clampProb((45 + closeness * 24))
      : clampProb(2 * pSet1 * qSet2 * 100);
  const prob21 = clampProb(2 * pSet1 * pSet1 * qSet2 * 100);
  const prob12 = clampProb(2 * qSet2 * qSet2 * pSet1 * 100);

  // Expected total games (closer match => more games)
  const expectedGames = (bestOfSets >= 5 ? 35.5 : 21.6) + closeness * (bestOfSets >= 5 ? 4.5 : 2.2);
  const stdGames = bestOfSets >= 5 ? 6.4 : 4.2;

  const rankDesc1 = p1Rank ? `Loc #${p1Rank}` : p1Seed ? `Favorit #${p1Seed}` : 'Tablou oficial';
  const rankDesc2 = p2Rank ? `Loc #${p2Rank}` : p2Seed ? `Favorit #${p2Seed}` : 'Tablou oficial';
  const liveSuffix = isLive ? ` · Scor seturi ${p1SetsWon}-${p2SetsWon}` : '';
  const matchContext = `${p1Name} (${rankDesc1}) vs ${p2Name} (${rankDesc2})${liveSuffix}`;

  const raw: Array<{ id: string; cat: string; label: string; prob: number; why: string }> = [
    {
      id: 't-w1',
      cat: 'Wins',
      label: `1 - Victorie ${p1Name}`,
      prob: clampProb(p1Win * 100),
      why: matchContext,
    },
    {
      id: 't-w2',
      cat: 'Wins',
      label: `2 - Victorie ${p2Name}`,
      prob: clampProb(p2Win * 100),
      why: matchContext,
    },
    {
      id: 't-s1-1',
      cat: 'Seturi',
      label: `Câștigător Set 1: ${p1Name}`,
      prob: clampProb(pSet1 * 100),
      why: `Estimare pe primul set (${rankDesc1} vs ${rankDesc2})`,
    },
    {
      id: 't-s1-2',
      cat: 'Seturi',
      label: `Câștigător Set 1: ${p2Name}`,
      prob: clampProb(qSet2 * 100),
      why: `Estimare pe primul set (${rankDesc2} vs ${rankDesc1})`,
    },
    {
      id: 't-go195',
      cat: 'Total Game-uri',
      label: 'Peste 19.5 Game-uri',
      prob: clampProb((1 - normalCdf(19.5, expectedGames, stdGames)) * 100),
      why: `Total game-uri proiectat: ${round1(expectedGames)} (Best of ${bestOfSets})`,
    },
    {
      id: 't-go215',
      cat: 'Total Game-uri',
      label: 'Peste 21.5 Game-uri',
      prob: clampProb((1 - normalCdf(21.5, expectedGames, stdGames)) * 100),
      why: `Total game-uri proiectat: ${round1(expectedGames)}`,
    },
    {
      id: 't-gu235',
      cat: 'Total Game-uri',
      label: 'Sub 23.5 Game-uri',
      prob: clampProb(normalCdf(23.5, expectedGames, stdGames) * 100),
      why: `Distribuție sub 24 game-uri (medie ${round1(expectedGames)})`,
    },
    {
      id: 't-gu255',
      cat: 'Total Game-uri',
      label: 'Sub 25.5 Game-uri',
      prob: clampProb(normalCdf(25.5, expectedGames, stdGames) * 100),
      why: `Distribuție sub 26 game-uri (medie ${round1(expectedGames)})`,
    },
    {
      id: 't-set-o25',
      cat: 'Seturi',
      label: bestOfSets >= 5 ? 'Peste 3.5 Seturi' : 'Peste 2.5 Seturi (Meci de 3 seturi)',
      prob: prob3Sets,
      why: `Echilibru între jucători (${Math.round(pSet1 * 100)}% / ${Math.round(qSet2 * 100)}% per set)`,
    },
    {
      id: 't-h1',
      cat: 'Handicap Game-uri',
      label: `${p1Name} +3.5 Game-uri Handicap`,
      prob: clampProb((p1Win + 0.16) * 100),
      why: `Acoperire chiar și la o înfrângere strânsă`,
    },
    {
      id: 't-h2',
      cat: 'Handicap Game-uri',
      label: `${p2Name} +3.5 Game-uri Handicap`,
      prob: clampProb((p2Win + 0.16) * 100),
      why: `Acoperire chiar și la o înfrângere strânsă`,
    },
    {
      id: 't-tb-yes',
      cat: 'Tie-break',
      label: 'Tie-break în meci: Da',
      prob: clampProb((22 + closeness * 20)),
      why: `Șansă de set decis la 7-6 conform echilibrului actual`,
    },
    {
      id: 't-tb-no',
      cat: 'Tie-break',
      label: 'Tie-break în meci: Nu',
      prob: clampProb(100 - (22 + closeness * 20)),
      why: `Fără set încheiat la tie-break`,
    },
  ];

  if (bestOfSets <= 3) {
    raw.push(
      {
        id: 't-sc-20',
        cat: 'Scor Corect Seturi',
        label: `Scor Corect 2-0 (${p1Name})`,
        prob: prob20,
        why: `Câștigă ambele seturi fără decisiv`,
      },
      {
        id: 't-sc-02',
        cat: 'Scor Corect Seturi',
        label: `Scor Corect 0-2 (${p2Name})`,
        prob: prob02,
        why: `Câștigă ambele seturi fără decisiv`,
      },
      {
        id: 't-sc-21',
        cat: 'Scor Corect Seturi',
        label: `Scor Corect 2-1 (${p1Name})`,
        prob: prob21,
        why: `Victorie în 3 seturi`,
      },
      {
        id: 't-sc-12',
        cat: 'Scor Corect Seturi',
        label: `Scor Corect 1-2 (${p2Name})`,
        prob: prob12,
        why: `Victorie în 3 seturi`,
      }
    );
  }

  const calibratedRaw = _skipCalibration
    ? raw
    : raw.map((o) => ({
        ...o,
        prob: calibrationEngine.calibrateProbability({
          sport: 'Tenis',
          leagueSlug: tour || 'atp',
          label: o.label,
          rawProbPct: o.prob,
        }),
      }));

  const origById = new Map<string, number>();
  if (isLive && !_skipOriginal) {
    const preMatch = buildTennisMarkets({
      ...params,
      isLive: false,
      p1SetsWon: 0,
      p2SetsWon: 0,
      _skipOriginal: true,
    });
    for (const m of preMatch) origById.set(m.id, m.probabilityPct);
  }

  calibratedRaw.sort((a, b) => b.prob - a.prob);
  const bestPool = calibratedRaw.filter((o) => o.prob < 97);
  const bestId = (bestPool[0] || calibratedRaw[0]).id;

  return calibratedRaw.map((o) => ({
    id: o.id,
    category: o.cat,
    label: o.label,
    probabilityPct: o.prob,
    originalProbabilityPct: origById.get(o.id) ?? o.prob,
    previousProbabilityPct: previousMap?.get(o.label) ?? o.prob,
    confidenceTier: confidenceFromProb(o.prob),
    rationale: o.why,
    isBestPick: o.id === bestId,
  }));
}

async function fetchTeamDeepForm(
  teamId: string,
  teamName: string,
  sport: SportCategory,
  primarySlug: string
): Promise<TeamDeepForm> {
  const cacheKey = `${sport}:${primarySlug}:${teamId}`;
  const cached = deepFormCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < 5 * 60 * 1000) {
    return cached.data;
  }

  const slugs =
    sport === 'Fotbal'
      ? Array.from(
          new Set([
            primarySlug,
            'uefa.champions',
            'uefa.europa',
            'uefa.europa.conf',
          ])
        )
      : Array.from(new Set([primarySlug || 'nba']));

  const baseSportPath = sport === 'Fotbal' ? 'soccer' : 'basketball';

  interface RawSchedEvent {
    id?: string;
    date?: string;
    competitions?: Array<{
      status?: { type?: { completed?: boolean } };
      competitors?: Array<{
        homeAway?: string;
        team?: { id?: string; displayName?: string };
        score?: { displayValue?: string; value?: number };
      }>;
    }>;
    _compTag?: string;
  }

  const allEvents = new Map<string, RawSchedEvent>();

  await Promise.all(
    slugs.map(async (slug) => {
      try {
        const res = await fetch(
          `https://site.web.api.espn.com/apis/site/v2/sports/${baseSportPath}/${slug}/teams/${teamId}/schedule`,
          { headers: ESPN_HEADERS, signal: AbortSignal.timeout(4000) }
        );
        if (!res.ok) return;
        const json = (await res.json()) as { events?: RawSchedEvent[] };
        const tag =
          slug === 'uefa.champions' ? 'CL' : slug === 'uefa.europa' ? 'EL' : '';
        for (const ev of json.events || []) {
          if (!ev.id || !ev.competitions?.[0]?.status?.type?.completed) continue;
          if (!allEvents.has(ev.id)) {
            allEvents.set(ev.id, { ...ev, _compTag: tag });
          }
        }
      } catch {
        // Ignore single competition fetch issue
      }
    })
  );

  if (allEvents.size < 10) {
    const prevYear = new Date().getFullYear() - 1;
    try {
      const res = await fetch(
        `https://site.web.api.espn.com/apis/site/v2/sports/${baseSportPath}/${primarySlug}/teams/${teamId}/schedule?season=${prevYear}`,
        { headers: ESPN_HEADERS, signal: AbortSignal.timeout(3500) }
      );
      if (res.ok) {
        const json = (await res.json()) as { events?: RawSchedEvent[] };
        for (const ev of json.events || []) {
          if (!ev.id || !ev.competitions?.[0]?.status?.type?.completed) continue;
          if (!allEvents.has(ev.id)) {
            allEvents.set(ev.id, { ...ev, _compTag: '' });
          }
        }
      }
    } catch {
      // Ignore fallback season error
    }
  }

  const sorted = Array.from(allEvents.values()).sort(
    (a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
  );

  const last10: RecentMatchSummary[] = [];
  let wins = 0;
  let draws = 0;
  let losses = 0;
  let goalsFor = 0;
  let goalsAgainst = 0;
  let over15Count = 0;
  let over25Count = 0;
  let ggCount = 0;
  let cleanSheets = 0;
  let concededCount = 0;
  let lastDefeat: string | null = null;

  for (const ev of sorted) {
    const comp = ev.competitions?.[0];
    const home = comp?.competitors?.find((c) => c.homeAway === 'home') || comp?.competitors?.[0];
    const away = comp?.competitors?.find((c) => c.homeAway === 'away') || comp?.competitors?.[1];
    if (!home || !away) continue;

    const hScore = Number(home.score?.value ?? parseInt(home.score?.displayValue || '0', 10));
    const aScore = Number(away.score?.value ?? parseInt(away.score?.displayValue || '0', 10));
    if (Number.isNaN(hScore) || Number.isNaN(aScore)) continue;

    const isHome = home.team?.id === teamId;
    const gf = isHome ? hScore : aScore;
    const ga = isHome ? aScore : hScore;
    const opponent = isHome ? away : home;

    const resChar: 'V' | 'E' | 'Î' = gf > ga ? 'V' : gf === ga ? 'E' : 'Î';
    const d = new Date(ev.date || '');
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dateDdMm = `${dd}.${mm}`;
    const compSuffix = ev._compTag ? `, ${ev._compTag}` : '';
    const line = `${dateDdMm}: ${home.team?.displayName || 'Gazdă'} ${hScore}-${aScore} ${
      away.team?.displayName || 'Oaspete'
    } (${resChar}${compSuffix})`;

    if (!lastDefeat && resChar === 'Î') {
      lastDefeat = `${hScore}-${aScore} cu ${opponent.team?.displayName || 'adversar'} pe ${dateDdMm}`;
    }

    if (last10.length < 10) {
      if (resChar === 'V') wins += 1;
      else if (resChar === 'E') draws += 1;
      else losses += 1;

      goalsFor += gf;
      goalsAgainst += ga;
      if (gf + ga >= 2) over15Count += 1;
      if (gf + ga >= 3) over25Count += 1;
      if (gf >= 1 && ga >= 1) ggCount += 1;
      if (ga === 0) cleanSheets += 1;
      else concededCount += 1;

      last10.push({
        dateDdMm,
        line,
        result: resChar,
        competitionTag: ev._compTag || '',
        goalsFor: gf,
        goalsAgainst: ga,
        opponentId: opponent.team?.id || '',
        opponentName: opponent.team?.displayName || '',
        scoreStr: `${hScore}-${aScore}`,
      });
    }
  }

  const result: TeamDeepForm = {
    teamName,
    matchesCount: last10.length,
    last10,
    wins,
    draws,
    losses,
    goalsFor,
    goalsAgainst,
    over15Count,
    over25Count,
    ggCount,
    cleanSheets,
    concededCount,
    lastDefeat,
  };

  deepFormCache.set(cacheKey, { fetchedAt: Date.now(), data: result });
  return result;
}

function toTeamRecentSummary(deep: TeamDeepForm | null): TeamRecentSummary | null {
  if (!deep) return null;
  return {
    teamName: deep.teamName,
    wins: deep.wins,
    draws: deep.draws,
    losses: deep.losses,
    goalsFor: deep.goalsFor,
    goalsAgainst: deep.goalsAgainst,
    matches: deep.last10.slice(0, 10).map((m) => ({
      dateDdMm: m.dateDdMm,
      line: m.line,
      result: m.result,
      scoreStr: m.scoreStr,
      opponentName: m.opponentName,
      competitionTag: m.competitionTag,
    })),
  };
}

async function fetchHeadToHead5(match: TrackedMatch): Promise<HeadToHeadMatchItem[]> {
  if (!match.homeTeamId || !match.awayTeamId) return [];
  const primarySlug = match.leagueSlug || (match.sport === 'Baschet' ? 'nba' : 'eng.1');
  const cacheKey = `${match.sport}:${primarySlug}:${match.homeTeamId}:${match.awayTeamId}`;
  const cached = h2hCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < 30 * 60 * 1000) {
    return cached.data;
  }

  const baseSportPath = match.sport === 'Fotbal' ? 'soccer' : 'basketball';
  const currentYear = new Date().getFullYear();
  const seasons = [currentYear, currentYear - 1, currentYear - 2, currentYear - 3];
  const slugs =
    match.sport === 'Fotbal'
      ? Array.from(new Set([primarySlug, 'uefa.champions']))
      : [primarySlug];

  interface H2HEvent {
    id?: string;
    date?: string;
    competitions?: Array<{
      status?: { type?: { completed?: boolean } };
      competitors?: Array<{
        homeAway?: string;
        team?: { id?: string; displayName?: string };
        score?: { displayValue?: string; value?: number };
      }>;
    }>;
    _tag?: string;
  }

  const foundById = new Map<string, H2HEvent>();
  const requests: Array<Promise<void>> = [];

  for (const slug of slugs) {
    const tag = slug === 'uefa.champions' ? 'CL' : '';
    for (const season of seasons) {
      requests.push(
        (async () => {
          try {
            const res = await fetch(
              `https://site.web.api.espn.com/apis/site/v2/sports/${baseSportPath}/${slug}/teams/${match.homeTeamId}/schedule?season=${season}`,
              { headers: ESPN_HEADERS, signal: AbortSignal.timeout(3500) }
            );
            if (!res.ok) return;
            const json = (await res.json()) as { events?: H2HEvent[] };
            for (const ev of json.events || []) {
              const comp = ev.competitions?.[0];
              if (!ev.id || !comp?.status?.type?.completed) continue;
              const comps = comp.competitors || [];
              const hasAway = comps.some(
                (c) =>
                  c.team?.id === match.awayTeamId ||
                  c.team?.displayName?.toLowerCase() === match.awayStats.name.toLowerCase()
              );
              if (hasAway && !foundById.has(ev.id)) {
                foundById.set(ev.id, { ...ev, _tag: tag });
              }
            }
          } catch {
            // Ignore single season fetch failure
          }
        })()
      );
    }
  }

  await Promise.all(requests);

  const sorted = Array.from(foundById.values())
    .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime())
    .slice(0, 5);

  const items: HeadToHeadMatchItem[] = [];
  for (const ev of sorted) {
    const comp = ev.competitions?.[0];
    const home =
      comp?.competitors?.find((c) => c.homeAway === 'home') || comp?.competitors?.[0];
    const away =
      comp?.competitors?.find((c) => c.homeAway === 'away') || comp?.competitors?.[1];
    if (!home || !away) continue;
    const hScore = Number(home.score?.value ?? parseInt(home.score?.displayValue || '0', 10));
    const aScore = Number(away.score?.value ?? parseInt(away.score?.displayValue || '0', 10));
    if (Number.isNaN(hScore) || Number.isNaN(aScore)) continue;

    const d = new Date(ev.date || '');
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const dateLabel = Number.isNaN(d.getTime()) ? '' : `${dd}.${mm}.${yyyy}`;
    const homeName = home.team?.displayName || match.homeStats.name;
    const awayName = away.team?.displayName || match.awayStats.name;
    items.push({
      dateLabel,
      homeName,
      awayName,
      homeScore: hScore,
      awayScore: aScore,
      line: `${dateLabel}: ${homeName} ${hScore}-${aScore} ${awayName}`,
      competitionTag: ev._tag || undefined,
    });
  }

  h2hCache.set(cacheKey, { fetchedAt: Date.now(), data: items });
  return items;
}

interface RawSummaryPayload {
  lastFiveGames?: Array<{
    team?: { id?: string; displayName?: string };
    events?: Array<{ id?: string }>;
  }>;
  rosters?: Array<{
    homeAway?: string;
    formation?: string;
    team?: { id?: string; displayName?: string };
    roster?: Array<{
      active?: boolean;
      starter?: boolean;
      position?: { abbreviation?: string; displayName?: string };
      athlete?: { id?: string; displayName?: string };
    }>;
  }>;
  injuries?: Array<{
    team?: { id?: string; displayName?: string };
    injuries?: Array<{
      status?: string;
      type?: { abbreviation?: string; description?: string };
      details?: { type?: string; detail?: string };
      athlete?: { id?: string; displayName?: string; position?: { abbreviation?: string } };
    }>;
  }>;
  leaders?: Array<{
    team?: { id?: string; displayName?: string };
    leaders?: Array<{
      name?: string;
      displayName?: string;
      leaders?: Array<{
        displayValue?: string;
        shortDisplayValue?: string;
        value?: number;
        athlete?: { id?: string; displayName?: string; position?: { abbreviation?: string } };
      }>;
    }>;
  }>;
  boxscore?: {
    teams?: Array<{
      team?: { id?: string; displayName?: string };
      statistics?: Array<{ name?: string; displayValue?: string }>;
    }>;
  };
  predictor?: {
    homeTeam?: { gameProjection?: string | number };
    awayTeam?: { gameProjection?: string | number };
  };
  header?: {
    competitions?: Array<{
      competitors?: Array<{
        id?: string;
        homeAway?: string;
        score?: string | number;
        team?: { id?: string; displayName?: string };
      }>;
    }>;
  };
}

async function fetchTeamRosterDetailed(
  sportPath: 'soccer' | 'basketball',
  leagueSlug: string,
  teamId: string | undefined
): Promise<RosterPlayerEntry[]> {
  if (!teamId) return [];
  const key = `${sportPath}:${leagueSlug}:${teamId}`;
  const cached = teamRosterCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < 30 * 60 * 1000) {
    return cached.players;
  }

  const json = await fetchJsonSafe<{
    athletes?: Array<{
      id?: string;
      displayName?: string;
      position?: { abbreviation?: string; displayName?: string };
      status?: { type?: string; name?: string; abbreviation?: string };
      injuries?: Array<{
        status?: string;
        type?: { abbreviation?: string; description?: string };
        details?: { type?: string; detail?: string; side?: string; returnDate?: string };
      }>;
      statistics?: {
        splits?: {
          categories?: Array<{
            stats?: Array<{ name?: string; value?: number }>;
          }>;
        };
      };
    }>;
  }>(
    `https://site.web.api.espn.com/apis/site/v2/sports/${sportPath}/${leagueSlug}/teams/${teamId}/roster`,
    4000
  );

  const players: RosterPlayerEntry[] = (json?.athletes || [])
    .filter((a) => Boolean(a.displayName))
    .map((a) => {
      const firstInj = a.injuries?.[0];
      const stRaw = (a.status?.type || a.status?.name || 'active').toLowerCase();
      const injRaw = (firstInj?.status || '').toLowerCase();
      let injuryStatus: 'Accidentat' | 'Incert' | undefined;
      let injuryDetail: string | undefined;

      if (firstInj) {
        const isOut =
          injRaw.includes('out') ||
          injRaw.includes('injur') ||
          firstInj.type?.abbreviation === 'O';
        injuryStatus = isOut ? 'Accidentat' : 'Incert';
        injuryDetail = [
          firstInj.status,
          firstInj.details?.type || firstInj.details?.detail,
          firstInj.details?.returnDate ? `rev. ${firstInj.details.returnDate}` : '',
        ]
          .filter(Boolean)
          .join(' · ');
      } else if (stRaw.includes('injur') || stRaw === 'out') {
        injuryStatus = 'Accidentat';
        injuryDetail = a.status?.name || 'Accidentat';
      }

      const statVals: Record<string, number> = {};
      for (const cat of a.statistics?.splits?.categories || []) {
        for (const s of cat.stats || []) {
          if (s.name && typeof s.value === 'number') {
            statVals[s.name] = s.value;
          }
        }
      }

      const appearances = statVals.appearances ?? 0;
      const subIns = statVals.subIns ?? 0;
      const starts = Math.max(0, appearances - subIns);
      const goals = statVals.totalGoals ?? 0;
      const assists = statVals.goalAssists ?? 0;
      const redCards = statVals.redCards ?? 0;

      const isActive =
        !injuryStatus &&
        stRaw !== 'inactive' &&
        stRaw !== 'suspended' &&
        stRaw !== 'out' &&
        stRaw !== 'injured';

      return {
        id: a.id || '',
        name: a.displayName || '',
        position: a.position?.abbreviation || a.position?.displayName || '',
        isActive,
        appearances,
        subIns,
        starts,
        goals,
        assists,
        redCards,
        injuryStatus,
        injuryDetail,
      };
    });

  if (players.length > 0) {
    teamRosterCache.set(key, { fetchedAt: Date.now(), players });
  }
  return players;
}

async function fetchNbaLeagueInjuries(leagueSlug: string) {
  const cached = nbaLeagueInjuriesCache.get(leagueSlug);
  if (cached && Date.now() - cached.fetchedAt < 10 * 60 * 1000) {
    return cached;
  }

  const byTeamId = new Map<string, PlayerSquadMember[]>();
  const byTeamName = new Map<string, PlayerSquadMember[]>();
  let available = false;

  const json = await fetchJsonSafe<{
    injuries?: Array<{
      id?: string;
      displayName?: string;
      injuries?: Array<{
        status?: string;
        type?: { abbreviation?: string };
        athlete?: {
          displayName?: string;
          position?: { abbreviation?: string };
        };
        details?: {
          type?: string;
          detail?: string;
          side?: string;
          returnDate?: string;
        };
      }>;
    }>;
  }>(`https://site.api.espn.com/apis/site/v2/sports/basketball/${leagueSlug}/injuries`, 4200);

  if (json?.injuries && json.injuries.length > 0) {
    available = true;
    for (const tb of json.injuries) {
      const list: PlayerSquadMember[] = [];
      for (const inj of tb.injuries || []) {
        const nm = inj.athlete?.displayName;
        if (!nm) continue;
        const stLower = (inj.status || '').toLowerCase();
        const isOut = stLower.includes('out') || inj.type?.abbreviation === 'O';
        const desc = [
          inj.status,
          [inj.details?.side, inj.details?.type, inj.details?.detail].filter(Boolean).join(' '),
          inj.details?.returnDate ? `rev. ${inj.details.returnDate}` : '',
        ]
          .filter(Boolean)
          .join(' · ');
        list.push({
          name: nm,
          position: inj.athlete?.position?.abbreviation,
          roleStat: desc || (isOut ? 'Out' : 'Incert'),
          status: isOut ? 'Accidentat' : 'Incert',
        });
      }
      if (tb.id) byTeamId.set(tb.id, list);
      if (tb.displayName) byTeamName.set(tb.displayName.toLowerCase(), list);
    }
  }

  const result = { fetchedAt: Date.now(), available, byTeamId, byTeamName };
  nbaLeagueInjuriesCache.set(leagueSlug, result);
  return result;
}

async function fetchPreviousMatchParticipation(
  sportPath: 'soccer' | 'basketball',
  leagueSlug: string,
  prevEventId: string | undefined,
  teamId: string | undefined,
  teamName: string
): Promise<PrevMatchParticipation | null> {
  if (!prevEventId) return null;
  const key = `${sportPath}:${leagueSlug}:${prevEventId}:${teamId || teamName.toLowerCase()}`;
  const cached = prevMatchLineupCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < 30 * 60 * 1000) {
    return cached.data;
  }

  const sum = await fetchJsonSafe<{
    rosters?: RawSummaryPayload['rosters'];
    boxscore?: {
      players?: Array<{
        team?: { id?: string; displayName?: string };
        statistics?: Array<{
          athletes?: Array<{
            starter?: boolean;
            didNotPlay?: boolean;
            reason?: string;
            athlete?: { displayName?: string };
          }>;
        }>;
      }>;
    };
  }>(
    `https://site.web.api.espn.com/apis/site/v2/sports/${sportPath}/${leagueSlug}/summary?event=${prevEventId}`,
    3800
  );

  let data: PrevMatchParticipation | null = null;
  const targetLower = teamName.toLowerCase();

  if (sportPath === 'soccer' && sum?.rosters) {
    const rEntry = sum.rosters.find(
      (r) =>
        (teamId && r.team?.id === teamId) ||
        (r.team?.displayName || '').toLowerCase() === targetLower ||
        (r.team?.displayName || '').toLowerCase().includes(targetLower) ||
        targetLower.includes((r.team?.displayName || '').toLowerCase())
    );
    if (rEntry?.roster && rEntry.roster.length > 0) {
      const starters = rEntry.roster
        .filter((p) => p.starter && p.athlete?.displayName)
        .map((p) => p.athlete!.displayName!);
      const bench = rEntry.roster
        .filter((p) => !p.starter && p.athlete?.displayName)
        .map((p) => p.athlete!.displayName!);
      data = {
        formation: rEntry.formation || undefined,
        starters,
        played: starters,
        bench,
        dnp: [],
      };
    }
  } else if (sportPath === 'basketball' && sum?.boxscore?.players) {
    const bEntry = sum.boxscore.players.find(
      (p) =>
        (teamId && p.team?.id === teamId) ||
        (p.team?.displayName || '').toLowerCase() === targetLower ||
        (p.team?.displayName || '').toLowerCase().includes(targetLower) ||
        targetLower.includes((p.team?.displayName || '').toLowerCase())
    );
    const athletes = bEntry?.statistics?.[0]?.athletes || [];
    if (athletes.length > 0) {
      const starters = athletes
        .filter((a) => a.starter && !a.didNotPlay && a.athlete?.displayName)
        .map((a) => a.athlete!.displayName!);
      const played = athletes
        .filter((a) => !a.didNotPlay && a.athlete?.displayName)
        .map((a) => a.athlete!.displayName!);
      const dnp = athletes
        .filter((a) => a.didNotPlay && a.athlete?.displayName)
        .map((a) => ({
          name: a.athlete!.displayName!,
          reason: a.reason || 'Nu a jucat',
        }));
      data = { starters, played, bench: [], dnp };
    }
  }

  prevMatchLineupCache.set(key, { fetchedAt: Date.now(), data });
  return data;
}

async function fetchCompletedMatchBoxscore(
  leagueSlug: string,
  eventId: string
): Promise<Map<string, TeamBoxscoreSnapshot> | null> {
  const key = `${leagueSlug}:${eventId}`;
  const cached = eventBoxscoreCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < 30 * 60 * 1000) {
    return cached.teams;
  }

  const json = await fetchJsonSafe<RawSummaryPayload>(
    `https://site.web.api.espn.com/apis/site/v2/sports/soccer/${leagueSlug}/summary?event=${eventId}`,
    4000
  );
  if (!json?.boxscore?.teams?.length) return null;

  const teamsMap = new Map<string, TeamBoxscoreSnapshot>();
  for (const teamBlock of json.boxscore.teams) {
    const tid = teamBlock.team?.id;
    if (!tid || !teamBlock.statistics) continue;
    const statVal = (name: string) => {
      const found = teamBlock.statistics?.find((s) => s.name === name);
      const n = Number(found?.displayValue ?? 'NaN');
      return Number.isFinite(n) ? n : 0;
    };
    teamsMap.set(tid, {
      yellowCards: statVal('yellowCards'),
      redCards: statVal('redCards'),
      fouls: statVal('foulsCommitted'),
      shotsOnTarget: statVal('shotsOnTarget'),
      totalShots: statVal('totalShots'),
      corners: statVal('wonCorners'),
    });
  }

  if (teamsMap.size > 0) {
    eventBoxscoreCache.set(key, { fetchedAt: Date.now(), teams: teamsMap });
  }
  return teamsMap;
}

function parseMatchesAndStat(
  displayValue: string | undefined,
  statKey: 'Goals' | 'Assists'
): { matches: number; count: number } | null {
  if (!displayValue) return null;
  const mMatch = displayValue.match(/Matches:\s*(\d+)/i);
  const sMatch = displayValue.match(new RegExp(`${statKey}:\\s*(\\d+)`, 'i'));
  if (!mMatch || !sMatch) return null;
  const matches = parseInt(mMatch[1], 10);
  const count = parseInt(sMatch[1], 10);
  if (!matches || matches <= 0 || Number.isNaN(count)) return null;
  return { matches, count };
}

function makeMarket(
  id: string,
  category: string,
  label: string,
  probabilityPct: number,
  rationale: string,
  isBestPick = false,
  originalProbabilityPct?: number
): MarketProbability {
  const clamped = clampProb(probabilityPct);
  return {
    id,
    category,
    label,
    probabilityPct: clamped,
    originalProbabilityPct:
      originalProbabilityPct !== undefined ? clampProb(originalProbabilityPct) : clamped,
    previousProbabilityPct: clamped,
    confidenceTier: confidenceFromProb(clamped),
    rationale,
    isBestPick,
  };
}

export async function getFullMatchMarkets(
  match: TrackedMatch
): Promise<MatchFullMarketsPayload> {
  const cached = fullMarketsCache.get(match.id);
  if (cached && Date.now() - cached.fetchedAt < 5 * 60 * 1000) {
    return cached.data;
  }

  const emptyAverages: MatchBoxscoreAverages = {
    sampleGames: 0,
    homeAvgYellowCards: null,
    awayAvgYellowCards: null,
    avgTotalYellowCards: null,
    homeAvgFouls: null,
    awayAvgFouls: null,
    avgTotalFouls: null,
    homeAvgShotsOnTarget: null,
    awayAvgShotsOnTarget: null,
    avgTotalShotsOnTarget: null,
    homeAvgTotalShots: null,
    awayAvgTotalShots: null,
    homeAvgCorners: null,
    awayAvgCorners: null,
    avgTotalCorners: null,
  };

  const kickoffChisinau = formatChisinauDateTime(match.kickoffIso);

  if (match.source === 'manual') {
    const sorted = [...match.outcomes].sort((a, b) => b.probabilityPct - a.probabilityPct);
    return {
      match,
      kickoffChisinau,
      boxscoreAverages: emptyAverages,
      allMarkets: sorted,
      dataSourceNote: 'Meci adăugat manual de utilizator.',
    };
  }

  const eventIdMatch = match.id.match(/(\d+)$/);
  const eventId = eventIdMatch?.[1] || '';

  // Tennis Full Markets
  if (match.sport === 'Tenis') {
    const tour: 'atp' | 'wta' =
      match.leagueSlug === 'atp' || match.league.toLowerCase().includes('atp')
        ? 'atp'
        : 'wta';
    const ranks = await getTennisRankings(tour);
    const p1RankObj =
      (match.homeTeamId ? ranks.byId.get(match.homeTeamId) : undefined) ||
      ranks.byName.get(match.homeStats.name.toLowerCase());
    const p2RankObj =
      (match.awayTeamId ? ranks.byId.get(match.awayTeamId) : undefined) ||
      ranks.byName.get(match.awayStats.name.toLowerCase());

    const parseSeed = (rec: string) => {
      const m = rec.match(/Favorit #(\d+)/i);
      return m ? parseInt(m[1], 10) : null;
    };

    const markets = buildTennisMarkets({
      p1Name: match.homeStats.name,
      p2Name: match.awayStats.name,
      p1Rank: match.homeStats.rank ?? p1RankObj?.rank ?? null,
      p2Rank: match.awayStats.rank ?? p2RankObj?.rank ?? null,
      p1Seed: parseSeed(match.homeStats.record),
      p2Seed: parseSeed(match.awayStats.record),
      tour,
      bestOfSets: 3,
      isLive: match.isLive,
      p1SetsWon: Number(match.homeStats.score ?? 0) || 0,
      p2SetsWon: Number(match.awayStats.score ?? 0) || 0,
    });

    const p1Hist = match.homeTeamId
      ? tennisTournamentHistoryCache.get(match.homeTeamId) || []
      : [];
    const p2Hist = match.awayTeamId
      ? tennisTournamentHistoryCache.get(match.awayTeamId) || []
      : [];

    const toTennisRecent = (name: string, hist: RecentMatchSummary[]): TeamRecentSummary => ({
      teamName: name,
      wins: hist.filter((m) => m.result === 'V').length,
      draws: 0,
      losses: hist.filter((m) => m.result === 'Î').length,
      goalsFor: hist.reduce((s, m) => s + m.goalsFor, 0),
      goalsAgainst: hist.reduce((s, m) => s + m.goalsAgainst, 0),
      matches: hist.slice(0, 10).map((m) => ({
        dateDdMm: m.dateDdMm,
        line: m.line,
        result: m.result,
        scoreStr: m.scoreStr,
        opponentName: m.opponentName,
        competitionTag: m.competitionTag,
      })),
    });

    const tennisH2H: HeadToHeadMatchItem[] = p1Hist
      .filter(
        (m) =>
          (match.awayTeamId && m.opponentId === match.awayTeamId) ||
          m.opponentName.toLowerCase() === match.awayStats.name.toLowerCase()
      )
      .slice(0, 5)
      .map((m) => ({
        dateLabel: m.dateDdMm,
        homeName: match.homeStats.name,
        awayName: match.awayStats.name,
        homeScore: m.goalsFor,
        awayScore: m.goalsAgainst,
        line: m.line,
        competitionTag: m.competitionTag,
      }));

    const tennisPlayerAnalysis: MatchPlayerAnalysis = {
      home: {
        teamName: match.homeStats.name,
        lineupConfirmed: true,
        starters: [
          {
            name: match.homeStats.name,
            position: p1RankObj ? `Loc #${p1RankObj.rank}` : undefined,
            roleStat: p1Hist.length > 0 ? `${p1Hist.filter((x) => x.result === 'V').length}V-${p1Hist.filter((x) => x.result === 'Î').length}Î în turneu` : match.homeStats.record || undefined,
            status: 'Titular',
          },
        ],
        notPlaying: [],
        keyLeaders: [],
        absences: [],
      },
      away: {
        teamName: match.awayStats.name,
        lineupConfirmed: true,
        starters: [
          {
            name: match.awayStats.name,
            position: p2RankObj ? `Loc #${p2RankObj.rank}` : undefined,
            roleStat: p2Hist.length > 0 ? `${p2Hist.filter((x) => x.result === 'V').length}V-${p2Hist.filter((x) => x.result === 'Î').length}Î în turneu` : match.awayStats.record || undefined,
            status: 'Titular',
          },
        ],
        notPlaying: [],
        keyLeaders: [],
        absences: [],
      },
      impactSummary: `Analiză individuală pe clasamentul oficial ${tour.toUpperCase()} și forma recentă în turneu.`,
    };

    const payload: MatchFullMarketsPayload = {
      match,
      kickoffChisinau,
      boxscoreAverages: emptyAverages,
      allMarkets: markets,
      homeForm: toTennisRecent(match.homeStats.name, p1Hist),
      awayForm: toTennisRecent(match.awayStats.name, p2Hist),
      headToHead: tennisH2H,
      playerAnalysis: tennisPlayerAnalysis,
      dataSourceNote: `Date oficiale Tenis ${tour.toUpperCase()} (clasament mondial, tablou turneu și scor live pe seturi ESPN).`,
    };
    fullMarketsCache.set(match.id, { fetchedAt: Date.now(), data: payload });
    return payload;
  }

  // Basketball Full Markets (NBA / FIBA)
  if (match.sport === 'Baschet') {
    const bballSlug = match.leagueSlug || 'nba';
    const summaryUrl = eventId
      ? `https://site.web.api.espn.com/apis/site/v2/sports/basketball/${bballSlug}/summary?event=${eventId}`
      : '';
    const summary = summaryUrl
      ? await fetchJsonSafe<RawSummaryPayload>(summaryUrl, 4500)
      : null;

    const headerComps = summary?.header?.competitions?.[0]?.competitors || [];
    const headerHome = headerComps.find((c) => c.homeAway === 'home');
    const headerAway = headerComps.find((c) => c.homeAway === 'away');
    const resolvedMatch: TrackedMatch = {
      ...match,
      homeTeamId: match.homeTeamId || headerHome?.team?.id || headerHome?.id,
      awayTeamId: match.awayTeamId || headerAway?.team?.id || headerAway?.id,
    };

    const matchTeam = (candidateName: string | undefined, targetName: string, candidateId: string | undefined, targetId: string | undefined) => {
      if (targetId && candidateId && targetId === candidateId) return true;
      const a = (candidateName || '').toLowerCase();
      const b = targetName.toLowerCase();
      return Boolean(a && b && (a === b || a.includes(b) || b.includes(a)));
    };

    const homeLastBballEv = (summary?.lastFiveGames || []).find((g) =>
      matchTeam(g.team?.displayName, resolvedMatch.homeStats.name, g.team?.id, resolvedMatch.homeTeamId)
    )?.events?.[0]?.id;
    const awayLastBballEv = (summary?.lastFiveGames || []).find((g) =>
      matchTeam(g.team?.displayName, resolvedMatch.awayStats.name, g.team?.id, resolvedMatch.awayTeamId)
    )?.events?.[0]?.id;

    const [
      homeTeamStatsJson,
      awayTeamStatsJson,
      homeDeep,
      awayDeep,
      headToHead,
      homeNbaRoster,
      awayNbaRoster,
      nbaLeagueInj,
      homePrevBball,
      awayPrevBball,
    ] = await Promise.all([
      resolvedMatch.homeTeamId
        ? fetchJsonSafe<{
            results?: { stats?: { categories?: Array<{ stats?: Array<{ name?: string; value?: number }> }> } };
          }>(
            `https://site.web.api.espn.com/apis/site/v2/sports/basketball/${bballSlug}/teams/${resolvedMatch.homeTeamId}/statistics`,
            4500
          )
        : Promise.resolve(null),
      resolvedMatch.awayTeamId
        ? fetchJsonSafe<{
            results?: { stats?: { categories?: Array<{ stats?: Array<{ name?: string; value?: number }> }> } };
          }>(
            `https://site.web.api.espn.com/apis/site/v2/sports/basketball/${bballSlug}/teams/${resolvedMatch.awayTeamId}/statistics`,
            4500
          )
        : Promise.resolve(null),
      resolvedMatch.homeTeamId
        ? fetchTeamDeepForm(resolvedMatch.homeTeamId, resolvedMatch.homeStats.name, 'Baschet', bballSlug)
        : Promise.resolve(null),
      resolvedMatch.awayTeamId
        ? fetchTeamDeepForm(resolvedMatch.awayTeamId, resolvedMatch.awayStats.name, 'Baschet', bballSlug)
        : Promise.resolve(null),
      fetchHeadToHead5(resolvedMatch),
      fetchTeamRosterDetailed('basketball', bballSlug, resolvedMatch.homeTeamId),
      fetchTeamRosterDetailed('basketball', bballSlug, resolvedMatch.awayTeamId),
      fetchNbaLeagueInjuries(bballSlug),
      fetchPreviousMatchParticipation(
        'basketball',
        bballSlug,
        homeLastBballEv,
        resolvedMatch.homeTeamId,
        resolvedMatch.homeStats.name
      ),
      fetchPreviousMatchParticipation(
        'basketball',
        bballSlug,
        awayLastBballEv,
        resolvedMatch.awayTeamId,
        resolvedMatch.awayStats.name
      ),
    ]);

    const extractNbaStat = (
      json: { results?: { stats?: { categories?: Array<{ stats?: Array<{ name?: string; value?: number }> }> } } } | null,
      statName: string
    ): number | null => {
      for (const cat of json?.results?.stats?.categories || []) {
        const hit = cat.stats?.find((s) => s.name === statName);
        if (hit && typeof hit.value === 'number') return hit.value;
      }
      return null;
    };

    const homeAvgFouls = extractNbaStat(homeTeamStatsJson, 'avgFouls');
    const awayAvgFouls = extractNbaStat(awayTeamStatsJson, 'avgFouls');
    const homePpg = extractNbaStat(homeTeamStatsJson, 'avgPoints');
    const awayPpg = extractNbaStat(awayTeamStatsJson, 'avgPoints');

    const homeWinPctRecord = parseRecordGoalsFallback(match.homeStats.record).winPct;
    const awayWinPctRecord = parseRecordGoalsFallback(match.awayStats.record).winPct;
    const predHomeRaw = Number(summary?.predictor?.homeTeam?.gameProjection ?? NaN);
    let probHomeWin = Number.isFinite(predHomeRaw)
      ? clampProb(predHomeRaw)
      : clampProb(52 + (homeWinPctRecord - awayWinPctRecord) * 45);

    // Analyze NBA players, leaders & official ESPN injury report + roster + last game participation
    const extractNbaPlayerSide = (
      teamName: string,
      teamId: string | undefined,
      teamRoster: RosterPlayerEntry[],
      prevPart: PrevMatchParticipation | null
    ): { ctx: TeamPlayersContext; winPenalty: number; ptsPenalty: number; outNames: Set<string> } => {
      const injBlock = (summary?.injuries || []).find((ib) =>
        matchTeam(ib.team?.displayName, teamName, ib.team?.id, teamId)
      );
      const leaderBlock = (summary?.leaders || []).find((lb) =>
        matchTeam(lb.team?.displayName, teamName, lb.team?.id, teamId)
      );
      const leagueTeamInj =
        (teamId ? nbaLeagueInj.byTeamId.get(teamId) : undefined) ||
        nbaLeagueInj.byTeamName.get(teamName.toLowerCase()) ||
        [];

      const absencesMap = new Map<string, PlayerSquadMember>();
      const outNames = new Set<string>();
      const uncertainNames = new Set<string>();

      // 1. Official League Injury Report (full body part & return date)
      for (const li of leagueTeamInj) {
        const key = li.name.toLowerCase();
        if (li.status === 'Accidentat') outNames.add(key);
        else uncertainNames.add(key);
        absencesMap.set(key, li);
      }

      // 2. Match summary injury block
      for (const inj of injBlock?.injuries || []) {
        const pName = inj.athlete?.displayName;
        if (!pName) continue;
        const stLower = (inj.status || '').toLowerCase();
        const isOut = stLower.includes('out') || inj.type?.abbreviation === 'O';
        const status: PlayerSquadMember['status'] = isOut ? 'Accidentat' : 'Incert';
        const key = pName.toLowerCase();
        if (isOut) {
          outNames.add(key);
          uncertainNames.delete(key);
        } else if (!outNames.has(key)) {
          uncertainNames.add(key);
        }
        if (!absencesMap.has(key)) {
          absencesMap.set(key, {
            name: pName,
            position: inj.athlete?.position?.abbreviation,
            roleStat: [inj.status, inj.details?.type].filter(Boolean).join(' · '),
            status,
          });
        }
      }

      // 3. Roster-level injuries
      for (const rp of teamRoster) {
        if (!rp.injuryStatus) continue;
        const key = rp.name.toLowerCase();
        if (rp.injuryStatus === 'Accidentat') {
          outNames.add(key);
          uncertainNames.delete(key);
        } else if (!outNames.has(key)) {
          uncertainNames.add(key);
        }
        if (!absencesMap.has(key)) {
          absencesMap.set(key, {
            name: rp.name,
            position: rp.position || undefined,
            roleStat: rp.injuryDetail || rp.injuryStatus,
            status: rp.injuryStatus,
          });
        }
      }

      // 4. Last-match DNP with medical reason (only if not already listed)
      const dnpByName = new Map<string, string>();
      for (const d of prevPart?.dnp || []) {
        dnpByName.set(d.name.toLowerCase(), d.reason);
      }

      const absences = Array.from(absencesMap.values());
      const injuryReportAvailable =
        nbaLeagueInj.available ||
        (summary?.injuries?.length ?? 0) > 0 ||
        teamRoster.some((p) => Boolean(p.injuryStatus));

      const keyLeaders: PlayerSquadMember[] = [];
      const leaderVals = new Map<string, number>();
      const leaderStatMap = new Map<string, string>();
      for (const cat of leaderBlock?.leaders || []) {
        const top = cat.leaders?.[0];
        if (!top?.athlete?.displayName) continue;
        const pName = top.athlete.displayName;
        const val = typeof top.value === 'number' ? round1(top.value) : null;
        if (cat.name === 'pointsPerGame' && val !== null) {
          leaderVals.set(pName.toLowerCase(), val);
        }
        const statLabel =
          cat.name === 'pointsPerGame' && val !== null
            ? `${val} PPG`
            : cat.name === 'assistsPerGame' && val !== null
            ? `${val} APG`
            : cat.name === 'reboundsPerGame' && val !== null
            ? `${val} RPG`
            : top.shortDisplayValue || top.displayValue || '';
        if (!leaderStatMap.has(pName.toLowerCase())) {
          leaderStatMap.set(pName.toLowerCase(), statLabel);
        }
        const isOut = outNames.has(pName.toLowerCase());
        const isUncertain = uncertainNames.has(pName.toLowerCase());
        keyLeaders.push({
          name: pName,
          position: top.athlete.position?.abbreviation,
          roleStat: statLabel,
          status: isOut ? 'Accidentat' : isUncertain ? 'Incert' : 'Lider',
        });
      }

      let winPenalty = 0;
      let ptsPenalty = 0;
      for (const ab of absences) {
        const key = ab.name.toLowerCase();
        const ppgVal = leaderVals.get(key) ?? 0;
        if (ab.status === 'Accidentat') {
          winPenalty += ppgVal >= 18 ? 6.5 : 2.0;
          ptsPenalty += ppgVal >= 18 ? 4.5 : 1.5;
        } else {
          winPenalty += ppgVal >= 18 ? 2.2 : 0.8;
          ptsPenalty += ppgVal >= 18 ? 1.5 : 0.5;
        }
      }
      winPenalty = Math.min(14, winPenalty);
      ptsPenalty = Math.min(9, ptsPenalty);

      // Build playing vs not-playing strictly from roster + last-game starters/played/DNP + injury verification
      const prevStarterSet = new Set((prevPart?.starters || []).map((n) => n.toLowerCase()));
      const prevPlayedSet = new Set((prevPart?.played || []).map((n) => n.toLowerCase()));
      const posByName = new Map(teamRoster.map((rp) => [rp.name.toLowerCase(), rp.position]));

      const playingList: PlayerSquadMember[] = [];
      const notPlayingList: PlayerSquadMember[] = [...absences];
      const addedPlaying = new Set<string>();
      const addedNotPlaying = new Set<string>(absences.map((a) => a.name.toLowerCase()));

      // Add verified healthy last-match starters first
      for (const stName of prevPart?.starters || []) {
        const key = stName.toLowerCase();
        if (outNames.has(key) || uncertainNames.has(key) || addedPlaying.has(key)) continue;
        addedPlaying.add(key);
        playingList.push({
          name: stName,
          position: posByName.get(key) || undefined,
          roleStat: leaderStatMap.get(key) || 'Titular ultimul meci',
          status: 'Titular',
        });
      }

      // Add healthy rotation players who played last match
      for (const plName of prevPart?.played || []) {
        const key = plName.toLowerCase();
        if (outNames.has(key) || uncertainNames.has(key) || addedPlaying.has(key)) continue;
        addedPlaying.add(key);
        playingList.push({
          name: plName,
          position: posByName.get(key) || undefined,
          roleStat: leaderStatMap.get(key) || 'Rotație activă',
          status: 'Activ',
        });
      }

      // Check remaining roster players (healthy vs inactive/DNP)
      for (const rp of teamRoster) {
        const key = rp.name.toLowerCase();
        if (addedNotPlaying.has(key) || outNames.has(key) || uncertainNames.has(key)) continue;
        const dnpReason = dnpByName.get(key);
        if (!rp.isActive || (dnpReason && !prevPlayedSet.has(key))) {
          addedNotPlaying.add(key);
          notPlayingList.push({
            name: rp.name,
            position: rp.position || undefined,
            roleStat: dnpReason || 'Inactiv în lot',
            status: 'Nu joacă',
          });
          continue;
        }
        if (!addedPlaying.has(key)) {
          addedPlaying.add(key);
          playingList.push({
            name: rp.name,
            position: rp.position || undefined,
            roleStat: leaderStatMap.get(key) || (prevStarterSet.has(key) ? 'Titular' : 'Lot activ'),
            status: 'Activ',
          });
        }
      }

      return {
        ctx: {
          teamName,
          lineupConfirmed: false,
          injuryReportAvailable,
          starters: playingList.slice(0, 15),
          notPlaying: notPlayingList.slice(0, 12),
          keyLeaders,
          absences: absences.slice(0, 12),
          attackBoostPct: Math.round(-winPenalty * 10) / 10,
        },
        winPenalty,
        ptsPenalty,
        outNames,
      };
    };

    const nbaHomeSide = extractNbaPlayerSide(
      match.homeStats.name,
      resolvedMatch.homeTeamId,
      homeNbaRoster,
      homePrevBball
    );
    const nbaAwaySide = extractNbaPlayerSide(
      match.awayStats.name,
      resolvedMatch.awayTeamId,
      awayNbaRoster,
      awayPrevBball
    );

    probHomeWin = clampProb(probHomeWin - nbaHomeSide.winPenalty + nbaAwaySide.winPenalty);
    const probAwayWin = clampProb(100 - probHomeWin);

    let expectedTotalPts =
      homePpg !== null && awayPpg !== null
        ? homePpg + awayPpg
        : 218 + ((homeWinPctRecord + awayWinPctRecord) / 2 - 0.5) * 14;
    expectedTotalPts = Math.max(185, expectedTotalPts - nbaHomeSide.ptsPenalty - nbaAwaySide.ptsPenalty);

    const hScoreLive = Number(match.homeStats.score ?? 0) || 0;
    const aScoreLive = Number(match.awayStats.score ?? 0) || 0;
    const liveDiffNba = hScoreLive - aScoreLive;

    const markets: MarketProbability[] = [
      makeMarket(
        'nba-w1',
        'Wins & Early Payout',
        `Câștigător meci (incl. OT): ${match.homeStats.name}`,
        probHomeWin,
        `Bilanț ${match.homeStats.record || 'N/A'} + teren propriu & lot disponibil`
      ),
      makeMarket(
        'nba-w2',
        'Wins & Early Payout',
        `Câștigător meci (incl. OT): ${match.awayStats.name}`,
        probAwayWin,
        `Bilanț oficial ${match.awayStats.record || 'N/A'} & lot disponibil`
      ),
      makeMarket(
        'nba-ep10-home',
        'Wins & Early Payout',
        `Early Payout (+10 puncte avans): ${match.homeStats.name}`,
        match.isLive && liveDiffNba >= 10 ? 99 : clampProb(probHomeWin * 0.96 + 10),
        `Plată anticipată la avantaj de 10+ puncte oricând`
      ),
      makeMarket(
        'nba-ep15-home',
        'Wins & Early Payout',
        `Early Payout (+15 puncte avans): ${match.homeStats.name}`,
        match.isLive && liveDiffNba >= 15 ? 99 : clampProb(probHomeWin * 0.84 + 4),
        `Plată anticipată la avantaj de 15+ puncte oricând`
      ),
      makeMarket(
        'nba-ep1',
        'Wins & Early Payout',
        `Early Payout (+20 puncte avans): ${match.homeStats.name}`,
        match.isLive && liveDiffNba >= 20 ? 99 : clampProb(probHomeWin * 0.68),
        `Plată anticipată la avantaj de 20+ puncte oricând`
      ),
      makeMarket(
        'nba-ep10-away',
        'Wins & Early Payout',
        `Early Payout (+10 puncte avans): ${match.awayStats.name}`,
        match.isLive && -liveDiffNba >= 10 ? 99 : clampProb(probAwayWin * 0.96 + 10),
        `Plată anticipată la avantaj de 10+ puncte oricând`
      ),
      makeMarket(
        'nba-ep15-away',
        'Wins & Early Payout',
        `Early Payout (+15 puncte avans): ${match.awayStats.name}`,
        match.isLive && -liveDiffNba >= 15 ? 99 : clampProb(probAwayWin * 0.84 + 4),
        `Plată anticipată la avantaj de 15+ puncte oricând`
      ),
      makeMarket(
        'nba-ep2',
        'Wins & Early Payout',
        `Early Payout (+20 puncte avans): ${match.awayStats.name}`,
        match.isLive && -liveDiffNba >= 20 ? 99 : clampProb(probAwayWin * 0.68),
        `Plată anticipată la avantaj de 20+ puncte oricând`
      ),
      makeMarket(
        'nba-o210',
        'Total Puncte',
        'Total Peste 210.5 Puncte',
        (1 - normalCdf(210.5, expectedTotalPts, 14)) * 100,
        `Proiecție oficială: ${round1(expectedTotalPts)} puncte combinate`
      ),
      makeMarket(
        'nba-o218',
        'Total Puncte',
        'Total Peste 218.5 Puncte',
        (1 - normalCdf(218.5, expectedTotalPts, 14)) * 100,
        `Proiecție oficială: ${round1(expectedTotalPts)} puncte combinate`
      ),
      makeMarket(
        'nba-u230',
        'Total Puncte',
        'Total Sub 230.5 Puncte',
        normalCdf(230.5, expectedTotalPts, 14) * 100,
        `Proiecție oficială: ${round1(expectedTotalPts)} puncte combinate`
      ),
      makeMarket(
        'nba-hhome',
        'Handicap',
        `${match.homeStats.name} +6.5 Handicap`,
        clampProb(probHomeWin + 16),
        `Avantaj +6.5 puncte față de proiecția de victorie`
      ),
      makeMarket(
        'nba-haway',
        'Handicap',
        `${match.awayStats.name} +6.5 Handicap`,
        clampProb(probAwayWin + 16),
        `Avantaj +6.5 puncte față de proiecția de victorie`
      ),
    ];

    if (homeAvgFouls !== null && awayAvgFouls !== null) {
      const avgTotalFouls = round1(homeAvgFouls + awayAvgFouls);
      markets.push(
        makeMarket(
          'nba-foul-o38',
          'Faulturi',
          'Peste 38.5 Faulturi Totale',
          (1 - normalCdf(38.5, avgTotalFouls, 5.2)) * 100,
          `Medie oficială NBA: ${avgTotalFouls} faulturi/meci (${round1(homeAvgFouls)} + ${round1(awayAvgFouls)})`
        ),
        makeMarket(
          'nba-foul-u44',
          'Faulturi',
          'Sub 44.5 Faulturi Totale',
          normalCdf(44.5, avgTotalFouls, 5.2) * 100,
          `Medie oficială NBA: ${avgTotalFouls} faulturi/meci`
        )
      );
    }

    const allNbaOut = new Set([...nbaHomeSide.outNames, ...nbaAwaySide.outNames]);

    // Real NBA player leaders (Points, Assists & Rebounds), skipping Out players
    for (const teamBlock of summary?.leaders || []) {
      const teamName = teamBlock.team?.displayName || '';
      const ptsLeader = teamBlock.leaders?.find((l) => l.name === 'pointsPerGame')?.leaders?.[0];
      if (
        ptsLeader?.athlete?.displayName &&
        typeof ptsLeader.value === 'number' &&
        !allNbaOut.has(ptsLeader.athlete.displayName.toLowerCase())
      ) {
        const ppg = ptsLeader.value;
        const line = Math.max(12.5, Math.floor(ppg - 3) + 0.5);
        markets.push(
          makeMarket(
            `nba-pts-${ptsLeader.athlete.id || teamName}`,
            'Marcatori & Asisturi',
            `${ptsLeader.athlete.displayName} Peste ${line} Puncte`,
            (1 - normalCdf(line, ppg, 6.2)) * 100,
            `${teamName} · Medie oficială sezon: ${round1(ppg)} PPG (activ în lot)`
          )
        );
      }
      const astLeader = teamBlock.leaders?.find((l) => l.name === 'assistsPerGame')?.leaders?.[0];
      if (
        astLeader?.athlete?.displayName &&
        typeof astLeader.value === 'number' &&
        !allNbaOut.has(astLeader.athlete.displayName.toLowerCase())
      ) {
        const apg = astLeader.value;
        const line = Math.max(3.5, Math.floor(apg - 1) + 0.5);
        markets.push(
          makeMarket(
            `nba-ast-${astLeader.athlete.id || teamName}`,
            'Marcatori & Asisturi',
            `${astLeader.athlete.displayName} Peste ${line} Asisturi`,
            (1 - normalCdf(line, apg, 2.3)) * 100,
            `${teamName} · Medie oficială sezon: ${round1(apg)} APG (activ în lot)`
          )
        );
      }
    }

    for (const mkt of markets) {
      mkt.probabilityPct = calibrationEngine.calibrateProbability({
        sport: 'Baschet',
        leagueSlug: bballSlug,
        label: mkt.label,
        rawProbPct: mkt.probabilityPct,
      });
      mkt.confidenceTier = confidenceFromProb(mkt.probabilityPct);
      mkt.isBestPick = false;
    }
    markets.sort((a, b) => b.probabilityPct - a.probabilityPct);
    const bestNonWin = markets.find((m) => m.probabilityPct < 98) || markets[0];
    if (bestNonWin) bestNonWin.isBestPick = true;

    const totalOutNba = nbaHomeSide.ctx.absences.length + nbaAwaySide.ctx.absences.length;
    const nbaImpactSummary =
      totalOutNba > 0
        ? `Probabilitățile și totalul de puncte (${round1(expectedTotalPts)} pct) au fost ajustate pe baza liderilor activi și a celor ${totalOutNba} jucători accidentați/incerți din raportul oficial.`
        : `Analiză pe baza liderilor activi de puncte/asisturi și fără absențe majore raportate oficial.`;

    const payload: MatchFullMarketsPayload = {
      match,
      kickoffChisinau,
      boxscoreAverages: {
        ...emptyAverages,
        homeAvgFouls: homeAvgFouls ? round1(homeAvgFouls) : null,
        awayAvgFouls: awayAvgFouls ? round1(awayAvgFouls) : null,
        avgTotalFouls:
          homeAvgFouls !== null && awayAvgFouls !== null
            ? round1(homeAvgFouls + awayAvgFouls)
            : null,
      },
      allMarkets: markets,
      homeForm: toTeamRecentSummary(homeDeep),
      awayForm: toTeamRecentSummary(awayDeep),
      headToHead,
      playerAnalysis: {
        home: nbaHomeSide.ctx,
        away: nbaAwaySide.ctx,
        impactSummary: nbaImpactSummary,
      },
      dataSourceNote: 'Statistici oficiale NBA (ESPN Teams, Leaders & Injury Report).',
    };
    fullMarketsCache.set(match.id, { fetchedAt: Date.now(), data: payload });
    return payload;
  }

  // Football Full Markets with real ESPN Summary + Lineups/Players + Last-Games Boxscores
  const leagueSlug = match.leagueSlug || 'eng.1';
  const [standings, summary] = await Promise.all([
    getSoccerStandings(leagueSlug),
    eventId
      ? fetchJsonSafe<RawSummaryPayload>(
          `https://site.web.api.espn.com/apis/site/v2/sports/soccer/${leagueSlug}/summary?event=${eventId}`,
          4500
        )
      : Promise.resolve(null),
  ]);

  const headerComps = summary?.header?.competitions?.[0]?.competitors || [];
  const headerHome = headerComps.find((c) => c.homeAway === 'home');
  const headerAway = headerComps.find((c) => c.homeAway === 'away');
  const resolvedFootballMatch: TrackedMatch = {
    ...match,
    homeTeamId: match.homeTeamId || headerHome?.team?.id || headerHome?.id,
    awayTeamId: match.awayTeamId || headerAway?.team?.id || headerAway?.id,
  };

  const homeLastSoccerEv = (summary?.lastFiveGames || []).find(
    (g) =>
      (resolvedFootballMatch.homeTeamId && g.team?.id === resolvedFootballMatch.homeTeamId) ||
      (g.team?.displayName || '').toLowerCase() === resolvedFootballMatch.homeStats.name.toLowerCase()
  )?.events?.[0]?.id;
  const awayLastSoccerEv = (summary?.lastFiveGames || []).find(
    (g) =>
      (resolvedFootballMatch.awayTeamId && g.team?.id === resolvedFootballMatch.awayTeamId) ||
      (g.team?.displayName || '').toLowerCase() === resolvedFootballMatch.awayStats.name.toLowerCase()
  )?.events?.[0]?.id;

  const [
    homeDeep,
    awayDeep,
    headToHead,
    homeRosterList,
    awayRosterList,
    homePrevSoccer,
    awayPrevSoccer,
  ] = await Promise.all([
    resolvedFootballMatch.homeTeamId
      ? fetchTeamDeepForm(
          resolvedFootballMatch.homeTeamId,
          resolvedFootballMatch.homeStats.name,
          'Fotbal',
          leagueSlug
        )
      : Promise.resolve(null),
    resolvedFootballMatch.awayTeamId
      ? fetchTeamDeepForm(
          resolvedFootballMatch.awayTeamId,
          resolvedFootballMatch.awayStats.name,
          'Fotbal',
          leagueSlug
        )
      : Promise.resolve(null),
    fetchHeadToHead5(resolvedFootballMatch),
    fetchTeamRosterDetailed('soccer', leagueSlug, resolvedFootballMatch.homeTeamId),
    fetchTeamRosterDetailed('soccer', leagueSlug, resolvedFootballMatch.awayTeamId),
    fetchPreviousMatchParticipation(
      'soccer',
      leagueSlug,
      homeLastSoccerEv,
      resolvedFootballMatch.homeTeamId,
      resolvedFootballMatch.homeStats.name
    ),
    fetchPreviousMatchParticipation(
      'soccer',
      leagueSlug,
      awayLastSoccerEv,
      resolvedFootballMatch.awayTeamId,
      resolvedFootballMatch.awayStats.name
    ),
  ]);

  // Extract official Soccer Lineups, Leaders & Injuries and compute per-team attacking boost
  const buildSoccerPlayerSide = (
    side: 'home' | 'away',
    teamName: string,
    teamId: string | undefined,
    fallbackSquad: RosterPlayerEntry[],
    prevPart: PrevMatchParticipation | null
  ): {
    ctx: TeamPlayersContext;
    attackBoost: number;
    starterNames: Set<string>;
    benchNames: Set<string>;
  } => {
    const rosterEntry = (summary?.rosters || []).find(
      (r) =>
        r.homeAway === side ||
        (teamId && r.team?.id === teamId) ||
        (r.team?.displayName || '').toLowerCase() === teamName.toLowerCase()
    );
    const rawLineup = rosterEntry?.roster || [];
    const confirmedStarters = rawLineup.filter((p) => p.starter && p.athlete?.displayName);
    const confirmedBench = rawLineup.filter((p) => !p.starter && p.athlete?.displayName);
    const lineupConfirmed = confirmedStarters.length >= 7;

    const starterNames = new Set<string>(
      confirmedStarters
        .map((p) => (p.athlete?.displayName || '').toLowerCase())
        .filter(Boolean)
    );
    const benchNames = new Set<string>(
      confirmedBench
        .map((p) => (p.athlete?.displayName || '').toLowerCase())
        .filter(Boolean)
    );

    const injBlock = (summary?.injuries || []).find(
      (ib) =>
        (teamId && ib.team?.id === teamId) ||
        (ib.team?.displayName || '').toLowerCase() === teamName.toLowerCase()
    );
    const absencesMap = new Map<string, PlayerSquadMember>();
    const injuredNames = new Set<string>();
    for (const inj of injBlock?.injuries || []) {
      const nm = inj.athlete?.displayName;
      if (!nm) continue;
      const key = nm.toLowerCase();
      injuredNames.add(key);
      absencesMap.set(key, {
        name: nm,
        position: inj.athlete?.position?.abbreviation,
        roleStat: [inj.status, inj.details?.type].filter(Boolean).join(' · ') || 'Accidentat',
        status: (inj.status || '').toLowerCase().includes('out') ? 'Accidentat' : 'Incert',
      });
    }
    for (const rp of fallbackSquad) {
      if (!rp.injuryStatus) continue;
      const key = rp.name.toLowerCase();
      injuredNames.add(key);
      if (!absencesMap.has(key)) {
        absencesMap.set(key, {
          name: rp.name,
          position: rp.position || undefined,
          roleStat: rp.injuryDetail || rp.injuryStatus,
          status: rp.injuryStatus,
        });
      }
    }
    const absences = Array.from(absencesMap.values());
    const injuryReportAvailable =
      (summary?.injuries || []).some((ib) => (ib.injuries?.length ?? 0) > 0) ||
      fallbackSquad.some((p) => Boolean(p.injuryStatus));

    const leaderBlock = (summary?.leaders || []).find(
      (lb) =>
        (teamId && lb.team?.id === teamId) ||
        (lb.team?.displayName || '').toLowerCase() === teamName.toLowerCase()
    );
    const goalLeaders = leaderBlock?.leaders?.find((l) => l.name === 'goalsLeaders')?.leaders || [];
    const assistLeaders = leaderBlock?.leaders?.find((l) => l.name === 'assistsLeaders')?.leaders || [];

    const keyLeaders: PlayerSquadMember[] = [];
    let topScorerRateSum = 0;
    let starterBonus = 0;

    for (const p of goalLeaders.slice(0, 3)) {
      const nm = p.athlete?.displayName;
      if (!nm) continue;
      const parsed = parseMatchesAndStat(p.displayValue, 'Goals');
      const rate = parsed ? parsed.count / parsed.matches : 0;
      topScorerRateSum += rate;
      const isStarter = lineupConfirmed && starterNames.has(nm.toLowerCase());
      const isBenchedOrOut =
        injuredNames.has(nm.toLowerCase()) ||
        (lineupConfirmed && !starterNames.has(nm.toLowerCase()));
      if (isStarter) starterBonus += 0.035;
      else if (isBenchedOrOut) starterBonus -= 0.055;

      keyLeaders.push({
        name: nm,
        position: p.athlete?.position?.abbreviation,
        roleStat: parsed ? `${parsed.count} goluri / ${parsed.matches} meciuri` : p.displayValue,
        status: injuredNames.has(nm.toLowerCase())
          ? 'Accidentat'
          : isStarter
          ? 'Titular'
          : lineupConfirmed
          ? 'Rezervă'
          : 'Lider',
      });
    }

    for (const p of assistLeaders.slice(0, 2)) {
      const nm = p.athlete?.displayName;
      if (!nm || keyLeaders.some((k) => k.name.toLowerCase() === nm.toLowerCase())) continue;
      const parsed = parseMatchesAndStat(p.displayValue, 'Assists');
      const isStarter = lineupConfirmed && starterNames.has(nm.toLowerCase());
      if (lineupConfirmed && !starterNames.has(nm.toLowerCase())) starterBonus -= 0.025;
      keyLeaders.push({
        name: nm,
        position: p.athlete?.position?.abbreviation,
        roleStat: parsed ? `${parsed.count} asisturi / ${parsed.matches} meciuri` : p.displayValue,
        status: injuredNames.has(nm.toLowerCase())
          ? 'Accidentat'
          : isStarter
          ? 'Titular'
          : lineupConfirmed
          ? 'Rezervă'
          : 'Lider',
      });
    }

    // Center top scorers' production relative to typical league club (sum of top-3 rates ~ 0.95)
    const scorerRateAdj = goalLeaders.length > 0 ? (topScorerRateSum - 0.9) * 0.06 : 0;
    const attackBoost = Math.min(1.13, Math.max(0.87, 1 + scorerRateAdj + starterBonus));

    const rosterByName = new Map(fallbackSquad.map((rp) => [rp.name.toLowerCase(), rp]));
    const formatPlayerStat = (rp: RosterPlayerEntry | undefined, fallbackLabel?: string): string | undefined => {
      if (!rp) return fallbackLabel;
      if (rp.appearances <= 0) return '0 meciuri jucate';
      const parts = [`${rp.appearances} mj`];
      if (rp.goals > 0) parts.push(`${rp.goals}G`);
      if (rp.assists > 0) parts.push(`${rp.assists}A`);
      return parts.join(' · ');
    };

    const starters: PlayerSquadMember[] = lineupConfirmed
      ? confirmedStarters.slice(0, 11).map((p) => {
          const nm = p.athlete?.displayName || '';
          const rp = rosterByName.get(nm.toLowerCase());
          return {
            name: nm,
            position: p.position?.abbreviation || p.position?.displayName || rp?.position,
            roleStat: formatPlayerStat(rp),
            status: 'Titular' as const,
          };
        })
      : (() => {
          const list: PlayerSquadMember[] = [];
          const used = new Set<string>();

          // 1. Prefer real starting XI from their last official match (healthy & active)
          for (const stName of prevPart?.starters || []) {
            const key = stName.toLowerCase();
            const rp = rosterByName.get(key);
            if (injuredNames.has(key) || (rp && !rp.isActive) || used.has(key)) continue;
            used.add(key);
            list.push({
              name: stName,
              position: rp?.position || undefined,
              roleStat:
                rp && rp.appearances > 0
                  ? formatPlayerStat(rp)
                  : 'Titular ultimul meci',
              status: 'Activ',
            });
          }

          // 2. Fill up to 11 with highest real-starts players (1 GK + outfielders with appearances > 0)
          if (list.length < 11) {
            const healthyWithApps = fallbackSquad
              .filter(
                (p) =>
                  p.isActive &&
                  !injuredNames.has(p.name.toLowerCase()) &&
                  !used.has(p.name.toLowerCase()) &&
                  p.appearances > 0
              )
              .sort((a, b) => b.starts - a.starts || (b.goals + b.assists) - (a.goals + a.assists));

            const hasGk = list.some((p) => p.position === 'G' || p.position === 'GK');
            if (!hasGk) {
              const topGk = healthyWithApps.find((p) => p.position === 'G' || p.position === 'GK');
              if (topGk) {
                used.add(topGk.name.toLowerCase());
                list.unshift({
                  name: topGk.name,
                  position: topGk.position,
                  roleStat: formatPlayerStat(topGk),
                  status: 'Activ',
                });
              }
            }

            for (const p of healthyWithApps) {
              if (list.length >= 11) break;
              const key = p.name.toLowerCase();
              if (used.has(key)) continue;
              if (p.position === 'G' || p.position === 'GK') continue; // avoid multiple GKs in starting XI
              used.add(key);
              list.push({
                name: p.name,
                position: p.position,
                roleStat: formatPlayerStat(p),
                status: 'Activ',
              });
            }
          }

          return list.slice(0, 11);
        })();

    const starterSetForSplit = new Set(starters.map((s) => s.name.toLowerCase()));
    const prevBenchSet = new Set((prevPart?.bench || []).map((n) => n.toLowerCase()));
    const notPlaying: PlayerSquadMember[] = [];
    const addedNotPlaying = new Set<string>();

    for (const ab of absences) {
      const key = ab.name.toLowerCase();
      if (addedNotPlaying.has(key)) continue;
      addedNotPlaying.add(key);
      notPlaying.push(ab);
    }

    if (lineupConfirmed) {
      for (const b of confirmedBench) {
        const nm = b.athlete?.displayName;
        if (!nm) continue;
        const key = nm.toLowerCase();
        if (addedNotPlaying.has(key) || starterSetForSplit.has(key)) continue;
        addedNotPlaying.add(key);
        const rp = rosterByName.get(key);
        notPlaying.push({
          name: nm,
          position: b.position?.abbreviation || b.position?.displayName || rp?.position,
          roleStat: formatPlayerStat(rp, 'Pe bancă'),
          status: 'Rezervă',
        });
      }
      for (const rp of fallbackSquad) {
        const key = rp.name.toLowerCase();
        if (addedNotPlaying.has(key) || starterSetForSplit.has(key)) continue;
        addedNotPlaying.add(key);
        notPlaying.push({
          name: rp.name,
          position: rp.position || undefined,
          roleStat: rp.isActive ? formatPlayerStat(rp, 'În afara lotului') : 'Indisponibil',
          status: 'Nu joacă',
        });
      }
    } else {
      // Pre-match: show real bench from last match + inactive/0-appearance players first
      const candidates = fallbackSquad
        .filter((rp) => {
          const key = rp.name.toLowerCase();
          return !addedNotPlaying.has(key) && !starterSetForSplit.has(key);
        })
        .sort((a, b) => {
          if (a.isActive !== b.isActive) return Number(a.isActive) - Number(b.isActive);
          const aBench = prevBenchSet.has(a.name.toLowerCase()) ? 1 : 0;
          const bBench = prevBenchSet.has(b.name.toLowerCase()) ? 1 : 0;
          if (aBench !== bBench) return bBench - aBench;
          return b.appearances - a.appearances;
        });

      for (const rp of candidates) {
        const key = rp.name.toLowerCase();
        addedNotPlaying.add(key);
        const isZeroApps = rp.appearances === 0;
        notPlaying.push({
          name: rp.name,
          position: rp.position || undefined,
          roleStat: !rp.isActive
            ? 'Indisponibil în lot'
            : isZeroApps
            ? '0 meciuri jucate'
            : formatPlayerStat(rp),
          status: !rp.isActive || isZeroApps ? 'Nu joacă' : 'Rezervă',
        });
      }
    }

    return {
      ctx: {
        teamName,
        formation: rosterEntry?.formation || prevPart?.formation || undefined,
        lineupConfirmed,
        injuryReportAvailable,
        starters,
        notPlaying: notPlaying.slice(0, 14),
        keyLeaders,
        absences: absences.slice(0, 10),
        attackBoostPct: Math.round((attackBoost - 1) * 1000) / 10,
      },
      attackBoost,
      starterNames,
      benchNames,
    };
  };

  const homePlayerSide = buildSoccerPlayerSide(
    'home',
    match.homeStats.name,
    resolvedFootballMatch.homeTeamId,
    homeRosterList,
    homePrevSoccer
  );
  const awayPlayerSide = buildSoccerPlayerSide(
    'away',
    match.awayStats.name,
    resolvedFootballMatch.awayTeamId,
    awayRosterList,
    awayPrevSoccer
  );

  const rates = computeSoccerPoissonRates({
    homeStats: match.homeStats,
    awayStats: match.awayStats,
    leagueAvg: standings.leagueAvgGoalsPerTeam,
    leagueSlug,
    isLive: match.isLive,
    liveMinuteEstimate: 45,
    homePlayerBoost: homePlayerSide.attackBoost,
    awayPlayerBoost: awayPlayerSide.attackBoost,
  });
  const { lambdaHome, lambdaAway, currentHomeGoals, currentAwayGoals, currentTotalGoals } = rates;
  const totalRemLambda = lambdaHome + lambdaAway;
  const bi = computeBivariateGoalMetrics({
    lambdaHome,
    lambdaAway,
    currentHomeGoals,
    currentAwayGoals,
  });

  const preRates = match.isLive
    ? computeSoccerPoissonRates({
        homeStats: match.homeStats,
        awayStats: match.awayStats,
        leagueAvg: standings.leagueAvgGoalsPerTeam,
        leagueSlug,
        isLive: false,
        liveMinuteEstimate: 0,
        homePlayerBoost: homePlayerSide.attackBoost,
        awayPlayerBoost: awayPlayerSide.attackBoost,
      })
    : rates;
  const preTotalLambda = preRates.lambdaHome + preRates.lambdaAway;
  const preBi = match.isLive
    ? computeBivariateGoalMetrics({
        lambdaHome: preRates.lambdaHome,
        lambdaAway: preRates.lambdaAway,
        currentHomeGoals: 0,
        currentAwayGoals: 0,
      })
    : bi;
  const preHomeScoresProb = 1 - Math.exp(-preRates.lambdaHome);
  const preAwayScoresProb = 1 - Math.exp(-preRates.lambdaAway);
  const preProbGG = clampProb(preHomeScoresProb * preAwayScoresProb * 100);

  // Collect up to 4 completed recent match boxscores for home and away teams
  const homeEventIds: string[] = [];
  const awayEventIds: string[] = [];
  for (const lf of summary?.lastFiveGames || []) {
    const tid = lf.team?.id;
    const ids = (lf.events || []).map((e) => e.id).filter((x): x is string => Boolean(x)).slice(0, 4);
    if (tid && tid === resolvedFootballMatch.homeTeamId) homeEventIds.push(...ids);
    else if (tid && tid === resolvedFootballMatch.awayTeamId) awayEventIds.push(...ids);
  }

  const uniquePrevIds = Array.from(new Set([...homeEventIds, ...awayEventIds]));
  const boxscoreEntries = await Promise.all(
    uniquePrevIds.map(async (prevId) => ({
      prevId,
      map: await fetchCompletedMatchBoxscore(leagueSlug, prevId),
    }))
  );
  const boxscoreByEvent = new Map(boxscoreEntries.map((x) => [x.prevId, x.map]));

  const accumulateTeamStats = (teamId: string | undefined, eventIds: string[]) => {
    const samples: TeamBoxscoreSnapshot[] = [];
    if (!teamId) return samples;
    for (const eid of eventIds) {
      const snap = boxscoreByEvent.get(eid)?.get(teamId);
      if (snap) samples.push(snap);
    }
    return samples;
  };

  const homeSamples = accumulateTeamStats(resolvedFootballMatch.homeTeamId, homeEventIds);
  const awaySamples = accumulateTeamStats(resolvedFootballMatch.awayTeamId, awayEventIds);

  const meanOf = (arr: TeamBoxscoreSnapshot[], pick: (s: TeamBoxscoreSnapshot) => number) =>
    arr.length > 0 ? arr.reduce((sum, item) => sum + pick(item), 0) / arr.length : null;

  const homeAvgYellow = meanOf(homeSamples, (s) => s.yellowCards);
  const awayAvgYellow = meanOf(awaySamples, (s) => s.yellowCards);
  const homeAvgRed = meanOf(homeSamples, (s) => s.redCards);
  const awayAvgRed = meanOf(awaySamples, (s) => s.redCards);
  const homeAvgFouls = meanOf(homeSamples, (s) => s.fouls);
  const awayAvgFouls = meanOf(awaySamples, (s) => s.fouls);
  const homeAvgSot = meanOf(homeSamples, (s) => s.shotsOnTarget);
  const awayAvgSot = meanOf(awaySamples, (s) => s.shotsOnTarget);
  const homeAvgTotalShots = meanOf(homeSamples, (s) => s.totalShots);
  const awayAvgTotalShots = meanOf(awaySamples, (s) => s.totalShots);
  const homeAvgCorners = meanOf(homeSamples, (s) => s.corners);
  const awayAvgCorners = meanOf(awaySamples, (s) => s.corners);

  const sampleGames = homeSamples.length + awaySamples.length;
  const boxscoreAverages: MatchBoxscoreAverages = {
    sampleGames,
    homeAvgYellowCards: homeAvgYellow !== null ? round1(homeAvgYellow) : null,
    awayAvgYellowCards: awayAvgYellow !== null ? round1(awayAvgYellow) : null,
    avgTotalYellowCards:
      homeAvgYellow !== null && awayAvgYellow !== null
        ? round1(homeAvgYellow + awayAvgYellow)
        : null,
    homeAvgFouls: homeAvgFouls !== null ? round1(homeAvgFouls) : null,
    awayAvgFouls: awayAvgFouls !== null ? round1(awayAvgFouls) : null,
    avgTotalFouls:
      homeAvgFouls !== null && awayAvgFouls !== null
        ? round1(homeAvgFouls + awayAvgFouls)
        : null,
    homeAvgShotsOnTarget: homeAvgSot !== null ? round1(homeAvgSot) : null,
    awayAvgShotsOnTarget: awayAvgSot !== null ? round1(awayAvgSot) : null,
    avgTotalShotsOnTarget:
      homeAvgSot !== null && awayAvgSot !== null ? round1(homeAvgSot + awayAvgSot) : null,
    homeAvgTotalShots: homeAvgTotalShots !== null ? round1(homeAvgTotalShots) : null,
    awayAvgTotalShots: awayAvgTotalShots !== null ? round1(awayAvgTotalShots) : null,
    homeAvgCorners: homeAvgCorners !== null ? round1(homeAvgCorners) : null,
    awayAvgCorners: awayAvgCorners !== null ? round1(awayAvgCorners) : null,
    avgTotalCorners:
      homeAvgCorners !== null && awayAvgCorners !== null
        ? round1(homeAvgCorners + awayAvgCorners)
        : null,
  };

  const expectedTotal = round1(currentTotalGoals + totalRemLambda);
  const homeScoresProb = currentHomeGoals >= 1 ? 1 : 1 - Math.exp(-lambdaHome);
  const awayScoresProb = currentAwayGoals >= 1 ? 1 : 1 - Math.exp(-lambdaAway);
  const probGG =
    currentHomeGoals >= 1 && currentAwayGoals >= 1
      ? 99
      : clampProb(homeScoresProb * awayScoresProb * 100);

  const markets: MarketProbability[] = [
    // Wins & Early Payout (+1 gol, +2 goluri, +3 goluri)
    makeMarket(
      'm-w1',
      'Wins & Early Payout',
      `1 - Victorie ${match.homeStats.name}`,
      bi.probHomeWin,
      `Poisson xG gazdă ${lambdaHome.toFixed(2)} vs oaspete ${lambdaAway.toFixed(2)} (ajustat pe jucători)`,
      false,
      preBi.probHomeWin
    ),
    makeMarket(
      'm-wx',
      'Wins & Early Payout',
      'X - Rezultat de Egalitate',
      bi.probDraw,
      `Probabilitate remiză la xG ${lambdaHome.toFixed(2)} - ${lambdaAway.toFixed(2)}`,
      false,
      preBi.probDraw
    ),
    makeMarket(
      'm-w2',
      'Wins & Early Payout',
      `2 - Victorie ${match.awayStats.name}`,
      bi.probAwayWin,
      `Poisson xG oaspete ${lambdaAway.toFixed(2)} vs gazdă ${lambdaHome.toFixed(2)} (ajustat pe jucători)`,
      false,
      preBi.probAwayWin
    ),
    makeMarket(
      'm-ep1-1',
      'Wins & Early Payout',
      `Early Payout (+1 gol avans): ${match.homeStats.name}`,
      bi.probEarlyPayoutHome1,
      `Câștig plătit anticipat dacă ${match.homeStats.name} conduce cu minim 1 gol oricând`,
      false,
      preBi.probEarlyPayoutHome1
    ),
    makeMarket(
      'm-ep1',
      'Wins & Early Payout',
      `Early Payout (+2 goluri avans): ${match.homeStats.name}`,
      bi.probEarlyPayoutHome2,
      `Câștig plătit anticipat dacă ${match.homeStats.name} conduce la 2 goluri oricând`,
      false,
      preBi.probEarlyPayoutHome2
    ),
    makeMarket(
      'm-ep1-3',
      'Wins & Early Payout',
      `Early Payout (+3 goluri avans): ${match.homeStats.name}`,
      bi.probEarlyPayoutHome3,
      `Câștig plătit anticipat dacă ${match.homeStats.name} conduce la 3 goluri oricând`,
      false,
      preBi.probEarlyPayoutHome3
    ),
    makeMarket(
      'm-ep2-1',
      'Wins & Early Payout',
      `Early Payout (+1 gol avans): ${match.awayStats.name}`,
      bi.probEarlyPayoutAway1,
      `Câștig plătit anticipat dacă ${match.awayStats.name} conduce cu minim 1 gol oricând`,
      false,
      preBi.probEarlyPayoutAway1
    ),
    makeMarket(
      'm-ep2',
      'Wins & Early Payout',
      `Early Payout (+2 goluri avans): ${match.awayStats.name}`,
      bi.probEarlyPayoutAway2,
      `Câștig plătit anticipat dacă ${match.awayStats.name} conduce la 2 goluri oricând`,
      false,
      preBi.probEarlyPayoutAway2
    ),
    makeMarket(
      'm-ep2-3',
      'Wins & Early Payout',
      `Early Payout (+3 goluri avans): ${match.awayStats.name}`,
      bi.probEarlyPayoutAway3,
      `Câștig plătit anticipat dacă ${match.awayStats.name} conduce la 3 goluri oricând`,
      false,
      preBi.probEarlyPayoutAway3
    ),

    // Șansă Dublă
    makeMarket(
      'm-1x',
      'Șansă Dublă',
      `1X (${match.homeStats.name} sau Egal)`,
      bi.prob1X,
      `Victorie gazdă + egalitate combinate`,
      false,
      preBi.prob1X
    ),
    makeMarket(
      'm-x2',
      'Șansă Dublă',
      `X2 (Egal sau ${match.awayStats.name})`,
      bi.probX2,
      `Egalitate + victorie oaspete combinate`,
      false,
      preBi.probX2
    ),

    // Goluri & GG
    makeMarket(
      'm-o05',
      'Goluri',
      'Peste 0.5 Goluri',
      currentTotalGoals >= 1 ? 99 : poissonAtLeast(1, totalRemLambda) * 100,
      `xG combinat ${expectedTotal.toFixed(1)} goluri`,
      false,
      poissonAtLeast(1, preTotalLambda) * 100
    ),
    makeMarket(
      'm-o15',
      'Goluri',
      'Peste 1.5 Goluri (Over 1.5)',
      currentTotalGoals >= 2
        ? 99
        : poissonAtLeast(2 - currentTotalGoals, totalRemLambda) * 100,
      `xG combinat ${expectedTotal.toFixed(1)} goluri`,
      false,
      poissonAtLeast(2, preTotalLambda) * 100
    ),
    makeMarket(
      'm-o25',
      'Goluri',
      'Peste 2.5 Goluri (Over 2.5)',
      currentTotalGoals >= 3
        ? 99
        : poissonAtLeast(3 - currentTotalGoals, totalRemLambda) * 100,
      `xG combinat ${expectedTotal.toFixed(1)} goluri`,
      false,
      poissonAtLeast(3, preTotalLambda) * 100
    ),
    makeMarket(
      'm-o35',
      'Goluri',
      'Peste 3.5 Goluri',
      currentTotalGoals >= 4
        ? 99
        : poissonAtLeast(4 - currentTotalGoals, totalRemLambda) * 100,
      `xG combinat ${expectedTotal.toFixed(1)} goluri`,
      false,
      poissonAtLeast(4, preTotalLambda) * 100
    ),
    makeMarket(
      'm-u25',
      'Goluri',
      'Sub 2.5 Goluri (Under 2.5)',
      currentTotalGoals >= 3
        ? 3
        : poissonAtMost(2 - currentTotalGoals, totalRemLambda) * 100,
      `Maxim 2 goluri totale în meci`,
      false,
      poissonAtMost(2, preTotalLambda) * 100
    ),
    makeMarket(
      'm-u35',
      'Goluri',
      'Sub 3.5 Goluri (Under 3.5)',
      currentTotalGoals >= 4
        ? 3
        : poissonAtMost(3 - currentTotalGoals, totalRemLambda) * 100,
      `Maxim 3 goluri totale în meci`,
      false,
      poissonAtMost(3, preTotalLambda) * 100
    ),
    makeMarket(
      'm-u45',
      'Goluri',
      'Sub 4.5 Goluri',
      currentTotalGoals >= 5
        ? 3
        : poissonAtMost(4 - currentTotalGoals, totalRemLambda) * 100,
      `Maxim 4 goluri totale în meci`,
      false,
      poissonAtMost(4, preTotalLambda) * 100
    ),
    makeMarket(
      'm-gg',
      'Ambele Marchează',
      'Ambele Marchează (GG - Da)',
      probGG,
      `${match.homeStats.name} ${Math.round(homeScoresProb * 100)}% · ${match.awayStats.name} ${Math.round(awayScoresProb * 100)}%`,
      false,
      preProbGG
    ),
    makeMarket(
      'm-ngg',
      'Ambele Marchează',
      'Nu marchează ambele (NGG)',
      100 - probGG,
      `Cel puțin o echipă nu înscrie`,
      false,
      100 - preProbGG
    ),
    makeMarket(
      'm-ho05',
      'Goluri',
      `${match.homeStats.name} Peste 0.5 Goluri`,
      homeScoresProb * 100,
      `xG gazdă: ${lambdaHome.toFixed(2)} goluri`,
      false,
      preHomeScoresProb * 100
    ),
    makeMarket(
      'm-ho15',
      'Goluri',
      `${match.homeStats.name} Peste 1.5 Goluri`,
      currentHomeGoals >= 2
        ? 99
        : poissonAtLeast(2 - currentHomeGoals, lambdaHome) * 100,
      `xG gazdă: ${lambdaHome.toFixed(2)} goluri`,
      false,
      poissonAtLeast(2, preRates.lambdaHome) * 100
    ),
    makeMarket(
      'm-ao05',
      'Goluri',
      `${match.awayStats.name} Peste 0.5 Goluri`,
      awayScoresProb * 100,
      `xG oaspete: ${lambdaAway.toFixed(2)} goluri`,
      false,
      preAwayScoresProb * 100
    ),
    makeMarket(
      'm-ao15',
      'Goluri',
      `${match.awayStats.name} Peste 1.5 Goluri`,
      currentAwayGoals >= 2
        ? 99
        : poissonAtLeast(2 - currentAwayGoals, lambdaAway) * 100,
      `xG oaspete: ${lambdaAway.toFixed(2)} goluri`,
      false,
      poissonAtLeast(2, preRates.lambdaAway) * 100
    ),
    makeMarket(
      'm-h1p15',
      'Handicap',
      `${match.homeStats.name} +1.5 Handicap`,
      bi.probHomePlus15,
      `Gazda câștigă, face egal sau pierde la max. 1 gol`,
      false,
      preBi.probHomePlus15
    ),
    makeMarket(
      'm-h2p15',
      'Handicap',
      `${match.awayStats.name} +1.5 Handicap`,
      bi.probAwayPlus15,
      `Oaspetele câștigă, face egal sau pierde la max. 1 gol`,
      false,
      preBi.probAwayPlus15
    ),
  ];

  // Top 3 Exact Scores
  bi.topExactScores.forEach((sc, idx) => {
    markets.push(
      makeMarket(
        `m-cs-${idx}`,
        'Scor Corect',
        `Scor Corect ${sc.score}`,
        sc.prob,
        `Cel mai frecvent scor exact în simularea Poisson`
      )
    );
  });

  // Real Boxscore Markets: Cartonașe, Faulturi, Șuturi pe poartă, Cornere
  if (boxscoreAverages.avgTotalYellowCards !== null) {
    const ycTotal = boxscoreAverages.avgTotalYellowCards;
    const ycHome = boxscoreAverages.homeAvgYellowCards ?? ycTotal / 2;
    const ycAway = boxscoreAverages.awayAvgYellowCards ?? ycTotal / 2;
    const redAvg = Math.max(0.08, (homeAvgRed ?? 0.05) + (awayAvgRed ?? 0.05));

    markets.push(
      makeMarket(
        'm-yc-o25',
        'Cartonașe',
        'Peste 2.5 Cartonașe Galbene',
        poissonAtLeast(3, ycTotal) * 100,
        `Medie reală: ${ycTotal} galbene/meci (${ycHome} + ${ycAway}, din ${sampleGames} jocuri)`
      ),
      makeMarket(
        'm-yc-o35',
        'Cartonașe',
        'Peste 3.5 Cartonașe Galbene',
        poissonAtLeast(4, ycTotal) * 100,
        `Medie reală: ${ycTotal} galbene/meci (${sampleGames} jocuri oficiale)`
      ),
      makeMarket(
        'm-yc-o45',
        'Cartonașe',
        'Peste 4.5 Cartonașe Galbene',
        poissonAtLeast(5, ycTotal) * 100,
        `Medie reală: ${ycTotal} galbene/meci (${sampleGames} jocuri oficiale)`
      ),
      makeMarket(
        'm-yc-u55',
        'Cartonașe',
        'Sub 5.5 Cartonașe Galbene',
        poissonAtMost(5, ycTotal) * 100,
        `Medie reală: ${ycTotal} galbene/meci`
      ),
      makeMarket(
        'm-yc-h15',
        'Cartonașe',
        `${match.homeStats.name} Peste 1.5 Cartonașe`,
        poissonAtLeast(2, ycHome) * 100,
        `Medie reală ${match.homeStats.name}: ${ycHome} galbene/meci`
      ),
      makeMarket(
        'm-yc-a15',
        'Cartonașe',
        `${match.awayStats.name} Peste 1.5 Cartonașe`,
        poissonAtLeast(2, ycAway) * 100,
        `Medie reală ${match.awayStats.name}: ${ycAway} galbene/meci`
      ),
      makeMarket(
        'm-rc-yes',
        'Cartonașe',
        'Cartonaș Roșu în Meci (Da)',
        (1 - Math.exp(-redAvg)) * 100,
        `Frecvență roșii în ultimele ${sampleGames} jocuri oficiale`
      )
    );
  }

  if (boxscoreAverages.avgTotalFouls !== null) {
    const fTotal = boxscoreAverages.avgTotalFouls;
    const fHome = boxscoreAverages.homeAvgFouls ?? fTotal / 2;
    const fAway = boxscoreAverages.awayAvgFouls ?? fTotal / 2;
    const stdTotal = Math.sqrt(Math.max(10, fTotal * 1.2));
    const stdTeam = Math.sqrt(Math.max(5, (fTotal / 2) * 1.2));

    markets.push(
      makeMarket(
        'm-fl-o185',
        'Faulturi',
        'Peste 18.5 Faulturi Totale',
        (1 - normalCdf(18.5, fTotal, stdTotal)) * 100,
        `Medie reală: ${fTotal} faulturi/meci (${fHome} + ${fAway})`
      ),
      makeMarket(
        'm-fl-o215',
        'Faulturi',
        'Peste 21.5 Faulturi Totale',
        (1 - normalCdf(21.5, fTotal, stdTotal)) * 100,
        `Medie reală: ${fTotal} faulturi/meci (${sampleGames} jocuri oficiale)`
      ),
      makeMarket(
        'm-fl-u255',
        'Faulturi',
        'Sub 25.5 Faulturi Totale',
        normalCdf(25.5, fTotal, stdTotal) * 100,
        `Medie reală: ${fTotal} faulturi/meci`
      ),
      makeMarket(
        'm-fl-h95',
        'Faulturi',
        `${match.homeStats.name} Peste 9.5 Faulturi`,
        (1 - normalCdf(9.5, fHome, stdTeam)) * 100,
        `Medie reală ${match.homeStats.name}: ${fHome} faulturi/meci`
      ),
      makeMarket(
        'm-fl-a95',
        'Faulturi',
        `${match.awayStats.name} Peste 9.5 Faulturi`,
        (1 - normalCdf(9.5, fAway, stdTeam)) * 100,
        `Medie reală ${match.awayStats.name}: ${fAway} faulturi/meci`
      )
    );
  }

  if (boxscoreAverages.avgTotalShotsOnTarget !== null) {
    const sotTotal = boxscoreAverages.avgTotalShotsOnTarget;
    const sotHome = boxscoreAverages.homeAvgShotsOnTarget ?? sotTotal / 2;
    const sotAway = boxscoreAverages.awayAvgShotsOnTarget ?? sotTotal / 2;
    const shotsTotal =
      (boxscoreAverages.homeAvgTotalShots ?? 11) + (boxscoreAverages.awayAvgTotalShots ?? 10);

    markets.push(
      makeMarket(
        'm-sot-o65',
        'Șuturi pe poartă',
        'Peste 6.5 Șuturi pe poartă (Total)',
        poissonAtLeast(7, sotTotal) * 100,
        `Medie reală: ${sotTotal} șuturi pe poartă/meci (${sotHome} + ${sotAway})`
      ),
      makeMarket(
        'm-sot-o85',
        'Șuturi pe poartă',
        'Peste 8.5 Șuturi pe poartă (Total)',
        poissonAtLeast(9, sotTotal) * 100,
        `Medie reală: ${sotTotal} șuturi pe poartă/meci (${sampleGames} jocuri)`
      ),
      makeMarket(
        'm-sot-u115',
        'Șuturi pe poartă',
        'Sub 11.5 Șuturi pe poartă (Total)',
        poissonAtMost(11, sotTotal) * 100,
        `Medie reală: ${sotTotal} șuturi pe poartă/meci`
      ),
      makeMarket(
        'm-sot-h35',
        'Șuturi pe poartă',
        `${match.homeStats.name} Peste 3.5 Șuturi pe poartă`,
        poissonAtLeast(4, sotHome) * 100,
        `Medie reală ${match.homeStats.name}: ${sotHome} șuturi pe poartă/meci`
      ),
      makeMarket(
        'm-sot-a25',
        'Șuturi pe poartă',
        `${match.awayStats.name} Peste 2.5 Șuturi pe poartă`,
        poissonAtLeast(3, sotAway) * 100,
        `Medie reală ${match.awayStats.name}: ${sotAway} șuturi pe poartă/meci`
      ),
      makeMarket(
        'm-sh-o225',
        'Șuturi pe poartă',
        'Peste 22.5 Șuturi Totale în Meci',
        (1 - normalCdf(22.5, shotsTotal, 4.8)) * 100,
        `Medie reală șuturi totale: ${round1(shotsTotal)}/meci`
      )
    );
  }

  if (boxscoreAverages.avgTotalCorners !== null) {
    const cTotal = boxscoreAverages.avgTotalCorners;
    const cHome = boxscoreAverages.homeAvgCorners ?? cTotal / 2;
    const cAway = boxscoreAverages.awayAvgCorners ?? cTotal / 2;

    markets.push(
      makeMarket(
        'm-cor-o75',
        'Cornere',
        'Peste 7.5 Cornere',
        poissonAtLeast(8, cTotal) * 100,
        `Medie reală: ${cTotal} cornere/meci (${cHome} + ${cAway})`
      ),
      makeMarket(
        'm-cor-o95',
        'Cornere',
        'Peste 9.5 Cornere',
        poissonAtLeast(10, cTotal) * 100,
        `Medie reală: ${cTotal} cornere/meci (${sampleGames} jocuri oficiale)`
      ),
      makeMarket(
        'm-cor-u115',
        'Cornere',
        'Sub 11.5 Cornere',
        poissonAtMost(11, cTotal) * 100,
        `Medie reală: ${cTotal} cornere/meci`
      )
    );
  }

  // Real Players: Cine dă gol (Marcatori) & Cine dă asist (Pase decisive) ajustat pe statutul de titular/rezervă
  for (const teamBlock of summary?.leaders || []) {
    const teamName = teamBlock.team?.displayName || '';
    const isHomeBlock =
      (resolvedFootballMatch.homeTeamId && teamBlock.team?.id === resolvedFootballMatch.homeTeamId) ||
      teamName.toLowerCase() === match.homeStats.name.toLowerCase();
    const sideInfo = isHomeBlock ? homePlayerSide : awayPlayerSide;

    const goalLeaders =
      teamBlock.leaders?.find((l) => l.name === 'goalsLeaders')?.leaders || [];
    for (const p of goalLeaders.slice(0, 4)) {
      const parsed = parseMatchesAndStat(p.displayValue, 'Goals');
      if (!parsed || parsed.count <= 0 || !p.athlete?.displayName) continue;
      const pLow = p.athlete.displayName.toLowerCase();
      const isStarter = sideInfo.ctx.lineupConfirmed && sideInfo.starterNames.has(pLow);
      const isBench = sideInfo.ctx.lineupConfirmed && !sideInfo.starterNames.has(pLow);
      const roleMult = isStarter ? 1.08 : isBench ? 0.62 : 0.94;
      const rate = (parsed.count / parsed.matches) * roleMult;
      const probScore = (1 - Math.exp(-rate)) * 100;
      const statusSuffix = isStarter
        ? ' · Titular confirmat'
        : isBench
        ? ' · Rezervă în lot'
        : '';
      markets.push(
        makeMarket(
          `m-goal-${p.athlete.id || p.athlete.displayName}`,
          'Marcatori',
          `${p.athlete.displayName} marchează oricând`,
          probScore,
          `${teamName} · ${parsed.count} goluri în ${parsed.matches} meciuri oficiale${statusSuffix}`
        )
      );
    }

    const assistLeaders =
      teamBlock.leaders?.find((l) => l.name === 'assistsLeaders')?.leaders || [];
    for (const p of assistLeaders.slice(0, 4)) {
      const parsed = parseMatchesAndStat(p.displayValue, 'Assists');
      if (!parsed || parsed.count <= 0 || !p.athlete?.displayName) continue;
      const pLow = p.athlete.displayName.toLowerCase();
      const isStarter = sideInfo.ctx.lineupConfirmed && sideInfo.starterNames.has(pLow);
      const isBench = sideInfo.ctx.lineupConfirmed && !sideInfo.starterNames.has(pLow);
      const roleMult = isStarter ? 1.08 : isBench ? 0.62 : 0.94;
      const rate = (parsed.count / parsed.matches) * roleMult;
      const probAssist = (1 - Math.exp(-rate)) * 100;
      const statusSuffix = isStarter
        ? ' · Titular confirmat'
        : isBench
        ? ' · Rezervă în lot'
        : '';
      markets.push(
        makeMarket(
          `m-ast-${p.athlete.id || p.athlete.displayName}`,
          'Asisturi',
          `${p.athlete.displayName} oferă asist (pasă de gol)`,
          probAssist,
          `${teamName} · ${parsed.count} asisturi în ${parsed.matches} meciuri oficiale${statusSuffix}`
        )
      );
    }
  }

  for (const mkt of markets) {
    mkt.probabilityPct = calibrationEngine.calibrateProbability({
      sport: 'Fotbal',
      leagueSlug,
      label: mkt.label,
      rawProbPct: mkt.probabilityPct,
    });
    mkt.confidenceTier = confidenceFromProb(mkt.probabilityPct);
    mkt.isBestPick = false;
  }

  // Sort strictly from most probable (%) to least probable (%)
  markets.sort((a, b) => b.probabilityPct - a.probabilityPct);
  const bestOpt = markets.find((m) => m.probabilityPct < 98) || markets[0];
  if (bestOpt) bestOpt.isBestPick = true;

  const bothLineupsConfirmed = homePlayerSide.ctx.lineupConfirmed && awayPlayerSide.ctx.lineupConfirmed;
  const footballImpactSummary = bothLineupsConfirmed
    ? `Echipele oficiale de start au fost analizate (${homePlayerSide.ctx.formation || 'XI'} vs ${awayPlayerSide.ctx.formation || 'XI'}): xG și probabilitățile 1X2 / goluri reflectă titularii și marcatorii confirmați.`
    : `Analiza include golgheterii, pasatorii decisivi și jucătorii activi din loturile oficiale (${match.homeStats.name}: ${homePlayerSide.ctx.keyLeaders.length} lideri · ${match.awayStats.name}: ${awayPlayerSide.ctx.keyLeaders.length} lideri).`;

  const payload: MatchFullMarketsPayload = {
    match,
    kickoffChisinau,
    boxscoreAverages,
    allMarkets: markets,
    homeForm: toTeamRecentSummary(homeDeep),
    awayForm: toTeamRecentSummary(awayDeep),
    headToHead,
    playerAnalysis: {
      home: homePlayerSide.ctx,
      away: awayPlayerSide.ctx,
      impactSummary: footballImpactSummary,
    },
    dataSourceNote:
      sampleGames > 0
        ? `Date oficiale ESPN: echipe/jucători activi, statistici goluri/asisturi și ${sampleGames} rapoarte oficiale recente.`
        : 'Date oficiale ESPN: clasament ligă, lideri jucători și model Poisson.',
  };

  fullMarketsCache.set(match.id, { fetchedAt: Date.now(), data: payload });
  return payload;
}

export async function getDeepMatchAnalysis(match: TrackedMatch) {
  if (match.sport === 'Tenis') {
    const p1Hist = match.homeTeamId
      ? tennisTournamentHistoryCache.get(match.homeTeamId) || []
      : [];
    const p2Hist = match.awayTeamId
      ? tennisTournamentHistoryCache.get(match.awayTeamId) || []
      : [];
    const fullMarkets = await getFullMatchMarkets(match).catch(() => null);

    const toTennisForm = (name: string, hist: RecentMatchSummary[]): TeamDeepForm => ({
      teamName: name,
      matchesCount: hist.length,
      last10: hist,
      wins: hist.filter((m) => m.result === 'V').length,
      draws: 0,
      losses: hist.filter((m) => m.result === 'Î').length,
      goalsFor: hist.reduce((s, m) => s + m.goalsFor, 0),
      goalsAgainst: hist.reduce((s, m) => s + m.goalsAgainst, 0),
      over15Count: hist.length,
      over25Count: 0,
      ggCount: 0,
      cleanSheets: 0,
      concededCount: 0,
      lastDefeat: hist.find((m) => m.result === 'Î')?.line || null,
    });

    return {
      matchName: match.matchName,
      sport: match.sport,
      league: match.league,
      venue: match.venue || 'Teren oficial',
      kickoffChisinau: formatChisinauDateTime(match.kickoffIso),
      statusText: match.statusText,
      homeStats: match.homeStats,
      awayStats: match.awayStats,
      homeLast10: toTennisForm(match.homeStats.name, p1Hist),
      awayLast10: toTennisForm(match.awayStats.name, p2Hist),
      directMeetingsInSeason: [],
      boxscoreAverages: null,
      rankedMarkets: fullMarkets?.allMarkets.slice(0, 20) ?? match.outcomes,
      bestStatisticalPick: match.outcomes.find((o) => o.isBestPick) || match.outcomes[0],
    };
  }

  const [homeDeep, awayDeep, fullMarkets] = await Promise.all([
    match.homeTeamId
      ? fetchTeamDeepForm(
          match.homeTeamId,
          match.homeStats.name,
          match.sport,
          match.leagueSlug || 'eng.1'
        )
      : Promise.resolve(null),
    match.awayTeamId
      ? fetchTeamDeepForm(
          match.awayTeamId,
          match.awayStats.name,
          match.sport,
          match.leagueSlug || 'eng.1'
        )
      : Promise.resolve(null),
    getFullMatchMarkets(match).catch(() => null),
  ]);

  const directH2h: string[] = [];
  if (homeDeep && match.awayTeamId) {
    for (const item of homeDeep.last10) {
      if (item.opponentId === match.awayTeamId) {
        directH2h.push(item.line);
      }
    }
  }

  return {
    matchName: match.matchName,
    sport: match.sport,
    league: match.league,
    venue: match.venue || 'Stadion oficial',
    kickoffChisinau: formatChisinauDateTime(match.kickoffIso),
    statusText: match.statusText,
    homeStats: match.homeStats,
    awayStats: match.awayStats,
    homeLast10: homeDeep,
    awayLast10: awayDeep,
    directMeetingsInSeason: directH2h,
    boxscoreAverages: fullMarkets?.boxscoreAverages ?? null,
    playerAnalysis: fullMarkets?.playerAnalysis ?? null,
    rankedMarkets: fullMarkets?.allMarkets.slice(0, 30) ?? match.outcomes,
    bestStatisticalPick: match.outcomes.find((o) => o.isBestPick) || match.outcomes[0],
  };
}

interface RawScoreboardEvent {
  id?: string;
  date?: string;
  status?: {
    clock?: number;
    displayClock?: string;
    type?: { state?: string; shortDetail?: string };
  };
  competitions?: Array<{
    venue?: { fullName?: string };
    competitors?: Array<{
      homeAway?: string;
      score?: string;
      form?: string;
      team?: { id?: string; displayName?: string };
      records?: Array<{ summary?: string }>;
    }>;
  }>;
}

interface RawScoreboardPayload {
  events?: RawScoreboardEvent[];
  leagues?: Array<{
    calendar?: unknown[];
  }>;
}

const ESPN_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
};

const jsonPageCache = new Map<string, { fetchedAt: number; ttlMs: number; data: unknown }>();

async function fetchJsonSafe<T>(
  url: string,
  timeoutMs = 4500,
  cacheTtlMs = 0
): Promise<T | null> {
  if (cacheTtlMs > 0) {
    const cached = jsonPageCache.get(url);
    if (cached && Date.now() - cached.fetchedAt < cached.ttlMs) {
      return cached.data as T;
    }
  }
  try {
    const res = await fetch(url, {
      headers: ESPN_HEADERS,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as T;
    if (cacheTtlMs > 0) {
      jsonPageCache.set(url, { fetchedAt: Date.now(), ttlMs: cacheTtlMs, data });
    }
    return data;
  } catch {
    return null;
  }
}

async function mapInBatches<T, R>(
  items: T[],
  batchSize: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const slice = items.slice(i, i + batchSize);
    const batchOut = await Promise.all(slice.map(fn));
    results.push(...batchOut);
  }
  return results;
}

function getDateCacheTtl(ymd: string): number {
  const y = Number(ymd.slice(0, 4));
  const m = Number(ymd.slice(4, 6)) - 1;
  const d = Number(ymd.slice(6, 8));
  const targetMs = Date.UTC(y, m, d);
  const diffDays = (targetMs - Date.now()) / 86400000;
  if (diffDays < -1) return 60 * 60 * 1000;
  return diffDays > 2 ? 15 * 60 * 1000 : 40 * 1000;
}

function collectRecentPastYmds(daysBack = 3): string[] {
  const nowMs = Date.now();
  const ymds: string[] = [];
  for (let i = 1; i <= daysBack; i++) {
    ymds.push(formatYmd(new Date(nowMs - i * 86400000)));
  }
  return ymds;
}

function getTwoWeekHorizonEndMs(now = new Date()): number {
  return now.getTime() + 14 * 86400000;
}

function collectUpcomingYmdsFromCalendar(
  calendar: unknown[] | undefined,
  daysAhead: number,
  fallbackAllDays: boolean
): string[] {
  const cappedDays = Math.min(daysAhead, 14);
  const nowMs = Date.now();
  const minMs = nowMs - 18 * 3600 * 1000;
  const maxMs = nowMs + cappedDays * 86400000;
  const ymds = new Set<string>();

  if (Array.isArray(calendar) && calendar.length > 0 && typeof calendar[0] === 'string') {
    for (const raw of calendar) {
      if (typeof raw !== 'string') continue;
      const ts = new Date(raw).getTime();
      if (!Number.isNaN(ts) && ts >= minMs && ts <= maxMs) {
        ymds.add(formatYmd(new Date(ts)));
      }
    }
    if (ymds.size > 0) {
      return Array.from(ymds);
    }
  }

  if (fallbackAllDays) {
    for (let i = 0; i <= cappedDays; i++) {
      ymds.add(formatYmd(new Date(nowMs + i * 86400000)));
    }
  }
  return Array.from(ymds);
}

export async function fetchOfficialMatches(
  existingMatches: TrackedMatch[]
): Promise<TrackedMatch[]> {
  const existingById = new Map(existingMatches.map((m) => [m.id, m]));
  const now = new Date();
  const maxHorizonMs = getTwoWeekHorizonEndMs(now);
  const minHorizonMs = now.getTime() - 12 * 3600 * 1000;
  const collected: TrackedMatch[] = [];

  await mapInBatches(SOCCER_LEAGUES, 8, async (league) => {
    const [standings, baseData] = await Promise.all([
      getSoccerStandings(league.slug),
      fetchJsonSafe<RawScoreboardPayload>(
        `https://site.web.api.espn.com/apis/site/v2/sports/soccer/${league.slug}/scoreboard`
      ),
    ]);

    const upcomingYmds = collectUpcomingYmdsFromCalendar(
      baseData?.leagues?.[0]?.calendar,
      14,
      true
    );
    const pastYmds = collectRecentPastYmds(3);
    const allYmds = Array.from(new Set([...pastYmds, ...upcomingYmds]));

    const extraPages = await mapInBatches(allYmds, 6, (ymd) =>
      fetchJsonSafe<RawScoreboardPayload>(
        `https://site.web.api.espn.com/apis/site/v2/sports/soccer/${league.slug}/scoreboard?dates=${ymd}`,
        4500,
        getDateCacheTtl(ymd)
      )
    );

    const seenEventIds = new Set<string>();
    const allPayloads = [baseData, ...extraPages];
    const completedEvents: RawScoreboardEvent[] = [];
    const activeEvents: RawScoreboardEvent[] = [];

    for (const data of allPayloads) {
      if (!data?.events) continue;
      for (const ev of data.events) {
        if (!ev.id || seenEventIds.has(ev.id)) continue;
        seenEventIds.add(ev.id);
        const state = ev.status?.type?.state || 'pre';
        if (state === 'post') {
          completedEvents.push(ev);
        } else {
          activeEvents.push(ev);
        }
      }
    }

    // 1. Empirical learning from finished official matches (chronological)
    completedEvents.sort(
      (a, b) => new Date(a.date || 0).getTime() - new Date(b.date || 0).getTime()
    );
    for (const ev of completedEvents) {
      if (!ev.id) continue;
      const matchId = `espn-${league.slug}-${ev.id}`;
      if (calibrationEngine.hasProcessedMatch(matchId)) continue;

      const comp = ev.competitions?.[0];
      const homeComp =
        comp?.competitors?.find((c) => c.homeAway === 'home') || comp?.competitors?.[0];
      const awayComp =
        comp?.competitors?.find((c) => c.homeAway === 'away') || comp?.competitors?.[1];
      if (!homeComp?.team?.displayName || !awayComp?.team?.displayName) continue;

      const homeScore = Number(homeComp.score);
      const awayScore = Number(awayComp.score);
      if (!Number.isFinite(homeScore) || !Number.isFinite(awayScore)) continue;

      const homeName = homeComp.team.displayName;
      const awayName = awayComp.team.displayName;
      const homeTable = standings.teams.get(homeName.toLowerCase());
      const awayTable = standings.teams.get(awayName.toLowerCase());

      const homeStats: TeamOfficialStats = {
        name: homeName,
        rank: homeTable?.rank ?? null,
        record: homeComp.records?.[0]?.summary || '',
        form: homeComp.form || '',
        goalsForPerGame: homeTable ? round1(homeTable.goalsFor / homeTable.gamesPlayed) : null,
        goalsAgainstPerGame: homeTable ? round1(homeTable.goalsAgainst / homeTable.gamesPlayed) : null,
        score: null,
      };
      const awayStats: TeamOfficialStats = {
        name: awayName,
        rank: awayTable?.rank ?? null,
        record: awayComp.records?.[0]?.summary || '',
        form: awayComp.form || '',
        goalsForPerGame: awayTable ? round1(awayTable.goalsFor / awayTable.gamesPlayed) : null,
        goalsAgainstPerGame: awayTable ? round1(awayTable.goalsAgainst / awayTable.gamesPlayed) : null,
        score: null,
      };

      const rawRates = computeSoccerPoissonRates({
        homeStats,
        awayStats,
        leagueAvg: standings.leagueAvgGoalsPerTeam,
        leagueSlug: league.slug,
        isLive: false,
        liveMinuteEstimate: 0,
        _skipCalibration: true,
      });

      const rawOutcomes = buildFootballProbabilities({
        homeStats,
        awayStats,
        leagueAvg: standings.leagueAvgGoalsPerTeam,
        leagueSlug: league.slug,
        isLive: false,
        liveMinuteEstimate: 0,
        _skipOriginal: true,
        _skipCalibration: true,
      });

      const totalGoals = homeScore + awayScore;
      const graded = rawOutcomes
        .filter((o) => !o.id.startsWith('o-ep'))
        .map((o) => {
          let hit = false;
          if (o.id === 'o-over15') hit = totalGoals >= 2;
          else if (o.id === 'o-over25') hit = totalGoals >= 3;
          else if (o.id === 'o-under35') hit = totalGoals <= 3;
          else if (o.id === 'o-gg') hit = homeScore >= 1 && awayScore >= 1;
          else if (o.id === 'o-1x') hit = homeScore >= awayScore;
          else if (o.id === 'o-w1') hit = homeScore > awayScore;
          else if (o.id === 'o-w2') hit = awayScore > homeScore;
          return {
            label: o.label,
            rawProbPct: o.probabilityPct,
            hit,
          };
        });

      calibrationEngine.recordCompletedMatch({
        matchId,
        sport: 'Fotbal',
        leagueSlug: league.slug,
        homeTeamName: homeName,
        awayTeamName: awayName,
        homeScore,
        awayScore,
        expectedHome: rawRates.lambdaHome,
        expectedAway: rawRates.lambdaAway,
        expectedTotal: rawRates.lambdaHome + rawRates.lambdaAway,
        outcomes: graded,
      });
    }

    // 2. Score upcoming & live matches using learned calibration
    for (const ev of activeEvents) {
      if (!ev.id) continue;
      const state = ev.status?.type?.state || 'pre';

      const evMs = ev.date ? new Date(ev.date).getTime() : NaN;
      if (
        state !== 'in' &&
        !Number.isNaN(evMs) &&
        (evMs > maxHorizonMs || evMs < minHorizonMs)
      ) {
        continue;
      }

      const comp = ev.competitions?.[0];
      const homeComp =
        comp?.competitors?.find((c) => c.homeAway === 'home') || comp?.competitors?.[0];
      const awayComp =
        comp?.competitors?.find((c) => c.homeAway === 'away') || comp?.competitors?.[1];
      if (!homeComp?.team?.displayName || !awayComp?.team?.displayName) continue;

      const homeName = homeComp.team.displayName;
      const awayName = awayComp.team.displayName;
      const homeTable = standings.teams.get(homeName.toLowerCase());
      const awayTable = standings.teams.get(awayName.toLowerCase());

      const homeStats: TeamOfficialStats = {
        name: homeName,
        rank: homeTable?.rank ?? null,
        record: homeComp.records?.[0]?.summary || '',
        form: homeComp.form || '',
        goalsForPerGame: homeTable ? round1(homeTable.goalsFor / homeTable.gamesPlayed) : null,
        goalsAgainstPerGame: homeTable ? round1(homeTable.goalsAgainst / homeTable.gamesPlayed) : null,
        score: state === 'in' ? homeComp.score || '0' : null,
      };

      const awayStats: TeamOfficialStats = {
        name: awayName,
        rank: awayTable?.rank ?? null,
        record: awayComp.records?.[0]?.summary || '',
        form: awayComp.form || '',
        goalsForPerGame: awayTable ? round1(awayTable.goalsFor / awayTable.gamesPlayed) : null,
        goalsAgainstPerGame: awayTable ? round1(awayTable.goalsAgainst / awayTable.gamesPlayed) : null,
        score: state === 'in' ? awayComp.score || '0' : null,
      };

      const matchId = `espn-${league.slug}-${ev.id}`;
      const prevMatch = existingById.get(matchId);
      const prevMap = prevMatch
        ? new Map(prevMatch.outcomes.map((o) => [o.label, o.probabilityPct]))
        : undefined;

      const minuteParsed = parseInt(ev.status?.displayClock || '45', 10);
      const liveMinute = Number.isNaN(minuteParsed) ? 45 : minuteParsed;

      const outcomes = buildFootballProbabilities({
        homeStats,
        awayStats,
        leagueAvg: standings.leagueAvgGoalsPerTeam,
        leagueSlug: league.slug,
        isLive: state === 'in',
        liveMinuteEstimate: liveMinute,
        previousMap: prevMap,
      });

      const scorePart =
        state === 'in' ? ` (${homeStats.score}-${awayStats.score})` : '';

      collected.push({
        id: matchId,
        sport: 'Fotbal' as SportCategory,
        league: league.label,
        leagueSlug: league.slug,
        matchName: `${homeName} vs ${awayName}`,
        kickoffIso: ev.date || now.toISOString(),
        statusText: `${formatKickoffRo(ev.date || '', state, ev.status?.type?.shortDetail || '')}${scorePart}`,
        venue: comp?.venue?.fullName || undefined,
        isLive: state === 'in',
        officialSource: 'Date oficiale ligă (ESPN)',
        homeTeamId: homeComp.team.id,
        awayTeamId: awayComp.team.id,
        homeStats,
        awayStats,
        updatedAt: now.toISOString(),
        source: 'official',
        outcomes,
      });
    }
  });

  // Basketball official upcoming games (NBA & FIBA) strictly within the next 14 days
  for (const bballLeague of [
    { slug: 'nba', label: 'NBA', sourceLabel: 'Date oficiale NBA (ESPN)' },
    { slug: 'fiba', label: 'FIBA International', sourceLabel: 'Date oficiale FIBA (ESPN)' },
  ]) {
    try {
      const bballBase = await fetchJsonSafe<RawScoreboardPayload>(
        `https://site.web.api.espn.com/apis/site/v2/sports/basketball/${bballLeague.slug}/scoreboard`
      );
      const bballYmds = collectUpcomingYmdsFromCalendar(
        bballBase?.leagues?.[0]?.calendar,
        14,
        true
      );
      const allBballYmds = Array.from(new Set([...collectRecentPastYmds(3), ...bballYmds]));
      const bballExtra = await mapInBatches(allBballYmds, 8, (ymd) =>
        fetchJsonSafe<RawScoreboardPayload>(
          `https://site.web.api.espn.com/apis/site/v2/sports/basketball/${bballLeague.slug}/scoreboard?dates=${ymd}`,
          4500,
          getDateCacheTtl(ymd)
        )
      );
      const seenBball = new Set<string>();
      const completedBball: RawScoreboardEvent[] = [];
      const activeBball: RawScoreboardEvent[] = [];
      for (const data of [bballBase, ...bballExtra]) {
        if (!data?.events) continue;
        for (const ev of data.events) {
          if (!ev.id || seenBball.has(ev.id)) continue;
          seenBball.add(ev.id);
          const state = ev.status?.type?.state || 'pre';
          if (state === 'post') completedBball.push(ev);
          else activeBball.push(ev);
        }
      }

      // 1. Empirical learning from finished basketball matches
      completedBball.sort(
        (a, b) => new Date(a.date || 0).getTime() - new Date(b.date || 0).getTime()
      );
      for (const ev of completedBball) {
        if (!ev.id) continue;
        const matchId = `espn-${bballLeague.slug}-${ev.id}`;
        if (calibrationEngine.hasProcessedMatch(matchId)) continue;

        const comp = ev.competitions?.[0];
        const homeComp =
          comp?.competitors?.find((c) => c.homeAway === 'home') || comp?.competitors?.[0];
        const awayComp =
          comp?.competitors?.find((c) => c.homeAway === 'away') || comp?.competitors?.[1];
        if (!homeComp?.team?.displayName || !awayComp?.team?.displayName) continue;

        const homeScore = Number(homeComp.score);
        const awayScore = Number(awayComp.score);
        if (!Number.isFinite(homeScore) || !Number.isFinite(awayScore) || (homeScore === 0 && awayScore === 0)) {
          continue;
        }

        const homeStats: TeamOfficialStats = {
          name: homeComp.team.displayName,
          rank: null,
          record: homeComp.records?.[0]?.summary || '',
          form: '',
          goalsForPerGame: null,
          goalsAgainstPerGame: null,
          score: null,
        };
        const awayStats: TeamOfficialStats = {
          name: awayComp.team.displayName,
          rank: null,
          record: awayComp.records?.[0]?.summary || '',
          form: '',
          goalsForPerGame: null,
          goalsAgainstPerGame: null,
          score: null,
        };

        const rawOutcomes = buildNbaProbabilities({
          homeStats,
          awayStats,
          leagueSlug: bballLeague.slug,
          _skipOriginal: true,
          _skipCalibration: true,
        });
        const totalPts = homeScore + awayScore;
        const graded = rawOutcomes
          .filter((o) => !o.id.startsWith('nba-ep'))
          .map((o) => {
          let hit = false;
          if (o.id === 'nba-o216') hit = totalPts > 216.5;
          else if (o.id === 'nba-o226') hit = totalPts > 226.5;
          else if (o.id === 'nba-hhome') hit = homeScore + 6.5 > awayScore;
          else if (o.id === 'nba-haway') hit = awayScore + 6.5 > homeScore;
          return {
            label: o.label,
            rawProbPct: o.probabilityPct,
            hit,
          };
        });

        calibrationEngine.recordCompletedMatch({
          matchId,
          sport: 'Baschet',
          leagueSlug: bballLeague.slug,
          homeTeamName: homeStats.name,
          awayTeamName: awayStats.name,
          homeScore,
          awayScore,
          expectedHome: 110,
          expectedAway: 110,
          expectedTotal: 220,
          outcomes: graded,
        });
      }

      // 2. Score upcoming & live basketball matches using learned calibration
      for (const ev of activeBball) {
        const state = ev.status?.type?.state || 'pre';
        if (!ev.id) continue;

        const evMs = ev.date ? new Date(ev.date).getTime() : NaN;
        if (
          state !== 'in' &&
          !Number.isNaN(evMs) &&
          (evMs > maxHorizonMs || evMs < minHorizonMs)
        ) {
          continue;
        }

        const comp = ev.competitions?.[0];
        const homeComp =
          comp?.competitors?.find((c) => c.homeAway === 'home') || comp?.competitors?.[0];
        const awayComp =
          comp?.competitors?.find((c) => c.homeAway === 'away') || comp?.competitors?.[1];
        if (!homeComp?.team?.displayName || !awayComp?.team?.displayName) continue;

        const homeStats: TeamOfficialStats = {
          name: homeComp.team.displayName,
          rank: null,
          record: homeComp.records?.[0]?.summary || '',
          form: '',
          goalsForPerGame: null,
          goalsAgainstPerGame: null,
          score: state === 'in' ? homeComp.score || '0' : null,
        };
        const awayStats: TeamOfficialStats = {
          name: awayComp.team.displayName,
          rank: null,
          record: awayComp.records?.[0]?.summary || '',
          form: '',
          goalsForPerGame: null,
          goalsAgainstPerGame: null,
          score: state === 'in' ? awayComp.score || '0' : null,
        };

        const matchId = `espn-${bballLeague.slug}-${ev.id}`;
        const prevMatch = existingById.get(matchId);
        const prevMap = prevMatch
          ? new Map(prevMatch.outcomes.map((o) => [o.label, o.probabilityPct]))
          : undefined;

        collected.push({
          id: matchId,
          sport: 'Baschet',
          league: bballLeague.label,
          leagueSlug: bballLeague.slug,
          matchName: `${homeStats.name} vs ${awayStats.name}`,
          kickoffIso: ev.date || now.toISOString(),
          statusText: formatKickoffRo(ev.date || '', state, ev.status?.type?.shortDetail || ''),
          venue: comp?.venue?.fullName || undefined,
          isLive: state === 'in',
          officialSource: bballLeague.sourceLabel,
          homeTeamId: homeComp.team.id,
          awayTeamId: awayComp.team.id,
          homeStats,
          awayStats,
          updatedAt: now.toISOString(),
          source: 'official',
          outcomes: buildNbaProbabilities({
            homeStats,
            awayStats,
            leagueSlug: bballLeague.slug,
            previousMap: prevMap,
          }),
        });
      }
    } catch {
      // Ignore basketball error
    }
  }

  // Tennis official ATP & WTA upcoming & live matches
  await Promise.all(
    (['atp', 'wta'] as const).map(async (tour) => {
      const tennisMatches = await fetchTennisTourMatches(tour, existingById, false);
      collected.push(...tennisMatches);
    })
  );

  calibrationEngine.flushNow();

  collected.sort((a, b) => {
    if (a.isLive !== b.isLive) return Number(b.isLive) - Number(a.isLive);
    return new Date(a.kickoffIso).getTime() - new Date(b.kickoffIso).getTime();
  });

  return collected;
}

interface RawTennisCompetitor {
  id?: string;
  homeAway?: string;
  order?: number;
  winner?: boolean;
  curatedRank?: { current?: number };
  linescores?: Array<{ value?: number; winner?: boolean }>;
  athlete?: { id?: string; displayName?: string };
  roster?: { displayName?: string };
}

interface RawTennisComp {
  id?: string;
  date?: string;
  status?: { type?: { state?: string; completed?: boolean; shortDetail?: string } };
  venue?: { fullName?: string; court?: string };
  format?: { regulation?: { periods?: number } };
  round?: { displayName?: string };
  notes?: Array<{ text?: string }>;
  competitors?: RawTennisCompetitor[];
}

interface RawTennisScoreboard {
  leagues?: Array<{ calendar?: unknown[] }>;
  events?: Array<{
    id?: string;
    name?: string;
    venue?: { fullName?: string };
    competitions?: RawTennisComp[];
    groupings?: Array<{
      grouping?: { displayName?: string };
      competitions?: RawTennisComp[];
    }>;
  }>;
}

async function fetchTennisTourMatches(
  tour: 'atp' | 'wta',
  existingById: Map<string, TrackedMatch>,
  onlyLive: boolean
): Promise<TrackedMatch[]> {
  const results: TrackedMatch[] = [];
  const now = new Date();
  const [ranks, baseData] = await Promise.all([
    getTennisRankings(tour),
    fetchJsonSafe<RawTennisScoreboard>(
      `https://site.web.api.espn.com/apis/site/v2/sports/tennis/${tour}/scoreboard`,
      onlyLive ? 3200 : 4500
    ),
  ]);

  if (!baseData) return results;

  const maxHorizonMs = getTwoWeekHorizonEndMs(now);
  const minHorizonMs = now.getTime() - 12 * 3600 * 1000;
  const startRangeYmd = formatYmd(new Date(now.getTime() - 3 * 86400000));
  const endRangeYmd = formatYmd(new Date(maxHorizonMs));

  const extraPages = onlyLive
    ? []
    : await Promise.all([
        fetchJsonSafe<RawTennisScoreboard>(
          `https://site.web.api.espn.com/apis/site/v2/sports/tennis/${tour}/scoreboard?dates=${startRangeYmd}-${endRangeYmd}`,
          4500,
          60 * 1000
        ),
        ...await mapInBatches(
          collectUpcomingYmdsFromCalendar(baseData.leagues?.[0]?.calendar, 14, false),
          6,
          (ymd) =>
            fetchJsonSafe<RawTennisScoreboard>(
              `https://site.web.api.espn.com/apis/site/v2/sports/tennis/${tour}/scoreboard?dates=${ymd}`,
              4000,
              getDateCacheTtl(ymd)
            )
        ),
      ]);

  const seenCompIds = new Set<string>();

  for (const payload of [baseData, ...extraPages]) {
    if (!payload?.events) continue;
    for (const ev of payload.events) {
      const tournamentName = ev.name || (tour === 'atp' ? 'ATP Tour' : 'WTA Tour');
      const allComps: Array<{ groupName: string; comp: RawTennisComp }> = [
        ...(ev.competitions || []).map((comp) => ({ groupName: 'Singles', comp })),
        ...(ev.groupings || []).flatMap((g) =>
          (g.competitions || []).map((comp) => ({
            groupName: g.grouping?.displayName || 'Singles',
            comp,
          }))
        ),
      ];

      // Cache completed matches in tournament per player & calibrate empirical model
      for (const { comp } of allComps) {
        if (!comp.status?.type?.completed || !comp.competitors || comp.competitors.length < 2) {
          continue;
        }
        const c1 = comp.competitors[0];
        const c2 = comp.competitors[1];
        const n1 = c1.athlete?.displayName || c1.roster?.displayName || '';
        const n2 = c2.athlete?.displayName || c2.roster?.displayName || '';
        if (!n1 || !n2 || n1 === 'TBD' || n2 === 'TBD') continue;

        const setsScore = (c1.linescores || [])
          .map((ls, idx) => `${ls.value ?? 0}-${c2.linescores?.[idx]?.value ?? 0}`)
          .join(', ');
        const d = new Date(comp.date || '');
        const ddMm = Number.isNaN(d.getTime())
          ? ''
          : `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;

        for (const [selfComp, oppComp, oppName] of [
          [c1, c2, n2] as const,
          [c2, c1, n1] as const,
        ]) {
          const aid = selfComp.id || selfComp.athlete?.id;
          if (!aid) continue;
          const resChar: 'V' | 'Î' = selfComp.winner ? 'V' : 'Î';
          const setsWon = (selfComp.linescores || []).filter((ls) => ls.winner).length;
          const setsLost = (oppComp.linescores || []).filter((ls) => ls.winner).length;
          const summaryItem: RecentMatchSummary = {
            dateDdMm: ddMm || 'Tur',
            line: `${ddMm || tournamentName}: ${n1} vs ${n2} (${setsScore || comp.notes?.[0]?.text || ''}) (${resChar})`,
            result: resChar,
            competitionTag: tour.toUpperCase(),
            goalsFor: setsWon,
            goalsAgainst: setsLost,
            opponentId: oppComp.id || oppComp.athlete?.id || '',
            opponentName: oppName,
            scoreStr: setsScore,
          };
          const prevList = tennisTournamentHistoryCache.get(aid) || [];
          if (!prevList.some((x) => x.line === summaryItem.line)) {
            tennisTournamentHistoryCache.set(aid, [summaryItem, ...prevList].slice(0, 10));
          }
        }

        if (!onlyLive && comp.id) {
          const completedMatchId = `espn-tennis-${tour}-${comp.id}`;
          if (!calibrationEngine.hasProcessedMatch(completedMatchId)) {
            const p1Id = c1.id || c1.athlete?.id;
            const p2Id = c2.id || c2.athlete?.id;
            const p1World =
              (p1Id ? ranks.byId.get(p1Id) : undefined) || ranks.byName.get(n1.toLowerCase());
            const p2World =
              (p2Id ? ranks.byId.get(p2Id) : undefined) || ranks.byName.get(n2.toLowerCase());
            const l1 = c1.linescores || [];
            const l2 = c2.linescores || [];
            const p1Sets = l1.filter((s) => s.winner).length;
            const p2Sets = l2.filter((s) => s.winner).length;
            const totalSets = p1Sets + p2Sets;
            if (totalSets > 0) {
              let p1Games = 0;
              let p2Games = 0;
              let hadTb = false;
              for (let i = 0; i < Math.max(l1.length, l2.length); i++) {
                const g1 = Number(l1[i]?.value ?? 0);
                const g2 = Number(l2[i]?.value ?? 0);
                p1Games += g1;
                p2Games += g2;
                if ((g1 === 7 && g2 === 6) || (g1 === 6 && g2 === 7)) hadTb = true;
              }
              const totalGames = p1Games + p2Games;
              const p1Won = Boolean(c1.winner) || p1Sets > p2Sets;
              const p2Won = Boolean(c2.winner) || p2Sets > p1Sets;
              const set1P1Won = Boolean(l1[0]?.winner) || Number(l1[0]?.value ?? 0) > Number(l2[0]?.value ?? 0);
              const bestOfSets = comp.format?.regulation?.periods ?? 3;

              const rawTennis = buildTennisMarkets({
                p1Name: n1,
                p2Name: n2,
                p1Rank: p1World?.rank ?? null,
                p2Rank: p2World?.rank ?? null,
                p1Seed: c1.curatedRank?.current ?? null,
                p2Seed: c2.curatedRank?.current ?? null,
                tour,
                bestOfSets,
                isLive: false,
                p1SetsWon: 0,
                p2SetsWon: 0,
                _skipOriginal: true,
                _skipCalibration: true,
              });

              const gradedTennis = rawTennis.map((o) => {
                let hit = false;
                if (o.id === 't-w1') hit = p1Won;
                else if (o.id === 't-w2') hit = p2Won;
                else if (o.id === 't-s1-1') hit = set1P1Won;
                else if (o.id === 't-s1-2') hit = !set1P1Won;
                else if (o.id === 't-go195') hit = totalGames > 19.5;
                else if (o.id === 't-go215') hit = totalGames > 21.5;
                else if (o.id === 't-gu235') hit = totalGames < 23.5;
                else if (o.id === 't-gu255') hit = totalGames < 25.5;
                else if (o.id === 't-set-o25') hit = totalSets > (bestOfSets >= 5 ? 3.5 : 2.5);
                else if (o.id === 't-h1') hit = p1Games + 3.5 > p2Games;
                else if (o.id === 't-h2') hit = p2Games + 3.5 > p1Games;
                else if (o.id === 't-tb-yes') hit = hadTb;
                else if (o.id === 't-tb-no') hit = !hadTb;
                else if (o.id === 't-sc-20') hit = p1Sets === 2 && p2Sets === 0;
                else if (o.id === 't-sc-02') hit = p1Sets === 0 && p2Sets === 2;
                else if (o.id === 't-sc-21') hit = p1Sets === 2 && p2Sets === 1;
                else if (o.id === 't-sc-12') hit = p1Sets === 1 && p2Sets === 2;
                return {
                  label: o.label,
                  rawProbPct: o.probabilityPct,
                  hit,
                };
              });

              calibrationEngine.recordCompletedMatch({
                matchId: completedMatchId,
                sport: 'Tenis',
                leagueSlug: tour,
                homeTeamName: n1,
                awayTeamName: n2,
                homeScore: p1Sets,
                awayScore: p2Sets,
                expectedHome: 1.2,
                expectedAway: 1.0,
                expectedTotal: 2.2,
                outcomes: gradedTennis,
              });
            }
          }
        }
      }

      for (const { groupName, comp } of allComps) {
        if (!comp.id || seenCompIds.has(comp.id)) continue;
        seenCompIds.add(comp.id);

        const state = comp.status?.type?.state || 'pre';
        if (state === 'post') continue;
        if (onlyLive && state !== 'in') continue;

        const compMs = comp.date ? new Date(comp.date).getTime() : NaN;
        if (
          state !== 'in' &&
          !Number.isNaN(compMs) &&
          (compMs > maxHorizonMs || compMs < minHorizonMs)
        ) {
          continue;
        }

        const c1 = comp.competitors?.[0];
        const c2 = comp.competitors?.[1];
        const p1Name = c1?.athlete?.displayName || c1?.roster?.displayName || '';
        const p2Name = c2?.athlete?.displayName || c2?.roster?.displayName || '';
        if (!p1Name || !p2Name || p1Name === 'TBD' || p2Name === 'TBD') continue;

        const p1Id = c1?.id || c1?.athlete?.id;
        const p2Id = c2?.id || c2?.athlete?.id;
        const p1World =
          (p1Id ? ranks.byId.get(p1Id) : undefined) || ranks.byName.get(p1Name.toLowerCase());
        const p2World =
          (p2Id ? ranks.byId.get(p2Id) : undefined) || ranks.byName.get(p2Name.toLowerCase());

        const p1Seed = c1?.curatedRank?.current ?? null;
        const p2Seed = c2?.curatedRank?.current ?? null;

        const p1SetsWon = (c1?.linescores || []).filter((ls) => ls.winner).length;
        const p2SetsWon = (c2?.linescores || []).filter((ls) => ls.winner).length;
        const liveSetsStr =
          state === 'in' && (c1?.linescores?.length || 0) > 0
            ? ` (${(c1?.linescores || [])
                .map((ls, idx) => `${ls.value ?? 0}-${c2?.linescores?.[idx]?.value ?? 0}`)
                .join(', ')})`
            : '';

        const matchId = `espn-tennis-${tour}-${comp.id}`;
        const prevMatch = existingById.get(matchId);
        const prevMap = prevMatch
          ? new Map(prevMatch.outcomes.map((o) => [o.label, o.probabilityPct]))
          : undefined;

        const bestOfSets = comp.format?.regulation?.periods ?? 3;
        const allMarkets = buildTennisMarkets({
          p1Name,
          p2Name,
          p1Rank: p1World?.rank ?? null,
          p2Rank: p2World?.rank ?? null,
          p1Seed,
          p2Seed,
          tour,
          bestOfSets,
          isLive: state === 'in',
          p1SetsWon,
          p2SetsWon,
          previousMap: prevMap,
        });

        const roundLabel = comp.round?.displayName ? `${comp.round.displayName} · ` : '';
        const courtLabel = comp.venue?.court || comp.venue?.fullName || ev.venue?.fullName;
        const leagueLabel = `${tour.toUpperCase()} · ${tournamentName}${
          groupName.toLowerCase().includes('doubles') ? ' (Dublu)' : ''
        }`;

        const p1Record = p1Seed ? `Favorit #${p1Seed}` : p1World ? `${p1World.points} pct` : '';
        const p2Record = p2Seed ? `Favorit #${p2Seed}` : p2World ? `${p2World.points} pct` : '';

        results.push({
          id: matchId,
          sport: 'Tenis',
          league: leagueLabel,
          leagueSlug: tour,
          matchName: `${p1Name} vs ${p2Name}`,
          kickoffIso: comp.date || now.toISOString(),
          statusText: `${roundLabel}${formatKickoffRo(
            comp.date || '',
            state,
            comp.status?.type?.shortDetail || ''
          )}${liveSetsStr}`,
          venue: courtLabel,
          isLive: state === 'in',
          officialSource: `Date oficiale ${tour.toUpperCase()} (ESPN)`,
          homeTeamId: p1Id,
          awayTeamId: p2Id,
          homeStats: {
            name: p1Name,
            rank: p1World?.rank ?? null,
            record: p1Record,
            form: '',
            goalsForPerGame: null,
            goalsAgainstPerGame: null,
            score: state === 'in' ? String(p1SetsWon) : null,
          },
          awayStats: {
            name: p2Name,
            rank: p2World?.rank ?? null,
            record: p2Record,
            form: '',
            goalsForPerGame: null,
            goalsAgainstPerGame: null,
            score: state === 'in' ? String(p2SetsWon) : null,
          },
          updatedAt: now.toISOString(),
          source: 'official',
          outcomes: allMarkets.slice(0, 6),
        });
      }
    }
  }

  return results;
}

export async function fetchLiveOfficialMatches(
  existingMatches: TrackedMatch[]
): Promise<TrackedMatch[]> {
  const existingById = new Map(existingMatches.map((m) => [m.id, m]));
  const now = new Date();
  const todayYmd = formatYmd(now);
  const liveMatches: TrackedMatch[] = [];

  await Promise.all([
    mapInBatches(SOCCER_LEAGUES, 8, async (league) => {
      const [standings, data] = await Promise.all([
        getSoccerStandings(league.slug),
        fetchJsonSafe<RawScoreboardPayload>(
          `https://site.web.api.espn.com/apis/site/v2/sports/soccer/${league.slug}/scoreboard?dates=${todayYmd}`,
          3200
        ),
      ]);
      for (const ev of data?.events || []) {
        const state = ev.status?.type?.state || 'pre';
        if (state !== 'in' || !ev.id) continue;

        const comp = ev.competitions?.[0];
        const homeComp =
          comp?.competitors?.find((c) => c.homeAway === 'home') || comp?.competitors?.[0];
        const awayComp =
          comp?.competitors?.find((c) => c.homeAway === 'away') || comp?.competitors?.[1];
        if (!homeComp?.team?.displayName || !awayComp?.team?.displayName) continue;

        const homeName = homeComp.team.displayName;
        const awayName = awayComp.team.displayName;
        const homeTable = standings.teams.get(homeName.toLowerCase());
        const awayTable = standings.teams.get(awayName.toLowerCase());

        const homeStats: TeamOfficialStats = {
          name: homeName,
          rank: homeTable?.rank ?? null,
          record: homeComp.records?.[0]?.summary || '',
          form: homeComp.form || '',
          goalsForPerGame: homeTable ? round1(homeTable.goalsFor / homeTable.gamesPlayed) : null,
          goalsAgainstPerGame: homeTable ? round1(homeTable.goalsAgainst / homeTable.gamesPlayed) : null,
          score: homeComp.score || '0',
        };
        const awayStats: TeamOfficialStats = {
          name: awayName,
          rank: awayTable?.rank ?? null,
          record: awayComp.records?.[0]?.summary || '',
          form: awayComp.form || '',
          goalsForPerGame: awayTable ? round1(awayTable.goalsFor / awayTable.gamesPlayed) : null,
          goalsAgainstPerGame: awayTable ? round1(awayTable.goalsAgainst / awayTable.gamesPlayed) : null,
          score: awayComp.score || '0',
        };

        const matchId = `espn-${league.slug}-${ev.id}`;
        const prevMatch = existingById.get(matchId);
        const prevMap = prevMatch
          ? new Map(prevMatch.outcomes.map((o) => [o.label, o.probabilityPct]))
          : undefined;

        const minuteParsed = parseInt(ev.status?.displayClock || '45', 10);
        const liveMinute = Number.isNaN(minuteParsed) ? 45 : minuteParsed;

        liveMatches.push({
          id: matchId,
          sport: 'Fotbal',
          league: league.label,
          leagueSlug: league.slug,
          matchName: `${homeName} vs ${awayName}`,
          kickoffIso: ev.date || now.toISOString(),
          statusText: `${formatKickoffRo(ev.date || '', state, ev.status?.type?.shortDetail || '')} (${homeStats.score}-${awayStats.score})`,
          venue: comp?.venue?.fullName || undefined,
          isLive: true,
          officialSource: 'Date oficiale ligă (ESPN)',
          homeTeamId: homeComp.team.id,
          awayTeamId: awayComp.team.id,
          homeStats,
          awayStats,
          updatedAt: now.toISOString(),
          source: 'official',
          outcomes: buildFootballProbabilities({
            homeStats,
            awayStats,
            leagueAvg: standings.leagueAvgGoalsPerTeam,
            leagueSlug: league.slug,
            isLive: true,
            liveMinuteEstimate: liveMinute,
            previousMap: prevMap,
          }),
        });
      }
    }),
    (async () => {
      const data = await fetchJsonSafe<RawScoreboardPayload>(
        'https://site.web.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard',
        3200
      );
      for (const ev of data?.events || []) {
        const state = ev.status?.type?.state || 'pre';
        if (state !== 'in' || !ev.id) continue;
        const comp = ev.competitions?.[0];
        const homeComp =
          comp?.competitors?.find((c) => c.homeAway === 'home') || comp?.competitors?.[0];
        const awayComp =
          comp?.competitors?.find((c) => c.homeAway === 'away') || comp?.competitors?.[1];
        if (!homeComp?.team?.displayName || !awayComp?.team?.displayName) continue;

        const homeStats: TeamOfficialStats = {
          name: homeComp.team.displayName,
          rank: null,
          record: homeComp.records?.[0]?.summary || '',
          form: '',
          goalsForPerGame: null,
          goalsAgainstPerGame: null,
          score: homeComp.score || '0',
        };
        const awayStats: TeamOfficialStats = {
          name: awayComp.team.displayName,
          rank: null,
          record: awayComp.records?.[0]?.summary || '',
          form: '',
          goalsForPerGame: null,
          goalsAgainstPerGame: null,
          score: awayComp.score || '0',
        };

        const matchId = `espn-nba-${ev.id}`;
        const prevMatch = existingById.get(matchId);
        const prevMap = prevMatch
          ? new Map(prevMatch.outcomes.map((o) => [o.label, o.probabilityPct]))
          : undefined;

        liveMatches.push({
          id: matchId,
          sport: 'Baschet',
          league: 'NBA',
          leagueSlug: 'nba',
          matchName: `${homeStats.name} vs ${awayStats.name}`,
          kickoffIso: ev.date || now.toISOString(),
          statusText: `${formatKickoffRo(ev.date || '', state, ev.status?.type?.shortDetail || '')} (${homeStats.score}-${awayStats.score})`,
          venue: comp?.venue?.fullName || undefined,
          isLive: true,
          officialSource: 'Date oficiale NBA (ESPN)',
          homeTeamId: homeComp.team.id,
          awayTeamId: awayComp.team.id,
          homeStats,
          awayStats,
          updatedAt: now.toISOString(),
          source: 'official',
          outcomes: buildNbaProbabilities({
            homeStats,
            awayStats,
            leagueSlug: 'nba',
            previousMap: prevMap,
          }),
        });
      }
    })(),
    ...(['atp', 'wta'] as const).map(async (tour) => {
      const liveTennis = await fetchTennisTourMatches(tour, existingById, true);
      liveMatches.push(...liveTennis);
    }),
  ]);

  return liveMatches;
}

export function getLeaguesCatalog(matches: TrackedMatch[] = []): LeagueCatalogItem[] {
  const countsByKey = new Map<string, number>();
  for (const m of matches) {
    if (m.leagueSlug) {
      const key = `${m.sport}::${m.leagueSlug}`;
      countsByKey.set(key, (countsByKey.get(key) ?? 0) + 1);
    }
    const labelKey = `${m.sport}::label:${m.league.toLowerCase()}`;
    countsByKey.set(labelKey, (countsByKey.get(labelKey) ?? 0) + 1);
  }

  const soccerItems: LeagueCatalogItem[] = SOCCER_LEAGUES.map((l) => ({
    slug: l.slug,
    label: l.label,
    sport: 'Fotbal',
    countryOrRegion: l.countryOrRegion,
    tierLabel: l.tierLabel,
    tierOrder: l.tierOrder,
    hasStandings: l.hasStandings,
    liveOrUpcomingCount:
      countsByKey.get(`Fotbal::${l.slug}`) ??
      countsByKey.get(`Fotbal::label:${l.label.toLowerCase()}`) ??
      0,
  }));

  const extraItems: LeagueCatalogItem[] = EXTRA_CATALOG_LEAGUES.map((l) => ({
    ...l,
    liveOrUpcomingCount:
      l.sport === 'Tenis'
        ? matches.filter(
            (m) =>
              m.sport === 'Tenis' &&
              (m.leagueSlug === l.slug ||
                m.officialSource.toLowerCase().includes(l.slug))
          ).length
        : countsByKey.get(`${l.sport}::${l.slug}`) ??
          countsByKey.get(`${l.sport}::label:${l.label.toLowerCase()}`) ??
          0,
  }));

  return [...soccerItems, ...extraItems];
}

interface RawStandingsStat {
  name?: string;
  abbreviation?: string;
  value?: number;
  displayValue?: string;
}

interface RawStandingsEntry {
  team?: {
    id?: string;
    displayName?: string;
    shortDisplayName?: string;
    logos?: Array<{ href?: string }>;
  };
  note?: {
    color?: string;
    description?: string;
    rank?: number;
  };
  stats?: RawStandingsStat[];
}

interface RawStandingsGroup {
  name?: string;
  shortName?: string;
  standings?: {
    entries?: RawStandingsEntry[];
  };
}

interface RawEspnStandingsResponse {
  name?: string;
  shortName?: string;
  season?: { displayName?: string };
  children?: RawStandingsGroup[];
  standings?: {
    entries?: RawStandingsEntry[];
  };
}

function readStandingStat(
  stats: RawStandingsStat[] | undefined,
  name: string
): RawStandingsStat | undefined {
  return stats?.find((s) => s.name === name);
}

export async function getLeagueStandings(
  sport: SportCategory,
  slug: string
): Promise<LeagueStandingsPayload> {
  const cacheKey = `${sport}::${slug}`;
  const cached = leagueStandingsPayloadCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < 15 * 60 * 1000) {
    return cached.payload;
  }

  const catalog = getLeaguesCatalog();
  const league = catalog.find((l) => l.sport === sport && l.slug === slug) || {
    slug,
    label: slug.toUpperCase(),
    sport,
    countryOrRegion: 'Internațional',
    tierLabel: 'Ligă',
    tierOrder: 1,
    hasStandings: true,
  };

  // Tenis: Clasament mondial ATP / WTA
  if (sport === 'Tenis') {
    const tour = slug === 'wta' ? 'wta' : 'atp';
    const json = await fetchJsonSafe<{
      rankings?: Array<{
        name?: string;
        ranks?: Array<{
          current?: number;
          points?: number;
          athlete?: {
            id?: string;
            displayName?: string;
            shortName?: string;
            flag?: { href?: string };
          };
        }>;
      }>;
    }>(`https://site.api.espn.com/apis/site/v2/sports/tennis/${tour}/rankings`, 5000);

    const rows: StandingTableRow[] = (json?.rankings?.[0]?.ranks || [])
      .slice(0, 100)
      .map((r, idx) => ({
        rank: typeof r.current === 'number' ? r.current : idx + 1,
        teamId: r.athlete?.id,
        teamName: r.athlete?.displayName || 'Jucător',
        shortName: r.athlete?.shortName,
        logoUrl: r.athlete?.flag?.href,
        gamesPlayed: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDiff: '',
        points: String(Math.round(r.points ?? 0)),
      }));

    const payload: LeagueStandingsPayload = {
      league,
      seasonName: json?.rankings?.[0]?.name || `${tour.toUpperCase()} Singles Rankings`,
      groups: rows.length > 0 ? [{ groupName: `Clasament oficial ${tour.toUpperCase()} (Top 100)`, rows }] : [],
      note:
        rows.length === 0
          ? 'Clasamentul oficial nu este disponibil momentan de la ESPN.'
          : undefined,
      fetchedAt: new Date().toISOString(),
    };
    leagueStandingsPayloadCache.set(cacheKey, { fetchedAt: Date.now(), payload });
    return payload;
  }

  // Fotbal sau Baschet
  const espnSport = sport === 'Baschet' ? 'basketball' : 'soccer';
  const json = await fetchJsonSafe<RawEspnStandingsResponse>(
    `https://site.api.espn.com/apis/v2/sports/${espnSport}/${encodeURIComponent(slug)}/standings`,
    5500
  );

  const rawGroups: RawStandingsGroup[] =
    json?.children && json.children.length > 0
      ? json.children
      : json?.standings?.entries
      ? [{ name: json.name || league.label, standings: json.standings }]
      : [];

  const groups: StandingGroup[] = [];

  for (const grp of rawGroups) {
    const entries = grp.standings?.entries || [];
    if (entries.length === 0) continue;

    const rows: StandingTableRow[] = entries.map((entry, idx) => {
      const gp = Number(readStandingStat(entry.stats, 'gamesPlayed')?.value ?? 0) || 0;
      const wins = Number(readStandingStat(entry.stats, 'wins')?.value ?? 0) || 0;
      const draws = Number(readStandingStat(entry.stats, 'ties')?.value ?? 0) || 0;
      const losses = Number(readStandingStat(entry.stats, 'losses')?.value ?? 0) || 0;
      const gf = Number(readStandingStat(entry.stats, 'pointsFor')?.value ?? 0) || 0;
      const ga = Number(readStandingStat(entry.stats, 'pointsAgainst')?.value ?? 0) || 0;

      const diffStat =
        sport === 'Baschet'
          ? readStandingStat(entry.stats, 'differential') ||
            readStandingStat(entry.stats, 'pointDifferential')
          : readStandingStat(entry.stats, 'pointDifferential');
      const goalDiff =
        diffStat?.displayValue ||
        `${gf - ga >= 0 ? '+' : ''}${Math.round(gf - ga)}`;

      const rankStat =
        readStandingStat(entry.stats, 'rank') ||
        readStandingStat(entry.stats, 'playoffSeed');
      const rank =
        typeof rankStat?.value === 'number' && rankStat.value > 0
          ? rankStat.value
          : typeof entry.note?.rank === 'number' && entry.note.rank > 0
          ? entry.note.rank
          : idx + 1;

      const ptsDisplay =
        sport === 'Baschet'
          ? readStandingStat(entry.stats, 'winPercent')?.displayValue ||
            `${Math.round(wins)}-${Math.round(losses)}`
          : readStandingStat(entry.stats, 'points')?.displayValue ||
            String(Math.round(wins * 3 + draws));

      const recordSummary = readStandingStat(entry.stats, 'overall')?.displayValue;
      const streakOrLast10 =
        sport === 'Baschet'
          ? [
              readStandingStat(entry.stats, 'streak')?.displayValue,
              readStandingStat(entry.stats, 'Last Ten Games')?.displayValue,
            ]
              .filter(Boolean)
              .join(' · L10 ')
          : undefined;

      return {
        rank,
        teamId: entry.team?.id,
        teamName: entry.team?.displayName || 'Echipă',
        shortName: entry.team?.shortDisplayName,
        logoUrl: entry.team?.logos?.[0]?.href,
        gamesPlayed: gp || wins + draws + losses,
        wins,
        draws,
        losses,
        goalsFor: gf,
        goalsAgainst: ga,
        goalDiff,
        points: ptsDisplay,
        recordSummary,
        streakOrLast10: streakOrLast10 || undefined,
        zoneNote: entry.note?.description,
        zoneColor: entry.note?.color,
      };
    });

    // Sortăm întotdeauna crescător după loc (rank), apoi puncte/golaveraj
    rows.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      const pa = Number(a.points);
      const pb = Number(b.points);
      if (Number.isFinite(pa) && Number.isFinite(pb) && pb !== pa) return pb - pa;
      return b.wins - a.wins;
    });

    groups.push({
      groupName: grp.name || grp.shortName || league.label,
      rows,
    });
  }

  const payload: LeagueStandingsPayload = {
    league,
    seasonName: json?.season?.displayName || json?.name || league.label,
    groups,
    note:
      groups.length === 0
        ? 'Această competiție nu are un clasament tabelar oficial publicat (de ex. format eliminatoriu de cupă sau date indisponibile pe sursa oficială).'
        : undefined,
    fetchedAt: new Date().toISOString(),
  };

  leagueStandingsPayloadCache.set(cacheKey, { fetchedAt: Date.now(), payload });
  return payload;
}

