require('./startup')
const { app, BrowserWindow, Menu, Tray, nativeImage, screen, ipcMain } = require('electron')
const path = require('node:path')
const { errorLog, coordinate } = require('./native')
const logError = errorLog(app.getPath('userData'))

const { desktop } = require('./desktop')
const { windowSize } = require('./appearance')

const mac = process.platform === 'darwin'
// The pet already renders into a WebGL surface. Keep the small, mostly
// static HTML overlays off the GPU raster tile cache on macOS.
if (mac) app.commandLine.appendSwitch('disable-gpu-rasterization')
const base = windowSize()
const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
let tray, pet
let scale = 1
let clickThrough = false
let opaque = false
let ignoring = false
let grip
let lastCursor, cursorBounds

function trayIcon() {
  const pattern = [
    '  ##        ##  ',
    '  ####    ####  ',
    '  ############  ',
    ' ############## ',
    ' ############## ',
    '################',
    '####  ####  ####',
    '####  ####  ####',
    '####  ####  ####',
    '################',
    ' ######  ###### ',
    '  ############  ',
    '    ########    '
  ]
  const pixels = Buffer.alloc(16 * 16 * 4)
  pattern.forEach((row, y) => [...row].forEach((p, x) => {
    if (p === '#') pixels.writeUInt32LE(mac ? 0xff000000 : 0xffed7f99, ((y + 1) * 16 + x) * 4)
  }))
  const icon = nativeImage.createFromBitmap(pixels, { width: 16, height: 16 })
  if (mac) icon.setTemplateImage(true)
  return icon
}

function updateInput() {
  const next = clickThrough || (!grip && !opaque)
  if (ignoring !== next) {
    pet.setIgnoreMouseEvents(next)
    ignoring = next
  }
}

function resize(next) {
  if (grip) return
  const old = pet.getBounds()
  const area = screen.getDisplayMatching(old).workArea
  scale = clamp(next, 0.5, Math.min(2, area.height / base.height, area.width / base.width))
  const width = Math.round(base.width * scale)
  const height = Math.round(base.height * scale)
  // Keep the feet planted while zooming.
  pet.setBounds({
    x: clamp(old.x + Math.round((old.width - width) / 2), area.x, area.x + area.width - width),
    y: clamp(old.y + old.height - height, area.y, area.y + area.height - height),
    width, height
  })
}

function trackCursor() {
  const point = screen.getCursorScreenPoint()
  const bounds = cursorBounds ??= pet.getBounds()
  if (grip) {
    const x = coordinate(point.x - grip.x)
    const y = coordinate(point.y - grip.y)
    if (grip.moved || Math.hypot(x - bounds.x, y - bounds.y) >= 4) {
      grip.moved = true
      if (x !== bounds.x || y !== bounds.y) pet.setPosition(x, y)
    }
  }
  const x = point.x - bounds.x
  const y = point.y - bounds.y
  if (x !== lastCursor?.x || y !== lastCursor?.y || bounds.width !== lastCursor?.width) {
    lastCursor = { x, y, width: bounds.width, height: bounds.height }
    pet.webContents.send('cursor', x, y)
  }
}

async function createPet() {
  const area = screen.getPrimaryDisplay().workArea
  pet = new BrowserWindow({
    ...base, x: area.x + area.width - base.width - 24, y: area.y + area.height - base.height - 12,
    show: false, frame: false, transparent: true, hasShadow: false,
    alwaysOnTop: true, skipTaskbar: true, resizable: false, maximizable: false,
    fullscreenable: false, acceptFirstMouse: true, focusable: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true,
      contextIsolation: true, nodeIntegration: false }
  })
  // Most polls only need a new cursor position. Query native window bounds
  // again after a move or zoom, including OS-driven display changes.
  pet.on('move', () => { cursorBounds = undefined })
  pet.on('resize', () => { cursorBounds = undefined })
  pet.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  pet.webContents.on('will-navigate', event => event.preventDefault())
  updateInput()
  tray = new Tray(trayIcon())
  tray.setToolTip('오르카 누나')
  const companion = await desktop(pet, tray, logError)
  const menu = Menu.buildFromTemplate([
    ...companion.menu,
    { label: '클릭 통과', type: 'checkbox', click(item) {
      clickThrough = item.checked
      grip = undefined
      updateInput()
    } },
    { label: '크기 초기화', click: () => resize(1) },
    { type: 'separator' },
    { label: '종료', click: () => app.quit() }
  ])
  tray.setContextMenu(menu)
  companion.bind(menu)
  ipcMain.on('renderer-error', (_, error) => logError(error, 'renderer'))
  ipcMain.on('opaque', (_, state) => {
    opaque = state === true
    updateInput()
  })
  ipcMain.on('zoom', (_, amount) => {
    if (!clickThrough && Number.isFinite(amount)) resize(scale * Math.exp(clamp(amount, -0.12, 0.12)))
  })
  ipcMain.on('grab', (_, x, y) => {
    if (!ignoring && Number.isFinite(x) && Number.isFinite(y)) grip = { x, y, moved: false }
  })
  ipcMain.handle('release', (_, canceled) => {
    if (pet.isDestroyed()) return false
    let tapped
    try {
      if (grip) trackCursor()
      tapped = !canceled && grip?.moved === false
    } finally {
      grip = undefined
      updateInput()
    }
    if (tapped) companion.toggle()
    return tapped
  })
  ipcMain.once('ready', () => {
    pet.showInactive()
    companion.start()
    let timer
    function pollCursor() {
      if (pet.isVisible()) trackCursor()
      // Full-rate tracking near the silhouette and during a drag. Distant
      // cursor movement only changes the gaze, so sample it at idle speed.
      const near = lastCursor && lastCursor.x >= -40 && lastCursor.x <= lastCursor.width + 40 &&
        lastCursor.y >= -40 && lastCursor.y <= lastCursor.height + 40
      timer = setTimeout(pollCursor, grip || near ? 33 : 100)
    }
    pollCursor()
    pet.once('closed', () => clearTimeout(timer))
  })
  ipcMain.once('failed', (_, message) => fail(message))
  return pet.loadFile(path.join(__dirname, 'index.html'))
}

function fail(error) {
  logError(error, 'startup')
  app.exit(1)
}

if (mac) app.dock.hide()
if (app.requestSingleInstanceLock()) app.whenReady().then(createPet).catch(fail)
else app.quit()
app.on('window-all-closed', () => app.quit())
