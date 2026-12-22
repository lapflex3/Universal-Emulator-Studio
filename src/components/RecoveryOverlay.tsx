import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import type { AutoRepairSettings, DiagnosticIncident, RecoveryPlan } from '../types';
import { analyzeErrorLog, buildIncident } from '../utils/diagnostics';
import { playErrorTone, playRepairChime } from '../utils/audio';

interface RecoveryOverlayProps {
  targetName: string;
  targetType: 'os' | 'game' | 'system';
  rawLog: string;
  settings: AutoRepairSettings;
  muted?: boolean;
  onComplete: (plan: RecoveryPlan, incident: DiagnosticIncident) => void;
  onCancel?: () => void;
}

type Stage = 'detect' | 'analyze' | 'fix' | 'verify' | 'countdown' | 'done';

export function RecoveryOverlay({
  targetName,
  targetType,
  rawLog,
  settings,
  muted = false,
  onComplete,
  onCancel,
}: RecoveryOverlayProps) {
  const startTimeRef = useRef<number>(Date.now());
  const [plan] = useState<RecoveryPlan>(() => analyzeErrorLog(rawLog, targetType));
  const [stage, setStage] = useState<Stage>('detect');
  const [appliedSteps, setAppliedSteps] = useState<number>(0);
  const [countdown, setCountdown] = useState<number>(Math.max(1, settings.rebootDelaySeconds));
  const [paused, setPaused] = useState<boolean>(!settings.autoFixEnabled);
  const completedRef = useRef(false);

  const triggerFinish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    const duration = Date.now() - startTimeRef.current;
    const incident = buildIncident(targetName, targetType, rawLog, plan, duration);
    playRepairChime(muted);
    onComplete(plan, incident);
  };

  // Play error alert once on mount
  useEffect(() => {
    playErrorTone(muted);
  }, [muted]);

  // Progress through diagnosis & automated repair stages
  useEffect(() => {
    if (paused || stage === 'countdown' || stage === 'done') return;

    const timer = window.setTimeout(() => {
      if (stage === 'detect') {
        setStage('analyze');
      } else if (stage === 'analyze') {
        setStage('fix');
        setAppliedSteps(1);
      } else if (stage === 'fix') {
        if (appliedSteps < plan.fixActions.length) {
          setAppliedSteps((prev) => prev + 1);
        } else {
          setStage('verify');
        }
      } else if (stage === 'verify') {
        if (settings.autoRebootEnabled) {
          setStage('countdown');
        } else {
          setStage('done');
        }
      }
    }, stage === 'fix' ? 420 : 520);

    return () => window.clearTimeout(timer);
  }, [stage, appliedSteps, paused, plan.fixActions.length, settings.autoRebootEnabled]);

  // Auto-reboot countdown
  useEffect(() => {
    if (stage !== 'countdown' || paused) return;
    if (countdown <= 0) {
      triggerFinish();
      return;
    }
    const timer = window.setTimeout(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, countdown, paused]);

  const progressPct =
    stage === 'detect'
      ? 14
      : stage === 'analyze'
        ? 34
        : stage === 'fix'
          ? 38 + Math.round((appliedSteps / Math.max(1, plan.fixActions.length)) * 34)
          : stage === 'verify'
            ? 84
            : 100;

  return (
    <div
      role="alertdialog"
      aria-live="assertive"
      className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/92 backdrop-blur-md p-4 md:p-6 overflow-y-auto win-scroll"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-700/80 bg-slate-900/95 text-slate-100 shadow-2xl overflow-hidden">
        {/* Top strip */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              {stage === 'countdown' || stage === 'done' ? (
                <ShieldCheck className="h-5 w-5 text-emerald-400" />
              ) : (
                <AlertTriangle className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-base font-semibold text-white truncate">
                Auto-Diagnosis & Recovery
              </h3>
              <p className="text-xs text-slate-400 truncate">
                {targetName} · {plan.errorCode} · {plan.severity === 'critical' ? 'Critical Fault' : 'Warning'}
              </p>
            </div>
          </div>
          {onCancel && (
            <button
              onClick={onCancel}
              aria-label="Cancel recovery"
              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Progress bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="font-medium">
                {stage === 'detect' && 'Fault intercepted — capturing diagnostic trace...'}
                {stage === 'analyze' && 'Analyzing error logs & matching recovery rule...'}
                {stage === 'fix' && `Applying corrective fix (${appliedSteps}/${plan.fixActions.length})...`}
                {stage === 'verify' && 'Verifying safe-state boot integrity...'}
                {stage === 'countdown' && `Fix verified — auto-rebooting in ${countdown}s`}
                {stage === 'done' && 'Fix verified — ready to reboot'}
              </span>
              <span className="font-mono-tabular text-slate-400">{progressPct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full transition-all duration-300 ease-out"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: stage === 'countdown' || stage === 'done' ? '#10b981' : '#38bdf8',
                }}
              />
            </div>
          </div>

          {/* Summary & root cause */}
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5">
              <p className="text-[11px] font-medium text-slate-400 mb-1">Diagnosis</p>
              <p className="text-sm font-medium text-slate-100 leading-snug">{plan.summary}</p>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{plan.rootCause}</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5">
              <p className="text-[11px] font-medium text-slate-400 mb-1">Corrective Fix</p>
              <p className="text-sm font-medium text-emerald-300 leading-snug">{plan.fixApplied}</p>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Safe config patch ready for reboot.
              </p>
            </div>
          </div>

          {/* Step-by-step repair actions */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
              <Wrench className="h-3.5 w-3.5 text-sky-400" />
              <span>Repair Actions</span>
            </div>
            <ul className="space-y-1.5">
              {plan.fixActions.map((action, idx) => {
                const done = idx < appliedSteps || stage === 'verify' || stage === 'countdown' || stage === 'done';
                const active = stage === 'fix' && idx === appliedSteps;
                return (
                  <li key={action} className="flex items-center gap-2.5 text-xs">
                    {done ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : active ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 text-sky-400 animate-spin" />
                    ) : (
                      <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-slate-700" />
                    )}
                    <span className={done ? 'text-slate-200' : 'text-slate-400'}>{action}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Raw log trace */}
          <div className="rounded-lg border border-slate-800 bg-black/50 p-3">
            <p className="text-[11px] font-medium text-slate-500 mb-1">Captured Error Log</p>
            <pre className="font-mono-tabular text-[11px] text-rose-300/90 whitespace-pre-wrap break-words leading-relaxed max-h-24 overflow-y-auto win-scroll">
              {rawLog}
            </pre>
          </div>
        </div>

        {/* Footer controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-800 bg-slate-950/50">
          <button
            onClick={() => setPaused((p) => !p)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium text-slate-300 border border-slate-700 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {paused ? 'Resume Auto-Repair' : 'Pause'}
          </button>

          <div className="flex items-center gap-2">
            {onCancel && (
              <button
                onClick={onCancel}
                className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-400 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Dismiss
              </button>
            )}
            <button
              onClick={triggerFinish}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-md text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Apply Fix & Reboot Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
