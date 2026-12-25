import type { DriverProbeResult } from '../types';

export function probeAllDrivers(): DriverProbeResult[] {
  const results: DriverProbeResult[] = [];

  // 0. Real x86 PC Emulator (v86 WebAssembly + SeaBIOS)
  const hasWasm = typeof WebAssembly === 'object' && typeof WebAssembly.instantiate === 'function';
  const hasV86 = typeof window !== 'undefined' && typeof (window as unknown as { V86?: unknown }).V86 === 'function';
  results.push({
    id: 'v86-x86-vm',
    name: 'Real x86 Virtual Machine (v86 WASM + SeaBIOS)',
    category: 'bios',
    status: hasWasm && hasV86 ? 'ready' : hasWasm ? 'fallback' : 'unavailable',
    detail: hasV86
      ? 'Genuine x86-to-WASM CPU ready with SeaBIOS, VGABIOS, ISO/IMG/FDA booting & snapshots.'
      : hasWasm
        ? 'WebAssembly supported · /v86/libv86.js loads on demand when booting a VM.'
        : 'WebAssembly unavailable in this browser.',
    version: 'v86-0.5',
  });

  // 1. Graphics driver (WebGL2 / Canvas2D)
  let hasWebGL2 = false;
  try {
    const c = document.createElement('canvas');
    hasWebGL2 = Boolean(c.getContext('webgl2'));
  } catch {
    hasWebGL2 = false;
  }
  results.push({
    id: 'gpu-display',
    name: hasWebGL2 ? 'GPU Renderer (WebGL2 + Canvas2D)' : 'Display Driver (Canvas2D Safe)',
    category: 'graphics',
    status: hasWebGL2 ? 'ready' : 'fallback',
    detail: hasWebGL2
      ? 'Hardware-accelerated shaders, CRT/LCD filters, and 60fps canvas loop active.'
      : 'Running in Windows 7/8 compatible software raster fallback.',
    version: hasWebGL2 ? 'GL2.0' : '2D-Safe',
  });

  // 2. Audio & BGM driver
  const hasWebAudio =
    typeof window !== 'undefined' &&
    Boolean(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);
  results.push({
    id: 'audio-bgm',
    name: 'Audio & BGM Engine (Web Audio + MP3)',
    category: 'audio',
    status: hasWebAudio ? 'ready' : 'fallback',
    detail: hasWebAudio
      ? 'Chiptune synth SFX + 2 bundled installation soundtrack MP3 tracks ready.'
      : 'HTML5 audio element active for background tracks.',
    version: 'WA-1.0',
  });

  // 3. Gamepad HID input driver
  const hasGamepadApi = typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function';
  const connectedPads = hasGamepadApi
    ? (navigator.getGamepads?.() || []).filter((p) => p && p.connected).length
    : 0;
  results.push({
    id: 'hid-gamepad',
    name: 'HID Controller Driver (XInput / DualSense)',
    category: 'input',
    status: hasGamepadApi ? 'ready' : 'fallback',
    detail: hasGamepadApi
      ? `${connectedPads} physical gamepad(s) detected · keyboard & touch pad mapped.`
      : 'Keyboard and on-screen virtual gamepad active.',
    version: 'HID-2.1',
  });

  // 4. Web Crypto AES-256-GCM KV Sync driver
  const hasCrypto = typeof window !== 'undefined' && Boolean(window.crypto?.subtle);
  results.push({
    id: 'crypto-kv',
    name: 'Encrypted Cloud KV (PBKDF2 + AES-256-GCM)',
    category: 'crypto',
    status: hasCrypto ? 'ready' : 'unavailable',
    detail: hasCrypto
      ? 'Zero-dependency Web Crypto vault encrypting save states, scores, and configs.'
      : 'Requires HTTPS or localhost secure context.',
    version: 'GCM-256',
  });

  // 5. HLE BIOS & Auto-Diagnosis Recovery engine
  results.push({
    id: 'hle-bios',
    name: 'HLE BIOS & Auto-Repair Watchdog',
    category: 'bios',
    status: 'ready',
    detail: 'Instant fault log analysis, safe-mode kernel patching, and automatic reboot.',
    version: 'HLE-4.2',
  });

  // 6. Camera / Media & QR Auto-Loader
  const hasCamera = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
  results.push({
    id: 'media-qr',
    name: 'Camera, Video & QR Auto-Loader (jsQR)',
    category: 'media',
    status: hasCamera ? 'ready' : 'fallback',
    detail: hasCamera
      ? 'Live webcam capture, MP4/YouTube playback, and live QR payload detection.'
      : 'File upload, URL stream, and QR image decoding active.',
    version: 'QR-1.4',
  });

  // 7. Electron 22 Windows Desktop Bridge
  const hasElectron =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { omniwinDesktop?: { isDesktop?: boolean } }).omniwinDesktop?.isDesktop);
  results.push({
    id: 'electron-ipc',
    name: 'Windows 7/8/10/11 Desktop Bridge (Electron 22)',
    category: 'desktop',
    status: hasElectron ? 'ready' : 'fallback',
    detail: hasElectron
      ? 'Native folder/file IPC dialogs and crash watchdog connected.'
      : 'Web mode active · installer pack & scripts ready under Build EXE.',
    version: 'EL-22.3',
  });

  // 8. Bilingual Language & Font Pack
  results.push({
    id: 'lang-pack',
    name: 'Language Pack (Bahasa Melayu & English)',
    category: 'language',
    status: 'ready',
    detail: 'Runtime bilingual switching with Outfit, Plus Jakarta Sans, and JetBrains Mono.',
    version: 'MS/EN',
  });

  return results;
}
