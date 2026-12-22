const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('omniwinDesktop', {
  isDesktop: true,
  pickFolder: () => ipcRenderer.invoke('omniwin:pick-folder'),
  pickFiles: () => ipcRenderer.invoke('omniwin:pick-files'),
  getSystemInfo: () => ipcRenderer.invoke('omniwin:system-info'),
});
