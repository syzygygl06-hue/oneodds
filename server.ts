import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';
import {
  getFullMatchMarkets,
  getLeagueStandings,
  getLeaguesCatalog,
} from './server/officialSportsService.ts';
import { oddsStore } from './server/oddsStore.ts';
import {
  formatGeminiError,
  runChatTurn,
  synthesizeSpeech,
  transcribeAudio,
} from './server/geminiService.ts';
import { generateFlutterProjectFiles } from './server/flutterProject.ts';
import type { SportCategory, TriggeredAlert } from './server/types.ts';

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/state', async (_req, res) => {
    await oddsStore.ensureLoaded();
    res.json(oddsStore.getSnapshot());
  });

  app.get('/api/stream', async (req, res) => {
    await oddsStore.ensureLoaded();
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    sendEvent('state_update', oddsStore.getSnapshot());

    const onState = (snapshot: ReturnType<typeof oddsStore.getSnapshot>) => {
      sendEvent('state_update', snapshot);
    };
    const onAlert = (alert: TriggeredAlert) => {
      sendEvent('alert_triggered', alert);
    };
    const onLiveMatch = (match: unknown) => {
      sendEvent('live_match_discovered', match);
    };

    oddsStore.on('state_update', onState);
    oddsStore.on('alert_triggered', onAlert);
    oddsStore.on('live_match_discovered', onLiveMatch);

    const heartbeat = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 15000);

    res.on('close', () => {
      clearInterval(heartbeat);
      oddsStore.off('state_update', onState);
      oddsStore.off('alert_triggered', onAlert);
      oddsStore.off('live_match_discovered', onLiveMatch);
    });
  });

  app.post('/api/odds/manual', (req, res) => {
    const {
      sport,
      league,
      matchName,
      statusText,
      outcomeLabel,
      probabilityPct,
      rationale,
      isLive,
    } = req.body as {
      sport?: SportCategory;
      league?: string;
      matchName?: string;
      statusText?: string;
      outcomeLabel?: string;
      probabilityPct?: number;
      rationale?: string;
      isLive?: boolean;
    };

    if (
      !matchName ||
      !outcomeLabel ||
      typeof probabilityPct !== 'number' ||
      probabilityPct < 5 ||
      probabilityPct > 99
    ) {
      res.status(400).json({ error: 'Date invalide pentru meci sau probabilitate.' });
      return;
    }

    const created = oddsStore.addManualMatch({
      sport: sport || 'Fotbal',
      league: league || 'Competiție Oficială',
      matchName,
      statusText: statusText || 'Monitorizat',
      outcomeLabel,
      probabilityPct,
      rationale,
      isLive: Boolean(isLive),
    });

    res.status(201).json({ match: created });
  });

  app.post('/api/feed/sync', async (_req, res) => {
    await oddsStore.syncOfficialFixtures(false);
    res.json(oddsStore.getSnapshot());
  });

  app.get('/api/leagues', async (_req, res) => {
    await oddsStore.ensureLoaded();
    const matches = oddsStore.getSnapshot().matches;
    res.json({ leagues: getLeaguesCatalog(matches) });
  });

  app.get('/api/leagues/:sport/:slug/standings', async (req, res) => {
    const sportRaw = req.params.sport;
    const sport: SportCategory =
      sportRaw === 'Baschet' ? 'Baschet' : sportRaw === 'Tenis' ? 'Tenis' : 'Fotbal';
    const slug = req.params.slug;
    if (!slug) {
      res.status(400).json({ error: 'Lipsește identificatorul ligii.' });
      return;
    }
    try {
      const standings = await getLeagueStandings(sport, slug);
      res.json(standings);
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Nu am putut încărca clasamentul oficial al ligii.',
      });
    }
  });

  app.get('/api/matches/:id/markets', async (req, res) => {
    await oddsStore.ensureLoaded();
    let match = oddsStore
      .getSnapshot()
      .matches.find((m) => m.id === req.params.id);

    if (!match) {
      const saved = oddsStore
        .getSavedPredictions()
        .find((p) => p.matchId === req.params.id);
      const ticketLeg = !saved
        ? oddsStore
            .getSavedTickets()
            .flatMap((t) => t.selections)
            .find((s) => s.matchId === req.params.id)
        : undefined;
      const source = saved
        ? {
            matchId: saved.matchId,
            sport: saved.sport,
            league: saved.league,
            leagueSlug: saved.leagueSlug,
            matchName: saved.matchName,
            kickoffIso: saved.kickoffIso,
            finalScoreText: saved.finalScoreText,
            homeTeamName: saved.homeTeamName,
            awayTeamName: saved.awayTeamName,
            updatedAt: saved.savedAt,
            outcomeId: saved.outcomeId,
            outcomeCategory: saved.outcomeCategory,
            outcomeLabel: saved.outcomeLabel,
            probabilityPct: saved.probabilityPct,
            rationale: saved.rationale,
          }
        : ticketLeg
        ? {
            matchId: ticketLeg.matchId,
            sport: ticketLeg.sport,
            league: ticketLeg.league,
            leagueSlug: ticketLeg.leagueSlug,
            matchName: ticketLeg.matchName,
            kickoffIso: ticketLeg.kickoffIso,
            finalScoreText: ticketLeg.finalScoreText,
            homeTeamName: ticketLeg.homeTeamName,
            awayTeamName: ticketLeg.awayTeamName,
            updatedAt: ticketLeg.settledAt || ticketLeg.kickoffIso,
            outcomeId: ticketLeg.outcomeId,
            outcomeCategory: ticketLeg.outcomeCategory,
            outcomeLabel: ticketLeg.outcomeLabel,
            probabilityPct: ticketLeg.initialProbabilityPct,
            rationale: ticketLeg.rationale,
          }
        : null;

      if (source) {
        match = {
          id: source.matchId,
          sport: source.sport,
          league: source.league,
          leagueSlug: source.leagueSlug,
          matchName: source.matchName,
          kickoffIso: source.kickoffIso,
          statusText: source.finalScoreText
            ? `Final · ${source.finalScoreText}`
            : 'Meci salvat în profil',
          isLive: false,
          officialSource: 'ESPN Oficial',
          homeStats: {
            name: source.homeTeamName || source.matchName.split(' vs ')[0] || 'Gazdă',
            rank: null,
            record: '',
            form: '',
            goalsForPerGame: null,
            goalsAgainstPerGame: null,
            score: null,
          },
          awayStats: {
            name: source.awayTeamName || source.matchName.split(' vs ')[1] || 'Oaspete',
            rank: null,
            record: '',
            form: '',
            goalsForPerGame: null,
            goalsAgainstPerGame: null,
            score: null,
          },
          updatedAt: source.updatedAt,
          source: 'official',
          outcomes: [
            {
              id: source.outcomeId || source.outcomeLabel,
              category: source.outcomeCategory,
              label: source.outcomeLabel,
              probabilityPct: source.probabilityPct,
              previousProbabilityPct: source.probabilityPct,
              confidenceTier:
                source.probabilityPct >= 75
                  ? 'Ridicată'
                  : source.probabilityPct >= 55
                  ? 'Medie'
                  : 'Moderată',
              rationale: source.rationale || '',
              isBestPick: false,
            },
          ],
        };
      }
    }

    if (!match) {
      res.status(404).json({ error: 'Meciul nu a fost găsit.' });
      return;
    }
    try {
      const fullPayload = await getFullMatchMarkets(match);
      res.json(fullPayload);
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Nu am putut încărca piețele detaliate ale meciului.',
      });
    }
  });

  app.post('/api/alerts/rules', (req, res) => {
    const { name, sport, minProbPct, marketKeyword } = req.body as {
      name?: string;
      sport?: SportCategory | 'Toate';
      minProbPct?: number;
      marketKeyword?: string;
    };
    if (!name || !name.trim()) {
      res.status(400).json({ error: 'Numele regulii de alertă este obligatoriu.' });
      return;
    }
    const rule = oddsStore.addRule({
      name,
      sport: sport || 'Toate',
      minProbPct: Number(minProbPct ?? 65),
      marketKeyword: marketKeyword || '',
    });
    res.status(201).json({ rule });
  });

  app.patch('/api/alerts/rules/:id/toggle', (req, res) => {
    const updated = oddsStore.toggleRule(req.params.id);
    if (!updated) {
      res.status(404).json({ error: 'Regula nu a fost găsită.' });
      return;
    }
    res.json({ rule: updated });
  });

  app.delete('/api/alerts/rules/:id', (req, res) => {
    const deleted = oddsStore.deleteRule(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Regula nu a fost găsită.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/alerts/acknowledge', (_req, res) => {
    oddsStore.acknowledgeAlerts();
    res.json({ ok: true });
  });

  app.delete('/api/alerts', (_req, res) => {
    oddsStore.clearAlerts();
    res.json({ ok: true });
  });

  app.get('/api/profile/predictions', (_req, res) => {
    res.json({ savedPredictions: oddsStore.getSavedPredictions() });
  });

  app.post('/api/profile/predictions', (req, res) => {
    const body = req.body as {
      id?: string;
      matchId?: string;
      sport?: SportCategory;
      league?: string;
      leagueSlug?: string;
      matchName?: string;
      homeTeamName?: string;
      awayTeamName?: string;
      kickoffIso?: string;
      outcomeId?: string;
      outcomeCategory?: string;
      outcomeLabel?: string;
      probabilityPct?: number;
      rationale?: string;
    };

    if (!body.matchId || !body.matchName || !body.outcomeLabel) {
      res.status(400).json({ error: 'Date incomplete pentru salvarea predicției.' });
      return;
    }

    const result = oddsStore.savePrediction({
      id: body.id,
      matchId: body.matchId,
      sport: body.sport || 'Fotbal',
      league: body.league || 'Competiție Oficială',
      leagueSlug: body.leagueSlug,
      matchName: body.matchName,
      homeTeamName: body.homeTeamName || body.matchName.split(' vs ')[0] || '',
      awayTeamName: body.awayTeamName || body.matchName.split(' vs ')[1] || '',
      kickoffIso: body.kickoffIso || new Date().toISOString(),
      outcomeId: body.outcomeId || body.outcomeLabel,
      outcomeCategory: body.outcomeCategory,
      outcomeLabel: body.outcomeLabel,
      probabilityPct: Number(body.probabilityPct ?? 0),
      rationale: body.rationale || '',
    });

    res.status(result.created ? 201 : 200).json(result);
  });

  app.delete('/api/profile/predictions/:id', (req, res) => {
    const deleted = oddsStore.deleteSavedPrediction(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Predicția nu a fost găsită în profil.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/profile/predictions/verify', async (_req, res) => {
    const settledCount = await oddsStore.settlePendingPredictions();
    res.json({
      settledCount,
      savedPredictions: oddsStore.getSavedPredictions(),
    });
  });

  app.post('/api/profile/predictions/sync', async (req, res) => {
    const { predictions } = req.body as {
      predictions?: import('./server/types.ts').SavedPrediction[];
    };
    if (Array.isArray(predictions) && predictions.length > 0) {
      oddsStore.syncClientPredictions(predictions);
    }
    await oddsStore.settlePendingPredictions();
    res.json({ savedPredictions: oddsStore.getSavedPredictions() });
  });

  app.get('/api/tickets', (_req, res) => {
    res.json({ savedTickets: oddsStore.getSavedTickets() });
  });

  app.post('/api/tickets', (req, res) => {
    const body = req.body as {
      id?: string;
      name?: string;
      selections?: Array<{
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
    };

    if (!Array.isArray(body.selections) || body.selections.length === 0) {
      res.status(400).json({ error: 'Biletul trebuie să conțină cel puțin o selecție.' });
      return;
    }

    const ticket = oddsStore.createTicket({
      id: body.id,
      name: body.name,
      selections: body.selections,
    });
    res.status(201).json({ ticket });
  });

  app.post('/api/tickets/:id/cashout', (req, res) => {
    const { probabilityPct } = (req.body || {}) as { probabilityPct?: number };
    const ticket = oddsStore.cashOutTicket(req.params.id, probabilityPct);
    if (!ticket) {
      res.status(404).json({ error: 'Biletul nu a fost găsit.' });
      return;
    }
    res.json({ ticket });
  });

  app.delete('/api/tickets/:id', (req, res) => {
    const deleted = oddsStore.deleteTicket(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Biletul nu a fost găsit.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/tickets/verify', async (_req, res) => {
    const settledCount = await oddsStore.settlePendingPredictions();
    res.json({
      settledCount,
      savedTickets: oddsStore.getSavedTickets(),
    });
  });

  app.post('/api/tickets/sync', async (req, res) => {
    const { tickets } = req.body as {
      tickets?: import('./server/types.ts').SavedTicket[];
    };
    if (Array.isArray(tickets) && tickets.length > 0) {
      oddsStore.syncClientTickets(tickets);
    }
    await oddsStore.settlePendingPredictions();
    res.json({ savedTickets: oddsStore.getSavedTickets() });
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const { message, history } = req.body as {
        message?: string;
        history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      };
      if (!message || !message.trim()) {
        res.status(400).json({ error: 'Mesajul nu poate fi gol.' });
        return;
      }
      const reply = await runChatTurn({
        message: message.trim(),
        history: Array.isArray(history) ? history : [],
      });
      res.json(reply);
    } catch (err) {
      const formatted = formatGeminiError(err);
      if (formatted.status >= 500) {
        console.error('Chat error:', formatted.message);
      }
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/chat/stream', async (req, res) => {
    const { message, history } = req.body as {
      message?: string;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
    };
    if (!message || !message.trim()) {
      res.status(400).json({ error: 'Mesajul nu poate fi gol.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    let closed = false;
    res.on('close', () => {
      closed = true;
    });

    const sendSse = (event: string, data: unknown) => {
      if (closed || res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const reply = await runChatTurn({
        message: message.trim(),
        history: Array.isArray(history) ? history : [],
        onChunk: (delta) => {
          sendSse('chunk', { delta });
        },
      });
      sendSse('done', reply);
    } catch (err) {
      const formatted = formatGeminiError(err);
      if (formatted.status >= 500) {
        console.error('Chat stream error:', formatted.message);
      }
      sendSse('error', { error: formatted.message, status: formatted.status });
    } finally {
      if (!closed && !res.writableEnded) {
        res.end();
      }
    }
  });

  app.post('/api/voice/transcribe', async (req, res) => {
    try {
      const { base64Audio, mimeType } = req.body as {
        base64Audio?: string;
        mimeType?: string;
      };
      if (!base64Audio) {
        res.status(400).json({ error: 'Date audio lipsă.' });
        return;
      }
      const text = await transcribeAudio({
        base64Audio,
        mimeType: mimeType || 'audio/webm',
      });
      res.json({ text });
    } catch (err) {
      const formatted = formatGeminiError(err);
      if (formatted.status >= 500) {
        console.error('Transcribe error:', formatted.message);
      }
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/voice/speak', async (req, res) => {
    try {
      const { text, voiceName } = req.body as {
        text?: string;
        voiceName?: string;
      };
      if (!text || !text.trim()) {
        res.status(400).json({ error: 'Text lipsă pentru sinteză vocală.' });
        return;
      }
      const result = await synthesizeSpeech({ text, voiceName });
      res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
      if (formatted.status >= 500) {
        console.error('TTS error:', formatted.message);
      }
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.get('/api/flutter/files', (req, res) => {
    const inferredOrigin =
      process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const files = generateFlutterProjectFiles(inferredOrigin);
    res.json({ backendUrl: inferredOrigin, files });
  });

  app.get('/api/flutter/zip', async (req, res) => {
    const inferredOrigin =
      process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const files = generateFlutterProjectFiles(inferredOrigin);
    const zip = new JSZip();
    const root = zip.folder('oneodds_flutter_app');
    if (root) {
      for (const file of files) {
        root.file(file.path, file.content);
      }
    }
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="oneodds_flutter_app.zip"'
    );
    res.send(buffer);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-hmr-websocket-connect',
          enforce: 'post',
          transform(code, id) {
            if (id.includes('vite/dist/client/client.mjs')) {
              return code.replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR WebSocket disabled */'
              );
            }
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OneOdds Bot server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server error:', err);
  process.exit(1);
});
