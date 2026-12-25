import JSZip from 'jszip';

export type WinArchOption = 'universal' | 'x64' | 'ia32';
export type WinFormatOption = 'both' | 'nsis' | 'portable';

export interface WindowsBuildOptions {
  appName: string;
  version: string;
  publisher: string;
  arch: WinArchOption;
  format: WinFormatOption;
  legacyGpuSafeMode: boolean;
  autoCrashReboot: boolean;
  createDesktopShortcut: boolean;
  createStartMenuShortcut: boolean;
  registerFileAssociations: boolean;
}

export function generateInstallerFiles(opts: WindowsBuildOptions): Record<string, string> {
  const archFlags =
    opts.arch === 'universal' ? '--x64 --ia32' : opts.arch === 'x64' ? '--x64' : '--ia32';

  const targetsYaml =
    opts.format === 'both'
      ? `    - target: nsis
      arch: ${opts.arch === 'universal' ? '\n        - x64\n        - ia32' : `\n        - ${opts.arch}`}
    - target: portable
      arch: ${opts.arch === 'universal' ? '\n        - x64\n        - ia32' : `\n        - ${opts.arch}`}`
      : `    - target: ${opts.format}
      arch: ${opts.arch === 'universal' ? '\n        - x64\n        - ia32' : `\n        - ${opts.arch}`}`;

  const packageJson = JSON.stringify(
    {
      name: 'omniwin-11-emulator',
      productName: opts.appName,
      version: opts.version,
      description: 'Universal retro gaming emulator & multi-OS runner for Windows 7/8/8.1/10/11',
      author: opts.publisher,
      main: 'electron/main.cjs',
      scripts: {
        build: 'vite build',
        'desktop:dev': 'electron .',
        'dist:win': `npm run build && electron-builder --win ${opts.format === 'both' ? 'nsis portable' : opts.format} ${archFlags}`,
      },
      devDependencies: {
        electron: '22.3.27',
        'electron-builder': '^24.13.3',
      },
    },
    null,
    2
  );

  const electronMain = `const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('path');
const os = require('os');

// Electron 22 LTS preserves official compatibility with Windows 7 / 8 / 8.1 / 10 / 11
${opts.legacyGpuSafeMode ? `// Safe GPU fallback flags for Windows 7/8 and older integrated graphics
const winRelease = parseFloat(os.release());
if (winRelease < 10.0) {
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('disable-gpu-sandbox');
  app.commandLine.appendSwitch('ignore-gpu-blocklist');
}` : '// Standard GPU acceleration enabled'}

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 620,
    title: '${opts.appName}',
    autoHideMenuBar: true,
    backgroundColor: '#0b1220',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

  ${opts.autoCrashReboot ? `// Automated watchdog: recover & reboot renderer on unexpected crash
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('[OmniWin Watchdog] Renderer exited:', details.reason);
    if (mainWindow && !mainWindow.isDestroyed()) {
      setTimeout(() => mainWindow.reload(), 1200);
    }
  });` : '// Manual recovery mode'}
}

ipcMain.handle('omniwin:pick-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('omniwin:pick-files', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'OS Images & ROMs', extensions: ['iso', 'img', 'vhd', 'vhdx', 'gba', 'gb', 'gbc', 'nes', 'sfc', 'bin', 'cue', 'apk', 'exe'] },
      { name: 'Videos', extensions: ['mp4', 'webm', 'mkv', 'mov'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });
  return result.canceled ? [] : result.filePaths;
});

ipcMain.handle('omniwin:system-info', () => ({
  platform: process.platform,
  arch: process.arch,
  osRelease: os.release(),
  totalMemMB: Math.round(os.totalmem() / 1024 / 1024),
  publisher: '${opts.publisher}',
}));

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
`;

  const electronPreload = `const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('omniwinDesktop', {
  isDesktop: true,
  pickFolder: () => ipcRenderer.invoke('omniwin:pick-folder'),
  pickFiles: () => ipcRenderer.invoke('omniwin:pick-files'),
  getSystemInfo: () => ipcRenderer.invoke('omniwin:system-info'),
});
`;

  const associations = opts.registerFileAssociations
    ? `
fileAssociations:
  - ext: iso
    name: OmniWin OS Image
  - ext: gba
    name: GameBoy Advance ROM
  - ext: gb
    name: GameBoy ROM
  - ext: bin
    name: PlayStation Image`
    : '';

  const builderYml = `appId: com.razifapps.nasadef.omniwin11
productName: "${opts.appName}"
copyright: "Copyright © ${new Date().getFullYear()} ${opts.publisher}"
directories:
  output: release
files:
  - dist/**/*
  - dist/assets/aistudio/**/*
  - dist/v86/**/*
  - electron/**/*
  - package.json
win:
  publisherName: "${opts.publisher}"
  verifyUpdateCodeSignature: false
  target:
${targetsYaml}
nsis:
  oneClick: false
  allowToChangeInstallationDirectory: true
  perMachine: false
  createDesktopShortcut: ${opts.createDesktopShortcut}
  createStartMenuShortcut: ${opts.createStartMenuShortcut}
  shortcutName: "${opts.appName}"
  uninstallDisplayName: "${opts.appName} (${opts.publisher})"
portable:
  artifactName: "${opts.appName.replace(/\s+/g, '-')}-Portable-${opts.version}-\${arch}.exe"${associations}
`;

  const buildBat = `@echo off
setlocal
title Build ${opts.appName} EXE (Windows 7/8/10/11)
echo ======================================================
echo   ${opts.appName} v${opts.version} - Windows Installer Builder
echo   Publisher: ${opts.publisher}
echo   Target: Windows 7 SP1 / 8 / 8.1 / 10 / 11 (${opts.arch})
echo ======================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js not found. Install Node.js 18+ LTS first.
  pause
  exit /b 1
)

echo [1/3] Installing dependencies (Electron 22 LTS for Win 7-11)...
call npm install
if errorlevel 1 goto :fail

echo [2/3] Building production web bundle...
call npm run build
if errorlevel 1 goto :fail

echo [3/3] Packaging Windows installer (.exe)...
call npx electron-builder --win ${opts.format === 'both' ? 'nsis portable' : opts.format} ${archFlags}
if errorlevel 1 goto :fail

echo.
echo [SUCCESS] Installer EXE files generated inside the "release" folder!
dir /b release\\*.exe
pause
exit /b 0

:fail
echo.
echo [FAILED] Build encountered an error. Check logs above.
pause
exit /b 1
`;

  const innoIss = `; Optional Inno Setup Script (supports Windows 7 SP1 through Windows 11)
#define MyAppName "${opts.appName}"
#define MyAppVersion "${opts.version}"
#define MyAppPublisher "${opts.publisher}"
#define MyAppExeName "${opts.appName}.exe"

[Setup]
AppId={{8F92A4C1-41B2-4F55-9C10-2E1A9450E701}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={autopf}\\{#MyAppName}
DefaultGroupName={#MyAppName}
MinVersion=6.1sp1
ArchitecturesInstallIn64BitMode=x64
OutputDir=release
OutputBaseFilename=OmniWin-11-InnoSetup-{#MyAppVersion}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "release\\win-unpacked\\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\\{#MyAppName}"; Filename: "{app}\\{#MyAppExeName}"
${opts.createDesktopShortcut ? 'Name: "{autodesktop}\\{#MyAppName}"; Filename: "{app}\\{#MyAppExeName}"' : '; Desktop shortcut disabled'}

[Run]
Filename: "{app}\\{#MyAppExeName}"; Description: "Launch {#MyAppName}"; Flags: nowait postinstall skipifsilent
`;

  const readme = `${opts.appName} v${opts.version} — Windows Installation Package (${opts.publisher})
=======================================================================

Compatibility:
- Windows 7 SP1 (x64 / x86)
- Windows 8 / Windows 8.1 (x64 / x86)
- Windows 10 (x64 / x86)
- Windows 11 (x64)

Why Electron 22.3.27?
Electron 22 LTS is the final official Electron release that maintains full
compatibility with Windows 7, Windows 8, and Windows 8.1 alongside Windows 10/11.

How to Build the .EXE Installer:
1. Extract this package into your OmniWin 11 project folder (with dist/ built or src/ ready).
2. Double-click "installer/build-windows-exe.bat" (or run "npm run dist:win").
3. Find the generated EXE files inside the "release/" directory:
   - Setup Installer (.exe) via NSIS
   - Portable Single-File (.exe)
4. Optional: Compile "installer/omniwin-setup.iss" using Inno Setup 6 for a custom wizard installer.

Auto-Loader & Sync Notes:
- Real x86 Virtual OS Emulator (v86 WebAssembly + SeaBIOS + VGABIOS) bundled in dist/v86/.
- Includes real bootable KolibriOS, Linux BusyBox ISO, FreeDOS, and Windows 1.01 images.
- Mount any custom .ISO / .IMG / .FDA / .BIN disk image directly into the VM.
- Supports local Windows paths (e.g. C:\\ROMs\\), direct image URLs, and QR code scans.
- Native desktop dialog IPC is pre-wired in electron/main.cjs & electron/preload.cjs.
- Encrypted Cloud Save Sync (PBKDF2 + AES-256-GCM KV store) works offline or via remote REST KV.
- Installation background music MP3 tracks are bundled inside dist/assets/aistudio/.
- Integrated bilingual UI: Bahasa Melayu & English.
`;

  return {
    'windows-installer-package.json': packageJson,
    'electron/main.cjs': electronMain,
    'electron/preload.cjs': electronPreload,
    'electron-builder.yml': builderYml,
    'installer/build-windows-exe.bat': buildBat,
    'installer/omniwin-setup.iss': innoIss,
    'installer/README-Windows.txt': readme,
  };
}

export async function downloadWindowsInstallerZip(opts: WindowsBuildOptions): Promise<string> {
  const zip = new JSZip();
  const files = generateInstallerFiles(opts);
  Object.entries(files).forEach(([filePath, content]) => {
    zip.file(filePath, content);
  });
  const blob = await zip.generateAsync({ type: 'blob' });
  const filename = `OmniWin11-Windows-Installer-v${opts.version}-${opts.arch}.zip`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
  return filename;
}
