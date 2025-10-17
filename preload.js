const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('attention', {
  seen: () => ipcRenderer.send('attention:seen'),
  onTogglePause: (callback) => ipcRenderer.on('attention:toggle-pause', (_e, paused) => callback(paused)),
  getBrightness: () => ipcRenderer.invoke('brightness:get'),
  setBrightness: (level) => ipcRenderer.invoke('brightness:set', level),
  log: (msg, ...rest) => ipcRenderer.send('log', msg, ...rest),
  forceDim: () => ipcRenderer.send('attention:force-dim'),
})
