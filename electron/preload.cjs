const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('rasaOpsDesktop', {
  getUpdateSettings: () => ipcRenderer.invoke('rasaops-updates:get-settings'),
  saveUpdateSource: (source) => ipcRenderer.invoke('rasaops-updates:save-source', source),
  checkForUpdates: () => ipcRenderer.invoke('rasaops-updates:check'),
  downloadUpdate: () => ipcRenderer.invoke('rasaops-updates:download'),
  installUpdate: () => ipcRenderer.invoke('rasaops-updates:install'),
  pullSourceUpdate: () => ipcRenderer.invoke('rasaops-updates:pull-source'),
  onUpdateStatus: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on('rasaops-updates:status', listener);
    return () => ipcRenderer.removeListener('rasaops-updates:status', listener);
  },
});
