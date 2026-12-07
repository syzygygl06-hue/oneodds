export type SportCategory = 'Fotbal' | 'Baschet' | 'Tenis';

export interface TeamOfficialStats {
  name: string;
  rank: number | null;
  record: string;
  form: string;
  goalsForPerGame: number | null;
  goalsAgainstPerGame: number | null;
  score: string | null;
}

export interface MarketProbability {
  id: string;
  category?: string;
  label: string;
  probabilityPct: number;
  originalProbabilityPct?: number;
  previousProbabilityPct: number;
  confidenceTier: 'Ridicată' | 'Medie' | 'Moderată';
  rationale: string;
  isBestPick: boolean;
}

export interface MatchBoxscoreAverages {
  sampleGames: number;
  homeAvgYellowCards: number | null;
  awayAvgYellowCards: number | null;
  avgTotalYellowCards: number | null;
  homeAvgFouls: number | null;
  awayAvgFouls: number | null;
  avgTotalFouls: number | null;
  homeAvgShotsOnTarget: number | null;
  awayAvgShotsOnTarget: number | null;
  avgTotalShotsOnTarget: number | null;
  homeAvgTotalShots: number | null;
  awayAvgTotalShots: number | null;
  homeAvgCorners: number | null;
  awayAvgCorners: number | null;
  avgTotalCorners: number | null;
}

export interface TeamRecentMatchItem {
  dateDdMm: string;
  line: string;
  result: 'V' | 'E' | 'Î';
  scoreStr: string;
  opponentName: string;
  competitionTag?: string;
}

export interface HeadToHeadMatchItem {
  dateLabel: string;
  homeName: string;
  awayName: string;
  homeScore: number;
  awayScore: number;
  line: string;
  competitionTag?: string;
}

export interface TeamRecentSummary {
  teamName: string;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  matches: TeamRecentMatchItem[];
}

export interface PlayerSquadMember {
  name: string;
  position?: string;
  roleStat?: string;
  status:
    | 'Titular'
    | 'Activ'
    | 'Rezervă'
    | 'Nu joacă'
    | 'Lider'
    | 'Accidentat'
    | 'Incert';
}

export interface TeamPlayersContext {
  teamName: string;
  formation?: string;
  lineupConfirmed: boolean;
  injuryReportAvailable?: boolean;
  starters: PlayerSquadMember[];
  notPlaying?: PlayerSquadMember[];
  keyLeaders: PlayerSquadMember[];
  absences: PlayerSquadMember[];
  attackBoostPct?: number;
}

export interface MatchPlayerAnalysis {
  home: TeamPlayersContext;
  away: TeamPlayersContext;
  impactSummary: string;
}

export interface MatchFullMarketsPayload {
  match: TrackedMatch;
  kickoffChisinau: string;
  boxscoreAverages: MatchBoxscoreAverages;
  allMarkets: MarketProbability[];
  homeForm?: TeamRecentSummary | null;
  awayForm?: TeamRecentSummary | null;
  headToHead?: HeadToHeadMatchItem[];
  playerAnalysis?: MatchPlayerAnalysis | null;
  dataSourceNote: string;
}

export interface TrackedMatch {
  id: string;
  sport: SportCategory;
  league: string;
  leagueSlug?: string;
  matchName: string;
  kickoffIso: string;
  statusText: string;
  venue?: string;
  isLive: boolean;
  officialSource: string;
  homeStats: TeamOfficialStats;
  awayStats: TeamOfficialStats;
  updatedAt: string;
  source: 'official' | 'manual';
  outcomes: MarketProbability[];
}

export interface AlertRule {
  id: string;
  name: string;
  sport: SportCategory | 'Toate';
  minProbPct: number;
  marketKeyword: string;
  enabled: boolean;
  createdAt: string;
}

export interface TriggeredAlert {
  id: string;
  ruleId: string;
  ruleName: string;
  matchId: string;
  matchName: string;
  sport: SportCategory;
  league: string;
  outcomeLabel: string;
  probabilityPct: number;
  reason: string;
  triggeredAt: string;
  acknowledged: boolean;
}

export interface FeedConfig {
  mode: 'official';
  pollingIntervalMs: number;
  lastSyncAt: string | null;
  lastLiveSyncAt?: string | null;
  lastSyncError: string | null;
  totalOfficialCount: number;
  liveCount?: number;
}

export type PredictionSettlementStatus = 'pending' | 'won' | 'lost' | 'void';

export interface SavedPrediction {
  id: string;
  matchId: string;
  sport: SportCategory;
  league: string;
  leagueSlug?: string;
  matchName: string;
  homeTeamName: string;
  awayTeamName: string;
  kickoffIso: string;
  outcomeId: string;
  outcomeCategory?: string;
  outcomeLabel: string;
  probabilityPct: number;
  rationale: string;
  savedAt: string;
  status: PredictionSettlementStatus;
  finalScoreText?: string;
  settlementDetail?: string;
  settledAt?: string;
}

export type TicketSettlementStatus =
  | 'pending'
  | 'won'
  | 'lost'
  | 'void'
  | 'cashed_out';

export interface TicketSelection {
  id: string;
  matchId: string;
  sport: SportCategory;
  league: string;
  leagueSlug?: string;
  matchName: string;
  homeTeamName: string;
  awayTeamName: string;
  kickoffIso: string;
  outcomeId: string;
  outcomeCategory?: string;
  outcomeLabel: string;
  initialProbabilityPct: number;
  rationale: string;
  status: PredictionSettlementStatus;
  finalScoreText?: string;
  settlementDetail?: string;
  settledAt?: string;
}

export interface SavedTicket {
  id: string;
  name: string;
  selections: TicketSelection[];
  createdAt: string;
  status: TicketSettlementStatus;
  cashedOutAt?: string;
  cashedOutProbabilityPct?: number;
  settledAt?: string;
}

export interface AppSnapshot {
  matches: TrackedMatch[];
  rules: AlertRule[];
  alerts: TriggeredAlert[];
  savedPredictions: SavedPrediction[];
  savedTickets: SavedTicket[];
  feedConfig: FeedConfig;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  sources?: Array<{ title: string; uri: string }>;
  actionsTaken?: string[];
}

export interface LeagueCatalogItem {
  slug: string;
  label: string;
  sport: SportCategory;
  countryOrRegion: string;
  tierLabel: string;
  tierOrder: number;
  hasStandings: boolean;
  liveOrUpcomingCount?: number;
}

export interface StandingTableRow {
  rank: number;
  teamId?: string;
  teamName: string;
  shortName?: string;
  logoUrl?: string;
  gamesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: string;
  points: string;
  recordSummary?: string;
  streakOrLast10?: string;
  zoneNote?: string;
  zoneColor?: string;
}

export interface StandingGroup {
  groupName: string;
  rows: StandingTableRow[];
}

export interface LeagueStandingsPayload {
  league: LeagueCatalogItem;
  seasonName: string;
  groups: StandingGroup[];
  note?: string;
  fetchedAt: string;
}
