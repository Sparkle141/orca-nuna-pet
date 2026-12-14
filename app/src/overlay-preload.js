const { ipcRenderer, contextBridge } = require('electron')
contextBridge.exposeInMainWorld('overlay', {
  onSettings: callback => ipcRenderer.on('appearance', (_, settings) => callback(settings)),
  settings: value => ipcRenderer.send('appearance', value),
  onSpeech: callback => ipcRenderer.on('speech-settings', (_, settings, prompt) => callback(settings, prompt)),
  onFocusName: callback => ipcRenderer.on('focus-name', () => callback()),
  saveName: name => ipcRenderer.send('speech-settings', 'userName', name),
  language: value => ipcRenderer.send('speech-settings', 'language', value),
  revealLines: () => ipcRenderer.send('reveal-lines'),
  onNotice: callback => ipcRenderer.on('lines-notice', (_, message) => callback(message)),
  onReport: callback => ipcRenderer.on('report', (_, report) => callback(report)),
  onLine: callback => ipcRenderer.on('line', (_, text) => callback(text)),
  onAnchor: callback => ipcRenderer.on('anchor', (_, center, below) => callback(center, below)),
  close: () => ipcRenderer.send('hide-report'),
  copy: text => ipcRenderer.invoke('copy-row', text)
})
