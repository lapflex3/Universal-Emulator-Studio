import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';
import type {
  AutoRepairSettings,
  DiagnosticIncident,
  Language,
  RecoveryPlan,
} from '../types';
import { FAULT_PRESETS } from '../data/catalog';
import { analyzeErrorLog } from '../utils/diagnostics';
import { RecoveryOverlay } from './RecoveryOverlay';

interface DiagnosticsAppProps {
  incidents: DiagnosticIncident[];
  settings: AutoRepairSettings;
  language: Language;
  muted: boolean;
  onUpdateSettings: (next: AutoRepairSettings) => void;
  onIncident: (incident: DiagnosticIncident) => void;
  onClearIncidents: () => void;
}

export function DiagnosticsApp({
  incidents,
  settings,
  language,
  muted,
  onUpdateSettings,
  onIncident,
  onClearIncidents,
}: DiagnosticsAppProps) {
  const [rawInput, setRawInput] = useState(FAULT_PRESETS[0].rawLog);
  const [previewPlan, setPreviewPlan] = useState<RecoveryPlan | null>(() =>
    analyzeErrorLog(FAULT_PRESETS[0].rawLog, 'game')
  );
  const [activeFault, setActiveFault] = useState<{
    targetName: string;
    targetType: 'os' | 'game' | 'system';
    rawLog: string;
  } | null>(null);

  const handleAnalyze = () => {
    if (!rawInput.trim()) return;
    setPreviewPlan(analyzeErrorLog(rawInput, 'system'));
  };

  const handleExportLogs = () => {
    const blob = new Blob([JSON.stringify(incidents, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `omniwin_diagnostics_${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleComplete = (_plan: RecoveryPlan, incident: DiagnosticIncident) => {
    onIncident(incident);
    setActiveFault(null);
  };

  return (
    <div className="relative h-full w-full overflow-y-auto win-scroll p-6 space-y-6">
      {activeFault && (
        <RecoveryOverlay
          targetName={activeFault.targetName}
          targetType={activeFault.targetType}
          rawLog={activeFault.rawLog}
          settings={settings}
          muted={muted}
          onComplete={handleComplete}
          onCancel={() => setActiveFault(null)}
        />
      )}

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            {language === 'ms' ? 'Auto-Diagnosis, Auto-Baiki & Auto-Reboot' : 'Automated Diagnosis & Repair Center'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {language === 'ms'
              ? 'Pantau ralat boot atau runtime secara masa nyata, analisis log, baiki konfigurasi dan reboot automatik.'
              : 'Monitors boot and runtime faults, analyzes raw logs, applies safe corrective fixes, and automatically reboots.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportLogs}
            disabled={incidents.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export Log
          </button>
          <button
            onClick={onClearIncidents}
            disabled={incidents.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-rose-500/10 hover:text-rose-500 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* Policy Controls */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 px-4 py-3 text-xs">
          <span className="font-medium text-slate-800 dark:text-slate-100">Auto-Fix Engine</span>
          <input
            type="checkbox"
            checked={settings.autoFixEnabled}
            onChange={(e) => onUpdateSettings({ ...settings, autoFixEnabled: e.target.checked })}
            className="h-4 w-4 accent-sky-600"
          />
        </label>

        <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 px-4 py-3 text-xs">
          <span className="font-medium text-slate-800 dark:text-slate-100">Auto-Reboot</span>
          <input
            type="checkbox"
            checked={settings.autoRebootEnabled}
            onChange={(e) => onUpdateSettings({ ...settings, autoRebootEnabled: e.target.checked })}
            className="h-4 w-4 accent-sky-600"
          />
        </label>

        <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 px-4 py-3 text-xs">
          <span className="font-medium text-slate-800 dark:text-slate-100">Safe Mode Fallback</span>
          <input
            type="checkbox"
            checked={settings.safeModeFallback}
            onChange={(e) => onUpdateSettings({ ...settings, safeModeFallback: e.target.checked })}
            className="h-4 w-4 accent-sky-600"
          />
        </label>

        <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 px-4 py-3 text-xs">
          <span className="font-medium text-slate-800 dark:text-slate-100">Reboot Delay</span>
          <select
            value={settings.rebootDelaySeconds}
            onChange={(e) =>
              onUpdateSettings({ ...settings, rebootDelaySeconds: Number(e.target.value) })
            }
            className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-0.5 text-xs font-mono-tabular"
          >
            <option value={1}>1s</option>
            <option value={3}>3s</option>
            <option value={5}>5s</option>
          </select>
        </div>
      </div>

      {/* Live Fault Simulator & Log Analyzer */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <span>Trigger Fault Test (Instant Demo)</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Simulate any boot failure or runtime crash to watch the automated log analysis, fix execution, and reboot.
          </p>
          <div className="grid sm:grid-cols-2 gap-2">
            {FAULT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                onClick={() =>
                  setActiveFault({
                    targetName: preset.targetType === 'os' ? 'Windows 11 / OS VM' : 'Retro Game Core',
                    targetType: preset.targetType,
                    rawLog: preset.rawLog,
                  })
                }
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-left text-xs font-medium text-slate-800 dark:text-slate-100 hover:border-amber-500/70 hover:bg-amber-500/10 transition-colors"
              >
                <span className="truncate">{preset.label}</span>
                <RotateCcw className="h-3.5 w-3.5 text-amber-500 shrink-0" />
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
            <Wrench className="h-4 w-4 text-sky-500" />
            <span>Paste Raw Error Log to Diagnose</span>
          </div>
          <textarea
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            rows={4}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-950 text-rose-200 font-mono-tabular text-[11px] p-3 focus:outline-none focus:ring-2 focus:ring-sky-500/50"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleAnalyze}
              className="px-3.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Analyze Log
            </button>
            <button
              onClick={() =>
                setActiveFault({
                  targetName: 'Custom Log Target',
                  targetType: 'system',
                  rawLog: rawInput,
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-sky-600 text-white text-xs font-medium hover:bg-sky-500"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Auto-Fix & Reboot
            </button>
          </div>
          {previewPlan && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 text-xs space-y-1">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                {previewPlan.errorCode} · {previewPlan.summary}
              </p>
              <p className="text-emerald-600 dark:text-emerald-400">{previewPlan.fixApplied}</p>
            </div>
          )}
        </div>
      </div>

      {/* Recovery History Journal */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Recovery History ({incidents.length})
          </p>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
            Persisted Locally
          </span>
        </div>

        {incidents.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No crashes recorded yet. Click any Fault Test above to verify automated diagnosis, repair, and reboot.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 dark:bg-slate-900 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Time</th>
                  <th className="px-4 py-2.5 font-medium">Target</th>
                  <th className="px-4 py-2.5 font-medium">Error Code</th>
                  <th className="px-4 py-2.5 font-medium">Fix Applied</th>
                  <th className="px-4 py-2.5 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                {incidents.map((inc) => (
                  <tr key={inc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(inc.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap">
                      {inc.targetName}
                    </td>
                    <td className="px-4 py-2.5 font-mono-tabular text-amber-600 dark:text-amber-400 whitespace-nowrap">
                      {inc.errorCode}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300 max-w-sm truncate">
                      {inc.fixApplied}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Rebooted
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
