import type { PredictionSettlementStatus, SavedPrediction } from './types.ts';

const ESPN_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
};

interface SettlementResult {
  settled: boolean;
  status?: PredictionSettlementStatus;
  finalScoreText?: string;
  settlementDetail?: string;
}

interface RawCompetitor {
  id?: string;
  homeAway?: string;
  winner?: boolean;
  score?: string;
  team?: { id?: string; displayName?: string };
}

interface RawStatEntry {
  name?: string;
  displayValue?: string;
}

interface RawDetailPlay {
  clock?: { value?: number };
  scoringPlay?: boolean;
  yellowCard?: boolean;
  redCard?: boolean;
  team?: { id?: string; displayName?: string };
  participants?: Array<{
    type?: string;
    athlete?: { displayName?: string };
  }>;
}

interface RawSummaryResponse {
  header?: {
    competitions?: Array<{
      status?: { type?: { state?: string; completed?: boolean; shortDetail?: string } };
      competitors?: RawCompetitor[];
      details?: RawDetailPlay[];
    }>;
  };
  boxscore?: {
    teams?: Array<{
      team?: { id?: string; displayName?: string };
      statistics?: RawStatEntry[];
    }>;
    players?: Array<{
      statistics?: Array<{
        keys?: string[];
        athletes?: Array<{
          athlete?: { displayName?: string };
          stats?: string[];
        }>;
      }>;
    }>;
  };
}

interface RawTennisScoreboard {
  events?: Array<{
    competitions?: RawTennisComp[];
    groupings?: Array<{ competitions?: RawTennisComp[] }>;
  }>;
}

interface RawTennisComp {
  id?: string;
  status?: { type?: { state?: string; completed?: boolean } };
  competitors?: Array<{
    winner?: boolean;
    athlete?: { displayName?: string };
    roster?: { displayName?: string };
    linescores?: Array<{ value?: number; winner?: boolean }>;
  }>;
}

async function fetchJsonSafe<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: ESPN_HEADERS,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function teamMatches(target: string, candidate: string): boolean {
  const a = norm(target);
  const b = norm(candidate);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

function readTeamStat(
  stats: RawStatEntry[] | undefined,
  statName: string
): number | null {
  if (!stats) return null;
  const hit = stats.find((s) => s.name === statName);
  if (!hit?.displayValue) return null;
  const parsed = Number(hit.displayValue);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseSoccerIds(pred: SavedPrediction): { slug: string; eventId: string } | null {
  if (!pred.matchId.startsWith('espn-')) return null;
  const parts = pred.matchId.split('-');
  const eventId = parts[parts.length - 1];
  if (!eventId) return null;
  const slug =
    pred.leagueSlug ||
    pred.matchId.slice('espn-'.length, pred.matchId.length - eventId.length - 1);
  if (!slug) return null;
  return { slug, eventId };
}

async function settleSoccerPrediction(pred: SavedPrediction): Promise<SettlementResult> {
  const ids = parseSoccerIds(pred);
  if (!ids) return { settled: false };

  const summary = await fetchJsonSafe<RawSummaryResponse>(
    `https://site.web.api.espn.com/apis/site/v2/sports/soccer/${ids.slug}/summary?event=${ids.eventId}`
  );
  const comp = summary?.header?.competitions?.[0];
  const state = comp?.status?.type?.state;
  const completed = Boolean(comp?.status?.type?.completed) || state === 'post';
  if (!comp || !completed) return { settled: false };

  const homeComp =
    comp.competitors?.find((c) => c.homeAway === 'home') || comp.competitors?.[0];
  const awayComp =
    comp.competitors?.find((c) => c.homeAway === 'away') || comp.competitors?.[1];
  if (!homeComp || !awayComp) return { settled: false };

  const homeScore = Number(homeComp.score ?? 0);
  const awayScore = Number(awayComp.score ?? 0);
  if (!Number.isFinite(homeScore) || !Number.isFinite(awayScore)) return { settled: false };

  const totalGoals = homeScore + awayScore;
  const homeName = homeComp.team?.displayName || pred.homeTeamName;
  const awayName = awayComp.team?.displayName || pred.awayTeamName;
  const homeId = homeComp.id || homeComp.team?.id;
  const awayId = awayComp.id || awayComp.team?.id;
  const finalScoreText = `Final ${homeScore}-${awayScore}`;

  // Extract boxscore stats
  const homeBox = summary?.boxscore?.teams?.find(
    (t) => (homeId && t.team?.id === homeId) || teamMatches(homeName, t.team?.displayName || '')
  );
  const awayBox = summary?.boxscore?.teams?.find(
    (t) => (awayId && t.team?.id === awayId) || teamMatches(awayName, t.team?.displayName || '')
  );

  const homeYellow = readTeamStat(homeBox?.statistics, 'yellowCards');
  const awayYellow = readTeamStat(awayBox?.statistics, 'yellowCards');
  const totalYellow =
    homeYellow !== null && awayYellow !== null ? homeYellow + awayYellow : null;

  const homeFouls = readTeamStat(homeBox?.statistics, 'foulsCommitted');
  const awayFouls = readTeamStat(awayBox?.statistics, 'foulsCommitted');
  const totalFouls =
    homeFouls !== null && awayFouls !== null ? homeFouls + awayFouls : null;

  const homeShotsOnTarget = readTeamStat(homeBox?.statistics, 'shotsOnTarget');
  const awayShotsOnTarget = readTeamStat(awayBox?.statistics, 'shotsOnTarget');
  const totalShotsOnTarget =
    homeShotsOnTarget !== null && awayShotsOnTarget !== null
      ? homeShotsOnTarget + awayShotsOnTarget
      : null;

  const homeCorners = readTeamStat(homeBox?.statistics, 'wonCorners');
  const awayCorners = readTeamStat(awayBox?.statistics, 'wonCorners');
  const totalCorners =
    homeCorners !== null && awayCorners !== null ? homeCorners + awayCorners : null;

  // Compute scoring timeline (Early Payout +2, Scorers, Assists)
  const details = [...(comp.details || [])].sort(
    (a, b) => (a.clock?.value ?? 0) - (b.clock?.value ?? 0)
  );
  let runningHome = 0;
  let runningAway = 0;
  let maxHomeLead = 0;
  let maxAwayLead = 0;
  const scorers: string[] = [];
  const assists: string[] = [];

  for (const d of details) {
    if (!d.scoringPlay) continue;
    const isHomePlay =
      (homeId && d.team?.id === homeId) ||
      teamMatches(homeName, d.team?.displayName || '');
    if (isHomePlay) runningHome += 1;
    else runningAway += 1;
    maxHomeLead = Math.max(maxHomeLead, runningHome - runningAway);
    maxAwayLead = Math.max(maxAwayLead, runningAway - runningHome);

    const p0 = d.participants?.[0]?.athlete?.displayName;
    const p1 = d.participants?.[1]?.athlete?.displayName;
    if (p0) scorers.push(norm(p0));
    if (p1) assists.push(norm(p1));
  }

  const label = pred.outcomeLabel;
  const labelNorm = norm(label);
  const verdict = (won: boolean, detail: string): SettlementResult => ({
    settled: true,
    status: won ? 'won' : 'lost',
    finalScoreText,
    settlementDetail: detail,
  });

  // Early Payout (+1 / +2 / +3 goluri avans)
  if (/early payout/i.test(label)) {
    const isHomePick = teamMatches(label, homeName);
    const maxLead = isHomePick ? maxHomeLead : maxAwayLead;
    const epMatch = label.match(/\+(\d+)\s*gol/i);
    const targetLead = epMatch ? parseInt(epMatch[1], 10) : 2;
    const won = maxLead >= targetLead;
    return verdict(
      won,
      `${finalScoreText} · Avans maxim atins: +${maxLead} goluri (țintă +${targetLead})`
    );
  }

  // Team Over/Under goals: "<Team> Peste 0.5 Goluri"
  const teamOverMatch = label.match(/^(.+?)\s+(Peste|Sub)\s+(\d+(?:\.\d+)?)\s+Goluri/i);
  if (teamOverMatch && !/^Total/i.test(teamOverMatch[1])) {
    const teamQuery = teamOverMatch[1].trim();
    const isOver = /^peste$/i.test(teamOverMatch[2]);
    const line = parseFloat(teamOverMatch[3]);
    const isHomePick = teamMatches(teamQuery, homeName);
    const teamGoals = isHomePick ? homeScore : awayScore;
    const won = isOver ? teamGoals > line : teamGoals < line;
    return verdict(won, `${finalScoreText} · ${teamQuery}: ${teamGoals} goluri`);
  }

  // Total Over/Under goals
  const totalOverMatch = label.match(/(?:Total\s+)?(Peste|Sub)\s+(\d+(?:\.\d+)?)\s+Goluri/i);
  if (totalOverMatch) {
    const isOver = /^peste$/i.test(totalOverMatch[1]);
    const line = parseFloat(totalOverMatch[2]);
    const won = isOver ? totalGoals > line : totalGoals < line;
    return verdict(won, `${finalScoreText} · Total: ${totalGoals} goluri`);
  }

  // GG
  if (/ambele.*marcheaz|gg/i.test(label)) {
    const bothScored = homeScore >= 1 && awayScore >= 1;
    const isNo = /\bnu\b/i.test(labelNorm);
    const won = isNo ? !bothScored : bothScored;
    return verdict(won, `${finalScoreText}`);
  }

  // Exact Score
  const exactMatch = label.match(/Scor Corect:\s*(\d+)\s*-\s*(\d+)/i);
  if (exactMatch) {
    const targetH = parseInt(exactMatch[1], 10);
    const targetA = parseInt(exactMatch[2], 10);
    const won = homeScore === targetH && awayScore === targetA;
    return verdict(won, `${finalScoreText}`);
  }

  // Double Chance (1X, X2, 12)
  if (/1X/i.test(label)) {
    return verdict(homeScore >= awayScore, `${finalScoreText}`);
  }
  if (/X2/i.test(label)) {
    return verdict(awayScore >= homeScore, `${finalScoreText}`);
  }
  if (/12\b/i.test(label) && /Șansă Dublă/i.test(label)) {
    return verdict(homeScore !== awayScore, `${finalScoreText}`);
  }

  // Handicap
  const handMatch = label.match(/^(.+?)\s+([+-]\d+(?:\.\d+)?)\s+Handicap/i);
  if (handMatch) {
    const isHomePick = teamMatches(handMatch[1], homeName);
    const hVal = parseFloat(handMatch[2]);
    const adjDiff = isHomePick
      ? homeScore + hVal - awayScore
      : awayScore + hVal - homeScore;
    return verdict(adjDiff > 0, `${finalScoreText}`);
  }

  // 1X2 Wins
  if (/^Egal\s*\(X\)/i.test(label)) {
    return verdict(homeScore === awayScore, `${finalScoreText}`);
  }
  if (/^Victorie\s+/i.test(label)) {
    const isHomePick = teamMatches(label, homeName);
    const won = isHomePick ? homeScore > awayScore : awayScore > homeScore;
    return verdict(won, `${finalScoreText}`);
  }

  // Yellow Cards
  const cardsMatch = label.match(/(Peste|Sub)\s+(\d+(?:\.\d+)?)\s+Cartonașe/i);
  if (cardsMatch) {
    if (totalYellow === null) {
      return {
        settled: true,
        status: 'void',
        finalScoreText,
        settlementDetail: `${finalScoreText} · Fără statistică oficială cartonașe`,
      };
    }
    const isOver = /^peste$/i.test(cardsMatch[1]);
    const line = parseFloat(cardsMatch[2]);
    const won = isOver ? totalYellow > line : totalYellow < line;
    return verdict(won, `${finalScoreText} · ${totalYellow} cartonașe galbene`);
  }

  // Fouls
  const foulsMatch = label.match(/(Peste|Sub)\s+(\d+(?:\.\d+)?)\s+Faulturi/i);
  if (foulsMatch) {
    if (totalFouls === null) {
      return {
        settled: true,
        status: 'void',
        finalScoreText,
        settlementDetail: `${finalScoreText} · Fără statistică oficială faulturi`,
      };
    }
    const isOver = /^peste$/i.test(foulsMatch[1]);
    const line = parseFloat(foulsMatch[2]);
    const won = isOver ? totalFouls > line : totalFouls < line;
    return verdict(won, `${finalScoreText} · ${totalFouls} faulturi`);
  }

  // Shots on Target
  const sotMatch = label.match(/(Peste|Sub)\s+(\d+(?:\.\d+)?)\s+Șuturi/i);
  if (sotMatch) {
    if (totalShotsOnTarget === null) {
      return {
        settled: true,
        status: 'void',
        finalScoreText,
        settlementDetail: `${finalScoreText} · Fără statistică oficială șuturi`,
      };
    }
    const isOver = /^peste$/i.test(sotMatch[1]);
    const line = parseFloat(sotMatch[2]);
    const won = isOver ? totalShotsOnTarget > line : totalShotsOnTarget < line;
    return verdict(won, `${finalScoreText} · ${totalShotsOnTarget} șuturi pe poartă`);
  }

  // Corners
  const cornersMatch = label.match(/(Peste|Sub)\s+(\d+(?:\.\d+)?)\s+Cornere/i);
  if (cornersMatch) {
    if (totalCorners === null) {
      return {
        settled: true,
        status: 'void',
        finalScoreText,
        settlementDetail: `${finalScoreText} · Fără statistică oficială cornere`,
      };
    }
    const isOver = /^peste$/i.test(cornersMatch[1]);
    const line = parseFloat(cornersMatch[2]);
    const won = isOver ? totalCorners > line : totalCorners < line;
    return verdict(won, `${finalScoreText} · ${totalCorners} cornere`);
  }

  // Scorer
  const scorerMatch = label.match(/Marcator:\s*([^(]+)/i);
  if (scorerMatch) {
    const player = norm(scorerMatch[1]);
    const won = scorers.some((s) => s === player || s.includes(player) || player.includes(s));
    return verdict(won, `${finalScoreText} · ${won ? 'A marcat' : 'Nu a marcat'}`);
  }

  // Assist
  const assistMatch = label.match(/Pasă decisivă:\s*([^(]+)/i);
  if (assistMatch) {
    const player = norm(assistMatch[1]);
    const won = assists.some((a) => a === player || a.includes(player) || player.includes(a));
    return verdict(won, `${finalScoreText} · ${won ? 'A dat asist' : 'Fără asist'}`);
  }

  return {
    settled: true,
    status: 'void',
    finalScoreText,
    settlementDetail: `${finalScoreText} · Piață neverificată automat`,
  };
}

async function settleBasketballPrediction(pred: SavedPrediction): Promise<SettlementResult> {
  const parts = pred.matchId.split('-');
  const eventId = parts[parts.length - 1];
  const slug = pred.leagueSlug || (parts[1] || 'nba');
  if (!eventId) return { settled: false };

  const summary = await fetchJsonSafe<RawSummaryResponse>(
    `https://site.web.api.espn.com/apis/site/v2/sports/basketball/${slug}/summary?event=${eventId}`
  );
  const comp = summary?.header?.competitions?.[0];
  const state = comp?.status?.type?.state;
  const completed = Boolean(comp?.status?.type?.completed) || state === 'post';
  if (!comp || !completed) return { settled: false };

  const homeComp =
    comp.competitors?.find((c) => c.homeAway === 'home') || comp.competitors?.[0];
  const awayComp =
    comp.competitors?.find((c) => c.homeAway === 'away') || comp.competitors?.[1];
  if (!homeComp || !awayComp) return { settled: false };

  const homeScore = Number(homeComp.score ?? 0);
  const awayScore = Number(awayComp.score ?? 0);
  const totalPts = homeScore + awayScore;
  const homeName = homeComp.team?.displayName || pred.homeTeamName;
  const awayName = awayComp.team?.displayName || pred.awayTeamName;
  const finalScoreText = `Final ${homeScore}-${awayScore}`;

  const homeBox = summary?.boxscore?.teams?.find((t) =>
    teamMatches(homeName, t.team?.displayName || '')
  );
  const awayBox = summary?.boxscore?.teams?.find((t) =>
    teamMatches(awayName, t.team?.displayName || '')
  );

  const homeLead = readTeamStat(homeBox?.statistics, 'largestLead') ?? Math.max(0, homeScore - awayScore);
  const awayLead = readTeamStat(awayBox?.statistics, 'largestLead') ?? Math.max(0, awayScore - homeScore);
  const homeFouls = readTeamStat(homeBox?.statistics, 'fouls');
  const awayFouls = readTeamStat(awayBox?.statistics, 'fouls');
  const totalFouls =
    homeFouls !== null && awayFouls !== null ? homeFouls + awayFouls : null;

  // Player stats map
  const playerMap = new Map<string, { points: number; assists: number }>();
  for (const teamPlayers of summary?.boxscore?.players || []) {
    const statBlock = teamPlayers.statistics?.[0];
    const keys = statBlock?.keys || [];
    const ptsIdx = keys.indexOf('points');
    const astIdx = keys.indexOf('assists');
    for (const ath of statBlock?.athletes || []) {
      const pName = ath.athlete?.displayName;
      if (!pName || !ath.stats) continue;
      const pts = ptsIdx >= 0 ? Number(ath.stats[ptsIdx] ?? 0) : 0;
      const ast = astIdx >= 0 ? Number(ath.stats[astIdx] ?? 0) : 0;
      playerMap.set(norm(pName), {
        points: Number.isFinite(pts) ? pts : 0,
        assists: Number.isFinite(ast) ? ast : 0,
      });
    }
  }

  const label = pred.outcomeLabel;
  const verdict = (won: boolean, detail: string): SettlementResult => ({
    settled: true,
    status: won ? 'won' : 'lost',
    finalScoreText,
    settlementDetail: detail,
  });

  if (/Early Payout/i.test(label)) {
    const isHomePick = teamMatches(label, homeName);
    const maxLead = isHomePick ? homeLead : awayLead;
    const epMatch = label.match(/\+(\d+)\s*punct/i);
    const targetLead = epMatch ? parseInt(epMatch[1], 10) : 20;
    return verdict(
      maxLead >= targetLead,
      `${finalScoreText} · Avantaj maxim: +${maxLead} pct (țintă +${targetLead})`
    );
  }

  if (/Câștigător meci/i.test(label)) {
    const isHomePick = teamMatches(label, homeName);
    const won = isHomePick ? homeScore > awayScore : awayScore > homeScore;
    return verdict(won, finalScoreText);
  }

  const ptsMatch = label.match(/Total\s+(Peste|Sub)\s+(\d+(?:\.\d+)?)\s+Puncte/i);
  if (ptsMatch) {
    const isOver = /^peste$/i.test(ptsMatch[1]);
    const line = parseFloat(ptsMatch[2]);
    return verdict(isOver ? totalPts > line : totalPts < line, `${finalScoreText} · Total: ${totalPts} pct`);
  }

  const handMatch = label.match(/^(.+?)\s+([+-]\d+(?:\.\d+)?)\s+Handicap/i);
  if (handMatch) {
    const isHomePick = teamMatches(handMatch[1], homeName);
    const hVal = parseFloat(handMatch[2]);
    const adjDiff = isHomePick
      ? homeScore + hVal - awayScore
      : awayScore + hVal - homeScore;
    return verdict(adjDiff > 0, finalScoreText);
  }

  const foulsMatch = label.match(/(Peste|Sub)\s+(\d+(?:\.\d+)?)\s+Faulturi/i);
  if (foulsMatch) {
    if (totalFouls === null) {
      return { settled: true, status: 'void', finalScoreText, settlementDetail: `${finalScoreText} · Fără date faulturi` };
    }
    const isOver = /^peste$/i.test(foulsMatch[1]);
    const line = parseFloat(foulsMatch[2]);
    return verdict(isOver ? totalFouls > line : totalFouls < line, `${finalScoreText} · ${totalFouls} faulturi`);
  }

  const playerPropMatch = label.match(/^(.+?)\s+(Peste|Sub)\s+(\d+(?:\.\d+)?)\s+(Puncte|Asisturi)/i);
  if (playerPropMatch) {
    const player = norm(playerPropMatch[1]);
    const isOver = /^peste$/i.test(playerPropMatch[2]);
    const line = parseFloat(playerPropMatch[3]);
    const isAst = /asisturi/i.test(playerPropMatch[4]);
    const statsEntry =
      playerMap.get(player) ||
      Array.from(playerMap.entries()).find(([k]) => k.includes(player) || player.includes(k))?.[1];
    if (!statsEntry) {
      return { settled: true, status: 'void', finalScoreText, settlementDetail: `${finalScoreText} · Jucătorul nu a evoluat` };
    }
    const actual = isAst ? statsEntry.assists : statsEntry.points;
    const won = isOver ? actual > line : actual < line;
    return verdict(won, `${finalScoreText} · ${playerPropMatch[1]}: ${actual} ${playerPropMatch[4].toLowerCase()}`);
  }

  return { settled: true, status: 'void', finalScoreText, settlementDetail: finalScoreText };
}

function formatYmd(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

async function settleTennisPrediction(pred: SavedPrediction): Promise<SettlementResult> {
  const parts = pred.matchId.split('-');
  const compId = parts[parts.length - 1];
  const tour = pred.leagueSlug === 'wta' || parts[2] === 'wta' ? 'wta' : 'atp';
  if (!compId) return { settled: false };

  const koMs = new Date(pred.kickoffIso).getTime();
  const baseDate = Number.isNaN(koMs) ? new Date() : new Date(koMs);
  const startYmd = formatYmd(new Date(baseDate.getTime() - 86400000));
  const endYmd = formatYmd(new Date(baseDate.getTime() + 86400000 * 2));

  const payload = await fetchJsonSafe<RawTennisScoreboard>(
    `https://site.web.api.espn.com/apis/site/v2/sports/tennis/${tour}/scoreboard?dates=${startYmd}-${endYmd}`
  );
  if (!payload?.events) return { settled: false };

  let targetComp: RawTennisComp | null = null;
  for (const ev of payload.events) {
    const allComps = [
      ...(ev.competitions || []),
      ...(ev.groupings || []).flatMap((g) => g.competitions || []),
    ];
    const hit = allComps.find((c) => c.id === compId);
    if (hit) {
      targetComp = hit;
      break;
    }
  }

  if (!targetComp) return { settled: false };
  const completed =
    Boolean(targetComp.status?.type?.completed) || targetComp.status?.type?.state === 'post';
  if (!completed || !targetComp.competitors || targetComp.competitors.length < 2) {
    return { settled: false };
  }

  const c1 = targetComp.competitors[0];
  const c2 = targetComp.competitors[1];
  const p1Name = c1.athlete?.displayName || c1.roster?.displayName || pred.homeTeamName;
  const p2Name = c2.athlete?.displayName || c2.roster?.displayName || pred.awayTeamName;
  const l1 = c1.linescores || [];
  const l2 = c2.linescores || [];

  const p1Sets = l1.filter((s) => s.winner).length;
  const p2Sets = l2.filter((s) => s.winner).length;
  const totalSets = p1Sets + p2Sets;

  let p1Games = 0;
  let p2Games = 0;
  let hadTiebreak = false;
  const setPairs: string[] = [];

  for (let i = 0; i < Math.max(l1.length, l2.length); i++) {
    const g1 = Number(l1[i]?.value ?? 0);
    const g2 = Number(l2[i]?.value ?? 0);
    p1Games += g1;
    p2Games += g2;
    if ((g1 === 7 && g2 === 6) || (g1 === 6 && g2 === 7)) {
      hadTiebreak = true;
    }
    setPairs.push(`${g1}-${g2}`);
  }
  const totalGames = p1Games + p2Games;
  const finalScoreText = `Final ${p1Sets}-${p2Sets} (${setPairs.join(', ')})`;

  const p1Won = Boolean(c1.winner) || p1Sets > p2Sets;
  const p2Won = Boolean(c2.winner) || p2Sets > p1Sets;

  const label = pred.outcomeLabel;
  const verdict = (won: boolean, detail: string): SettlementResult => ({
    settled: true,
    status: won ? 'won' : 'lost',
    finalScoreText,
    settlementDetail: detail,
  });

  if (/Câștigător meci/i.test(label)) {
    const isP1Pick = teamMatches(label, p1Name);
    return verdict(isP1Pick ? p1Won : p2Won, finalScoreText);
  }

  if (/Câștigă minim 1 set/i.test(label)) {
    const isP1Pick = teamMatches(label, p1Name);
    return verdict(isP1Pick ? p1Sets >= 1 : p2Sets >= 1, finalScoreText);
  }

  const gamesOverMatch = label.match(/(Peste|Sub)\s+(\d+(?:\.\d+)?)\s+Game-uri/i);
  if (gamesOverMatch) {
    const isOver = /^peste$/i.test(gamesOverMatch[1]);
    const line = parseFloat(gamesOverMatch[2]);
    return verdict(isOver ? totalGames > line : totalGames < line, `${finalScoreText} · ${totalGames} game-uri`);
  }

  const setsOverMatch = label.match(/(Peste|Sub)\s+(\d+(?:\.\d+)?)\s+Seturi/i);
  if (setsOverMatch) {
    const isOver = /^peste$/i.test(setsOverMatch[1]);
    const line = parseFloat(setsOverMatch[2]);
    return verdict(isOver ? totalSets > line : totalSets < line, finalScoreText);
  }

  const handGamesMatch = label.match(/^(.+?)\s+([+-]\d+(?:\.\d+)?)\s+Game-uri\s+Handicap/i);
  if (handGamesMatch) {
    const isP1Pick = teamMatches(handGamesMatch[1], p1Name);
    const hVal = parseFloat(handGamesMatch[2]);
    const adjDiff = isP1Pick ? p1Games + hVal - p2Games : p2Games + hVal - p1Games;
    return verdict(adjDiff > 0, `${finalScoreText} · Game-uri ${p1Games}-${p2Games}`);
  }

  if (/Tie-break în meci/i.test(label)) {
    const isYes = /Da/i.test(label);
    return verdict(isYes ? hadTiebreak : !hadTiebreak, finalScoreText);
  }

  const exactSetMatch = label.match(/Scor Corect Seturi:\s*[^0-9]*(\d+)\s*-\s*(\d+)/i);
  if (exactSetMatch) {
    const sA = parseInt(exactSetMatch[1], 10);
    const sB = parseInt(exactSetMatch[2], 10);
    const isP2First = label.toLowerCase().includes(norm(p2Name));
    const won = isP2First
      ? p2Sets === sA && p1Sets === sB
      : p1Sets === sA && p2Sets === sB;
    return verdict(won, finalScoreText);
  }

  return { settled: true, status: 'void', finalScoreText, settlementDetail: finalScoreText };
}

export async function settleSavedPrediction(
  pred: SavedPrediction
): Promise<SettlementResult> {
  if (pred.status !== 'pending') return { settled: false };
  // Only check ESPN if kickoff has passed (or started at least 30m ago)
  const koMs = new Date(pred.kickoffIso).getTime();
  if (!Number.isNaN(koMs) && koMs > Date.now() + 5 * 60 * 1000) {
    return { settled: false };
  }

  if (pred.sport === 'Fotbal') return settleSoccerPrediction(pred);
  if (pred.sport === 'Baschet') return settleBasketballPrediction(pred);
  if (pred.sport === 'Tenis') return settleTennisPrediction(pred);
  return { settled: false };
}
