const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('pet', {
  settings: () => ipcRenderer.invoke('appearance'),
  log: message => ipcRenderer.send('renderer-error', message),
  onSettings: callback => ipcRenderer.on('appearance', (_, value) => callback(value)),
  onLine: callback => ipcRenderer.on('line', (_, value) => callback(value)),
  ready: () => ipcRenderer.send('ready'),
  failed: message => ipcRenderer.send('failed', message),
  onCursor: callback => ipcRenderer.on('cursor', (_, x, y) => callback(x, y)),
  onMood: callback => ipcRenderer.on('mood', (_, state) => callback(state)),
  opaque: state => ipcRenderer.send('opaque', state),
  grab: (x, y) => ipcRenderer.send('grab', x, y),
  release: canceled => ipcRenderer.invoke('release', canceled),
  zoom: amount => ipcRenderer.send('zoom', amount)
})
