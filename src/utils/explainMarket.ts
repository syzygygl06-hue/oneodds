import type {
  MarketProbability,
  MatchBoxscoreAverages,
  TrackedMatch,
} from '../types';

export interface NumberExplanation {
  title: string;
  headline: string;
  points: Array<{ term: string; meaning: string }>;
}

function extractFirstNumber(text: string, regex: RegExp): string | null {
  const match = text.match(regex);
  return match?.[1] ?? null;
}

export function explainOutcomeNumbers(
  match: TrackedMatch,
  outcome: MarketProbability,
  avg?: MatchBoxscoreAverages | null
): NumberExplanation {
  const label = outcome.label;
  const rationale = outcome.rationale || '';
  const pct = outcome.probabilityPct.toFixed(1);
  const missPct = Math.max(0, 100 - outcome.probabilityPct).toFixed(1);
  const origPct = (outcome.originalProbabilityPct ?? outcome.probabilityPct).toFixed(1);
  const points: Array<{ term: string; meaning: string }> = [];

  if (match.isLive) {
    const scorePart =
      match.homeStats.score !== null && match.awayStats.score !== null
        ? ` la scorul live ${match.homeStats.score}-${match.awayStats.score} (${match.statusText})`
        : ` (${match.statusText})`;
    points.push({
      term: `LIVE: ${pct}% iese · ${missPct}% nu iese (Original: ${origPct}%)`,
      meaning: `Înainte de startul meciului, selecția avea ${origPct}% șanse originale. Acum${scorePart}, modelul calculează ${pct}% șanse să iasă și ${missPct}% șanse să nu iasă.`,
    });
  }

  // 1. Ce trebuie să se întâmple pe teren pentru ca pariul să iasă
  const overMatch = label.match(/Peste\s+(\d+(?:\.\d+)?)\s+(Goluri|Puncte|Cartonașe|Faulturi|Șuturi|Cornere|Game-uri|Seturi|Asisturi)/i);
  const underMatch = label.match(/Sub\s+(\d+(?:\.\d+)?)\s+(Goluri|Puncte|Cartonașe|Faulturi|Șuturi|Cornere|Game-uri|Seturi)/i);

  if (overMatch) {
    const line = parseFloat(overMatch[1]);
    const unit = overMatch[2].toLowerCase();
    const minNeeded = Math.floor(line) + 1;
    points.push({
      term: `Peste ${overMatch[1]} ${unit}`,
      meaning: `Selecția este câștigătoare dacă se înregistrează cel puțin ${minNeeded} ${unit} în meci (dacă sunt ${Math.floor(line)} sau mai puține, selecția pierde).`,
    });
  } else if (underMatch) {
    const line = parseFloat(underMatch[1]);
    const unit = underMatch[2].toLowerCase();
    const maxAllowed = Math.floor(line);
    points.push({
      term: `Sub ${underMatch[1]} ${unit} (≤${maxAllowed})`,
      meaning: `Selecția este câștigătoare dacă în tot meciul sunt cel mult ${maxAllowed} ${unit} (0 până la ${maxAllowed}). Pierde doar dacă se ating ${maxAllowed + 1}+ ${unit}.`,
    });
  } else if (/Early Payout/i.test(label)) {
    const epGoalMatch = label.match(/\+(\d+)\s*gol/i);
    const epPtsMatch = label.match(/\+(\d+)\s*punct/i);
    const leadTarget = epPtsMatch
      ? `${epPtsMatch[1]} puncte`
      : epGoalMatch
      ? `${epGoalMatch[1]} ${parseInt(epGoalMatch[1], 10) === 1 ? 'gol' : 'goluri'}`
      : match.sport === 'Baschet'
      ? '20 de puncte'
      : '2 goluri';
    points.push({
      term: `Early Payout (+${leadTarget})`,
      meaning: `Selecția este validată automat dacă echipa aleasă conduce cu ${leadTarget} diferență în orice moment al meciului, chiar dacă adversarul revine ulterior.`,
    });
  } else if (/marchează oricând|oferă asist/i.test(label)) {
    points.push({
      term: label,
      meaning: /asist/i.test(label)
        ? 'Jucătorul ales trebuie să dea cel puțin o pasă decisivă de gol în timpul regulamentar (conform datelor oficiale și statutului său din lot).'
        : 'Jucătorul ales trebuie să înscrie cel puțin un gol în timpul regulamentar (probabilitatea ține cont de media sa reală și dacă este titular).',
    });
  } else if (/Ambele.*marcheaz|GG/i.test(label)) {
    const isNo = /\bNu\b/i.test(label);
    points.push({
      term: label,
      meaning: isNo
        ? 'Cel puțin una dintre cele două echipe termină meciul fără gol marcat.'
        : 'Ambele echipe trebuie să înscrie cel puțin câte 1 gol în timpul regulamentar.',
    });
  } else if (/Șansă Dublă|1X|X2/i.test(label)) {
    points.push({
      term: label,
      meaning: label.includes('1X')
        ? `Câștigă ${match.homeStats.name} sau meciul se termină la egalitate.`
        : `Câștigă ${match.awayStats.name} sau meciul se termină la egalitate.`,
    });
  } else if (/Handicap/i.test(label)) {
    const hVal = extractFirstNumber(label, /([+-]\d+(?:\.\d+)?)/);
    points.push({
      term: `Handicap ${hVal ?? ''}`.trim(),
      meaning: hVal?.startsWith('+')
        ? `Echipa/jucătorul primește un avantaj virtual de ${hVal} înainte de start — selecția iese dacă câștigă sau chiar dacă pierde la o diferență mai mică decât ${hVal.replace('+', '')}.`
        : `Echipa/jucătorul trebuie să câștige la o diferență mai mare decât ${hVal?.replace('-', '') || 'linia'} de scor.`,
    });
  } else if (/Tie-break/i.test(label)) {
    const yes = /Da/i.test(label);
    points.push({
      term: label,
      meaning: yes
        ? 'Cel puțin un set din meci ajunge la scorul de 6-6 și se decide prin tie-break.'
        : 'Niciun set nu ajunge la 6-6 (toate seturile se încheie cu minim 2 game-uri diferență, de ex. 6-3, 6-4, 7-5).',
    });
  } else if (/Câștigător|Victorie|\(1\)|\(2\)|Egal/i.test(label)) {
    points.push({
      term: label,
      meaning:
        match.sport === 'Tenis'
          ? 'Jucătorul ales trebuie să câștige meciul complet (indiferent de scorul pe seturi).'
          : match.sport === 'Baschet'
          ? 'Echipa aleasă trebuie să câștige partida (inclusiv eventualele prelungiri OT).'
          : 'Rezultatul final la finalul celor 90 de minute regulamentare (fără prelungiri).',
    });
  }

  // 2. Explicație xG / Poisson / Medii reale
  const xgTotal = extractFirstNumber(rationale, /xG(?:\s+estimat|\s+combinat)?\s+(\d+(?:\.\d+)?)/i);
  const xgPair = rationale.match(/(\d+\.\d+)\s*(?:vs|-)\s*(\d+\.\d+)/);

  if (/Poisson/i.test(rationale)) {
    points.push({
      term: 'Distribuție Poisson',
      meaning: `Formula matematică standard folosită în fotbal care calculează șansele pentru fiecare scor exact (0-0, 1-0, 2-1 etc.) pornind de la media așteptată de goluri (xG).`,
    });
  }

  if (xgPair) {
    points.push({
      term: `xG ${xgPair[1]} vs ${xgPair[2]}`,
      meaning: `Modelul estimează ~${xgPair[1]} goluri așteptate pentru ${match.homeStats.name} și ~${xgPair[2]} goluri așteptate pentru ${match.awayStats.name}, din cifrele oficiale de atac și apărare.`,
    });
  } else if (xgTotal) {
    const homeInfo =
      match.homeStats.goalsForPerGame !== null
        ? `${match.homeStats.name}: ${match.homeStats.goalsForPerGame} marcate / ${match.homeStats.goalsAgainstPerGame ?? '?'} primite pe meci`
        : match.homeStats.name;
    const awayInfo =
      match.awayStats.goalsForPerGame !== null
        ? `${match.awayStats.name}: ${match.awayStats.goalsForPerGame} marcate / ${match.awayStats.goalsAgainstPerGame ?? '?'} primite pe meci`
        : match.awayStats.name;
    points.push({
      term: `xG ${xgTotal} (Goluri așteptate)`,
      meaning: `Media totală estimată pentru acest meci este de ~${xgTotal} goluri, calculată din forma reală (${homeInfo}; ${awayInfo}).`,
    });
  }

  // 3. Medii boxscore oficiale (Cartonașe, Faulturi, Șuturi, Cornere)
  if (/Cartonaș|galbene/i.test(label) && avg?.avgTotalYellowCards != null) {
    points.push({
      term: `Medie reală: ${avg.avgTotalYellowCards} galbene/meci`,
      meaning: `Din rapoartele oficiale recente, ${match.homeStats.name} adună ~${avg.homeAvgYellowCards} galbene/meci, iar ${match.awayStats.name} ~${avg.awayAvgYellowCards} galbene/meci.`,
    });
  } else if (/Fault/i.test(label) && avg?.avgTotalFouls != null) {
    points.push({
      term: `Medie reală: ${avg.avgTotalFouls} faulturi/meci`,
      meaning: `Împreună fac în medie ~${avg.avgTotalFouls} faulturi pe partidă (${avg.homeAvgFouls ?? '?'} + ${avg.awayAvgFouls ?? '?'}).`,
    });
  } else if (/Șuturi/i.test(label) && avg?.avgTotalShotsOnTarget != null) {
    points.push({
      term: `Medie reală: ${avg.avgTotalShotsOnTarget} șuturi pe poartă/meci`,
      meaning: `${match.homeStats.name} trage ~${avg.homeAvgShotsOnTarget ?? '?'} șuturi cadrate/meci, iar ${match.awayStats.name} ~${avg.awayAvgShotsOnTarget ?? '?'}.`,
    });
  } else if (/Corner/i.test(label) && avg?.avgTotalCorners != null) {
    points.push({
      term: `Medie reală: ${avg.avgTotalCorners} cornere/meci`,
      meaning: `Media combinată din partidele oficiale recente este ${avg.homeAvgCorners ?? '?'} + ${avg.awayAvgCorners ?? '?'} = ${avg.avgTotalCorners} cornere.`,
    });
  }

  // 4. NBA / Tenis detalii specifice
  const nbaPtsProj = extractFirstNumber(rationale, /Proiecție oficială:\s*(\d+(?:\.\d+)?)\s*puncte/i);
  if (nbaPtsProj) {
    points.push({
      term: `Proiecție ${nbaPtsProj} puncte`,
      meaning: `Adunând ritmul ofensiv și defensiv din NBA al celor două echipe, meciul tinde spre aproximativ ${nbaPtsProj} puncte totale.`,
    });
  }

  const tennisGamesAvg = extractFirstNumber(rationale, /medie\s*(\d+(?:\.\d+)?)/i);
  if (match.sport === 'Tenis' && tennisGamesAvg) {
    points.push({
      term: `Medie estimată ${tennisGamesAvg} game-uri`,
      meaning: `Pe baza diferenței de clasament ATP/WTA și a formatului de 3 seturi, meciul are o lungime statistică medie de ~${tennisGamesAvg} game-uri.`,
    });
  }

  if (match.sport === 'Tenis' && (match.homeStats.rank || match.awayStats.rank)) {
    points.push({
      term: 'Clasament mondial oficial',
      meaning: `${match.homeStats.name} (#${match.homeStats.rank ?? 'N/A'}) vs ${match.awayStats.name} (#${match.awayStats.rank ?? 'N/A'}) — diferența de loc în clasamentul ATP/WTA intră direct în calculul probabilității.`,
    });
  }

  // 5. Ce înseamnă procentul estimat
  const approxOutOf100 = Math.round(outcome.probabilityPct);
  const missOutOf100 = Math.max(0, 100 - approxOutOf100);
  points.push({
    term: `Probabilitate ${pct}% (Încredere ${outcome.confidenceTier.toLowerCase()})`,
    meaning: match.isLive
      ? `Pornind de la scorul și timpul rămas, selecția iese în ~${approxOutOf100} din 100 de scenarii și nu iese în ~${missOutOf100} din 100.`
      : `În simulările matematice bazate pe cifrele reale ale echipelor, această opțiune iese în aproximativ ${approxOutOf100} din 100 de scenarii similare.`,
  });

  return {
    title: `${outcome.label} · ${pct}%`,
    headline: rationale || `${outcome.category || 'Statistică oficială'} · ${pct}%`,
    points,
  };
}
