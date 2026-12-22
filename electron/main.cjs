const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('path');
const os = require('os');

// Electron 22 LTS preserves official compatibility with Windows 7 / 8 / 8.1 / 10 / 11.
const winRelease = parseFloat(os.release());
if (process.platform === 'win32' && winRelease < 10.0) {
  // Safe graphics flags for Windows 7 / 8 / 8.1 and legacy GPUs
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('disable-gpu-sandbox');
  app.commandLine.appendSwitch('ignore-gpu-blocklist');
}

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 620,
    title: 'OmniWin 11 Emulator',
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

  // Automated watchdog: recover & reboot renderer on unexpected crash
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('[OmniWin Watchdog] Renderer exited:', details.reason);
    if (mainWindow && !mainWindow.isDestroyed()) {
      setTimeout(() => mainWindow.reload(), 1200);
    }
  });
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
      {
        name: 'OS Images & ROMs',
        extensions: ['iso', 'img', 'vhd', 'vhdx', 'gba', 'gb', 'gbc', 'nes', 'sfc', 'bin', 'cue', 'apk', 'exe'],
      },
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
  publisher: 'RazifApps@Nasadef™',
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
