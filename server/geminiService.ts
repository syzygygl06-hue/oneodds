import {
  type Content,
  type FunctionDeclaration,
  GoogleGenAI,
  ThinkingLevel,
  Type,
} from '@google/genai';
import { getDeepMatchAnalysis } from './officialSportsService.ts';
import { oddsStore } from './oddsStore.ts';
import type { SportCategory } from './types.ts';

function getAiClient(apiVersion?: string): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'Lipsește GEMINI_API_KEY pe server. Verifică panoul Settings > Secrets din AI Studio.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota')
  ) {
    return {
      status: 429,
      message:
        'Limita de cotă Gemini API (429) a fost atinsă pentru cheia curentă. Poți selecta o cheie API cu facturare activă din Settings > Secrets pentru a crește limita.',
    };
  }

  if (
    lower.includes('403') ||
    lower.includes('permission_denied') ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('lipsește gemini_api_key')
  ) {
    return {
      status: 403,
      message:
        'Cheia Gemini API lipsește sau este invalidă. Verifică configurarea din Settings > Secrets.',
    };
  }

  if (lower.includes('404') || lower.includes('not_found')) {
    return {
      status: 404,
      message: 'Modelul Gemini solicitat nu este disponibil momentan.',
    };
  }

  if (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded')
  ) {
    return {
      status: 503,
      message:
        'Modelul AI este supraîncărcat temporar (503). Reîncearcă în câteva secunde.',
    };
  }

  return {
    status: 500,
    message: raw || 'A apărut o eroare la comunicarea cu modelul AI.',
  };
}

function isRetryableError(err: unknown): boolean {
  const raw = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    raw.includes('503') ||
    raw.includes('unavailable') ||
    raw.includes('overloaded') ||
    raw.includes('429') ||
    raw.includes('resource_exhausted')
  );
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isRetryableError(err) || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, attempt * 700));
    }
  }
  throw lastErr;
}

const getOfficialMatchesDeclaration: FunctionDeclaration = {
  name: 'get_official_matches',
  description:
    'Returnează lista tuturor meciurilor oficiale programate (prezente, live și viitoare) și estimările de probabilitate.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      sport: {
        type: Type.STRING,
        description: 'Fotbal, Baschet, Tenis sau Toate.',
      },
      league: {
        type: Type.STRING,
        description: 'Filtru competiție (ex. "Champions League", "Premier League", "SuperLiga", "NBA").',
      },
      minProbPct: {
        type: Type.NUMBER,
        description: 'Probabilitate minimă (%).',
      },
    },
  },
};

const getMatchDeepAnalysisDeclaration: FunctionDeclaration = {
  name: 'get_match_deep_analysis',
  description:
    'Returnează analiza oficială completă pentru un meci specific: stadion, ora Chișinăului, ultimele 10 meciuri ale fiecărei echipe cu date și scoruri exacte, medii reale din rapoartele oficiale (cartonașe galbene, faulturi, șuturi pe poartă, cornere), marcatori și pasatori decisivi reali, plus toate probabilitățile sortate descrescător (Wins 1X2, Early Payout +2 goluri, Goluri, GG, Cartonașe, Faulturi, Șuturi pe poartă, Marcatori, Asisturi).',
  parameters: {
    type: Type.OBJECT,
    properties: {
      matchQuery: {
        type: Type.STRING,
        description: 'Numele meciului sau al unei echipe (ex. "Werder Bremen vs Borussia Mönchengladbach").',
      },
    },
    required: ['matchQuery'],
  },
};

const getActiveAlertsDeclaration: FunctionDeclaration = {
  name: 'get_active_alerts',
  description: 'Returnează regulile de alertă și alertele declanșate recent.',
  parameters: {
    type: Type.OBJECT,
    properties: {},
  },
};

const createAlertRuleDeclaration: FunctionDeclaration = {
  name: 'create_alert_rule',
  description:
    'Creează o regulă nouă de alertă în timp real pentru probabilitate minimă pe opțiuni statistice.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      name: {
        type: Type.STRING,
        description: 'Nume descriptiv scurt al alertei.',
      },
      sport: {
        type: Type.STRING,
        description: 'Fotbal, Baschet, Tenis sau Toate.',
      },
      minProbPct: {
        type: Type.NUMBER,
        description: 'Probabilitate minimă (%).',
      },
      marketKeyword: {
        type: Type.STRING,
        description: 'Cuvânt cheie piață (ex. "1.5", "GG", "Cartonașe", "Early Payout", "Șuturi").',
      },
    },
    required: ['name'],
  },
};

const SYSTEM_INSTRUCTION = `Ești OneOdds Bot, un prieten pasionat de sport și analist statistic foarte precis. Vorbești în limba română într-un ton prietenos, cald și relaxat — nu prea oficial sau rigid — dar păstrezi informația 100% corectă, verificată STRICT din datele oficiale primite (ZERO erori în echipe, jucători, scoruri, ore sau statistici, fără cote comerciale și fără garanții).

Reguli de stil, acuratețe și viteză:
- Fii prietenos, natural și clar; evită limbajul robotic, dar nu inventa nimic niciodată.
- Când analizezi un meci sau o opțiune, oferă MEREU exemple concrete din datele reale (ex: meciuri exacte din istoric cu dată și scor, medii exacte de goluri, cartonașe, faulturi, șuturi pe poartă sau clasament ATP/WTA și scoruri pe seturi la Tenis).
- Folosește titluri scurte cu ### (de ex. ### 1. Meciul și ora, ### 2. Ultimele meciuri — Gazdă, ### 3. Ultimele meciuri — Oaspete, ### 4. Top probabilități, ### 5. Argumente PRO, ### 6. Argumente CONTRA).
- Dacă utilizatorul întreabă ce meciuri sunt azi cu cea mai mare șansă: prezintă clar cele mai bune 4-6 meciuri reale de azi/live (Fotbal, Baschet, Tenis) cu ora Chișinăului, cea mai probabilă opțiune (%), și un exemplu numeric concret pentru fiecare.
- Dacă utilizatorul cere explicație pe scurt (ex. pentru o alertă), NU lista toate cele 10 meciuri; scrie direct: ### De ce a apărut alerta (1-2 rânduri cu ora Chișinăului și cifrele reale), ### Argumente PRO (3 puncte scurte cu numere/exemple reale) și ### Argumente CONTRA (2 puncte scurte cu numere/exemple reale).
- Altfel, la analiza completă a unui meci, scrie fiecare meci din istoric pe un rând exact așa: DD.MM: Gazdă X-Y Oaspete (V/E/Î), apoi pe rând separat Bilanț: X victorii, Y egaluri, Z înfrângeri, A goluri marcate și B primite.
- La probabilități, listează opțiunile ordonate descrescător de la cel mai mare procent la cel mai mic (Over/Under, GG, Wins, Early Payout, Cartonașe, Faulturi, Șuturi, Game-uri/Seturi la Tenis, Marcatori/Asisturi reale).
- Încheie prietenos, cu o propoziție scurtă: „Datele sunt extrase din statisticile oficiale; probabilitățile sunt estimări matematice, nu garanții.”`;

async function executeLocalTool(
  name: string,
  args: Record<string, unknown>,
  actionsTaken: string[]
): Promise<Record<string, unknown>> {
  if (name === 'get_official_matches') {
    const sport = typeof args.sport === 'string' ? args.sport : undefined;
    const leagueQuery =
      typeof args.league === 'string' ? args.league.toLowerCase().trim() : '';
    const minProbPct = typeof args.minProbPct === 'number' ? args.minProbPct : undefined;
    const rawMatches = oddsStore.getMatches(sport, minProbPct);
    const matches = leagueQuery
      ? rawMatches.filter((m) => m.league.toLowerCase().includes(leagueQuery))
      : rawMatches;
    const leaguesAvailable = Array.from(new Set(rawMatches.map((m) => m.league)));
    actionsTaken.push('Am citit toate meciurile oficiale programate');
    return {
      totalMatches: matches.length,
      horizonNote: 'Toate meciurile oficiale disponibile pe maxim 2 săptămâni (14 zile).',
      leaguesAvailable,
      matches: matches.slice(0, 180).map((m) => ({
        sport: m.sport,
        league: m.league,
        matchName: m.matchName,
        venue: m.venue,
        status: m.statusText,
        bestPick: m.outcomes.find((o) => o.isBestPick) || m.outcomes[0],
        allOptions: m.outcomes.slice(0, 4),
      })),
    };
  }

  if (name === 'get_match_deep_analysis') {
    const query = (typeof args.matchQuery === 'string' ? args.matchQuery : '').toLowerCase().trim();
    const all = oddsStore.getMatches();
    const found =
      all.find((m) => m.matchName.toLowerCase() === query) ||
      all.find(
        (m) =>
          m.matchName.toLowerCase().includes(query) ||
          query
            .split(/\s+vs\s+|\s+-\s+|\s+–\s+|\s+/)
            .filter((w) => w.length >= 4)
            .some((w) => m.matchName.toLowerCase().includes(w))
      );

    if (!found) {
      return {
        found: false,
        message:
          'Meciul nu se află în lista curentă de meciuri oficiale programate.',
      };
    }

    const deep = await getDeepMatchAnalysis(found);
    actionsTaken.push(`Am extras ultimele 10 meciuri oficiale pentru ${found.matchName}`);
    return { found: true, ...deep };
  }

  if (name === 'get_active_alerts') {
    actionsTaken.push('Am verificat alertele active');
    return {
      rules: oddsStore.getRules(),
      recentAlerts: oddsStore.getAlerts().slice(0, 8),
    };
  }

  if (name === 'create_alert_rule') {
    const sportRaw = typeof args.sport === 'string' ? args.sport : 'Toate';
    const validSports = ['Fotbal', 'Baschet', 'Tenis', 'Toate'];
    const sport = (validSports.includes(sportRaw) ? sportRaw : 'Toate') as SportCategory | 'Toate';
    const rule = oddsStore.addRule({
      name: typeof args.name === 'string' ? args.name : 'Alertă Probabilitate Ridicată',
      sport,
      minProbPct: typeof args.minProbPct === 'number' ? args.minProbPct : 72,
      marketKeyword: typeof args.marketKeyword === 'string' ? args.marketKeyword : '',
    });
    actionsTaken.push(`Alertă creată: ${rule.name}`);
    return { created: true, rule };
  }

  return { error: `Funcție necunoscută: ${name}` };
}

function findMatchingTrackedMatch(queryText: string) {
  const q = queryText.toLowerCase();
  const all = oddsStore.getMatches();
  const exact = all.find((m) => q.includes(m.matchName.toLowerCase()));
  if (exact) return exact;

  return all.find((m) => {
    const homeLower = m.homeStats.name.toLowerCase();
    const awayLower = m.awayStats.name.toLowerCase();
    const homeHit =
      homeLower.length >= 4 &&
      (q.includes(homeLower) ||
        homeLower
          .split(/\s+/)
          .filter((w) => w.length >= 5)
          .some((w) => q.includes(w)));
    const awayHit =
      awayLower.length >= 4 &&
      (q.includes(awayLower) ||
        awayLower
          .split(/\s+/)
          .filter((w) => w.length >= 5)
          .some((w) => q.includes(w)));
    return homeHit && awayHit;
  });
}

function needsWebSearch(message: string, matchedLocal: boolean): boolean {
  const lower = message.toLowerCase();
  if (/știri|stiri|accident|lot|absențe|absente|google|internet/i.test(lower)) {
    return true;
  }
  if (!matchedLocal && /\bvs\b|\s–\s|\s-\s|meciul\s+/i.test(lower)) {
    return true;
  }
  return false;
}

async function resolveToolLoopAndStream(params: {
  ai: GoogleGenAI;
  model: string;
  thinkingLevel: ThinkingLevel;
  contents: Content[];
  enableSearch: boolean;
  actionsTaken: string[];
  onChunk?: (textDelta: string) => void;
}) {
  const { ai, model, thinkingLevel, contents, enableSearch, actionsTaken, onChunk } = params;

  const functionDecls = [
    getMatchDeepAnalysisDeclaration,
    getOfficialMatchesDeclaration,
    getActiveAlertsDeclaration,
    createAlertRuleDeclaration,
  ];

  const tools = enableSearch
    ? [{ googleSearch: {} }, { functionDeclarations: functionDecls }]
    : [{ functionDeclarations: functionDecls }];

  const config = {
    systemInstruction: SYSTEM_INSTRUCTION,
    thinkingConfig: { thinkingLevel },
    tools,
    ...(enableSearch
      ? { toolConfig: { includeServerSideToolInvocations: true } }
      : {}),
  };

  let steps = 0;
  let finalText = '';
  const sources: Array<{ title: string; uri: string }> = [];

  while (steps < 3) {
    steps += 1;

    if (onChunk) {
      const stream = await withRetry(() =>
        ai.models.generateContentStream({
          model,
          contents,
          config,
        })
      );

      const collectedParts: Array<Record<string, unknown>> = [];
      let functionCallsInTurn: Array<{ id?: string; name?: string; args?: Record<string, unknown> }> = [];
      let chunkTextTotal = '';

      for await (const chunk of stream) {
        if (chunk.text) {
          chunkTextTotal += chunk.text;
          onChunk(chunk.text);
        }
        if (chunk.functionCalls && chunk.functionCalls.length > 0) {
          functionCallsInTurn = functionCallsInTurn.concat(
            chunk.functionCalls.map((fc) => ({
              id: fc.id,
              name: fc.name,
              args: fc.args as Record<string, unknown>,
            }))
          );
        }
        const candParts = chunk.candidates?.[0]?.content?.parts;
        if (candParts) {
          for (const p of candParts) {
            const partObj = p as Record<string, unknown>;
            if (
              partObj.functionCall ||
              partObj.thoughtSignature ||
              (typeof partObj.text === 'string' && partObj.text.length > 0)
            ) {
              collectedParts.push(partObj);
            }
          }
        }
        const gChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (gChunks) {
          for (const gc of gChunks) {
            const web = (gc as { web?: { uri?: string; title?: string } }).web;
            if (web?.uri && !sources.some((s) => s.uri === web.uri)) {
              sources.push({ title: web.title || web.uri, uri: web.uri });
            }
          }
        }
      }

      if (functionCallsInTurn.length === 0) {
        finalText = chunkTextTotal;
        break;
      }

      if (collectedParts.length > 0) {
        contents.push({
          role: 'model',
          parts: collectedParts as Content['parts'],
        });
      }

      const responseParts = await Promise.all(
        functionCallsInTurn.map(async (fc) => {
          const result = await executeLocalTool(
            fc.name || '',
            fc.args || {},
            actionsTaken
          );
          return {
            functionResponse: {
              id: fc.id,
              name: fc.name || '',
              response: result,
            },
          };
        })
      );

      contents.push({
        role: 'user',
        parts: responseParts,
      });
    } else {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model,
          contents,
          config,
        })
      );

      if (!response.functionCalls || response.functionCalls.length === 0) {
        finalText = response.text || '';
        const gChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        for (const gc of gChunks) {
          const web = (gc as { web?: { uri?: string; title?: string } }).web;
          if (web?.uri) {
            sources.push({ title: web.title || web.uri, uri: web.uri });
          }
        }
        break;
      }

      const previousContent = response.candidates?.[0]?.content;
      if (!previousContent) break;
      contents.push(previousContent);

      const responseParts = await Promise.all(
        response.functionCalls.map(async (fc) => {
          const result = await executeLocalTool(
            fc.name || '',
            (fc.args as Record<string, unknown>) || {},
            actionsTaken
          );
          return {
            functionResponse: {
              id: fc.id,
              name: fc.name || '',
              response: result,
            },
          };
        })
      );

      contents.push({
        role: 'user',
        parts: responseParts,
      });
    }
  }

  return {
    text:
      finalText.trim() ||
      'Am verificat datele oficiale, dar nu am putut genera un răspuns complet.',
    sources,
    actionsTaken,
  };
}

export async function runChatTurn(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  onChunk?: (textDelta: string) => void;
}): Promise<{
  text: string;
  sources: Array<{ title: string; uri: string }>;
  actionsTaken: string[];
}> {
  await oddsStore.ensureLoaded();
  const ai = getAiClient();
  const actionsTaken: string[] = [];

  const matchedMatch = findMatchingTrackedMatch(params.message);
  let enrichedUserMessage = params.message;

  if (matchedMatch) {
    try {
      const deep = await getDeepMatchAnalysis(matchedMatch);
      actionsTaken.push(`Am extras datele oficiale pentru ${matchedMatch.matchName}`);
      enrichedUserMessage = `${params.message}\n\n[DATE OFICIALE PRE-EXTRASE PENTRU ANALIZĂ RAPIDĂ]:\n${JSON.stringify(
        deep
      )}`;
    } catch {
      // Fall back to regular tool execution if pre-fetch fails
    }
  } else if (/azi|astăzi|astazi|mâine|maine|zile|săptămân|saptaman|live|cea mai mare|sansa|șansă|tenis|meciuri|toate/i.test(params.message)) {
    const all = oddsStore.getMatches();
    const nowMs = Date.now();
    const wantsTwoWeeks = /2\s*săpt|2\s*sapt|două\s*săpt|doua\s*sapt|14\s*zil|toate/i.test(params.message);
    const wantsWeek = /mâine|maine|zile|săptămân|saptaman/i.test(params.message);
    const horizonMs = (wantsTwoWeeks ? 14 * 24 : wantsWeek ? 7 * 24 : 36) * 3600 * 1000;
    const maxItems = wantsTwoWeeks ? 120 : 32;
    const chisinauFmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Chisinau',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const priorityMatches = all
      .filter((m) => m.isLive || (new Date(m.kickoffIso).getTime() - nowMs) <= horizonMs)
      .map((m) => {
        const best = m.outcomes.find((o) => o.isBestPick) || m.outcomes[0];
        return {
          sport: m.sport,
          league: m.league,
          matchName: m.matchName,
          dateChisinau: chisinauFmt.format(new Date(m.kickoffIso)),
          statusText: m.statusText,
          isLive: m.isLive,
          home: m.homeStats,
          away: m.awayStats,
          bestPick: best,
          topOptions: m.outcomes.slice(0, 2),
        };
      })
      .sort((a, b) => (b.bestPick?.probabilityPct ?? 0) - (a.bestPick?.probabilityPct ?? 0))
      .slice(0, maxItems);

    if (priorityMatches.length > 0) {
      actionsTaken.push('Am verificat meciurile oficiale (maxim 2 săptămâni, ora Chișinăului)');
      enrichedUserMessage = `${params.message}\n\n[MECIURI OFICIALE PE MAXIM 2 SĂPTĂMÂNI (ORA CHIȘINĂULUI) SORTATE DUPĂ PROBABILITATE]:\n${JSON.stringify(
        priorityMatches
      )}`;
    }
  }

  const baseContents: Content[] = params.history.slice(-6).map((item) => ({
    role: item.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: item.text }],
  }));
  baseContents.push({
    role: 'user',
    parts: [{ text: enrichedUserMessage }],
  });

  const useSearch = needsWebSearch(params.message, Boolean(matchedMatch));
  let streamedAny = false;
  const wrappedOnChunk = params.onChunk
    ? (delta: string) => {
        streamedAny = true;
        params.onChunk?.(delta);
      }
    : undefined;

  try {
    return await resolveToolLoopAndStream({
      ai,
      model: 'gemini-4-hydrogen',
      thinkingLevel: ThinkingLevel.LOW,
      contents: [...baseContents],
      enableSearch: useSearch,
      actionsTaken,
      onChunk: wrappedOnChunk,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    if ((formatted.status === 429 || formatted.status === 503) && !streamedAny) {
      return await resolveToolLoopAndStream({
        ai,
        model: 'gemini-3.1-flash-lite',
        thinkingLevel: ThinkingLevel.LOW,
        contents: [...baseContents],
        enableSearch: false,
        actionsTaken,
        onChunk: wrappedOnChunk,
      });
    }
    throw err;
  }
}

export async function transcribeAudio(params: {
  base64Audio: string;
  mimeType: string;
}): Promise<string> {
  const ai = getAiClient();
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType || 'audio/webm',
              data: params.base64Audio,
            },
          },
          {
            text: 'Transcrie exact mesajul audio în limba română (sau limba vorbită). Returnează doar textul transcris, fără comentarii suplimentare.',
          },
        ],
      },
    })
  );

  return (response.text || '').trim();
}

export async function synthesizeSpeech(params: {
  text: string;
  voiceName?: string;
}): Promise<{ audioBase64: string; mimeType: string }> {
  const ai = getAiClient('v1beta');
  const allowedVoices = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];
  const selectedVoice =
    params.voiceName && allowedVoices.includes(params.voiceName)
      ? params.voiceName
      : 'Kore';

  const cleanText = params.text
    .replace(/[*_`#>-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200);

  const ttsConfig = {
    responseModalities: ['AUDIO'],
    speechConfig: {
      voiceConfig: {
        prebuiltVoiceConfig: { voiceName: selectedVoice },
      },
    },
  };

  let response;
  try {
    response = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: 'Clar, natural, profesionist, asistent sportiv în limba română',
                },
              },
            ],
          },
        ],
        config: ttsConfig,
      })
    );
  } catch (err) {
    const raw = (err instanceof Error ? err.message : String(err)).toLowerCase();
    if (raw.includes('speechmetadata') || raw.includes('invalid_argument')) {
      response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [{ text: cleanText }],
            },
          ],
          config: ttsConfig,
        })
      );
    } else {
      throw err;
    }
  }

  const base64Audio =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('Serviciul vocal nu a returnat date audio.');
  }

  return {
    audioBase64: base64Audio,
    mimeType: 'audio/wav',
  };
}
