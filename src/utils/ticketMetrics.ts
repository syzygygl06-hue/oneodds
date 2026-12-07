import type {
  SavedTicket,
  TicketSelection,
  TicketSettlementStatus,
  TrackedMatch,
} from '../types';

export interface EvaluatedLeg {
  selection: TicketSelection;
  liveMatch?: TrackedMatch;
  isLive: boolean;
  currentProbabilityPct: number;
  originalProbabilityPct: number;
}

export type CashOutDecision = 'cashout' | 'wait' | 'hold' | 'settled';

export interface TicketEvaluation {
  initialWinPct: number;
  initialMissPct: number;
  currentWinPct: number;
  currentMissPct: number;
  deltaPct: number;
  wonCount: number;
  lostCount: number;
  pendingCount: number;
  livePendingCount: number;
  effectiveStatus: TicketSettlementStatus;
  cashOut: {
    decision: CashOutDecision;
    badge: string;
    reason: string;
  };
  legs: EvaluatedLeg[];
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function evaluateTicket(
  selections: TicketSelection[],
  matches: TrackedMatch[],
  ticketStatus: TicketSettlementStatus = 'pending'
): TicketEvaluation {
  if (selections.length === 0) {
    return {
      initialWinPct: 0,
      initialMissPct: 0,
      currentWinPct: 0,
      currentMissPct: 0,
      deltaPct: 0,
      wonCount: 0,
      lostCount: 0,
      pendingCount: 0,
      livePendingCount: 0,
      effectiveStatus: ticketStatus,
      cashOut: {
        decision: 'wait',
        badge: 'Adaugă selecții',
        reason: 'Selectează cel puțin două opțiuni pentru un bilet combinat.',
      },
      legs: [],
    };
  }

  let initialProduct = 1;
  let currentProduct = 1;
  let wonCount = 0;
  let lostCount = 0;
  let pendingCount = 0;
  let livePendingCount = 0;
  let lowestPendingProb = 100;

  const legs: EvaluatedLeg[] = selections.map((sel) => {
    const liveMatch = matches.find((m) => m.id === sel.matchId);
    const matchedOutcome = liveMatch?.outcomes.find(
      (o) => o.label === sel.outcomeLabel
    );
    const originalProb =
      matchedOutcome?.originalProbabilityPct ?? sel.initialProbabilityPct;
    initialProduct *= Math.max(0.01, Math.min(0.99, originalProb / 100));

    let currentProb = sel.initialProbabilityPct;
    if (sel.status === 'won') {
      currentProb = 100;
      wonCount += 1;
    } else if (sel.status === 'lost') {
      currentProb = 0;
      lostCount += 1;
    } else if (sel.status === 'void') {
      currentProb = 100;
    } else {
      pendingCount += 1;
      currentProb = matchedOutcome?.probabilityPct ?? sel.initialProbabilityPct;
      if (liveMatch?.isLive) {
        livePendingCount += 1;
      }
      if (currentProb < lowestPendingProb) {
        lowestPendingProb = currentProb;
      }
    }

    currentProduct *= Math.max(0, Math.min(1, currentProb / 100));

    return {
      selection: sel,
      liveMatch,
      isLive: Boolean(liveMatch?.isLive && sel.status === 'pending'),
      currentProbabilityPct: round1(currentProb),
      originalProbabilityPct: round1(originalProb),
    };
  });

  const initialWinPct = round1(Math.min(99.9, Math.max(0.1, initialProduct * 100)));
  const initialMissPct = round1(100 - initialWinPct);
  const currentWinPct =
    lostCount > 0
      ? 0
      : pendingCount === 0 && wonCount > 0
      ? 100
      : round1(Math.min(99.9, Math.max(0, currentProduct * 100)));
  const currentMissPct = round1(100 - currentWinPct);
  const deltaPct = round1(currentWinPct - initialWinPct);

  let effectiveStatus: TicketSettlementStatus = ticketStatus;
  if (ticketStatus !== 'cashed_out') {
    if (lostCount > 0) effectiveStatus = 'lost';
    else if (pendingCount === 0 && wonCount > 0) effectiveStatus = 'won';
    else if (pendingCount === 0) effectiveStatus = 'void';
    else effectiveStatus = 'pending';
  }

  let cashOut: TicketEvaluation['cashOut'];

  if (effectiveStatus === 'cashed_out') {
    cashOut = {
      decision: 'settled',
      badge: 'CASH OUT ÎNCASAT',
      reason: 'Ai ales deja Cash Out pentru acest bilet.',
    };
  } else if (effectiveStatus === 'won') {
    cashOut = {
      decision: 'settled',
      badge: 'BILET IEȘIT (VERDE)',
      reason: 'Toate selecțiile s-au îndeplinit oficial.',
    };
  } else if (effectiveStatus === 'lost') {
    cashOut = {
      decision: 'settled',
      badge: 'BILET PICAT (ROȘU)',
      reason: 'Cel puțin o selecție nu s-a îndeplinit.',
    };
  } else if (wonCount >= 1 && (lowestPendingProb < 48 || currentWinPct < 40 || deltaPct <= -10)) {
    cashOut = {
      decision: 'cashout',
      badge: 'DA — Dă Cash Out',
      reason: `Ai deja ${wonCount} ${
        wonCount === 1 ? 'selecție ieșită' : 'selecții ieșite'
      }, iar probabilitatea rămasă a scăzut (${currentWinPct.toFixed(1)}% să iasă / ${currentMissPct.toFixed(1)}% risc). Securizează profitul.`,
    };
  } else if (livePendingCount > 0 && deltaPct <= -12 && currentWinPct < 50) {
    cashOut = {
      decision: 'cashout',
      badge: 'DA — Dă Cash Out',
      reason: `Meciul live merge împotriva biletului (${deltaPct.toFixed(1)}% față de start; șansă actuală ${currentWinPct.toFixed(1)}%). Cash Out-ul reduce pierderea.`,
    };
  } else if (currentWinPct < 25) {
    cashOut = {
      decision: 'cashout',
      badge: 'DA — Risc mare (Cash Out)',
      reason: `Șansa combinată este doar ${currentWinPct.toFixed(1)}% (${currentMissPct.toFixed(1)}% șansă să nu iasă). Mai sigur este Cash Out sau reducerea selecțiilor.`,
    };
  } else if (wonCount >= 1 && currentWinPct < 60) {
    cashOut = {
      decision: 'wait',
      badge: 'OPȚIONAL — Cash Out prudent',
      reason: `Ai ${wonCount} ${
        wonCount === 1 ? 'selecție verde' : 'selecții verzi'
      }, șansă rămasă ${currentWinPct.toFixed(1)}%. Poți lua Cash Out pentru profit sigur sau poți continua.`,
    };
  } else if (wonCount === 0 && livePendingCount === 0 && currentWinPct < 45) {
    cashOut = {
      decision: 'wait',
      badge: 'NU încă — Așteaptă startul',
      reason: `Bilet echilibrat spre riscant (${currentWinPct.toFixed(1)}% să iasă / ${currentMissPct.toFixed(1)}% să nu iasă). Urmărește startul meciurilor pentru Cash Out.`,
    };
  } else {
    cashOut = {
      decision: 'hold',
      badge: 'NU — Ține biletul',
      reason:
        deltaPct >= 2
          ? `Evoluție pozitivă (+${deltaPct.toFixed(1)}%): șansă actuală ${currentWinPct.toFixed(1)}% să iasă. Nu da Cash Out acum.`
          : `Probabilitate solidă de reușită (${currentWinPct.toFixed(1)}% să iasă / ${currentMissPct.toFixed(1)}% să nu iasă). Merită păstrat.`,
    };
  }

  return {
    initialWinPct,
    initialMissPct,
    currentWinPct,
    currentMissPct,
    deltaPct,
    wonCount,
    lostCount,
    pendingCount,
    livePendingCount,
    effectiveStatus,
    cashOut,
    legs,
  };
}

export function ticketFromDraftSelections(
  selections: TicketSelection[]
): SavedTicket {
  return {
    id: 'draft',
    name: 'Bilet în construcție',
    selections,
    createdAt: new Date().toISOString(),
    status: 'pending',
  };
}
