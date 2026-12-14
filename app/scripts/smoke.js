require('../src/startup')
const { app, BrowserWindow } = require('electron')
if (process.platform === 'darwin') {
  app.dock.hide()
  app.setActivationPolicy('prohibited')
}
const path = require('node:path')
const { appearance, windowSize } = require('../src/appearance')
const { readCycle } = require('./smoke-checks')

// No desktop bootstrap, tray, persisted preferences or external navigation.
let visible = false
app.on('browser-window-created', (_, win) => {
  for (const event of ['show', 'focus']) win.on(event, () => { visible = true })
})

async function check(name, run) {
  try {
    console.log('NUNA ' + name + ' ' + await run())
  } catch (error) {
    console.error(error)
    console.log('NUNA ' + name + ' FAIL ' + String(error.message || error).split(/\r?\n/)[0])
  }
}

async function smoke() {
  const { renderer, glasses } = appearance({})
  const size = windowSize()
  const win = new BrowserWindow({
    ...size, show: false, skipTaskbar: true, focusable: false,
    webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, backgroundThrottling: false }
  })
  const page = win.webContents
  page.setWindowOpenHandler(() => ({ action: 'deny' }))
  page.on('console-message', details => {
    if (details.level === 'error') console.error('Renderer Error:', details.message)
  })
  const js = code => page.executeJavaScript(code)
  await check('parts', async () => {
    if (renderer !== 'parts-v3' || glasses !== false) throw Error('Unexpected default backend')
    await win.loadFile(path.join(__dirname, 'smoke.html'))
    const pixels = await js('loadParts(' + JSON.stringify({ ...size, renderer }) + ')')
    return 'PASS parts-v3 layers=96 glasses=off painted=' + pixels
  })
  await check('orca', readCycle)
  await check('states', async () => {
    const states = ['idle', 'working', 'needs-you', 'waiting', 'done', 'limit', 'night']
    for (const [i, state] of states.entries()) {
      await js('frame(' + JSON.stringify(state) + ', ' + (i + 1) + ')')
    }
    await js('checkDrop()')
    return 'PASS ' + states.join(' ') + ' and 12 limit transitions'
  })
  await check('hidden', () => {
    if (visible || win.isVisible() || win.isFocused() || app.dock?.isVisible()) return 'FAIL UI became visible'
    return 'PASS offscreen, no show or focus'
  })
  win.destroy()
  app.exit(0)
}

app.whenReady().then(smoke)
