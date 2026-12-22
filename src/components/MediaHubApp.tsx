import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Film,
  FlipHorizontal,
  Globe,
  Play,
  StopCircle,
  Upload,
} from 'lucide-react';
import type { Language, MediaItem } from '../types';
import { SAMPLE_VIDEO_SOURCES } from '../data/catalog';

interface MediaHubAppProps {
  language: Language;
  playlist: MediaItem[];
  onAddMedia: (item: MediaItem) => void;
}

type MediaTab = 'camera' | 'online' | 'local';
type CamFilter = 'none' | 'grayscale(1)' | 'sepia(0.6)' | 'contrast(1.25) saturate(1.2)';

function extractYouTubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtu.be')) {
      return parsed.pathname.slice(1) || null;
    }
    if (parsed.hostname.includes('youtube.com')) {
      if (parsed.pathname.includes('/embed/')) {
        return parsed.pathname.split('/embed/')[1]?.split('/')[0] || null;
      }
      return parsed.searchParams.get('v');
    }
    return null;
  } catch {
    return null;
  }
}

export function MediaHubApp({ language, playlist, onAddMedia }: MediaHubAppProps) {
  const [tab, setTab] = useState<MediaTab>('camera');
  const [camActive, setCamActive] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [mirrored, setMirrored] = useState(true);
  const [camFilter, setCamFilter] = useState<CamFilter>('none');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [onlineUrlInput, setOnlineUrlInput] = useState('');
  const [activeMedia, setActiveMedia] = useState<MediaItem | null>(
    playlist[0] || {
      id: SAMPLE_VIDEO_SOURCES[0].id,
      name: SAMPLE_VIDEO_SOURCES[0].name,
      url: SAMPLE_VIDEO_SOURCES[0].url,
      type: 'online',
      addedAt: new Date().toISOString(),
    }
  );
  const [playbackRate, setPlaybackRate] = useState(1);
  const playerRef = useRef<HTMLVideoElement | null>(null);
  const localFileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCamActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  useEffect(() => {
    if (tab !== 'camera') stopCamera();
  }, [tab]);

  useEffect(() => {
    if (playerRef.current) {
      playerRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, activeMedia]);

  const startCamera = async () => {
    setCamError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
      streamRef.current = stream;
      setCamActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      setCamError(
        language === 'ms'
          ? 'Akses kamera ditolak atau tiada kamera dikesan pada peranti ini.'
          : 'Camera permission denied or no camera device detected.'
      );
    }
  };

  const captureSnapshot = () => {
    const v = videoRef.current;
    if (!v || !camActive) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth || 1280;
    c.height = v.videoHeight || 720;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    if (mirrored) {
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.filter = camFilter;
    ctx.drawImage(v, 0, 0, c.width, c.height);
    const link = document.createElement('a');
    link.download = `omniwin_camera_${Date.now()}.png`;
    link.href = c.toDataURL('image/png');
    link.click();
  };

  const handleLoadOnlineVideo = (urlRaw?: string) => {
    const url = (urlRaw ?? onlineUrlInput).trim();
    if (!url) return;
    const ytId = extractYouTubeId(url);
    const item: MediaItem = {
      id: `online_${Date.now()}`,
      name: ytId ? `YouTube (${ytId})` : url.split('/').pop()?.split('?')[0] || 'Online Stream',
      url: ytId ? `https://www.youtube.com/embed/${ytId}` : url,
      type: ytId ? 'youtube' : 'online',
      addedAt: new Date().toISOString(),
    };
    onAddMedia(item);
    setActiveMedia(item);
    setOnlineUrlInput('');
  };

  const handleLocalFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added: MediaItem[] = Array.from(files).map((file) => ({
      id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: file.name,
      url: URL.createObjectURL(file),
      type: 'local',
      addedAt: new Date().toISOString(),
    }));
    added.forEach(onAddMedia);
    setActiveMedia(added[0]);
  };

  return (
    <div className="h-full w-full flex flex-col overflow-hidden">
      {/* Top segmented switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50 shrink-0">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
          {[
            { id: 'camera' as MediaTab, label: language === 'ms' ? 'Kamera Langsung' : 'Live Camera', icon: Camera },
            { id: 'online' as MediaTab, label: language === 'ms' ? 'Video Online' : 'Online Video', icon: Globe },
            { id: 'local' as MediaTab, label: language === 'ms' ? 'Video Tempatan' : 'Local Videos', icon: Film },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto win-scroll p-5 space-y-5">
        {tab === 'camera' && (
          <div className="max-w-4xl mx-auto space-y-4">
            <div className="relative aspect-video rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                style={{
                  transform: mirrored ? 'scaleX(-1)' : 'none',
                  filter: camFilter,
                }}
                className={`h-full w-full object-cover ${camActive ? 'block' : 'hidden'}`}
              />
              {!camActive && (
                <div className="text-center px-6 space-y-2">
                  <Camera className="h-10 w-10 text-slate-600 mx-auto" />
                  <p className="text-sm text-slate-300">
                    {camError || 'Press Start Camera to preview live video input'}
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {!camActive ? (
                  <button
                    onClick={startCamera}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-500"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Start Camera
                  </button>
                ) : (
                  <button
                    onClick={stopCamera}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-500"
                  >
                    <StopCircle className="h-3.5 w-3.5" />
                    Stop Camera
                  </button>
                )}

                <button
                  onClick={captureSnapshot}
                  disabled={!camActive}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Snapshot PNG
                </button>

                <button
                  onClick={() => setMirrored((m) => !m)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <FlipHorizontal className="h-3.5 w-3.5" />
                  Mirror
                </button>
              </div>

              <select
                value={camFilter}
                onChange={(e) => setCamFilter(e.target.value as CamFilter)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="none">Normal Color</option>
                <option value="grayscale(1)">Monochrome</option>
                <option value="sepia(0.6)">Warm Vintage</option>
                <option value="contrast(1.25) saturate(1.2)">Vivid Boost</option>
              </select>
            </div>
          </div>
        )}

        {(tab === 'online' || tab === 'local') && (
          <div className="max-w-4xl mx-auto space-y-4">
            {tab === 'online' ? (
              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={onlineUrlInput}
                    onChange={(e) => setOnlineUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleLoadOnlineVideo();
                    }}
                    placeholder="Paste YouTube or direct .mp4 / .webm video URL..."
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <button
                    onClick={() => handleLoadOnlineVideo()}
                    disabled={!onlineUrlInput.trim()}
                    className="px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-500 disabled:opacity-40 whitespace-nowrap"
                  >
                    Play Video
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {SAMPLE_VIDEO_SOURCES.map((sample) => (
                    <button
                      key={sample.id}
                      onClick={() => handleLoadOnlineVideo(sample.url)}
                      className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 hover:border-sky-500 transition-colors"
                    >
                      {sample.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Load local video files (.mp4, .webm, .mov, .mkv) straight into the player.
                </p>
                <input
                  ref={localFileInputRef}
                  type="file"
                  accept="video/*"
                  multiple
                  className="hidden"
                  onChange={(e) => handleLocalFiles(e.target.files)}
                />
                <button
                  onClick={() => localFileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-500"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Open Local Videos
                </button>
              </div>
            )}

            {/* Video Player */}
            <div className="aspect-video rounded-xl overflow-hidden bg-black border border-slate-800">
              {activeMedia?.type === 'youtube' ? (
                <iframe
                  title={activeMedia.name}
                  src={activeMedia.url}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              ) : activeMedia?.url ? (
                <video
                  ref={playerRef}
                  key={activeMedia.url}
                  src={activeMedia.url}
                  controls
                  playsInline
                  className="w-full h-full object-contain bg-black"
                />
              ) : (
                <div className="h-full w-full flex items-center justify-center text-xs text-slate-400">
                  Select a video to begin playback
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-medium text-slate-800 dark:text-slate-100 truncate">
                {activeMedia?.name || 'No media selected'}
              </span>
              {activeMedia?.type !== 'youtube' && (
                <select
                  aria-label="Playback Speed"
                  value={playbackRate}
                  onChange={(e) => setPlaybackRate(Number(e.target.value))}
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200"
                >
                  <option value={0.5}>0.5x</option>
                  <option value={1}>1x Normal</option>
                  <option value={1.5}>1.5x</option>
                  <option value={2}>2x</option>
                </select>
              )}
            </div>

            {playlist.length > 0 && (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                {playlist.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setActiveMedia(item)}
                    className={`w-full flex items-center justify-between px-4 py-2 text-left text-xs transition-colors ${
                      activeMedia?.id === item.id
                        ? 'bg-sky-600/10 text-sky-600 dark:text-sky-400 font-medium'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="truncate">{item.name}</span>
                    <span className="text-[11px] text-slate-400 uppercase shrink-0">{item.type}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
