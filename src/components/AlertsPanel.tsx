import { useState } from 'react';
import { Bell, BellOff, CheckCheck, MessageSquare, Plus, Trash2, Volume2 } from 'lucide-react';
import type { AlertRule, SportCategory, TriggeredAlert } from '../types';

interface AlertsPanelProps {
  rules: AlertRule[];
  alerts: TriggeredAlert[];
  soundEnabled: boolean;
  browserNotifPermission: NotificationPermission | 'unsupported';
  onToggleSound: () => void;
  onRequestBrowserNotif: () => Promise<void>;
  onCreateRule: (rule: {
    name: string;
    sport: SportCategory | 'Toate';
    minProbPct: number;
    marketKeyword: string;
  }) => Promise<void>;
  onToggleRule: (id: string) => Promise<void>;
  onDeleteRule: (id: string) => Promise<void>;
  onAcknowledgeAll: () => Promise<void>;
  onClearAll: () => Promise<void>;
  onSelectAlert: (alert: TriggeredAlert) => void;
}

export function AlertsPanel({
  rules,
  alerts,
  soundEnabled,
  browserNotifPermission,
  onToggleSound,
  onRequestBrowserNotif,
  onCreateRule,
  onToggleRule,
  onDeleteRule,
  onAcknowledgeAll,
  onClearAll,
  onSelectAlert,
}: AlertsPanelProps) {
  const [name, setName] = useState('');
  const [sport, setSport] = useState<SportCategory | 'Toate'>('Toate');
  const [minProbPct, setMinProbPct] = useState('72');
  const [marketKeyword, setMarketKeyword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      await onCreateRule({
        name: name.trim(),
        sport,
        minProbPct: parseFloat(minProbPct) || 70,
        marketKeyword: marketKeyword.trim(),
      });
      setName('');
      setMarketKeyword('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 space-y-6">
        <div className="rounded-xl bg-[#131A26] border border-white/8 p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              Notificări în timp real
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Alertele se declanșează automat la sincronizarea datelor oficiale atunci când o opțiune depășește probabilitatea configurată.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onToggleSound}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                soundEnabled
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#0B0F17] border-white/10 text-slate-400'
              }`}
            >
              <Volume2 className="w-4 h-4" />
              {soundEnabled ? 'Sunet alertă activ' : 'Sunet dezactivat'}
            </button>

            {browserNotifPermission !== 'unsupported' && (
              <button
                type="button"
                onClick={() => void onRequestBrowserNotif()}
                disabled={browserNotifPermission === 'granted'}
                className={`min-h-[40px] px-3.5 py-2 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default ${
                  browserNotifPermission === 'granted'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-[#0B0F17] border-white/10 text-slate-200 hover:border-emerald-500/40'
                }`}
              >
                {browserNotifPermission === 'granted' ? (
                  <>
                    <Bell className="w-4 h-4" />
                    Notificări browser active
                  </>
                ) : (
                  <>
                    <BellOff className="w-4 h-4" />
                    Activează notificări push
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-[#131A26] border border-white/8 p-5 space-y-3.5"
        >
          <h3 className="font-display text-base font-semibold text-white">
            Creează regulă nouă de alertă
          </h3>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Nume regulă</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="ex. Fotbal Over 1.5 (>= 75%)"
              className="w-full min-h-[42px] px-3 rounded-lg bg-[#0B0F17] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Sport</label>
              <select
                value={sport}
                onChange={(e) => setSport(e.target.value as SportCategory | 'Toate')}
                className="w-full min-h-[42px] px-2.5 rounded-lg bg-[#0B0F17] border border-white/10 text-sm text-white"
              >
                <option value="Toate">Toate</option>
                <option value="Fotbal">Fotbal</option>
                <option value="Baschet">Baschet</option>
                <option value="Tenis">Tenis</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Prob. min. (%)</label>
              <input
                type="number"
                step="1"
                min="30"
                max="98"
                value={minProbPct}
                onChange={(e) => setMinProbPct(e.target.value)}
                className="w-full min-h-[42px] px-2.5 rounded-lg bg-[#0B0F17] border border-white/10 text-sm text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Filtru piață</label>
              <input
                type="text"
                value={marketKeyword}
                onChange={(e) => setMarketKeyword(e.target.value)}
                placeholder="ex. 1.5, GG"
                className="w-full min-h-[42px] px-2.5 rounded-lg bg-[#0B0F17] border border-white/10 text-sm text-white placeholder:text-slate-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            Salvează regula
          </button>
        </form>

        <div className="rounded-xl bg-[#131A26] border border-white/8 divide-y divide-white/8 overflow-hidden">
          <div className="px-5 py-3.5">
            <h3 className="text-sm font-semibold text-white">
              Reguli configurate ({rules.length})
            </h3>
          </div>
          {rules.map((rule) => (
            <div
              key={rule.id}
              className="px-5 py-3.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium text-white truncate">
                  {rule.name}
                </div>
                <div className="mt-0.5 text-xs text-slate-400 font-mono tabular-nums">
                  {rule.sport} · Probabilitate ≥ {rule.minProbPct}%
                  {rule.marketKeyword ? ` · Piață "${rule.marketKeyword}"` : ''}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void onToggleRule(rule.id)}
                  className={`min-h-[34px] px-2.5 rounded-md text-xs font-medium cursor-pointer ${
                    rule.enabled
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-white/5 text-slate-400'
                  }`}
                >
                  {rule.enabled ? 'Activă' : 'Oprită'}
                </button>
                <button
                  type="button"
                  onClick={() => void onDeleteRule(rule.id)}
                  aria-label={`Șterge regula ${rule.name}`}
                  className="min-h-[34px] min-w-[34px] rounded-md bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-7">
        <div className="rounded-xl bg-[#131A26] border border-white/8 overflow-hidden">
          <div className="px-5 py-4 border-b border-white/8 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Istoric alerte declanșate
              </h2>
              <p className="text-xs text-slate-400">
                Selecții oficiale care ating pragul de probabilitate configurat
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void onAcknowledgeAll()}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0B0F17] border border-white/10 text-xs text-slate-300 hover:text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5 text-emerald-400" />
                Marchează citite
              </button>
              <button
                type="button"
                onClick={() => void onClearAll()}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0B0F17] border border-white/10 text-xs text-slate-400 hover:text-rose-300 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Golește
              </button>
            </div>
          </div>

          {alerts.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              Nicio alertă declanșată încă.
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {alerts.map((alert) => {
                const time = new Date(alert.triggeredAt).toLocaleTimeString('ro-RO', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                });
                return (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => onSelectAlert(alert)}
                    className={`w-full text-left p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors hover:bg-white/[0.03] focus:outline-none focus-visible:bg-white/[0.05] cursor-pointer ${
                      alert.acknowledged ? 'opacity-85' : 'bg-emerald-500/[0.04]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <span className="font-mono tabular-nums">{time}</span>
                        <span aria-hidden="true">·</span>
                        <span>{alert.sport}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{alert.ruleName}</span>
                      </div>
                      <div className="mt-1 font-display text-base font-semibold text-white">
                        {alert.matchName}
                      </div>
                      <div className="mt-0.5 text-xs text-emerald-400 font-medium">
                        {alert.outcomeLabel} — {alert.reason}
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                      <div className="font-mono text-lg font-semibold text-emerald-400 tabular-nums">
                        {alert.probabilityPct.toFixed(0)}%
                      </div>
                      <span className="text-[11px] font-medium text-slate-400 inline-flex items-center gap-1">
                        <MessageSquare className="w-3 h-3 text-emerald-400" />
                        Explică în chat
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
