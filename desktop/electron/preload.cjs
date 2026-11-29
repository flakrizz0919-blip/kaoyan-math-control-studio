const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('mathControlDesktop', {
  version: () => ipcRenderer.invoke('studio:version'),
  setTheme: (theme) => ipcRenderer.send('studio:theme', theme),
})
