const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('shopDesktop', {
  desktop: true,
  call: async (method, args = []) => {
    const response = await ipcRenderer.invoke('shop:call', method, args);
    if (!response || !response.ok) throw new Error(response?.error || 'Operation failed.');
    return response.data;
  },
  windowControl: (action) => ipcRenderer.invoke('window:control', action),
  onMaximized: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on('window:maximized', listener);
    return () => ipcRenderer.removeListener('window:maximized', listener);
  },
  getInfo: () => ipcRenderer.invoke('app:info'),
  openFolder: (which) => ipcRenderer.invoke('app:open-folder', which),
  backupExport: () => ipcRenderer.invoke('backup:export'),
  backupRestore: () => ipcRenderer.invoke('backup:restore'),
  saveFile: (options) => ipcRenderer.invoke('file:save', options),
  printPdf: (options) => ipcRenderer.invoke('print:pdf', options),
  printShow: (options) => ipcRenderer.invoke('print:show', options)
});
