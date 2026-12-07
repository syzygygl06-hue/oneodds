import fs from 'node:fs';
import path from 'node:path';
import type { SportCategory } from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const CALIBRATION_FILE = path.join(DATA_DIR, 'calibration_state.json');

interface LeagueCalibrationRecord {
  matchesCount: number;
  actualTotalSum: number;
  expectedTotalSum: number;
  actualHomeSum: number;
  expectedHomeSum: number;
  actualAwaySum: number;
  expectedAwaySum: number;
  homeWins: number;
  draws: number;
  awayWins: number;
}

interface MarketCalibrationBucket {
  count: number;
  predictedProbSum: number;
  actualHitSum: number;
  brierSum: number;
}

interface TeamLearnedForm {
  matches: number;
  emaFor: number;
  emaAgainst: number;
  emaWinRate: number;
  lastUpdatedAt: string;
}

interface PersistedCalibrationState {
  version: number;
  updatedAt: string;
  processedMatchIds: string[];
  processedSettlementIds: string[];
  leagueModels: Record<string, LeagueCalibrationRecord>;
  marketStats: Record<string, MarketCalibrationBucket>;
  teamRecentStats: Record<string, TeamLearnedForm>;
}

export interface CompletedOutcomeObservation {
  label: string;
  rawProbPct: number;
  hit: boolean;
}

export interface CompletedMatchObservation {
  matchId: string;
  sport: SportCategory;
  leagueSlug: string;
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number;
  awayScore: number;
  expectedHome?: number;
  expectedAway?: number;
  expectedTotal?: number;
  outcomes: CompletedOutcomeObservation[];
}

export interface LeagueCalibrationFactors {
  sampleCount: number;
  goalMultiplier: number;
  homeGoalMultiplier: number;
  awayGoalMultiplier: number;
  nbaTotalOffset: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function logit(p: number): number {
  const clipped = clamp(p, 0.02, 0.98);
  return Math.log(clipped / (1 - clipped));
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

export function classifyMarketFamily(label: string, sport: SportCategory): string {
  const l = label.toLowerCase();
  if (sport === 'Fotbal') {
    if (l.includes('early payout')) {
      if (l.includes('+1')) return 'football_early_payout_1';
      if (l.includes('+3')) return 'football_early_payout_3';
      return 'football_early_payout_2';
    }
    if (l.includes('peste 0.5') || l.includes('over 0.5')) return 'football_over_05';
    if (l.includes('peste 1.5') || l.includes('over 1.5')) return 'football_over_15';
    if (l.includes('peste 2.5') || l.includes('over 2.5')) return 'football_over_25';
    if (l.includes('peste 3.5') || l.includes('over 3.5')) return 'football_over_35';
    if (l.includes('sub 1.5') || l.includes('under 1.5')) return 'football_under_15';
    if (l.includes('sub 2.5') || l.includes('under 2.5')) return 'football_under_25';
    if (l.includes('sub 3.5') || l.includes('under 3.5')) return 'football_under_35';
    if (l.includes('sub 4.5') || l.includes('under 4.5')) return 'football_under_45';
    if (l.includes('ambele marchează') || l.includes('(gg)')) return 'football_gg';
    if (l.includes('nu marchează ambele') || l.includes('(ng)')) return 'football_ng';
    if (l.startsWith('1x')) return 'football_dc_1x';
    if (l.startsWith('x2')) return 'football_dc_x2';
    if (l.startsWith('12')) return 'football_dc_12';
    if (l.startsWith('1 -') || l.startsWith('1 ')) return 'football_win_home';
    if (l.startsWith('2 -') || l.startsWith('2 ')) return 'football_win_away';
    if (l.startsWith('x -') || l.includes('egal')) return 'football_draw';
    return 'football_other';
  }
  if (sport === 'Baschet') {
    if (l.includes('early payout')) {
      if (l.includes('+10')) return 'nba_early_payout_10';
      if (l.includes('+15')) return 'nba_early_payout_15';
      return 'nba_early_payout_20';
    }
    if (l.includes('peste 216.5')) return 'nba_over_216';
    if (l.includes('peste 226.5')) return 'nba_over_226';
    if (l.includes('peste')) return 'nba_over_total';
    if (l.includes('sub')) return 'nba_under_total';
    if (l.includes('handicap') || l.includes('+6.5')) return 'nba_handicap';
    if (l.startsWith('1 -') || l.startsWith('2 -') || l.includes('câștigător')) return 'nba_win';
    return 'nba_other';
  }
  if (l.includes('set 1')) return 'tennis_set1';
  if (l.includes('2-0') || l.includes('0-2') || l.includes('2-1') || l.includes('1-2') || l.includes('3 seturi')) {
    return 'tennis_sets';
  }
  if (l.includes('peste') && l.includes('game')) return 'tennis_over_games';
  if (l.includes('sub') && l.includes('game')) return 'tennis_under_games';
  if (l.startsWith('1 -') || l.startsWith('2 -') || l.includes('victorie')) {
    return 'tennis_win';
  }
  return 'tennis_other';
}

class CalibrationEngine {
  private state: PersistedCalibrationState = {
    version: 1,
    updatedAt: new Date().toISOString(),
    processedMatchIds: [],
    processedSettlementIds: [],
    leagueModels: {},
    marketStats: {},
    teamRecentStats: {},
  };
  private processedMatches = new Set<string>();
  private processedSettlements = new Set<string>();
  private dirty = false;
  private flushTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.loadFromDisk();
  }

  private loadFromDisk() {
    try {
      if (fs.existsSync(CALIBRATION_FILE)) {
        const raw = fs.readFileSync(CALIBRATION_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedCalibrationState>;
        if (parsed && typeof parsed === 'object') {
          this.state = {
            version: parsed.version ?? 1,
            updatedAt: parsed.updatedAt || new Date().toISOString(),
            processedMatchIds: Array.isArray(parsed.processedMatchIds)
              ? parsed.processedMatchIds
              : [],
            processedSettlementIds: Array.isArray(parsed.processedSettlementIds)
              ? parsed.processedSettlementIds
              : [],
            leagueModels: parsed.leagueModels || {},
            marketStats: parsed.marketStats || {},
            teamRecentStats: parsed.teamRecentStats || {},
          };
          this.processedMatches = new Set(this.state.processedMatchIds);
          this.processedSettlements = new Set(this.state.processedSettlementIds);
        }
      }
    } catch {
      // Start clean if persisted file is corrupted or absent
    }
  }

  private scheduleSave() {
    this.dirty = true;
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flushNow();
    }, 1500);
  }

  public flushNow() {
    if (!this.dirty) return;
    this.dirty = false;
    try {
      this.state.updatedAt = new Date().toISOString();
      if (this.state.processedMatchIds.length > 3500) {
        this.state.processedMatchIds = this.state.processedMatchIds.slice(-3000);
        this.processedMatches = new Set(this.state.processedMatchIds);
      }
      if (this.state.processedSettlementIds.length > 2000) {
        this.state.processedSettlementIds = this.state.processedSettlementIds.slice(-1500);
        this.processedSettlements = new Set(this.state.processedSettlementIds);
      }
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(
        CALIBRATION_FILE,
        JSON.stringify(this.state, null, 2),
        'utf8'
      );
    } catch {
      // Ignore write error in read-only env
    }
  }

  private bumpMarketStat(
    key: string,
    rawProbPct: number,
    hit: boolean,
    weight = 1
  ) {
    const p = clamp(rawProbPct / 100, 0.02, 0.98);
    const y = hit ? 1 : 0;
    const prev = this.state.marketStats[key] || {
      count: 0,
      predictedProbSum: 0,
      actualHitSum: 0,
      brierSum: 0,
    };
    prev.count += weight;
    prev.predictedProbSum += p * weight;
    prev.actualHitSum += y * weight;
    prev.brierSum += Math.pow(p - y, 2) * weight;
    this.state.marketStats[key] = prev;
  }

  private updateTeamEma(
    sport: SportCategory,
    teamName: string,
    scored: number,
    conceded: number,
    winVal: number
  ) {
    const key = `${sport}:${teamName.toLowerCase().trim()}`;
    const prev = this.state.teamRecentStats[key];
    const alpha = 0.28;
    if (!prev) {
      this.state.teamRecentStats[key] = {
        matches: 1,
        emaFor: scored,
        emaAgainst: conceded,
        emaWinRate: winVal,
        lastUpdatedAt: new Date().toISOString(),
      };
      return;
    }
    this.state.teamRecentStats[key] = {
      matches: prev.matches + 1,
      emaFor: prev.emaFor * (1 - alpha) + scored * alpha,
      emaAgainst: prev.emaAgainst * (1 - alpha) + conceded * alpha,
      emaWinRate: prev.emaWinRate * (1 - alpha) + winVal * alpha,
      lastUpdatedAt: new Date().toISOString(),
    };
  }

  public hasProcessedMatch(matchId: string): boolean {
    return this.processedMatches.has(matchId);
  }

  public recordCompletedMatch(obs: CompletedMatchObservation): boolean {
    if (!obs.matchId || this.processedMatches.has(obs.matchId)) {
      return false;
    }
    this.processedMatches.add(obs.matchId);
    this.state.processedMatchIds.push(obs.matchId);

    const leagueKey = `${obs.sport}:${obs.leagueSlug || 'default'}`;
    const leagueRec = this.state.leagueModels[leagueKey] || {
      matchesCount: 0,
      actualTotalSum: 0,
      expectedTotalSum: 0,
      actualHomeSum: 0,
      expectedHomeSum: 0,
      actualAwaySum: 0,
      expectedAwaySum: 0,
      homeWins: 0,
      draws: 0,
      awayWins: 0,
    };

    const actualTotal = obs.homeScore + obs.awayScore;
    const expTotal =
      obs.expectedTotal ??
      (obs.sport === 'Baschet' ? 220 : obs.sport === 'Tenis' ? 22 : 2.65);
    const expHome = obs.expectedHome ?? expTotal * 0.54;
    const expAway = obs.expectedAway ?? expTotal * 0.46;

    leagueRec.matchesCount += 1;
    leagueRec.actualTotalSum += actualTotal;
    leagueRec.expectedTotalSum += expTotal;
    leagueRec.actualHomeSum += obs.homeScore;
    leagueRec.expectedHomeSum += expHome;
    leagueRec.actualAwaySum += obs.awayScore;
    leagueRec.expectedAwaySum += expAway;
    if (obs.homeScore > obs.awayScore) leagueRec.homeWins += 1;
    else if (obs.homeScore === obs.awayScore) leagueRec.draws += 1;
    else leagueRec.awayWins += 1;
    this.state.leagueModels[leagueKey] = leagueRec;

    // Update team recent learned form EMA
    const homeWinVal =
      obs.homeScore > obs.awayScore ? 1 : obs.homeScore === obs.awayScore ? 0.45 : 0;
    const awayWinVal =
      obs.awayScore > obs.homeScore ? 1 : obs.homeScore === obs.awayScore ? 0.45 : 0;
    this.updateTeamEma(
      obs.sport,
      obs.homeTeamName,
      obs.homeScore,
      obs.awayScore,
      homeWinVal
    );
    this.updateTeamEma(
      obs.sport,
      obs.awayTeamName,
      obs.awayScore,
      obs.homeScore,
      awayWinVal
    );

    // Record market accuracy buckets (league-specific + sport-wide)
    for (const out of obs.outcomes) {
      const family = classifyMarketFamily(out.label, obs.sport);
      this.bumpMarketStat(`${obs.sport}:*:${family}`, out.rawProbPct, out.hit, 1);
      this.bumpMarketStat(
        `${obs.sport}:${obs.leagueSlug || 'default'}:${family}`,
        out.rawProbPct,
        out.hit,
        1
      );
    }

    this.scheduleSave();
    return true;
  }

  public recordUserSettlement(params: {
    settlementKey: string;
    sport: SportCategory;
    leagueSlug?: string;
    outcomeLabel: string;
    predictedProbPct: number;
    won: boolean;
  }): boolean {
    if (this.processedSettlements.has(params.settlementKey)) {
      return false;
    }
    this.processedSettlements.add(params.settlementKey);
    this.state.processedSettlementIds.push(params.settlementKey);

    const family = classifyMarketFamily(params.outcomeLabel, params.sport);
    // Weight user-settled outcomes slightly higher (1.5) to rapidly correct mistakes on user-picked markets
    this.bumpMarketStat(
      `${params.sport}:*:${family}`,
      params.predictedProbPct,
      params.won,
      1.5
    );
    if (params.leagueSlug) {
      this.bumpMarketStat(
        `${params.sport}:${params.leagueSlug}:${family}`,
        params.predictedProbPct,
        params.won,
        1.5
      );
    }
    this.scheduleSave();
    return true;
  }

  public getLeagueFactors(
    sport: SportCategory,
    leagueSlug?: string
  ): LeagueCalibrationFactors {
    const key = `${sport}:${leagueSlug || 'default'}`;
    const rec = this.state.leagueModels[key];
    if (!rec || rec.matchesCount < 3 || rec.expectedTotalSum <= 0) {
      return {
        sampleCount: rec?.matchesCount || 0,
        goalMultiplier: 1,
        homeGoalMultiplier: 1,
        awayGoalMultiplier: 1,
        nbaTotalOffset: 0,
      };
    }

    const n = rec.matchesCount;
    const prior = 14;
    const rawTotalRatio = rec.actualTotalSum / Math.max(1, rec.expectedTotalSum);
    const goalMultiplier = clamp(
      (rawTotalRatio * n + 1.0 * prior) / (n + prior),
      0.82,
      1.22
    );

    const rawHomeRatio = rec.actualHomeSum / Math.max(1, rec.expectedHomeSum);
    const rawAwayRatio = rec.actualAwaySum / Math.max(1, rec.expectedAwaySum);
    const homeGoalMultiplier = clamp(
      (rawHomeRatio * n + 1.0 * prior) / (n + prior),
      0.86,
      1.16
    );
    const awayGoalMultiplier = clamp(
      (rawAwayRatio * n + 1.0 * prior) / (n + prior),
      0.86,
      1.16
    );

    const avgDiffPerGame = (rec.actualTotalSum - rec.expectedTotalSum) / n;
    const nbaTotalOffset = clamp((avgDiffPerGame * n) / (n + 10), -14, 14);

    return {
      sampleCount: n,
      goalMultiplier,
      homeGoalMultiplier,
      awayGoalMultiplier,
      nbaTotalOffset,
    };
  }

  public getTeamLearnedForm(
    sport: SportCategory,
    teamName: string
  ): TeamLearnedForm | null {
    const key = `${sport}:${teamName.toLowerCase().trim()}`;
    const hit = this.state.teamRecentStats[key];
    if (!hit || hit.matches < 2) return null;
    return hit;
  }

  public calibrateProbability(params: {
    sport: SportCategory;
    leagueSlug?: string;
    label: string;
    rawProbPct: number;
  }): number {
    const { sport, leagueSlug, label, rawProbPct } = params;
    // Never shift already-locked live extremes
    if (rawProbPct >= 97.5 || rawProbPct <= 2.5) {
      return rawProbPct;
    }

    const family = classifyMarketFamily(label, sport);
    const sportBucket = this.state.marketStats[`${sport}:*:${family}`];
    const leagueBucket = leagueSlug
      ? this.state.marketStats[`${sport}:${leagueSlug}:${family}`]
      : undefined;

    const sCount = sportBucket?.count ?? 0;
    const lCount = leagueBucket?.count ?? 0;
    if (sCount < 4 && lCount < 3) {
      return rawProbPct;
    }

    const sBias =
      sCount > 0 && sportBucket
        ? (sportBucket.actualHitSum - sportBucket.predictedProbSum) / sCount
        : 0;
    const lBias =
      lCount > 0 && leagueBucket
        ? (leagueBucket.actualHitSum - leagueBucket.predictedProbSum) / lCount
        : 0;

    // Empirical Bayes shrinkage combining league-level and sport-level calibration residual
    const priorN = 18;
    const effectiveBias =
      (lCount * lBias + Math.min(sCount, 24) * sBias) /
      (lCount + Math.min(sCount, 24) + priorN);

    // Apply shift in log-odds space (capped smoothly to avoid extreme distortions)
    const clampedLogitShift = clamp(effectiveBias * 3.8, -0.52, 0.52);
    const baseLogit = logit(rawProbPct / 100);
    const calibrated = sigmoid(baseLogit + clampedLogitShift) * 100;

    return Math.round(clamp(calibrated, 3, 97) * 10) / 10;
  }

  public getCalibrationSummary(sport: SportCategory, leagueSlug?: string): {
    totalObservedMatches: number;
    leagueObservedMatches: number;
  } {
    let totalObservedMatches = 0;
    for (const rec of Object.values(this.state.leagueModels)) {
      totalObservedMatches += rec.matchesCount;
    }
    const leagueRec = leagueSlug
      ? this.state.leagueModels[`${sport}:${leagueSlug}`]
      : undefined;
    return {
      totalObservedMatches,
      leagueObservedMatches: leagueRec?.matchesCount || 0,
    };
  }
}

export const calibrationEngine = new CalibrationEngine();
