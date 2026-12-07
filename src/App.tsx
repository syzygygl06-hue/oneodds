import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Globe,
  MessageSquare,
  Receipt,
  Trophy,
  User,
} from 'lucide-react';
import { ChatVoicePanel } from './components/ChatVoicePanel';
import { LeaguesPanel } from './components/LeaguesPanel';
import { OddsBoard } from './components/OddsBoard';
import { ProfilePanel } from './components/ProfilePanel';
import { TicketsPanel } from './components/TicketsPanel';
import { TicketSlipBar } from './components/TicketSlipBar';
import { Top50Panel } from './components/Top50Panel';
import type {
  AppSnapshot,
  ChatMessage,
  MarketProbability,
  SavedPrediction,
  SavedTicket,
  TicketSelection,
  TrackedMatch,
} from './types';

type ActiveTab = 'odds' | 'top50' | 'leagues' | 'tickets' | 'profile' | 'chat';

const TAB_ORDER: ActiveTab[] = [
  'odds',
  'top50',
  'leagues',
  'tickets',
  'profile',
  'chat',
];

const SAVED_PREDS_STORAGE_KEY = 'oneodds_saved_predictions_v1';
const SAVED_TICKETS_STORAGE_KEY = 'oneodds_saved_tickets_v1';
const DRAFT_TICKET_STORAGE_KEY = 'oneodds_draft_ticket_v1';

function readStoredPredictions(): SavedPrediction[] {
  try {
    const raw = window.localStorage.getItem(SAVED_PREDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedPrediction[]) : [];
  } catch {
    return [];
  }
}

function writeStoredPredictions(list: SavedPrediction[]): void {
  try {
    window.localStorage.setItem(SAVED_PREDS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore quota/storage errors
  }
}

function mergePredictions(
  serverList: SavedPrediction[],
  localList: SavedPrediction[]
): SavedPrediction[] {
  const byKey = new Map<string, SavedPrediction>();
  for (const item of localList) {
    byKey.set(`${item.matchId}::${item.outcomeLabel}`, item);
  }
  for (const item of serverList) {
    const key = `${item.matchId}::${item.outcomeLabel}`;
    const prev = byKey.get(key);
    // Prefer settled status from server over pending local item
    if (!prev || (prev.status === 'pending' && item.status !== 'pending')) {
      byKey.set(key, item);
    } else if (item.settledAt && !prev.settledAt) {
      byKey.set(key, item);
    }
  }
  return Array.from(byKey.values()).sort(
    (a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
  );
}

function readStoredTickets(): SavedTicket[] {
  try {
    const raw = window.localStorage.getItem(SAVED_TICKETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedTicket[]) : [];
  } catch {
    return [];
  }
}

function writeStoredTickets(list: SavedTicket[]): void {
  try {
    window.localStorage.setItem(SAVED_TICKETS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage error
  }
}

function readStoredDraft(): TicketSelection[] {
  try {
    const raw = window.localStorage.getItem(DRAFT_TICKET_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TicketSelection[]) : [];
  } catch {
    return [];
  }
}

function writeStoredDraft(list: TicketSelection[]): void {
  try {
    window.localStorage.setItem(DRAFT_TICKET_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage error
  }
}

function mergeTickets(
  serverList: SavedTicket[],
  localList: SavedTicket[]
): SavedTicket[] {
  const byId = new Map<string, SavedTicket>();
  for (const t of localList) {
    byId.set(t.id, t);
  }
  for (const t of serverList) {
    const prev = byId.get(t.id);
    if (!prev || (prev.status === 'pending' && t.status !== 'pending')) {
      byId.set(t.id, t);
    } else if (t.settledAt && !prev.settledAt) {
      byId.set(t.id, t);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

const INITIAL_CHAT: ChatMessage[] = [
  {
    id: 'welcome-1',
    role: 'assistant',
    text: 'Salut esti gata sa facem niste bani? :)))',
    createdAt: new Date().toISOString(),
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('odds');
  const [snapshot, setSnapshot] = useState<AppSnapshot>(() => ({
    matches: [],
    rules: [],
    alerts: [],
    savedPredictions: readStoredPredictions(),
    savedTickets: readStoredTickets(),
    feedConfig: {
      mode: 'official',
      pollingIntervalMs: 90000,
      lastSyncAt: null,
      lastSyncError: null,
      totalOfficialCount: 0,
      liveCount: 0,
    },
  }));
  const [draftSelections, setDraftSelections] = useState<TicketSelection[]>(() =>
    readStoredDraft()
  );
  const [loading, setLoading] = useState(true);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(INITIAL_CHAT);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const pagerRef = useRef<HTMLDivElement | null>(null);
  const programmaticScrollTimer = useRef<number | null>(null);
  const isProgrammaticScroll = useRef(false);
  const activeTabRef = useRef<ActiveTab>(activeTab);
  activeTabRef.current = activeTab;

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const syncViewport = () => {
      setIsMobile(mq.matches);
      if (mq.matches && pagerRef.current) {
        const idx = TAB_ORDER.indexOf(activeTabRef.current);
        pagerRef.current.scrollLeft = idx * pagerRef.current.clientWidth;
      }
    };
    syncViewport();
    mq.addEventListener('change', syncViewport);
    window.addEventListener('resize', syncViewport);
    return () => {
      mq.removeEventListener('change', syncViewport);
      window.removeEventListener('resize', syncViewport);
    };
  }, []);

  useEffect(() => {
    if (!loading && isMobile && pagerRef.current) {
      const idx = TAB_ORDER.indexOf(activeTabRef.current);
      pagerRef.current.scrollLeft = idx * pagerRef.current.clientWidth;
    }
  }, [loading, isMobile]);

  function handleSelectTab(tab: ActiveTab) {
    setActiveTab(tab);
    if (isMobile && pagerRef.current) {
      const el = pagerRef.current;
      const targetLeft = TAB_ORDER.indexOf(tab) * el.clientWidth;
      isProgrammaticScroll.current = true;
      if (programmaticScrollTimer.current) {
        window.clearTimeout(programmaticScrollTimer.current);
      }
      el.scrollTo({ left: targetLeft, behavior: 'smooth' });
      programmaticScrollTimer.current = window.setTimeout(() => {
        isProgrammaticScroll.current = false;
      }, 450);
    }
  }

  function handlePagerScroll() {
    if (!isMobile || !pagerRef.current || isProgrammaticScroll.current) return;
    const el = pagerRef.current;
    const width = el.clientWidth;
    if (width <= 0) return;
    const idx = Math.min(
      TAB_ORDER.length - 1,
      Math.max(0, Math.round(el.scrollLeft / width))
    );
    const nextTab = TAB_ORDER[idx];
    if (nextTab && nextTab !== activeTab) {
      setActiveTab(nextTab);
    }
  }

  async function refreshSnapshot() {
    const res = await fetch('/api/state');
    if (res.ok) {
      const data = (await res.json()) as AppSnapshot;
      setSnapshot((prev) => {
        const merged = mergePredictions(
          data.savedPredictions || [],
          readStoredPredictions().length > 0 ? readStoredPredictions() : prev.savedPredictions || []
        );
        const mergedTickets = mergeTickets(
          data.savedTickets || [],
          readStoredTickets().length > 0 ? readStoredTickets() : prev.savedTickets || []
        );
        writeStoredPredictions(merged);
        writeStoredTickets(mergedTickets);
        return { ...data, savedPredictions: merged, savedTickets: mergedTickets };
      });
    }
  }

  useEffect(() => {
    let mounted = true;
    const localInitial = readStoredPredictions();
    const localTicketsInitial = readStoredTickets();

    fetch('/api/state')
      .then((r) => r.json())
      .then(async (data: AppSnapshot) => {
        if (!mounted) return;
        const serverPreds = data.savedPredictions || [];
        const missingOnServer = localInitial.filter(
          (lp) =>
            !serverPreds.some(
              (sp) =>
                sp.matchId === lp.matchId && sp.outcomeLabel === lp.outcomeLabel
            )
        );

        let finalPreds = mergePredictions(serverPreds, localInitial);
        if (missingOnServer.length > 0) {
          try {
            const syncRes = await fetch('/api/profile/predictions/sync', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ predictions: localInitial }),
            });
            if (syncRes.ok) {
              const synced = (await syncRes.json()) as {
                savedPredictions: SavedPrediction[];
              };
              finalPreds = mergePredictions(synced.savedPredictions || [], localInitial);
            }
          } catch {
            // Keep merged local predictions if offline/transient error
          }
        }

        const serverTickets = data.savedTickets || [];
        const missingTicketsOnServer = localTicketsInitial.filter(
          (lt) => !serverTickets.some((st) => st.id === lt.id)
        );
        let finalTickets = mergeTickets(serverTickets, localTicketsInitial);
        if (missingTicketsOnServer.length > 0) {
          try {
            const tSyncRes = await fetch('/api/tickets/sync', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ tickets: localTicketsInitial }),
            });
            if (tSyncRes.ok) {
              const syncedT = (await tSyncRes.json()) as {
                savedTickets: SavedTicket[];
              };
              finalTickets = mergeTickets(
                syncedT.savedTickets || [],
                localTicketsInitial
              );
            }
          } catch {
            // Keep merged local tickets
          }
        }

        if (!mounted) return;
        writeStoredPredictions(finalPreds);
        writeStoredTickets(finalTickets);
        setSnapshot({
          ...data,
          savedPredictions: finalPreds,
          savedTickets: finalTickets,
        });
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    const source = new EventSource('/api/stream');
    source.addEventListener('state_update', (ev) => {
      if (!mounted) return;
      const data = JSON.parse((ev as MessageEvent).data) as AppSnapshot;
      setSnapshot((prev) => {
        const localCurrent = prev.savedPredictions || readStoredPredictions();
        const serverList = data.savedPredictions || [];
        const updated =
          serverList.length > 0 || localCurrent.length === 0
            ? serverList
            : mergePredictions(serverList, localCurrent);

        const localTicketsCurrent = prev.savedTickets || readStoredTickets();
        const serverTicketsList = data.savedTickets || [];
        const updatedTickets =
          serverTicketsList.length > 0 || localTicketsCurrent.length === 0
            ? serverTicketsList
            : mergeTickets(serverTicketsList, localTicketsCurrent);

        writeStoredPredictions(updated);
        writeStoredTickets(updatedTickets);
        return {
          ...data,
          savedPredictions: updated,
          savedTickets: updatedTickets,
        };
      });
    });

    source.addEventListener('live_match_discovered', (ev) => {
      if (!mounted) return;
      const newLive = JSON.parse((ev as MessageEvent).data) as TrackedMatch;
      setSnapshot((prev) => {
        if (prev.matches.some((m) => m.id === newLive.id)) return prev;
        return {
          ...prev,
          matches: [newLive, ...prev.matches],
        };
      });
    });

    return () => {
      mounted = false;
      source.close();
    };
  }, []);

  function handleAskBot(prompt: string) {
    setPendingPrompt(prompt);
    if (window.innerWidth < 1024) {
      handleSelectTab('chat');
    } else if (activeTab !== 'odds' && activeTab !== 'chat') {
      handleSelectTab('odds');
    }
  }

  async function handleToggleSavePrediction(
    match: TrackedMatch,
    outcome: MarketProbability
  ) {
    const existing = (snapshot.savedPredictions || []).find(
      (p) => p.matchId === match.id && p.outcomeLabel === outcome.label
    );
    if (existing) {
      void handleDeletePrediction(existing.id);
      return;
    }

    const optimisticId = `pred-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimisticItem: SavedPrediction = {
      id: optimisticId,
      matchId: match.id,
      sport: match.sport,
      league: match.league,
      leagueSlug: match.leagueSlug,
      matchName: match.matchName,
      homeTeamName: match.homeStats.name,
      awayTeamName: match.awayStats.name,
      kickoffIso: match.kickoffIso,
      outcomeId: outcome.id,
      outcomeCategory: outcome.category,
      outcomeLabel: outcome.label,
      probabilityPct: outcome.probabilityPct,
      rationale: outcome.rationale,
      savedAt: new Date().toISOString(),
      status: 'pending',
    };

    // Instant optimistic UI & localStorage update with zero delay
    setSnapshot((prev) => {
      const list = prev.savedPredictions || [];
      if (
        list.some(
          (p) => p.matchId === match.id && p.outcomeLabel === outcome.label
        )
      ) {
        return prev;
      }
      const nextList = [optimisticItem, ...list];
      writeStoredPredictions(nextList);
      return { ...prev, savedPredictions: nextList };
    });

    try {
      const res = await fetch('/api/profile/predictions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: optimisticId,
          matchId: match.id,
          sport: match.sport,
          league: match.league,
          leagueSlug: match.leagueSlug,
          matchName: match.matchName,
          homeTeamName: match.homeStats.name,
          awayTeamName: match.awayStats.name,
          kickoffIso: match.kickoffIso,
          outcomeId: outcome.id,
          outcomeCategory: outcome.category,
          outcomeLabel: outcome.label,
          probabilityPct: outcome.probabilityPct,
          rationale: outcome.rationale,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          saved: SavedPrediction;
          created: boolean;
        };
        setSnapshot((prev) => {
          const list = prev.savedPredictions || [];
          const stillPresent = list.some(
            (p) =>
              p.id === optimisticId ||
              (p.matchId === match.id && p.outcomeLabel === outcome.label)
          );
          if (!stillPresent) {
            // User already clicked again to remove before server responded
            void fetch(
              `/api/profile/predictions/${encodeURIComponent(data.saved.id)}`,
              { method: 'DELETE' }
            );
            return prev;
          }
          const nextList = list.map((p) =>
            p.id === optimisticId ? data.saved : p
          );
          writeStoredPredictions(nextList);
          return { ...prev, savedPredictions: nextList };
        });
      }
    } catch {
      // Optimistic item remains safely persisted in localStorage
    }
  }

  async function handleDeletePrediction(id: string) {
    const prevList = snapshot.savedPredictions || [];
    const target = prevList.find((p) => p.id === id);
    const nextList = prevList.filter((p) => p.id !== id);
    writeStoredPredictions(nextList);
    setSnapshot((prev) => ({
      ...prev,
      savedPredictions: nextList,
    }));

    const res = await fetch(`/api/profile/predictions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok && target) {
      // Even if server had restarted and didn't have the id yet, local removal stays authoritative
      writeStoredPredictions(nextList);
    }
  }

  async function handleVerifyPredictions() {
    const res = await fetch('/api/profile/predictions/verify', { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as { savedPredictions: SavedPrediction[] };
      const merged = mergePredictions(
        data.savedPredictions || [],
        snapshot.savedPredictions || []
      );
      writeStoredPredictions(merged);
      setSnapshot((prev) => ({
        ...prev,
        savedPredictions: merged,
      }));
    }
  }

  function handleToggleTicketSelection(
    match: TrackedMatch,
    outcome: MarketProbability
  ) {
    setDraftSelections((prev) => {
      const exists = prev.some(
        (s) => s.matchId === match.id && s.outcomeLabel === outcome.label
      );
      const next = exists
        ? prev.filter(
            (s) => !(s.matchId === match.id && s.outcomeLabel === outcome.label)
          )
        : [
            ...prev,
            {
              id: `tleg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              matchId: match.id,
              sport: match.sport,
              league: match.league,
              leagueSlug: match.leagueSlug,
              matchName: match.matchName,
              homeTeamName: match.homeStats.name,
              awayTeamName: match.awayStats.name,
              kickoffIso: match.kickoffIso,
              outcomeId: outcome.id,
              outcomeCategory: outcome.category,
              outcomeLabel: outcome.label,
              initialProbabilityPct: outcome.probabilityPct,
              rationale: outcome.rationale,
              status: 'pending' as const,
            },
          ];
      writeStoredDraft(next);
      return next;
    });
  }

  function handleRemoveDraftSelection(matchId: string, outcomeLabel: string) {
    setDraftSelections((prev) => {
      const next = prev.filter(
        (s) => !(s.matchId === matchId && s.outcomeLabel === outcomeLabel)
      );
      writeStoredDraft(next);
      return next;
    });
  }

  function handleClearDraftTicket() {
    writeStoredDraft([]);
    setDraftSelections([]);
  }

  async function handleSaveTicket(name?: string) {
    if (draftSelections.length === 0) return;
    const selectionsToSave = [...draftSelections];
    const optimisticId = `tkt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const ticketNum = (snapshot.savedTickets || []).length + 1;
    const optimisticTicket: SavedTicket = {
      id: optimisticId,
      name: name?.trim() || `Bilet #${ticketNum}`,
      selections: selectionsToSave,
      createdAt: new Date().toISOString(),
      status: 'pending',
    };

    writeStoredDraft([]);
    setDraftSelections([]);
    setSnapshot((prev) => {
      const nextTickets = [optimisticTicket, ...(prev.savedTickets || [])];
      writeStoredTickets(nextTickets);
      return { ...prev, savedTickets: nextTickets };
    });

    try {
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: optimisticId,
          name: optimisticTicket.name,
          selections: selectionsToSave,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { ticket: SavedTicket };
        setSnapshot((prev) => {
          const nextTickets = (prev.savedTickets || []).map((t) =>
            t.id === optimisticId ? data.ticket : t
          );
          writeStoredTickets(nextTickets);
          return { ...prev, savedTickets: nextTickets };
        });
      }
    } catch {
      // Kept safely in localStorage
    }
  }

  async function handleCashOutTicket(id: string, probabilityPct: number) {
    const nowIso = new Date().toISOString();
    setSnapshot((prev) => {
      const nextTickets = (prev.savedTickets || []).map((t) =>
        t.id === id
          ? {
              ...t,
              status: 'cashed_out' as const,
              cashedOutAt: nowIso,
              cashedOutProbabilityPct: probabilityPct,
            }
          : t
      );
      writeStoredTickets(nextTickets);
      return { ...prev, savedTickets: nextTickets };
    });

    try {
      await fetch(`/api/tickets/${encodeURIComponent(id)}/cashout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ probabilityPct }),
      });
    } catch {
      // Optimistic state kept in localStorage
    }
  }

  async function handleDeleteTicket(id: string) {
    const nextTickets = (snapshot.savedTickets || []).filter((t) => t.id !== id);
    writeStoredTickets(nextTickets);
    setSnapshot((prev) => ({
      ...prev,
      savedTickets: nextTickets,
    }));
    await fetch(`/api/tickets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  async function handleVerifyTickets() {
    const res = await fetch('/api/tickets/verify', { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as { savedTickets: SavedTicket[] };
      const merged = mergeTickets(
        data.savedTickets || [],
        snapshot.savedTickets || []
      );
      writeStoredTickets(merged);
      setSnapshot((prev) => ({
        ...prev,
        savedTickets: merged,
      }));
    }
  }

  return (
    <div className="min-h-dvh flex flex-col bg-[#0B0F17] text-[#F8FAFC]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-14 bg-[#0B0F17]/90 backdrop-blur-md border-b border-white/8">
        <div className="max-w-[1380px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => handleSelectTab('odds')}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            OneOdds Bot
          </button>

          <nav
            aria-label="Navigare principală"
            className="hidden md:flex items-center gap-5 text-sm font-medium"
          >
            {(
              [
                { id: 'odds', label: 'Meciuri Oficiale' },
                { id: 'top50', label: 'Cele mai bune pariuri' },
                { id: 'leagues', label: 'Ligi' },
                {
                  id: 'tickets',
                  label: `Biletele mele (${(snapshot.savedTickets || []).length})${
                    draftSelections.length > 0 ? ` · +${draftSelections.length}` : ''
                  }`,
                },
                {
                  id: 'profile',
                  label: `Profilul meu (${(snapshot.savedPredictions || []).length})`,
                },
                { id: 'chat', label: 'Chat AI' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeTab === item.id
                    ? 'text-white border-emerald-400'
                    : 'text-slate-400 border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleSelectTab('tickets')}
              className="md:hidden min-h-[36px] px-3 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5 text-emerald-400" />
              Bilete ({(snapshot.savedTickets || []).length})
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('top50')}
              className="min-h-[38px] px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cele mai bune pariuri
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      {isMobile ? (
        <main className="flex-1 w-full overflow-hidden">
          {loading ? (
            <div className="px-4 py-4 space-y-4">
              <div className="h-96 rounded-xl bg-[#131A26] animate-pulse" />
            </div>
          ) : (
            <div
              ref={pagerRef}
              onScroll={handlePagerScroll}
              className="flex w-full overflow-x-auto snap-x snap-mandatory no-scrollbar overscroll-x-contain"
            >
              <div className="w-full shrink-0 snap-center snap-always h-[calc(100dvh-7rem)] overflow-y-auto overscroll-y-contain px-4 py-4 pb-24">
                <OddsBoard
                  matches={snapshot.matches}
                  feedConfig={snapshot.feedConfig}
                  savedPredictions={snapshot.savedPredictions || []}
                  ticketSelections={draftSelections}
                  onToggleSavePrediction={handleToggleSavePrediction}
                  onToggleTicketSelection={handleToggleTicketSelection}
                  onAskBot={handleAskBot}
                />
              </div>

              <div className="w-full shrink-0 snap-center snap-always h-[calc(100dvh-7rem)] overflow-y-auto overscroll-y-contain px-4 py-4 pb-24">
                <Top50Panel
                  matches={snapshot.matches}
                  savedPredictions={snapshot.savedPredictions || []}
                  ticketSelections={draftSelections}
                  onToggleSavePrediction={handleToggleSavePrediction}
                  onToggleTicketSelection={handleToggleTicketSelection}
                  onAskBot={handleAskBot}
                />
              </div>

              <div className="w-full shrink-0 snap-center snap-always h-[calc(100dvh-7rem)] overflow-y-auto overscroll-y-contain px-4 py-4 pb-24">
                <LeaguesPanel
                  matches={snapshot.matches}
                  savedPredictions={snapshot.savedPredictions || []}
                  ticketSelections={draftSelections}
                  onToggleSavePrediction={handleToggleSavePrediction}
                  onToggleTicketSelection={handleToggleTicketSelection}
                  onAskBot={handleAskBot}
                />
              </div>

              <div className="w-full shrink-0 snap-center snap-always h-[calc(100dvh-7rem)] overflow-y-auto overscroll-y-contain px-4 py-4 pb-24">
                <TicketsPanel
                  savedTickets={snapshot.savedTickets || []}
                  draftSelections={draftSelections}
                  matches={snapshot.matches}
                  savedPredictions={snapshot.savedPredictions || []}
                  onVerifyNow={handleVerifyTickets}
                  onCashOutTicket={handleCashOutTicket}
                  onDeleteTicket={handleDeleteTicket}
                  onRemoveDraftSelection={handleRemoveDraftSelection}
                  onClearDraft={handleClearDraftTicket}
                  onSaveDraftTicket={handleSaveTicket}
                  onToggleSavePrediction={handleToggleSavePrediction}
                  onToggleTicketSelection={handleToggleTicketSelection}
                  onAskBot={handleAskBot}
                />
              </div>

              <div className="w-full shrink-0 snap-center snap-always h-[calc(100dvh-7rem)] overflow-y-auto overscroll-y-contain px-4 py-4 pb-24">
                <ProfilePanel
                  savedPredictions={snapshot.savedPredictions || []}
                  matches={snapshot.matches}
                  ticketSelections={draftSelections}
                  onVerifyNow={handleVerifyPredictions}
                  onToggleSavePrediction={handleToggleSavePrediction}
                  onToggleTicketSelection={handleToggleTicketSelection}
                  onDeletePrediction={handleDeletePrediction}
                  onAskBot={handleAskBot}
                />
              </div>

              <div className="w-full shrink-0 snap-center snap-always h-[calc(100dvh-7rem)] overflow-y-auto overscroll-y-contain px-4 py-4 pb-24">
                <ChatVoicePanel
                  messages={chatMessages}
                  pendingPrompt={pendingPrompt}
                  onClearPendingPrompt={() => setPendingPrompt(null)}
                  onAppendMessage={(m) => setChatMessages((prev) => [...prev, m])}
                  onUpdateMessage={(id, updater) =>
                    setChatMessages((prev) =>
                      prev.map((m) => (m.id === id ? updater(m) : m))
                    )
                  }
                  onSyncNeeded={refreshSnapshot}
                />
              </div>
            </div>
          )}
        </main>
      ) : (
        <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-5 pb-20 md:pb-8">
          {loading ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 h-96 rounded-xl bg-[#131A26] animate-pulse" />
              <div className="lg:col-span-5 h-96 rounded-xl bg-[#131A26] animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'odds' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-7">
                    <OddsBoard
                      matches={snapshot.matches}
                      feedConfig={snapshot.feedConfig}
                      savedPredictions={snapshot.savedPredictions || []}
                      ticketSelections={draftSelections}
                      onToggleSavePrediction={handleToggleSavePrediction}
                      onToggleTicketSelection={handleToggleTicketSelection}
                      onAskBot={handleAskBot}
                    />
                  </div>
                  <div className="hidden lg:block lg:col-span-5 sticky top-20">
                    <ChatVoicePanel
                      messages={chatMessages}
                      pendingPrompt={pendingPrompt}
                      onClearPendingPrompt={() => setPendingPrompt(null)}
                      onAppendMessage={(m) =>
                        setChatMessages((prev) => [...prev, m])
                      }
                      onUpdateMessage={(id, updater) =>
                        setChatMessages((prev) =>
                          prev.map((m) => (m.id === id ? updater(m) : m))
                        )
                      }
                      onSyncNeeded={refreshSnapshot}
                    />
                  </div>
                </div>
              )}

              {activeTab === 'chat' && (
                <div className="max-w-3xl mx-auto">
                  <ChatVoicePanel
                    messages={chatMessages}
                    pendingPrompt={pendingPrompt}
                    onClearPendingPrompt={() => setPendingPrompt(null)}
                    onAppendMessage={(m) => setChatMessages((prev) => [...prev, m])}
                    onUpdateMessage={(id, updater) =>
                      setChatMessages((prev) =>
                        prev.map((m) => (m.id === id ? updater(m) : m))
                      )
                    }
                    onSyncNeeded={refreshSnapshot}
                  />
                </div>
              )}

              {activeTab === 'top50' && (
                <Top50Panel
                  matches={snapshot.matches}
                  savedPredictions={snapshot.savedPredictions || []}
                  ticketSelections={draftSelections}
                  onToggleSavePrediction={handleToggleSavePrediction}
                  onToggleTicketSelection={handleToggleTicketSelection}
                  onAskBot={handleAskBot}
                />
              )}

              {activeTab === 'leagues' && (
                <LeaguesPanel
                  matches={snapshot.matches}
                  savedPredictions={snapshot.savedPredictions || []}
                  ticketSelections={draftSelections}
                  onToggleSavePrediction={handleToggleSavePrediction}
                  onToggleTicketSelection={handleToggleTicketSelection}
                  onAskBot={handleAskBot}
                />
              )}

              {activeTab === 'tickets' && (
                <TicketsPanel
                  savedTickets={snapshot.savedTickets || []}
                  draftSelections={draftSelections}
                  matches={snapshot.matches}
                  savedPredictions={snapshot.savedPredictions || []}
                  onVerifyNow={handleVerifyTickets}
                  onCashOutTicket={handleCashOutTicket}
                  onDeleteTicket={handleDeleteTicket}
                  onRemoveDraftSelection={handleRemoveDraftSelection}
                  onClearDraft={handleClearDraftTicket}
                  onSaveDraftTicket={handleSaveTicket}
                  onToggleSavePrediction={handleToggleSavePrediction}
                  onToggleTicketSelection={handleToggleTicketSelection}
                  onAskBot={handleAskBot}
                />
              )}

              {activeTab === 'profile' && (
                <ProfilePanel
                  savedPredictions={snapshot.savedPredictions || []}
                  matches={snapshot.matches}
                  ticketSelections={draftSelections}
                  onVerifyNow={handleVerifyPredictions}
                  onToggleSavePrediction={handleToggleSavePrediction}
                  onToggleTicketSelection={handleToggleTicketSelection}
                  onDeletePrediction={handleDeletePrediction}
                  onAskBot={handleAskBot}
                />
              )}
            </>
          )}
        </main>
      )}

      {activeTab !== 'tickets' && (
        <TicketSlipBar
          draftSelections={draftSelections}
          matches={snapshot.matches}
          onRemoveSelection={handleRemoveDraftSelection}
          onClearDraft={handleClearDraftTicket}
          onSaveTicket={handleSaveTicket}
          onOpenTicketsTab={() => handleSelectTab('tickets')}
        />
      )}

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Navigare mobilă"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 pb-safe bg-[#0B0F17]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-6"
      >
        {(
          [
            { id: 'odds', label: 'Meciuri', icon: Activity },
            { id: 'top50', label: 'Top', icon: Trophy },
            { id: 'leagues', label: 'Ligi', icon: Globe },
            {
              id: 'tickets',
              label: `Bilete (${(snapshot.savedTickets || []).length})`,
              icon: Receipt,
            },
            {
              id: 'profile',
              label: `Profil (${(snapshot.savedPredictions || []).length})`,
              icon: User,
            },
            { id: 'chat', label: 'Chat', icon: MessageSquare },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                active ? 'text-emerald-400' : 'text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
