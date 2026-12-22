import { useRef, type ReactNode } from 'react';
import { Columns2, Maximize2, Minimize2, Minus, Square, X } from 'lucide-react';
import type { WindowState } from '../types';

interface DesktopWindowProps {
  win: WindowState;
  icon: ReactNode;
  isFocused: boolean;
  onFocus: () => void;
  onClose: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onSnap: (side: 'left' | 'right' | 'none') => void;
  onMove: (x: number, y: number) => void;
  children: ReactNode;
}

export function DesktopWindow({
  win,
  icon,
  isFocused,
  onFocus,
  onClose,
  onMinimize,
  onToggleMaximize,
  onSnap,
  onMove,
  children,
}: DesktopWindowProps) {
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  if (!win.isOpen || win.isMinimized) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (win.isMaximized || win.snap !== 'none') return;
    if (window.innerWidth < 768) return;
    onFocus();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: win.x,
      origY: win.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const nextX = Math.max(-win.width + 140, Math.min(window.innerWidth - 140, dragRef.current.origX + dx));
    const nextY = Math.max(8, Math.min(window.innerHeight - 100, dragRef.current.origY + dy));
    onMove(nextX, nextY);
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;

  const positionClass = isMobile || win.isMaximized
    ? 'inset-x-0 top-0 bottom-12 rounded-none'
    : win.snap === 'left'
      ? 'left-2 top-2 bottom-14 w-[calc(50%-12px)] rounded-xl'
      : win.snap === 'right'
        ? 'right-2 top-2 bottom-14 w-[calc(50%-12px)] rounded-xl'
        : 'rounded-xl';

  const styleObj =
    isMobile || win.isMaximized || win.snap !== 'none'
      ? { zIndex: win.zIndex }
      : {
          zIndex: win.zIndex,
          left: win.x,
          top: win.y,
          width: Math.min(win.width, window.innerWidth - 24),
          height: Math.min(win.height, window.innerHeight - 76),
        };

  return (
    <section
      onMouseDown={onFocus}
      style={styleObj}
      aria-label={win.title}
      className={`fixed flex flex-col overflow-hidden mica-solid border transition-shadow animate-win-open ${positionClass} ${
        isFocused
          ? 'border-slate-300/90 dark:border-slate-600/80 shadow-[0_24px_60px_-15px_rgba(2,6,23,0.45)]'
          : 'border-slate-200/80 dark:border-slate-700/60 shadow-[0_14px_34px_-12px_rgba(2,6,23,0.28)]'
      }`}
    >
      {/* Title bar */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={() => {
          if (!isMobile) onToggleMaximize();
        }}
        className="flex items-center justify-between gap-3 h-10 px-3 border-b border-slate-200/80 dark:border-slate-800/90 select-none shrink-0 cursor-default bg-white/55 dark:bg-slate-900/55"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sky-600 dark:text-sky-400 shrink-0">{icon}</span>
          <h2 className="text-xs font-semibold tracking-wide text-slate-800 dark:text-slate-100 truncate">
            {win.title}
          </h2>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            onClick={() => onSnap(win.snap === 'left' ? 'right' : 'left')}
            title="Snap Split View"
            className="hidden md:flex h-7 w-8 items-center justify-center rounded text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <Columns2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={onMinimize}
            title="Minimize"
            className="flex h-7 w-8 items-center justify-center rounded text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={onToggleMaximize}
            title={win.isMaximized ? 'Restore' : 'Maximize'}
            className="hidden md:flex h-7 w-8 items-center justify-center rounded text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {win.isMaximized ? <Minimize2 className="h-3 w-3" /> : win.snap !== 'none' ? <Square className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
          </button>
          <button
            onClick={onClose}
            title="Close"
            className="flex h-7 w-9 items-center justify-center rounded text-slate-500 dark:text-slate-400 hover:bg-rose-600 hover:text-white transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Window body */}
      <div className="flex-1 min-h-0 overflow-hidden relative bg-slate-50/75 dark:bg-slate-950/65">
        {children}
      </div>
    </section>
  );
}
