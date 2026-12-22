import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CloudUpload,
  FastForward,
  Gamepad2,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Save,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type {
  AspectMode,
  AutoRepairSettings,
  BuiltinEngineId,
  ControlAction,
  ControllerConfig,
  DiagnosticIncident,
  GameEntry,
  Language,
  RecoveryPlan,
  ShaderMode,
} from '../types';
import { FAULT_PRESETS, WALLPAPERS } from '../data/catalog';
import { playTone } from '../utils/audio';
import { loadJson, saveJson } from '../utils/storage';
import { RecoveryOverlay } from './RecoveryOverlay';

interface EmulatorAppProps {
  games: GameEntry[];
  activeGameId: string;
  controllerConfig: ControllerConfig;
  repairSettings: AutoRepairSettings;
  language: Language;
  muted: boolean;
  syncRevision?: number;
  cloudSyncEnabled?: boolean;
  cloudSyncBusy?: boolean;
  onSelectGame: (id: string) => void;
  onUploadRom: (file: File) => void;
  onResetController: () => void;
  onIncident: (incident: DiagnosticIncident) => void;
  onSaveMutated?: () => void;
  onCloudSyncNow?: () => void;
}

type PlatformFilter = 'all' | 'ps' | 'retro' | 'mobile' | 'pc' | 'online';

export function EmulatorApp({
  games,
  activeGameId,
  controllerConfig,
  repairSettings,
  language,
  muted,
  syncRevision = 0,
  cloudSyncEnabled = false,
  cloudSyncBusy = false,
  onSelectGame,
  onUploadRom,
  onResetController,
  onIncident,
  onSaveMutated,
  onCloudSyncNow,
}: EmulatorAppProps) {
  const activeGame = useMemo(
    () => games.find((g) => g.id === activeGameId) || games[0],
    [games, activeGameId]
  );

  const [filter, setFilter] = useState<PlatformFilter>('all');
  const [shader, setShader] = useState<ShaderMode>('none');
  const [aspect, setAspect] = useState<AspectMode>('fit');
  const [paused, setPaused] = useState(false);
  const [fastForward, setFastForward] = useState(false);
  const [showPad, setShowPad] = useState(controllerConfig.showVirtualPad);
  const [score, setScore] = useState(0);
  const [highScores, setHighScores] = useState<Record<string, number>>(() =>
    loadJson<Record<string, number>>('omniwin_highscores', {})
  );
  const [gameOver, setGameOver] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [activeFault, setActiveFault] = useState<string | null>(null);
  const [faultMenuOpen, setFaultMenuOpen] = useState(false);
  const [restartNonce, setRestartNonce] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const romInputRef = useRef<HTMLInputElement | null>(null);
  const inputRef = useRef<Record<ControlAction, boolean>>({
    up: false,
    down: false,
    left: false,
    right: false,
    a: false,
    b: false,
    x: false,
    y: false,
    l1: false,
    r1: false,
    start: false,
    select: false,
  });

  useEffect(() => {
    setShowPad(controllerConfig.showVirtualPad);
  }, [controllerConfig.showVirtualPad]);

  useEffect(() => {
    if (syncRevision > 0) {
      setHighScores(loadJson<Record<string, number>>('omniwin_highscores', {}));
    }
  }, [syncRevision]);

  const filteredGames = useMemo(() => {
    if (filter === 'all') return games;
    if (filter === 'ps') return games.filter((g) => g.platform.startsWith('ps'));
    if (filter === 'retro') return games.filter((g) => ['gb', 'gba', 'snes', 'arcade'].includes(g.platform));
    if (filter === 'mobile') return games.filter((g) => g.platform === 'android');
    if (filter === 'pc') return games.filter((g) => g.platform === 'windows');
    return games.filter((g) => g.platform === 'online');
  }, [games, filter]);

  const engineId: BuiltinEngineId = activeGame?.engine || 'shooter';

  const commitHighScore = useCallback(
    (gameId: string, newScore: number) => {
      setHighScores((prev) => {
        if (newScore <= (prev[gameId] || 0)) return prev;
        const next = { ...prev, [gameId]: newScore };
        saveJson('omniwin_highscores', next);
        onSaveMutated?.();
        return next;
      });
    },
    [onSaveMutated]
  );

  // Keyboard bindings listener
  useEffect(() => {
    const codeToAction = new Map<string, ControlAction>();
    (Object.keys(controllerConfig.bindings) as ControlAction[]).forEach((action) => {
      codeToAction.set(controllerConfig.bindings[action], action);
    });

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      const action = codeToAction.get(e.code);
      if (action) {
        inputRef.current[action] = true;
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
          e.preventDefault();
        }
      }
      if (e.code === 'Space') inputRef.current.a = true;
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const action = codeToAction.get(e.code);
      if (action) inputRef.current[action] = false;
      if (e.code === 'Space') inputRef.current.a = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [controllerConfig.bindings]);

  // Playable 60fps Retro Game Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || activeFault || activeGame.onlineUrl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 480;
    const H = 320;
    canvas.width = W;
    canvas.height = H;

    setScore(0);
    setGameOver(false);
    let currentScore = 0;
    let alive = true;
    let rafId = 0;
    let lastTime = performance.now();
    let acc = 0;

    // Poll physical Web Gamepad API each frame
    const pollGamepad = () => {
      const pads = navigator.getGamepads?.() || [];
      const pad = pads.find((p) => p && p.connected);
      if (!pad) return;
      const dz = controllerConfig.deadzone || 0.15;
      inputRef.current.left = (pad.axes[0] ?? 0) < -dz || Boolean(pad.buttons[14]?.pressed);
      inputRef.current.right = (pad.axes[0] ?? 0) > dz || Boolean(pad.buttons[15]?.pressed);
      inputRef.current.up = (pad.axes[1] ?? 0) < -dz || Boolean(pad.buttons[12]?.pressed);
      inputRef.current.down = (pad.axes[1] ?? 0) > dz || Boolean(pad.buttons[13]?.pressed);
      inputRef.current.a = Boolean(pad.buttons[0]?.pressed) || inputRef.current.a;
      inputRef.current.b = Boolean(pad.buttons[1]?.pressed) || inputRef.current.b;
    };

    const bumpScore = (pts: number) => {
      currentScore += pts;
      setScore(currentScore);
      commitHighScore(activeGame.id, currentScore);
    };

    const endRun = () => {
      if (!alive) return;
      alive = false;
      setGameOver(true);
      playTone(140, 0.25, 'sawtooth', 0.06, muted);
      commitHighScore(activeGame.id, currentScore);
    };

    // ---- ENGINE 1: GameBoy DMG Pocket Snake ----
    const gridW = 24;
    const gridH = 16;
    const cell = 20;
    let snake = [
      { x: 11, y: 8 },
      { x: 10, y: 8 },
      { x: 9, y: 8 },
    ];
    let dir = { x: 1, y: 0 };
    let nextDir = { x: 1, y: 0 };
    let food = { x: 17, y: 8 };

    // ---- ENGINE 2: PS1/Arcade Astro Blaster ----
    let shipX = W / 2;
    let shipCooldown = 0;
    let lasers: Array<{ x: number; y: number }> = [];
    let enemies: Array<{ x: number; y: number; vy: number; r: number }> = [];
    let enemySpawn = 0;
    let stars = Array.from({ length: 40 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      s: 0.6 + Math.random() * 1.4,
    }));

    // ---- ENGINE 3: SNES Brick Breaker DX ----
    let paddleX = W / 2 - 42;
    let ball = { x: W / 2, y: H - 56, vx: 3.1, vy: -3.2 };
    let bricks: Array<{ x: number; y: number; w: number; h: number; alive: boolean; color: string }> = [];
    const brickColors = ['#f59e0b', '#38bdf8', '#10b981', '#e11d48'];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 8; c++) {
        bricks.push({
          x: 24 + c * 54,
          y: 34 + r * 22,
          w: 48,
          h: 16,
          alive: true,
          color: brickColors[r % brickColors.length],
        });
      }
    }

    // ---- ENGINE 4: PS5/Android Cyber Drift ----
    let carX = W / 2;
    let roadOffset = 0;
    let obstacles: Array<{ x: number; y: number; w: number; h: number; speed: number }> = [];
    let obsTimer = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (paused || !alive) return;

      const rawDt = Math.min(50, now - lastTime);
      lastTime = now;
      const dt = fastForward ? rawDt * 1.75 : rawDt;
      pollGamepad();

      try {
        if (engineId === 'snake') {
          if (inputRef.current.up && dir.y === 0) nextDir = { x: 0, y: -1 };
          else if (inputRef.current.down && dir.y === 0) nextDir = { x: 0, y: 1 };
          else if (inputRef.current.left && dir.x === 0) nextDir = { x: -1, y: 0 };
          else if (inputRef.current.right && dir.x === 0) nextDir = { x: 1, y: 0 };

          acc += dt;
          if (acc >= 115) {
            acc = 0;
            dir = nextDir;
            const head = {
              x: (snake[0].x + dir.x + gridW) % gridW,
              y: (snake[0].y + dir.y + gridH) % gridH,
            };
            if (snake.some((s) => s.x === head.x && s.y === head.y)) {
              endRun();
              return;
            }
            snake = [head, ...snake];
            if (head.x === food.x && head.y === food.y) {
              bumpScore(10);
              playTone(620, 0.06, 'square', 0.05, muted);
              food = {
                x: Math.floor(Math.random() * gridW),
                y: Math.floor(Math.random() * gridH),
              };
            } else {
              snake.pop();
            }
          }

          // Classic 4-shade GameBoy DMG Palette
          ctx.fillStyle = '#9bbc0f';
          ctx.fillRect(0, 0, W, H);
          ctx.strokeStyle = 'rgba(15,56,15,0.12)';
          for (let x = 0; x <= W; x += cell) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, H);
            ctx.stroke();
          }
          for (let y = 0; y <= H; y += cell) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(W, y);
            ctx.stroke();
          }
          // Food
          ctx.fillStyle = '#306230';
          ctx.fillRect(food.x * cell + 3, food.y * cell + 3, cell - 6, cell - 6);
          // Snake
          snake.forEach((seg, idx) => {
            ctx.fillStyle = idx === 0 ? '#0f380f' : '#306230';
            ctx.fillRect(seg.x * cell + 1, seg.y * cell + 1, cell - 2, cell - 2);
          });
        } else if (engineId === 'shooter') {
          const speed = (dt / 16.6) * 4.5;
          if (inputRef.current.left) shipX = Math.max(20, shipX - speed);
          if (inputRef.current.right) shipX = Math.min(W - 20, shipX + speed);
          shipCooldown -= dt;
          if ((inputRef.current.a || inputRef.current.up || inputRef.current.b) && shipCooldown <= 0) {
            lasers.push({ x: shipX, y: H - 40 });
            shipCooldown = 165;
            playTone(760, 0.05, 'square', 0.035, muted);
          }

          enemySpawn -= dt;
          if (enemySpawn <= 0) {
            enemies.push({
              x: 24 + Math.random() * (W - 48),
              y: -16,
              vy: 1.4 + Math.min(2.6, currentScore / 250) + Math.random() * 0.8,
              r: 12 + Math.random() * 5,
            });
            enemySpawn = Math.max(320, 820 - currentScore * 2);
          }

          lasers = lasers.map((l) => ({ ...l, y: l.y - (dt / 16.6) * 7.5 })).filter((l) => l.y > -10);
          enemies = enemies.map((e) => ({ ...e, y: e.y + (dt / 16.6) * e.vy }));

          // Collisions
          const nextEnemies: typeof enemies = [];
          for (const en of enemies) {
            let hit = false;
            for (let i = lasers.length - 1; i >= 0; i--) {
              const l = lasers[i];
              if (Math.hypot(l.x - en.x, l.y - en.y) < en.r + 5) {
                hit = true;
                lasers.splice(i, 1);
                bumpScore(15);
                playTone(280, 0.07, 'triangle', 0.05, muted);
                break;
              }
            }
            if (!hit) {
              if (Math.hypot(shipX - en.x, H - 28 - en.y) < en.r + 12 || en.y > H + 12) {
                endRun();
                return;
              }
              nextEnemies.push(en);
            }
          }
          enemies = nextEnemies;

          ctx.fillStyle = '#070b18';
          ctx.fillRect(0, 0, W, H);
          stars.forEach((st) => {
            st.y = (st.y + st.s * (dt / 16.6)) % H;
            ctx.fillStyle = 'rgba(226,232,240,0.6)';
            ctx.fillRect(st.x, st.y, 1.5, 1.5);
          });
          // Ship
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.moveTo(shipX, H - 40);
          ctx.lineTo(shipX - 14, H - 16);
          ctx.lineTo(shipX + 14, H - 16);
          ctx.closePath();
          ctx.fill();
          // Lasers
          ctx.fillStyle = '#fde047';
          lasers.forEach((l) => ctx.fillRect(l.x - 2, l.y - 8, 4, 12));
          // Enemies
          enemies.forEach((e) => {
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fff1f2';
            ctx.fillRect(e.x - 4, e.y - 2, 3, 3);
            ctx.fillRect(e.x + 1, e.y - 2, 3, 3);
          });
        } else if (engineId === 'breakout') {
          const speed = (dt / 16.6) * 5.6;
          if (inputRef.current.left) paddleX = Math.max(8, paddleX - speed);
          if (inputRef.current.right) paddleX = Math.min(W - 92, paddleX + speed);

          ball.x += ball.vx * (dt / 16.6);
          ball.y += ball.vy * (dt / 16.6);

          if (ball.x < 8 || ball.x > W - 8) ball.vx *= -1;
          if (ball.y < 8) ball.vy *= -1;
          if (ball.y > H - 28 && ball.x >= paddleX && ball.x <= paddleX + 84 && ball.vy > 0) {
            ball.vy *= -1;
            const offset = (ball.x - (paddleX + 42)) / 42;
            ball.vx = offset * 4.5;
            playTone(520, 0.05, 'triangle', 0.04, muted);
          }
          if (ball.y > H + 10) {
            endRun();
            return;
          }

          let remaining = 0;
          bricks.forEach((b) => {
            if (!b.alive) return;
            remaining++;
            if (ball.x > b.x && ball.x < b.x + b.w && ball.y > b.y && ball.y < b.y + b.h) {
              b.alive = false;
              ball.vy *= -1;
              bumpScore(20);
              playTone(680, 0.06, 'square', 0.04, muted);
            }
          });
          if (remaining === 0) {
            bricks.forEach((b) => (b.alive = true));
            ball.vx *= 1.1;
            ball.vy *= 1.1;
          }

          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, W, H);
          bricks.forEach((b) => {
            if (!b.alive) return;
            ctx.fillStyle = b.color;
            ctx.fillRect(b.x, b.y, b.w, b.h);
          });
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(paddleX, H - 24, 84, 10);
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, 7, 0, Math.PI * 2);
          ctx.fillStyle = '#fde047';
          ctx.fill();
        } else {
          // Cyber Drift Racer
          const step = dt / 16.6;
          if (inputRef.current.left) carX = Math.max(106, carX - 5.2 * step);
          if (inputRef.current.right) carX = Math.min(W - 106, carX + 5.2 * step);
          roadOffset = (roadOffset + 6.2 * step) % 40;
          obsTimer -= dt;
          if (obsTimer <= 0) {
            const lane = Math.floor(Math.random() * 3);
            obstacles.push({
              x: 132 + lane * 108,
              y: -48,
              w: 36,
              h: 52,
              speed: 3.9 + Math.min(3.5, currentScore / 180),
            });
            obsTimer = Math.max(460, 1050 - currentScore * 2.5);
          }

          const nextObs: typeof obstacles = [];
          for (const ob of obstacles) {
            ob.y += ob.speed * step;
            if (Math.abs(ob.x - carX) < 30 && Math.abs(ob.y - (H - 52)) < 42) {
              endRun();
              return;
            }
            if (ob.y > H + 40) {
              bumpScore(10);
            } else {
              nextObs.push(ob);
            }
          }
          obstacles = nextObs;

          ctx.fillStyle = '#064e3b';
          ctx.fillRect(0, 0, W, H);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(80, 0, W - 160, H);
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(80, 0, 5, H);
          ctx.fillRect(W - 85, 0, 5, H);
          ctx.fillStyle = 'rgba(248,250,252,0.55)';
          for (let y = -40 + roadOffset; y < H; y += 40) {
            ctx.fillRect(186, y, 4, 20);
            ctx.fillRect(290, y, 4, 20);
          }
          // Traffic obstacles
          obstacles.forEach((ob) => {
            ctx.fillStyle = '#f97316';
            ctx.fillRect(ob.x - ob.w / 2, ob.y - ob.h / 2, ob.w, ob.h);
            ctx.fillStyle = '#fef3c7';
            ctx.fillRect(ob.x - 10, ob.y + ob.h / 2 - 8, 20, 4);
          });
          // Player car
          ctx.fillStyle = '#0ea5e9';
          ctx.fillRect(carX - 18, H - 76, 36, 54);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(carX - 12, H - 64, 24, 16);
        }
      } catch (err) {
        alive = false;
        setActiveFault(
          `[EMULATOR] ERR_RUNTIME_EXCEPTION: ${(err as Error)?.message || 'Canvas render fault'}`
        );
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [engineId, activeGame.id, activeGame.onlineUrl, paused, fastForward, activeFault, restartNonce, muted, controllerConfig.deadzone, commitHighScore]);

  const handleSaveState = () => {
    saveJson(`omniwin_savestate_${activeGame.id}`, {
      score,
      savedAt: new Date().toISOString(),
    });
    onSaveMutated?.();
    setStatusNote(
      language === 'ms'
        ? `State disimpan untuk ${activeGame.title} (Skor ${score}).`
        : `State saved for ${activeGame.title} (Score ${score}).`
    );
    window.setTimeout(() => setStatusNote(null), 2600);
  };

  const handleLoadState = () => {
    const saved = loadJson<{ score: number; savedAt: string } | null>(
      `omniwin_savestate_${activeGame.id}`,
      null
    );
    if (!saved) {
      setStatusNote('No saved state found for this game yet.');
    } else {
      setScore(saved.score);
      setStatusNote(`Loaded state from ${new Date(saved.savedAt).toLocaleTimeString()}.`);
    }
    window.setTimeout(() => setStatusNote(null), 2600);
  };

  const handleScreenshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `${activeGame.id}_${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleRecoveryComplete = (plan: RecoveryPlan, incident: DiagnosticIncident) => {
    onIncident(incident);
    setActiveFault(null);
    if (plan.safeConfigPatch.shader) {
      setShader(plan.safeConfigPatch.shader);
    }
    if (plan.safeConfigPatch.resetController) {
      onResetController();
    }
    setPaused(false);
    setRestartNonce((n) => n + 1);
    setStatusNote(`${plan.errorCode} repaired · rebooted in Safe Mode.`);
    window.setTimeout(() => setStatusNote(null), 3500);
  };

  const setVirtual = (action: ControlAction, active: boolean) => {
    inputRef.current[action] = active;
  };

  const toggleFullscreen = () => {
    if (!stageRef.current) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stageRef.current.requestFullscreen?.();
  };

  return (
    <div className="h-full w-full flex flex-col lg:flex-row overflow-hidden">
      {/* Left Library */}
      <aside className="w-full lg:w-72 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50 flex flex-col max-h-48 lg:max-h-none">
        <div className="p-3 border-b border-slate-200/70 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {language === 'ms' ? 'Pustaka Game' : 'Game Library'}
            </p>
            <input
              ref={romInputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadRom(file);
              }}
            />
            <button
              onClick={() => romInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-600 text-white text-[11px] font-medium hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="h-3 w-3" />
              Load ROM
            </button>
          </div>

          <div className="flex flex-wrap gap-1">
            {[
              { id: 'all' as PlatformFilter, label: 'All' },
              { id: 'ps' as PlatformFilter, label: 'PS1–5' },
              { id: 'retro' as PlatformFilter, label: 'GB/SNES' },
              { id: 'mobile' as PlatformFilter, label: 'Android' },
              { id: 'pc' as PlatformFilter, label: 'Win' },
              { id: 'online' as PlatformFilter, label: 'Online' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setFilter(item.id)}
                className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filter === item.id
                    ? 'bg-slate-900 text-white dark:bg-sky-600'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto win-scroll p-2 flex lg:block gap-1.5 overflow-x-auto">
          {filteredGames.map((game) => {
            const selected = game.id === activeGame.id;
            return (
              <button
                key={game.id}
                onClick={() => onSelectGame(game.id)}
                className={`shrink-0 lg:w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
                  selected
                    ? 'bg-sky-600 text-white'
                    : 'hover:bg-slate-200/60 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-100'
                }`}
              >
                <span
                  className="h-7 w-7 rounded-md shrink-0 flex items-center justify-center text-[10px] font-bold text-white"
                  style={{ backgroundColor: game.coverTone }}
                >
                  {game.platform.toUpperCase().slice(0, 3)}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate">{game.title}</p>
                  <p
                    className={`text-[11px] truncate ${
                      selected ? 'text-sky-100' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {game.platformLabel}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Emulator Viewport */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white/55 dark:bg-slate-900/50 shrink-0">
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {activeGame.title}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
              {activeGame.platformLabel} · Score {score} · Best {highScores[activeGame.id] || 0}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setPaused((p) => !p)}
              title={paused ? 'Resume' : 'Pause'}
              className="flex h-7 w-7 items-center justify-center rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
            <button
              onClick={() => setFastForward((f) => !f)}
              title="Fast Forward"
              className={`flex h-7 w-7 items-center justify-center rounded border transition-colors ${
                fastForward
                  ? 'border-sky-500 bg-sky-600 text-white'
                  : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <FastForward className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setRestartNonce((n) => n + 1)}
              title="Restart Game"
              className="flex h-7 w-7 items-center justify-center rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={handleSaveState}
              title="Save State"
              className="flex h-7 w-7 items-center justify-center rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Save className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={handleLoadState}
              className="px-2 h-7 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Load
            </button>
            {onCloudSyncNow && (
              <button
                onClick={onCloudSyncNow}
                disabled={cloudSyncBusy || !cloudSyncEnabled}
                title={language === 'ms' ? 'Sync Cloud Terenkripsi' : 'Encrypted Cloud Sync'}
                className="flex h-7 w-7 items-center justify-center rounded border border-slate-300 dark:border-slate-700 text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 disabled:opacity-40"
              >
                <CloudUpload className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              onClick={handleScreenshot}
              title="Screenshot"
              className="flex h-7 w-7 items-center justify-center rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>

            <select
              aria-label="Shader Filter"
              value={shader}
              onChange={(e) => setShader(e.target.value as ShaderMode)}
              className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-700 dark:text-slate-200"
            >
              <option value="none">No Shader</option>
              <option value="crt">CRT Scanlines</option>
              <option value="lcd">LCD Grid</option>
              <option value="smooth">Smooth</option>
            </select>

            <select
              aria-label="Aspect Ratio"
              value={aspect}
              onChange={(e) => setAspect(e.target.value as AspectMode)}
              className="hidden sm:block h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-700 dark:text-slate-200"
            >
              <option value="fit">Fit</option>
              <option value="4:3">4:3</option>
              <option value="16:9">16:9</option>
            </select>

            <button
              onClick={() => setShowPad((p) => !p)}
              title="Toggle Virtual Controller"
              className={`flex h-7 w-7 items-center justify-center rounded border transition-colors ${
                showPad
                  ? 'border-sky-500 bg-sky-600 text-white'
                  : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
            </button>

            <div className="relative">
              <button
                onClick={() => setFaultMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1 h-7 px-2 rounded border border-amber-500/50 bg-amber-500/10 text-[11px] font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 whitespace-nowrap"
              >
                <AlertTriangle className="h-3 w-3" />
                Fault
              </button>
              {faultMenuOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setFaultMenuOpen(false)} />
                  <div className="absolute right-0 mt-1.5 w-48 z-30 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-1">
                    {FAULT_PRESETS.filter((f) => f.targetType === 'game' || f.id === 'gpu').map((f) => (
                      <button
                        key={f.id}
                        onClick={() => {
                          setFaultMenuOpen(false);
                          setActiveFault(f.rawLog);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded text-xs text-slate-700 dark:text-slate-200 hover:bg-amber-500/10 hover:text-amber-600 dark:hover:text-amber-300"
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <button
              onClick={toggleFullscreen}
              aria-label="Fullscreen"
              className="flex h-7 w-7 items-center justify-center rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {statusNote && (
          <div className="flex items-center gap-2 px-4 py-1 bg-emerald-500/10 border-b border-emerald-500/30 text-[11px] text-emerald-700 dark:text-emerald-300 shrink-0">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>{statusNote}</span>
          </div>
        )}

        {/* Canvas Stage */}
        <div
          ref={stageRef}
          className="relative flex-1 min-h-0 flex items-center justify-center bg-slate-950 p-3 overflow-hidden"
        >
          {/* Subtle backdrop atmosphere */}
          <img
            src={WALLPAPERS.retro}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-[0.12] pointer-events-none"
          />

          {activeFault && (
            <RecoveryOverlay
              targetName={activeGame.title}
              targetType="game"
              rawLog={activeFault}
              settings={repairSettings}
              muted={muted}
              onComplete={handleRecoveryComplete}
              onCancel={() => setActiveFault(null)}
            />
          )}

          {activeGame.onlineUrl ? (
            <div className="relative z-10 w-full h-full max-w-4xl rounded-lg overflow-hidden border border-slate-700 bg-white">
              <iframe
                title={activeGame.title}
                src={activeGame.onlineUrl}
                sandbox="allow-scripts allow-same-origin"
                className="w-full h-full border-0"
              />
            </div>
          ) : (
            <div
              className={`relative z-10 overflow-hidden rounded-lg border border-slate-700/80 shadow-2xl bg-black ${
                aspect === '4:3'
                  ? 'aspect-[4/3] h-full max-h-full max-w-full'
                  : aspect === '16:9'
                    ? 'aspect-[16/9] w-full max-w-3xl max-h-full'
                    : 'w-full max-w-2xl aspect-[3/2] max-h-full'
              }`}
            >
              <canvas
                ref={canvasRef}
                className={`h-full w-full block ${shader === 'smooth' ? 'blur-[0.4px]' : '[image-rendering:pixelated]'}`}
              />
              {shader === 'crt' && <div className="absolute inset-0 shader-crt pointer-events-none" />}
              {shader === 'lcd' && <div className="absolute inset-0 shader-lcd pointer-events-none" />}

              {gameOver && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 text-white gap-3 p-4">
                  <p className="font-display text-xl font-semibold">Game Over</p>
                  <p className="text-xs font-mono-tabular text-slate-300">
                    Score {score} · Best {highScores[activeGame.id] || score}
                  </p>
                  <button
                    onClick={() => setRestartNonce((n) => n + 1)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-500"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Play Again
                  </button>
                </div>
              )}
            </div>
          )}

          {/* On-Screen Virtual Controller */}
          {showPad && (
            <div
              style={{ opacity: controllerConfig.padOpacity }}
              className="absolute inset-x-4 bottom-3 z-20 flex items-end justify-between pointer-events-none"
            >
              {/* D-Pad */}
              <div className="grid grid-cols-3 gap-1 pointer-events-auto">
                <div />
                <button
                  onPointerDown={() => setVirtual('up', true)}
                  onPointerUp={() => setVirtual('up', false)}
                  onPointerLeave={() => setVirtual('up', false)}
                  className="h-10 w-10 rounded-md bg-slate-800/85 border border-slate-600 text-white text-xs font-bold active:bg-sky-600"
                >
                  ▲
                </button>
                <div />
                <button
                  onPointerDown={() => setVirtual('left', true)}
                  onPointerUp={() => setVirtual('left', false)}
                  onPointerLeave={() => setVirtual('left', false)}
                  className="h-10 w-10 rounded-md bg-slate-800/85 border border-slate-600 text-white text-xs font-bold active:bg-sky-600"
                >
                  ◀
                </button>
                <button
                  onPointerDown={() => setVirtual('down', true)}
                  onPointerUp={() => setVirtual('down', false)}
                  onPointerLeave={() => setVirtual('down', false)}
                  className="h-10 w-10 rounded-md bg-slate-800/85 border border-slate-600 text-white text-xs font-bold active:bg-sky-600"
                >
                  ▼
                </button>
                <button
                  onPointerDown={() => setVirtual('right', true)}
                  onPointerUp={() => setVirtual('right', false)}
                  onPointerLeave={() => setVirtual('right', false)}
                  className="h-10 w-10 rounded-md bg-slate-800/85 border border-slate-600 text-white text-xs font-bold active:bg-sky-600"
                >
                  ▶
                </button>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 pointer-events-auto">
                <button
                  onPointerDown={() => setVirtual('b', true)}
                  onPointerUp={() => setVirtual('b', false)}
                  onPointerLeave={() => setVirtual('b', false)}
                  className="h-11 w-11 rounded-full bg-rose-600/85 border border-rose-400/60 text-white text-xs font-bold active:scale-95"
                >
                  {controllerConfig.preset === 'dualsense' ? '○' : 'B'}
                </button>
                <button
                  onPointerDown={() => setVirtual('a', true)}
                  onPointerUp={() => setVirtual('a', false)}
                  onPointerLeave={() => setVirtual('a', false)}
                  className="h-11 w-11 rounded-full bg-sky-600/85 border border-sky-400/60 text-white text-xs font-bold active:scale-95"
                >
                  {controllerConfig.preset === 'dualsense' ? '✕' : 'A'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer key hint */}
        <div className="px-4 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
          <span className="truncate">
            Controls: Arrow keys move · Z / Space fire · Toggle gamepad icon for touch controls
          </span>
          <span className="font-mono-tabular shrink-0 hidden sm:inline">
            {shader.toUpperCase()} · {aspect.toUpperCase()}
          </span>
        </div>
      </div>
    </div>
  );
}
