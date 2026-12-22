import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Disc3,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Language } from '../types';

export interface MusicTrack {
  id: string;
  title: string;
  subtitle: string;
  url: string;
}

export const INSTALL_SOUNDTRACK: MusicTrack[] = [
  {
    id: 'lupa-diri',
    title: 'Lupa Diri',
    subtitle: 'Installation Soundtrack · Track 1',
    url: '/assets/aistudio/LUPA_DIRI_LAGU_MALAYSIA_VIRAL_TIKTOK_-_DULU_DATANG_MENUMPANG_TEDUH_KINI_MENJERIT_86c51d64.mp3',
  },
  {
    id: 'nasihat-diri',
    title: 'Nasihat Diri',
    subtitle: 'Installation Soundtrack · Track 2',
    url: '/assets/aistudio/Nasihat_Diri_677bc843.mp3',
  },
];

interface BgMusicPlayerProps {
  language: Language;
  muted: boolean;
  onToggleMute: () => void;
  open: boolean;
  onClose: () => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function BgMusicPlayer({
  language,
  muted,
  onToggleMute,
  open,
  onClose,
}: BgMusicPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const userPausedRef = useRef(false);

  const [trackIdx, setTrackIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(0.55);
  const [loopPlaylist, setLoopPlaylist] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [autoplayWaiting, setAutoplayWaiting] = useState(false);

  const track = INSTALL_SOUNDTRACK[trackIdx] || INSTALL_SOUNDTRACK[0];

  const attemptPlay = useCallback(async () => {
    const el = audioRef.current;
    if (!el) return;
    try {
      await el.play();
      setIsPlaying(true);
      setAutoplayWaiting(false);
    } catch {
      setIsPlaying(false);
      setAutoplayWaiting(true);
    }
  }, []);

  // Sync volume & global mute
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = Math.max(0, Math.min(1, volume));
    el.muted = muted;
  }, [volume, muted]);

  // Attempt background playback on mount + unlock gracefully on first gesture
  useEffect(() => {
    if (!muted && !userPausedRef.current) {
      void attemptPlay();
    }

    const unlockOnGesture = () => {
      if (userPausedRef.current || muted) return;
      const el = audioRef.current;
      if (el && el.paused) {
        void attemptPlay();
      }
    };

    window.addEventListener('pointerdown', unlockOnGesture, { once: true });
    window.addEventListener('keydown', unlockOnGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
    };
  }, [attemptPlay, muted]);

  // Switch track cleanly
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.src = track.url;
    el.load();
    setCurrentTime(0);
    setDuration(0);
    if (!userPausedRef.current && !muted) {
      void attemptPlay();
    }
  }, [track.url, attemptPlay, muted]);

  const handleTogglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      userPausedRef.current = false;
      if (muted) onToggleMute();
      void attemptPlay();
    } else {
      userPausedRef.current = true;
      el.pause();
      setIsPlaying(false);
      setAutoplayWaiting(false);
    }
  };

  const handlePrev = () => {
    userPausedRef.current = false;
    setTrackIdx((i) => (i - 1 + INSTALL_SOUNDTRACK.length) % INSTALL_SOUNDTRACK.length);
  };

  const handleNext = () => {
    userPausedRef.current = false;
    setTrackIdx((i) => (i + 1) % INSTALL_SOUNDTRACK.length);
  };

  const handleEnded = () => {
    if (loopPlaylist) {
      setTrackIdx((i) => (i + 1) % INSTALL_SOUNDTRACK.length);
    } else if (trackIdx < INSTALL_SOUNDTRACK.length - 1) {
      setTrackIdx((i) => i + 1);
    } else {
      setIsPlaying(false);
    }
  };

  const handleSeek = (val: number) => {
    const el = audioRef.current;
    if (!el || !Number.isFinite(val)) return;
    el.currentTime = val;
    setCurrentTime(val);
  };

  return (
    <>
      <audio
        ref={audioRef}
        preload="auto"
        playsInline
        onTimeUpdate={(e) => setCurrentTime((e.currentTarget as HTMLAudioElement).currentTime)}
        onLoadedMetadata={(e) => setDuration((e.currentTarget as HTMLAudioElement).duration)}
        onPlay={() => {
          setIsPlaying(true);
          setAutoplayWaiting(false);
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={handleEnded}
      />

      {open && (
        <>
          <div className="fixed inset-0 z-[900]" onClick={onClose} />
          <div
            role="dialog"
            aria-label={language === 'ms' ? 'Muzik Latar Pemasangan' : 'Background Installation Music'}
            className="fixed bottom-14 right-3 sm:right-20 z-[950] w-[calc(100vw-24px)] max-w-xs rounded-xl border border-slate-200/80 dark:border-slate-700/70 mica-surface shadow-2xl p-4 space-y-3 animate-win-open"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-sky-600 dark:text-sky-400">
                  {language === 'ms' ? 'Muzik Latar Pemasangan' : 'Installation Music'}
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {track.title}
                </p>
              </div>
              <button
                onClick={() => setLoopPlaylist((l) => !l)}
                title="Loop Playlist"
                aria-label="Loop Playlist"
                className={`flex h-7 w-7 items-center justify-center rounded-md border transition-colors shrink-0 ${
                  loopPlaylist
                    ? 'border-sky-500 bg-sky-600 text-white'
                    : 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                }`}
              >
                <Repeat className="h-3.5 w-3.5" />
              </button>
            </div>

            {autoplayWaiting && !muted && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-snug">
                {language === 'ms'
                  ? 'Tekan Play atau klik mana-mana tempat untuk mula audio latar.'
                  : 'Press Play or tap anywhere to start background audio.'}
              </p>
            )}

            {/* Seek Bar */}
            <div className="space-y-1">
              <input
                type="range"
                min={0}
                max={duration || 100}
                step={0.5}
                value={Math.min(currentTime, duration || 100)}
                onChange={(e) => handleSeek(Number(e.target.value))}
                aria-label="Playback progress"
                className="w-full h-1.5 accent-sky-600 cursor-pointer"
              />
              <div className="flex items-center justify-between text-[10px] font-mono-tabular text-slate-500 dark:text-slate-400">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            {/* Transport Controls */}
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={handlePrev}
                aria-label="Previous Track"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              >
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                onClick={handleTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-600 text-white hover:bg-sky-500 shadow-sm transition-colors"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
              </button>
              <button
                onClick={handleNext}
                aria-label="Next Track"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            </div>

            {/* Volume */}
            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="text-slate-600 dark:text-slate-300 hover:text-sky-500"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setVolume(next);
                  if (muted && next > 0) onToggleMute();
                }}
                aria-label="Background music volume"
                className="flex-1 h-1.5 accent-sky-600 cursor-pointer"
              />
              <span className="text-[10px] font-mono-tabular w-7 text-right text-slate-500 dark:text-slate-400">
                {muted ? '0%' : `${Math.round(volume * 100)}%`}
              </span>
            </div>

            {/* Track List */}
            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1">
              {INSTALL_SOUNDTRACK.map((item, idx) => {
                const active = idx === trackIdx;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      userPausedRef.current = false;
                      setTrackIdx(idx);
                      if (muted) onToggleMute();
                      if (active) void attemptPlay();
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
                      active
                        ? 'bg-sky-600 text-white'
                        : 'hover:bg-slate-200/60 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Disc3
                      className={`h-4 w-4 shrink-0 ${
                        active && isPlaying ? 'animate-spin' : ''
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{item.title}</p>
                      <p
                        className={`text-[10px] truncate ${
                          active ? 'text-sky-100' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </>
  );
}
