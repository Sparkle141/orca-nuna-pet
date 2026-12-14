require('../../src/startup')
const { app, BrowserWindow } = require('electron')
app.dock.hide()
app.setActivationPolicy('prohibited')

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } })
  await win.loadURL('about:blank')
  // Leave Electron's native signal handlers intact, just like the desktop app.
  console.log('ready', process.pid, win.webContents.getOSProcessId())
  if (process.argv.includes('--test-exit')) app.exit(17)
})
