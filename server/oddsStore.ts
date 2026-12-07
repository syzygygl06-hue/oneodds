import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { calibrationEngine } from './calibrationEngine.ts';
import {
  fetchLiveOfficialMatches,
  fetchOfficialMatches,
} from './officialSportsService.ts';
import { settleSavedPrediction } from './predictionSettlementService.ts';
import type {
  AlertRule,
  FeedConfig,
  MarketProbability,
  SavedPrediction,
  SavedTicket,
  SportCategory,
  TicketSelection,
  TicketSettlementStatus,
  TrackedMatch,
  TriggeredAlert,
} from './types.ts';

const PROFILE_DATA_DIR = path.resolve(process.cwd(), '.data');
const PROFILE_FILE = path.join(PROFILE_DATA_DIR, 'profile_predictions.json');
const TICKETS_FILE = path.join(PROFILE_DATA_DIR, 'profile_tickets.json');

const INITIAL_RULES: AlertRule[] = [
  {
    id: 'r-high-prob',
    name: 'Probabilitate Ridicată (>= 72%)',
    sport: 'Toate',
    minProbPct: 72,
    marketKeyword: '',
    enabled: true,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'r-over15',
    name: 'Fotbal Over 1.5 (>= 70%)',
    sport: 'Fotbal',
    minProbPct: 70,
    marketKeyword: '1.5',
    enabled: true,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'r-gg',
    name: 'Ambele Marchează GG (>= 58%)',
    sport: 'Fotbal',
    minProbPct: 58,
    marketKeyword: 'GG',
    enabled: true,
    createdAt: new Date().toISOString(),
  },
];

class OddsStore extends EventEmitter {
  private matches: TrackedMatch[] = [];
  private rules: AlertRule[] = INITIAL_RULES;
  private alerts: TriggeredAlert[] = [];
  private savedPredictions: SavedPrediction[] = [];
  private savedTickets: SavedTicket[] = [];
  private feedConfig: FeedConfig = {
    mode: 'official',
    pollingIntervalMs: 90000,
    lastSyncAt: null,
    lastLiveSyncAt: null,
    lastSyncError: null,
    totalOfficialCount: 0,
    liveCount: 0,
  };
  private cooldowns = new Map<string, number>();
  private timer: NodeJS.Timeout | null = null;
  private liveTimer: NodeJS.Timeout | null = null;
  private settleTimer: NodeJS.Timeout | null = null;
  private initialLoadDone = false;
  private liveSyncInFlight = false;
  private settlePromise: Promise<number> | null = null;

  constructor() {
    super();
    this.loadSavedPredictionsFromDisk();
    this.loadSavedTicketsFromDisk();
    void this.syncOfficialFixtures(true);
    this.timer = setInterval(() => {
      void this.syncOfficialFixtures(false);
    }, this.feedConfig.pollingIntervalMs);
    this.liveTimer = setInterval(() => {
      void this.syncLiveMatches();
    }, 25000);
    this.settleTimer = setInterval(() => {
      void this.settlePendingPredictions();
    }, 60000);
  }

  private loadSavedPredictionsFromDisk() {
    try {
      if (fs.existsSync(PROFILE_FILE)) {
        const raw = fs.readFileSync(PROFILE_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.savedPredictions = parsed;
        }
      }
    } catch {
      this.savedPredictions = [];
    }
  }

  private persistSavedPredictionsToDisk() {
    try {
      fs.mkdirSync(PROFILE_DATA_DIR, { recursive: true });
      fs.writeFileSync(
        PROFILE_FILE,
        JSON.stringify(this.savedPredictions, null, 2),
        'utf8'
      );
    } catch {
      // Ignore write error if filesystem is read-only
    }
  }

  private loadSavedTicketsFromDisk() {
    try {
      if (fs.existsSync(TICKETS_FILE)) {
        const raw = fs.readFileSync(TICKETS_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.savedTickets = parsed;
        }
      }
    } catch {
      this.savedTickets = [];
    }
  }

  private persistSavedTicketsToDisk() {
    try {
      fs.mkdirSync(PROFILE_DATA_DIR, { recursive: true });
      fs.writeFileSync(
        TICKETS_FILE,
        JSON.stringify(this.savedTickets, null, 2),
        'utf8'
      );
    } catch {
      // Ignore write error if filesystem is read-only
    }
  }

  public async ensureLoaded() {
    if (!this.initialLoadDone) {
      await this.syncOfficialFixtures(true);
    }
  }

  public getSnapshot() {
    return {
      matches: this.matches,
      rules: this.rules,
      alerts: this.alerts,
      savedPredictions: this.savedPredictions,
      savedTickets: this.savedTickets,
      feedConfig: this.feedConfig,
    };
  }

  public getSavedPredictions(): SavedPrediction[] {
    return this.savedPredictions;
  }

  public getSavedTickets(): SavedTicket[] {
    return this.savedTickets;
  }

  public savePrediction(input: {
    id?: string;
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
  }): { saved: SavedPrediction; created: boolean } {
    const existing = this.savedPredictions.find(
      (p) => p.matchId === input.matchId && p.outcomeLabel === input.outcomeLabel
    );
    if (existing) {
      return { saved: existing, created: false };
    }
    const item: SavedPrediction = {
      id: input.id || `pred-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      matchId: input.matchId,
      sport: input.sport,
      league: input.league,
      leagueSlug: input.leagueSlug,
      matchName: input.matchName,
      homeTeamName: input.homeTeamName,
      awayTeamName: input.awayTeamName,
      kickoffIso: input.kickoffIso,
      outcomeId: input.outcomeId,
      outcomeCategory: input.outcomeCategory,
      outcomeLabel: input.outcomeLabel,
      probabilityPct: input.probabilityPct,
      rationale: input.rationale,
      savedAt: new Date().toISOString(),
      status: 'pending',
    };
    this.savedPredictions = [item, ...this.savedPredictions];
    this.persistSavedPredictionsToDisk();
    void this.settlePendingPredictions();
    return { saved: item, created: true };
  }

  public deleteSavedPrediction(id: string): boolean {
    const before = this.savedPredictions.length;
    this.savedPredictions = this.savedPredictions.filter((p) => p.id !== id);
    if (this.savedPredictions.length < before) {
      this.persistSavedPredictionsToDisk();
      return true;
    }
    return false;
  }

  public syncClientPredictions(incoming: SavedPrediction[]): SavedPrediction[] {
    let changed = false;
    const byKey = new Map<string, SavedPrediction>();
    for (const item of this.savedPredictions) {
      byKey.set(`${item.matchId}::${item.outcomeLabel}`, item);
    }

    for (const candidate of incoming) {
      if (!candidate?.matchId || !candidate?.outcomeLabel) continue;
      const key = `${candidate.matchId}::${candidate.outcomeLabel}`;
      if (!byKey.has(key)) {
        const clean: SavedPrediction = {
          id: candidate.id || `pred-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          matchId: candidate.matchId,
          sport: candidate.sport || 'Fotbal',
          league: candidate.league || 'Competiție Oficială',
          leagueSlug: candidate.leagueSlug,
          matchName: candidate.matchName,
          homeTeamName: candidate.homeTeamName || '',
          awayTeamName: candidate.awayTeamName || '',
          kickoffIso: candidate.kickoffIso || new Date().toISOString(),
          outcomeId: candidate.outcomeId || candidate.outcomeLabel,
          outcomeCategory: candidate.outcomeCategory,
          outcomeLabel: candidate.outcomeLabel,
          probabilityPct: Number(candidate.probabilityPct ?? 0),
          rationale: candidate.rationale || '',
          savedAt: candidate.savedAt || new Date().toISOString(),
          status: candidate.status || 'pending',
          finalScoreText: candidate.finalScoreText,
          settlementDetail: candidate.settlementDetail,
          settledAt: candidate.settledAt,
        };
        byKey.set(key, clean);
        changed = true;
      }
    }

    if (changed) {
      this.savedPredictions = Array.from(byKey.values()).sort(
        (a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
      );
      this.persistSavedPredictionsToDisk();
      this.emit('state_update', this.getSnapshot());
    }
    return this.savedPredictions;
  }

  private computeTicketStatus(
    ticket: SavedTicket,
    selections: TicketSelection[]
  ): TicketSettlementStatus {
    if (ticket.status === 'cashed_out') return 'cashed_out';
    if (selections.some((s) => s.status === 'lost')) return 'lost';
    const hasPending = selections.some((s) => s.status === 'pending');
    if (hasPending) return 'pending';
    if (selections.some((s) => s.status === 'won')) return 'won';
    if (selections.length > 0 && selections.every((s) => s.status === 'void')) return 'void';
    return 'pending';
  }

  public createTicket(input: {
    id?: string;
    name?: string;
    selections: Array<{
      id?: string;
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
    }>;
  }): SavedTicket {
    const cleanSelections: TicketSelection[] = input.selections.map((sel, idx) => ({
      id: sel.id || `tleg-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      matchId: sel.matchId,
      sport: sel.sport || 'Fotbal',
      league: sel.league || 'Competiție Oficială',
      leagueSlug: sel.leagueSlug,
      matchName: sel.matchName,
      homeTeamName: sel.homeTeamName || '',
      awayTeamName: sel.awayTeamName || '',
      kickoffIso: sel.kickoffIso || new Date().toISOString(),
      outcomeId: sel.outcomeId || sel.outcomeLabel,
      outcomeCategory: sel.outcomeCategory,
      outcomeLabel: sel.outcomeLabel,
      initialProbabilityPct: Number(sel.initialProbabilityPct ?? 0),
      rationale: sel.rationale || '',
      status: 'pending',
    }));

    const ticketNumber = this.savedTickets.length + 1;
    const ticket: SavedTicket = {
      id: input.id || `tkt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: input.name?.trim() || `Bilet #${ticketNumber}`,
      selections: cleanSelections,
      createdAt: new Date().toISOString(),
      status: 'pending',
    };

    this.savedTickets = [ticket, ...this.savedTickets];
    this.persistSavedTicketsToDisk();
    this.emit('state_update', this.getSnapshot());
    void this.settlePendingPredictions();
    return ticket;
  }

  public cashOutTicket(id: string, probabilityPct?: number): SavedTicket | null {
    let updated: SavedTicket | null = null;
    this.savedTickets = this.savedTickets.map((t) => {
      if (t.id !== id) return t;
      if (t.status !== 'pending') {
        updated = t;
        return t;
      }
      updated = {
        ...t,
        status: 'cashed_out',
        cashedOutAt: new Date().toISOString(),
        cashedOutProbabilityPct:
          typeof probabilityPct === 'number' ? probabilityPct : undefined,
      };
      return updated;
    });
    if (updated) {
      this.persistSavedTicketsToDisk();
      this.emit('state_update', this.getSnapshot());
    }
    return updated;
  }

  public deleteTicket(id: string): boolean {
    const before = this.savedTickets.length;
    this.savedTickets = this.savedTickets.filter((t) => t.id !== id);
    if (this.savedTickets.length < before) {
      this.persistSavedTicketsToDisk();
      this.emit('state_update', this.getSnapshot());
      return true;
    }
    return false;
  }

  public syncClientTickets(incoming: SavedTicket[]): SavedTicket[] {
    let changed = false;
    const byId = new Map<string, SavedTicket>();
    for (const t of this.savedTickets) {
      byId.set(t.id, t);
    }

    for (const candidate of incoming) {
      if (!candidate?.id || !Array.isArray(candidate.selections) || candidate.selections.length === 0) {
        continue;
      }
      if (!byId.has(candidate.id)) {
        byId.set(candidate.id, candidate);
        changed = true;
      } else {
        const existing = byId.get(candidate.id)!;
        if (existing.status === 'pending' && candidate.status === 'cashed_out') {
          byId.set(candidate.id, {
            ...existing,
            status: 'cashed_out',
            cashedOutAt: candidate.cashedOutAt || new Date().toISOString(),
            cashedOutProbabilityPct: candidate.cashedOutProbabilityPct,
          });
          changed = true;
        }
      }
    }

    if (changed) {
      this.savedTickets = Array.from(byId.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      this.persistSavedTicketsToDisk();
      this.emit('state_update', this.getSnapshot());
    }
    return this.savedTickets;
  }

  public async settlePendingPredictions(): Promise<number> {
    if (this.settlePromise) {
      await this.settlePromise;
    }

    const pendingPreds = this.savedPredictions.filter((p) => p.status === 'pending');
    const pendingTicketLegs: TicketSelection[] = [];
    for (const t of this.savedTickets) {
      for (const leg of t.selections) {
        if (leg.status === 'pending') pendingTicketLegs.push(leg);
      }
    }
    if (pendingPreds.length === 0 && pendingTicketLegs.length === 0) return 0;

    const run = async (): Promise<number> => {
      let settledCount = 0;
      const settlementCache = new Map<
        string,
        Awaited<ReturnType<typeof settleSavedPrediction>>
      >();

      const settleWithDedup = async (key: string, predLike: SavedPrediction) => {
        if (settlementCache.has(key)) return settlementCache.get(key)!;
        const res = await settleSavedPrediction(predLike);
        settlementCache.set(key, res);
        return res;
      };

      const updates = new Map<string, SavedPrediction>();
      for (const pred of pendingPreds) {
        try {
          const result = await settleWithDedup(
            `${pred.matchId}::${pred.outcomeLabel}`,
            pred
          );
          if (result.settled && result.status) {
            updates.set(pred.id, {
              ...pred,
              status: result.status,
              finalScoreText: result.finalScoreText,
              settlementDetail: result.settlementDetail,
              settledAt: new Date().toISOString(),
            });
            if (result.status === 'won' || result.status === 'lost') {
              calibrationEngine.recordUserSettlement({
                settlementKey: `pred:${pred.id}`,
                sport: pred.sport,
                leagueSlug: pred.leagueSlug,
                outcomeLabel: pred.outcomeLabel,
                predictedProbPct: pred.probabilityPct,
                won: result.status === 'won',
              });
            }
            settledCount += 1;
          }
        } catch {
          // Ignore single prediction settlement failure
        }
      }

      let ticketsUpdated = false;
      const updatedTicketsList: SavedTicket[] = [];
      for (const ticket of this.savedTickets) {
        let legChanged = false;
        const updatedLegs: TicketSelection[] = [];
        for (const leg of ticket.selections) {
          if (leg.status !== 'pending') {
            updatedLegs.push(leg);
            continue;
          }
          try {
            const asPred: SavedPrediction = {
              id: leg.id,
              matchId: leg.matchId,
              sport: leg.sport,
              league: leg.league,
              leagueSlug: leg.leagueSlug,
              matchName: leg.matchName,
              homeTeamName: leg.homeTeamName,
              awayTeamName: leg.awayTeamName,
              kickoffIso: leg.kickoffIso,
              outcomeId: leg.outcomeId,
              outcomeCategory: leg.outcomeCategory,
              outcomeLabel: leg.outcomeLabel,
              probabilityPct: leg.initialProbabilityPct,
              rationale: leg.rationale,
              savedAt: ticket.createdAt,
              status: leg.status,
            };
            const res = await settleWithDedup(
              `${leg.matchId}::${leg.outcomeLabel}`,
              asPred
            );
            if (res.settled && res.status) {
              updatedLegs.push({
                ...leg,
                status: res.status,
                finalScoreText: res.finalScoreText,
                settlementDetail: res.settlementDetail,
                settledAt: new Date().toISOString(),
              });
              if (res.status === 'won' || res.status === 'lost') {
                calibrationEngine.recordUserSettlement({
                  settlementKey: `tleg:${leg.id}`,
                  sport: leg.sport,
                  leagueSlug: leg.leagueSlug,
                  outcomeLabel: leg.outcomeLabel,
                  predictedProbPct: leg.initialProbabilityPct,
                  won: res.status === 'won',
                });
              }
              legChanged = true;
              settledCount += 1;
            } else {
              updatedLegs.push(leg);
            }
          } catch {
            updatedLegs.push(leg);
          }
        }

        if (legChanged) {
          ticketsUpdated = true;
          const nextStatus = this.computeTicketStatus(ticket, updatedLegs);
          updatedTicketsList.push({
            ...ticket,
            selections: updatedLegs,
            status: nextStatus,
            settledAt:
              nextStatus !== 'pending' && !ticket.settledAt
                ? new Date().toISOString()
                : ticket.settledAt,
          });
        } else {
          updatedTicketsList.push(ticket);
        }
      }

      if (updates.size > 0) {
        this.savedPredictions = this.savedPredictions.map(
          (p) => updates.get(p.id) || p
        );
        this.persistSavedPredictionsToDisk();
      }
      if (ticketsUpdated) {
        this.savedTickets = updatedTicketsList;
        this.persistSavedTicketsToDisk();
      }
      if (settledCount > 0) {
        calibrationEngine.flushNow();
      }
      if (updates.size > 0 || ticketsUpdated) {
        this.emit('state_update', this.getSnapshot());
      }
      return settledCount;
    };

    this.settlePromise = run().finally(() => {
      this.settlePromise = null;
    });
    return this.settlePromise;
  }

  public getMatches(sport?: string, minProbPct?: number): TrackedMatch[] {
    return this.matches
      .filter((m) =>
        !sport || sport === 'Toate'
          ? true
          : m.sport.toLowerCase() === sport.toLowerCase()
      )
      .map((m) => ({
        ...m,
        outcomes: m.outcomes
          .filter((o) =>
            typeof minProbPct === 'number' ? o.probabilityPct >= minProbPct : true
          )
          .sort((a, b) => Number(b.isBestPick) - Number(a.isBestPick) || b.probabilityPct - a.probabilityPct),
      }))
      .filter((m) => m.outcomes.length > 0);
  }

  public getRules(): AlertRule[] {
    return this.rules;
  }

  public getAlerts(): TriggeredAlert[] {
    return this.alerts;
  }

  public addRule(input: {
    name: string;
    sport?: SportCategory | 'Toate';
    minProbPct?: number;
    marketKeyword?: string;
  }): AlertRule {
    const rule: AlertRule = {
      id: `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: input.name.trim(),
      sport: input.sport || 'Toate',
      minProbPct: Number(input.minProbPct ?? 65),
      marketKeyword: (input.marketKeyword || '').trim(),
      enabled: true,
      createdAt: new Date().toISOString(),
    };
    this.rules = [rule, ...this.rules];
    this.evaluateAllRules(false);
    this.emit('state_update', this.getSnapshot());
    return rule;
  }

  public toggleRule(id: string): AlertRule | null {
    let updated: AlertRule | null = null;
    this.rules = this.rules.map((r) => {
      if (r.id === id) {
        updated = { ...r, enabled: !r.enabled };
        return updated;
      }
      return r;
    });
    this.emit('state_update', this.getSnapshot());
    return updated;
  }

  public deleteRule(id: string): boolean {
    const before = this.rules.length;
    this.rules = this.rules.filter((r) => r.id !== id);
    this.emit('state_update', this.getSnapshot());
    return this.rules.length < before;
  }

  public acknowledgeAlerts(): void {
    this.alerts = this.alerts.map((a) => ({ ...a, acknowledged: true }));
    this.emit('state_update', this.getSnapshot());
  }

  public clearAlerts(): void {
    this.alerts = [];
    this.emit('state_update', this.getSnapshot());
  }

  public addManualMatch(input: {
    sport: SportCategory;
    league: string;
    matchName: string;
    statusText: string;
    outcomeLabel: string;
    probabilityPct: number;
    rationale?: string;
    isLive?: boolean;
  }): TrackedMatch {
    const prob = Math.min(98, Math.max(5, Math.round(input.probabilityPct * 10) / 10));
    const newOutcome: MarketProbability = {
      id: `o-${Date.now().toString(36)}`,
      label: input.outcomeLabel.trim(),
      probabilityPct: prob,
      previousProbabilityPct: prob,
      confidenceTier: prob >= 70 ? 'Ridicată' : prob >= 55 ? 'Medie' : 'Moderată',
      rationale: input.rationale?.trim() || 'Estimare adăugată manual',
      isBestPick: true,
    };

    const existingIdx = this.matches.findIndex(
      (m) => m.matchName.toLowerCase() === input.matchName.trim().toLowerCase()
    );

    let savedMatch: TrackedMatch;
    if (existingIdx >= 0) {
      const existing = this.matches[existingIdx];
      const merged = [newOutcome, ...existing.outcomes];
      const maxProb = Math.max(...merged.map((o) => o.probabilityPct));
      savedMatch = {
        ...existing,
        updatedAt: new Date().toISOString(),
        outcomes: merged.map((o) => ({
          ...o,
          isBestPick: o.probabilityPct === maxProb,
        })),
      };
      this.matches = this.matches.map((m, i) => (i === existingIdx ? savedMatch : m));
    } else {
      const [home = input.matchName, away = 'Oaspete'] = input.matchName
        .split(/\s+vs\s+/i)
        .map((s) => s.trim());
      savedMatch = {
        id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sport: input.sport,
        league: input.league.trim() || 'Competiție Personalizată',
        matchName: input.matchName.trim(),
        kickoffIso: new Date().toISOString(),
        statusText: input.statusText.trim() || 'Monitorizat',
        isLive: Boolean(input.isLive),
        officialSource: 'Adăugat manual',
        homeStats: {
          name: home,
          rank: null,
          record: '',
          form: '',
          goalsForPerGame: null,
          goalsAgainstPerGame: null,
          score: null,
        },
        awayStats: {
          name: away,
          rank: null,
          record: '',
          form: '',
          goalsForPerGame: null,
          goalsAgainstPerGame: null,
          score: null,
        },
        updatedAt: new Date().toISOString(),
        source: 'manual',
        outcomes: [newOutcome],
      };
      this.matches = [savedMatch, ...this.matches];
    }

    this.evaluateAllRules(false);
    this.emit('state_update', this.getSnapshot());
    return savedMatch;
  }

  public async syncOfficialFixtures(seedOnly = false) {
    try {
      const prevById = new Map(this.matches.map((m) => [m.id, m]));
      const official = await fetchOfficialMatches(this.matches);
      if (official.length === 0 && this.matches.some((m) => m.source === 'official')) {
        this.feedConfig = {
          ...this.feedConfig,
          lastSyncError: 'Sursa oficială a returnat temporar 0 meciuri; păstrăm lista existentă.',
        };
        this.initialLoadDone = true;
        this.emit('state_update', this.getSnapshot());
        return;
      }
      const manualKeep = this.matches.filter((m) => m.source === 'manual');
      this.matches = [...manualKeep, ...official];
      const liveCount = this.matches.filter((m) => m.isLive).length;
      this.feedConfig = {
        ...this.feedConfig,
        lastSyncAt: new Date().toISOString(),
        lastLiveSyncAt: new Date().toISOString(),
        lastSyncError: null,
        totalOfficialCount: official.length,
        liveCount,
      };
      this.initialLoadDone = true;

      if (!seedOnly) {
        for (const m of official) {
          if (m.isLive) {
            const old = prevById.get(m.id);
            if (!old || !old.isLive) {
              this.emit('live_match_discovered', m);
            }
          }
        }
      }

      this.evaluateAllRules(seedOnly);
      this.emit('state_update', this.getSnapshot());
    } catch (err) {
      this.feedConfig = {
        ...this.feedConfig,
        lastSyncError:
          err instanceof Error
            ? err.message
            : 'Eroare la sincronizarea datelor oficiale',
      };
      this.initialLoadDone = true;
      this.emit('state_update', this.getSnapshot());
    }
  }

  public async syncLiveMatches() {
    if (this.liveSyncInFlight || !this.initialLoadDone) return;
    this.liveSyncInFlight = true;
    try {
      const liveNow = await fetchLiveOfficialMatches(this.matches);
      const liveById = new Map(liveNow.map((m) => [m.id, m]));
      const prevById = new Map(this.matches.map((m) => [m.id, m]));
      let changed = false;

      // Update existing matches or insert newly discovered live matches
      const newlyDiscovered: TrackedMatch[] = [];
      for (const liveMatch of liveNow) {
        const old = prevById.get(liveMatch.id);
        if (!old) {
          newlyDiscovered.push(liveMatch);
          changed = true;
          this.emit('live_match_discovered', liveMatch);
        } else if (
          !old.isLive ||
          old.statusText !== liveMatch.statusText ||
          old.homeStats.score !== liveMatch.homeStats.score ||
          old.awayStats.score !== liveMatch.awayStats.score
        ) {
          changed = true;
          if (!old.isLive) {
            this.emit('live_match_discovered', liveMatch);
          }
        }
      }

      const updatedExisting = this.matches.map((m) => {
        const updatedLive = liveById.get(m.id);
        if (updatedLive) return updatedLive;
        return m;
      });

      const merged = [...newlyDiscovered, ...updatedExisting].sort((a, b) => {
        if (a.isLive !== b.isLive) return Number(b.isLive) - Number(a.isLive);
        return new Date(a.kickoffIso).getTime() - new Date(b.kickoffIso).getTime();
      });

      this.matches = merged;
      const liveCount = this.matches.filter((m) => m.isLive).length;
      this.feedConfig = {
        ...this.feedConfig,
        lastLiveSyncAt: new Date().toISOString(),
        totalOfficialCount: this.matches.filter((m) => m.source === 'official').length,
        liveCount,
      };

      if (changed) {
        this.evaluateAllRules(false);
      }
      this.emit('state_update', this.getSnapshot());
    } catch {
      // Keep previous state on transient network glitch
    } finally {
      this.liveSyncInFlight = false;
    }
  }

  private evaluateAllRules(seedOnly: boolean) {
    const nowMs = Date.now();
    const cooldownWindowMs = seedOnly ? 0 : 120000;

    for (const match of this.matches) {
      for (const outcome of match.outcomes) {
        for (const rule of this.rules) {
          if (!rule.enabled) continue;
          if (rule.sport !== 'Toate' && rule.sport !== match.sport) continue;
          if (outcome.probabilityPct < rule.minProbPct) continue;
          if (
            rule.marketKeyword &&
            !outcome.label.toLowerCase().includes(rule.marketKeyword.toLowerCase())
          ) {
            continue;
          }

          const key = `${rule.id}:${match.id}:${outcome.id}`;
          const lastFired = this.cooldowns.get(key) ?? 0;
          if (nowMs - lastFired < cooldownWindowMs) continue;

          this.cooldowns.set(key, nowMs);

          const alert: TriggeredAlert = {
            id: `al-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
            ruleId: rule.id,
            ruleName: rule.name,
            matchId: match.id,
            matchName: match.matchName,
            sport: match.sport,
            league: match.league,
            outcomeLabel: outcome.label,
            probabilityPct: outcome.probabilityPct,
            reason: `Șansă estimată ${outcome.probabilityPct.toFixed(0)}% · ${outcome.rationale}`,
            triggeredAt: new Date().toISOString(),
            acknowledged: seedOnly,
          };

          this.alerts = [alert, ...this.alerts].slice(0, 40);
          if (!seedOnly) {
            this.emit('alert_triggered', alert);
          }
          break;
        }
      }
    }
  }
}

export const oddsStore = new OddsStore();
