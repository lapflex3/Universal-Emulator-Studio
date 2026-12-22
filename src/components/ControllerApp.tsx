import { useEffect, useState } from 'react';
import { Download, Gamepad2, RotateCcw, Vibrate } from 'lucide-react';
import type {
  ControlAction,
  ControllerConfig,
  ControllerPreset,
  Language,
} from '../types';
import { DEFAULT_CONTROLLER_CONFIG, formatKeyLabel } from '../data/catalog';

interface ControllerAppProps {
  config: ControllerConfig;
  language: Language;
  onChange: (next: ControllerConfig) => void;
  onGamepadCountChange: (count: number) => void;
}

const ACTION_LIST: Array<{ id: ControlAction; label: string }> = [
  { id: 'up', label: 'D-Pad Up' },
  { id: 'down', label: 'D-Pad Down' },
  { id: 'left', label: 'D-Pad Left' },
  { id: 'right', label: 'D-Pad Right' },
  { id: 'a', label: 'A / Cross (✕)' },
  { id: 'b', label: 'B / Circle (○)' },
  { id: 'x', label: 'X / Square (□)' },
  { id: 'y', label: 'Y / Triangle (△)' },
  { id: 'l1', label: 'L1 / LB' },
  { id: 'r1', label: 'R1 / RB' },
  { id: 'start', label: 'Start / Options' },
  { id: 'select', label: 'Select / Share' },
];

export function ControllerApp({
  config,
  language,
  onChange,
  onGamepadCountChange,
}: ControllerAppProps) {
  const [listeningAction, setListeningAction] = useState<ControlAction | null>(null);
  const [pads, setPads] = useState<Array<{ id: string; buttons: number; axes: number[] }>>([]);

  // Poll physical Web Gamepad API
  useEffect(() => {
    const id = window.setInterval(() => {
      const connected = Array.from(navigator.getGamepads?.() || []).filter(
        (p): p is Gamepad => Boolean(p && p.connected)
      );
      setPads(
        connected.map((p) => ({
          id: p.id,
          buttons: p.buttons.filter((b) => b.pressed).length,
          axes: p.axes.slice(0, 2).map((n) => Number(n.toFixed(2))),
        }))
      );
      onGamepadCountChange(connected.length);
    }, 180);
    return () => window.clearInterval(id);
  }, [onGamepadCountChange]);

  // Listen for next key press when remapping
  useEffect(() => {
    if (!listeningAction) return;
    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      onChange({
        ...config,
        bindings: {
          ...config.bindings,
          [listeningAction]: e.code,
        },
      });
      setListeningAction(null);
    };
    window.addEventListener('keydown', handleKey, { once: true });
    return () => window.removeEventListener('keydown', handleKey);
  }, [listeningAction, config, onChange]);

  const testRumble = () => {
    const gp = Array.from(navigator.getGamepads?.() || []).find((p) => p && p.connected);
    const actuator = (gp as unknown as { vibrationActuator?: { playEffect: (type: string, opts: object) => Promise<void> } })?.vibrationActuator;
    if (actuator?.playEffect) {
      void actuator.playEffect('dual-rumble', {
        duration: 240,
        strongMagnitude: 0.6,
        weakMagnitude: 0.3,
      });
    }
  };

  const exportProfile = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `omniwin_controller_${config.preset}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full w-full overflow-y-auto win-scroll p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            {language === 'ms' ? 'Sokongan Controller Tersuai' : 'Customizable Controller Manager'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {language === 'ms'
              ? 'Sokong gamepad fizikal (USB/Bluetooth), papan kekunci, dan butang skrin sentuh.'
              : 'Configure USB/Bluetooth gamepads, custom keyboard bindings, and on-screen touch layouts.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={exportProfile}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
          <button
            onClick={() => onChange(DEFAULT_CONTROLLER_CONFIG)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Connected Physical Gamepads */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gamepad2 className="h-4 w-4 text-sky-500" />
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Physical Gamepads ({pads.length})
            </span>
          </div>
          <button
            onClick={testRumble}
            disabled={pads.length === 0}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Vibrate className="h-3.5 w-3.5" />
            Test Rumble
          </button>
        </div>

        {pads.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No USB or Bluetooth gamepad detected yet. Press any button on a connected controller to wake it up.
          </p>
        ) : (
          <div className="space-y-2">
            {pads.map((p, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between text-xs font-mono-tabular py-1.5 border-t border-slate-200/70 dark:border-slate-800"
              >
                <span className="truncate text-slate-800 dark:text-slate-100">{p.id}</span>
                <span className="text-slate-500 dark:text-slate-400 shrink-0">
                  Axes [{p.axes[0] ?? 0}, {p.axes[1] ?? 0}] · Active {p.buttons}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Layout Preset & Virtual Pad Controls */}
      <div className="grid md:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-4 space-y-4">
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Controller Layout Preset
          </p>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'dualsense', label: 'PS DualSense' },
                { id: 'gameboy', label: 'GameBoy Classic' },
                { id: 'xbox', label: 'Xbox / Win11' },
                { id: 'arcade', label: 'Touch Arcade' },
              ] as Array<{ id: ControllerPreset; label: string }>
            ).map((preset) => (
              <button
                key={preset.id}
                onClick={() => onChange({ ...config, preset: preset.id })}
                className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                  config.preset === preset.id
                    ? 'bg-sky-600 text-white border-sky-500'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-200 pt-2 border-t border-slate-200/70 dark:border-slate-800">
            <span>Show Virtual On-Screen Pad</span>
            <input
              type="checkbox"
              checked={config.showVirtualPad}
              onChange={(e) => onChange({ ...config, showVirtualPad: e.target.checked })}
              className="h-4 w-4 accent-sky-600"
            />
          </label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-4 space-y-4">
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Calibration & Opacity
          </p>
          <div className="space-y-3 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-600 dark:text-slate-400">On-Screen Pad Opacity</span>
                <span className="font-mono-tabular text-slate-900 dark:text-slate-100">
                  {Math.round(config.padOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.3}
                max={1}
                step={0.05}
                value={config.padOpacity}
                onChange={(e) => onChange({ ...config, padOpacity: Number(e.target.value) })}
                className="w-full accent-sky-600"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-600 dark:text-slate-400">Analog Deadzone</span>
                <span className="font-mono-tabular text-slate-900 dark:text-slate-100">
                  {config.deadzone.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.45}
                step={0.05}
                value={config.deadzone}
                onChange={(e) => onChange({ ...config, deadzone: Number(e.target.value) })}
                className="w-full accent-sky-600"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Keyboard Remapping Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Keyboard Key Mapping
          </p>
          {listeningAction && (
            <span className="text-xs text-sky-600 dark:text-sky-400 font-medium">
              Press any key for {listeningAction.toUpperCase()}...
            </span>
          )}
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:gap-px bg-slate-200/70 dark:bg-slate-800">
          {ACTION_LIST.map((item) => {
            const isListening = listeningAction === item.id;
            return (
              <div
                key={item.id}
                className="flex items-center justify-between px-4 py-2.5 bg-white dark:bg-slate-900"
              >
                <span className="text-xs text-slate-700 dark:text-slate-300">{item.label}</span>
                <button
                  onClick={() => setListeningAction(isListening ? null : item.id)}
                  className={`px-2.5 py-1 rounded border text-[11px] font-mono-tabular font-medium transition-colors ${
                    isListening
                      ? 'bg-sky-600 text-white border-sky-500'
                      : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-sky-500'
                  }`}
                >
                  {isListening ? 'Press Key...' : formatKeyLabel(config.bindings[item.id])}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
