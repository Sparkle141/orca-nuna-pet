const { app, BrowserWindow, screen, powerMonitor, ipcMain, clipboard, shell } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { Reader, readCLI, defaultCLI } = require('./reader')
const { Speech, mood, quietAt } = require('./state')
const { preferences, lineFile } = require('./lines')
const { appearance } = require('./appearance')
const { coordinate } = require('./native')

function load(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return {} }
}

function save(file, data, logError) {
  try { fs.writeFileSync(file, JSON.stringify(data, null, 2), { mode: 0o600 }) }
  catch (error) { logError(error, 'preferences') }
}

function popup(parent, hash, width, height) {
  const bubble = hash === 'bubble'
  const win = new BrowserWindow({
    parent, width, height, show: false, frame: false, transparent: true, hasShadow: false,
    skipTaskbar: true, alwaysOnTop: true, focusable: !bubble, acceptFirstMouse: true,
    resizable: false, maximizable: false, fullscreenable: false,
    webPreferences: { preload: path.join(__dirname, 'overlay-preload.js'),
      sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', event => event.preventDefault())
  if (bubble) win.setIgnoreMouseEvents(true)
  win.loadFile(path.join(__dirname, 'overlay.html'), { hash }).catch(error => {
    if (!win.isDestroyed()) {
      win.destroy()
      throw error
    }
  })
  return win
}

async function desktop(pet, tray, logError) {
  const prefs = path.join(app.getPath('userData'), 'nuna.json')
  const settings = { cliPath: defaultCLI(), workerDetails: true, mute: false, quiet: null, ...load(prefs) }
  Object.assign(settings, appearance(settings), preferences(settings))
  if (!Array.isArray(settings.quiet)) settings.quiet = null
  const cli = process.env.NUNA_ORCA_CLI || settings.cliPath
  const cacheFile = path.join(app.getPath('userData'), 'nuna-calls.json')
  const cache = load(cacheFile)
  const reader = new Reader(async (kind, bot) => {
    // Preserve the two slow command budgets across restarts. Never cache titles or reports.
    if (kind === 'bots' || kind === 'details') {
      cache.nextBots = reader.nextBots
      cache.nextDetails = reader.nextDetails
      save(cacheFile, cache, logError)
    }
    const data = await readCLI(cli, kind, bot)
    if (kind === 'bots' && data?.ok && Array.isArray(data.result?.bots)) {
      cache.names = data.result.bots.map(b => b.name)
      save(cacheFile, cache, logError)
    }
    return data
  })
  if (cache.nextDetails > Date.now()) reader.nextDetails = cache.nextDetails
  if (cache.nextBots > Date.now()) {
    reader.nextBots = cache.nextBots
    try { reader.catalog({ bots: cache.names.map(name => ({ name })) }) }
    catch { reader.errors = 1 }
  }
  const speech = new Speech()
  if (Number.isFinite(settings.lastNeed)) speech.lastNeed = settings.lastNeed
  // A hidden BrowserWindow still holds its own Chromium process.
  let bubbleReady, bubble, panel
  const phrases = lineFile(app.getPath('userData'), settings, logError,
    notice => panel?.webContents.send('lines-notice', notice))

  function place() {
    if (pet.isDestroyed() || (!panel && !bubble)) return
    const p = pet.getBounds()
    const area = screen.getDisplayMatching(p).workArea
    const right = area.x + area.width
    const bottom = area.y + area.height
    const fit = (n, min, max) => coordinate(Math.max(min, Math.min(n, max)))
    const [pw, ph] = panel?.getSize() || []
    if (bubble) {
      const [bw, bh] = bubble.getSize()
      const center = p.x + p.width / 2
      const x = fit(center - bw / 2, area.x, right - bw)
      const below = p.y - bh + 8 < area.y && p.y + p.height + bh - 8 <= bottom
      bubble.setPosition(x, fit(below ? p.y + p.height - 8 : p.y - bh + 8, area.y, bottom - bh))
      if (bubbleReady) bubble.webContents.send('anchor', center - x, below)
    }
    panel?.setPosition(fit(p.x - pw >= area.x ? p.x - pw : p.x + p.width, area.x, right - pw),
      fit(p.y + p.height - ph, area.y, bottom - ph))
  }
  pet.on('move', place)
  pet.on('resize', place)
  place()

  let fade, hide, state, offline, report, lastPanelUpdate
  function say(text) {
    if (!text) return
    clearTimeout(fade)
    clearTimeout(hide)
    if (!bubble) {
      bubbleReady = false
      bubble = popup(pet, 'bubble', 434, 78)
      bubble.once('closed', () => { bubble = undefined })
      place()
    }
    if (!bubbleReady) {
      bubble.webContents.once('did-finish-load', () => { bubbleReady = true; place(); say(text) })
      return
    }
    pet.webContents.send('line', text)
    bubble.webContents.send('line', text)
    bubble.showInactive()
    fade = setTimeout(() => {
      pet.webContents.send('line', '')
      bubble.webContents.send('line', '')
      hide = setTimeout(() => bubble?.destroy(), 500)
    }, 8000)
  }

  function render() {
    const now = Date.now()
    report = reader.report(now)
    if (panel?.isVisible() && (!lastPanelUpdate || now - lastPanelUpdate >= 15000)) {
      panel.webContents.send('report', report)
      lastPanelUpdate = now
    }
    if (offline !== report.offline) {
      offline = report.offline
      tray.setToolTip(offline ? '오르카 누나 · Orca unreachable' : '오르카 누나')
    }
    if (bubble && (settings.mute || quietAt(settings.quiet, new Date(now).getHours()))) {
      clearTimeout(fade)
      clearTimeout(hide)
      pet.webContents.send('line', '')
      bubble.destroy()
    }
    if (!reader.ready) return
    const next = mood(report, now)
    if (state !== next) pet.webContents.send('mood', state = next)
    say(speech.update(report, now, settings, phrases.lines))
    if (Number.isFinite(speech.lastNeed) && settings.lastNeed !== speech.lastNeed) {
      settings.lastNeed = speech.lastNeed
      save(prefs, settings, logError)
    }
  }

  function toggle() {
    if (panel) return panel.destroy()
    openPanel()
  }
  function openPanel(editName = false) {
    if (panel) {
      panel.show()
      panel.webContents.send('focus-name')
      return
    }
    panel = popup(pet, 'panel', 380, 584)
    panel.once('closed', () => {
      reader.close()
      panel = undefined
    })
    panel.webContents.once('did-finish-load', () => {
      place()
      panel?.webContents.send('appearance', appearance(settings))
      panel.webContents.send('speech-settings', preferences(settings), !settings.userName && !settings.nameSkipped)
      panel.webContents.send('lines-notice', phrases.notice)
      panel.show()
      if (editName) panel.webContents.send('focus-name')
      lastPanelUpdate = 0
      render()
      if (settings.workerDetails) reader.open(Date.now())
    })
  }
  ipcMain.on('speech-settings', (event, key, value) => {
    if (event.sender !== panel?.webContents || !['userName', 'language'].includes(key)) return
    settings[key] = preferences({ [key]: value })[key]
    if (key === 'userName') settings.nameSkipped = !settings.userName
    else phrases.reload()
    save(prefs, settings, logError)
  })
  ipcMain.on('reveal-lines', event => {
    if (event.sender === panel?.webContents) phrases.reveal(file => shell.showItemInFolder(file))
  })
  ipcMain.on('hide-report', () => panel?.destroy())
  ipcMain.handle('copy-row', (event, text) => {
    if (event.sender !== panel?.webContents || !report) return false
    const rows = [...report.live, ...report.finished, ...report.waiting, ...report.needs]
    if (!rows.some(row => text === (row.number ? 'item:' + row.number : row.title))) return false
    clipboard.writeText(text)
    return true
  })

  function change(key, value) {
    settings[key] = value
    if (!settings.workerDetails) reader.close()
    save(prefs, settings, logError)
    render()
  }
  function bind(nativeMenu) {
    const sync = () => {
      const value = appearance(settings)
      place()
      nativeMenu.getMenuItemById('glasses').checked = value.glasses
      panel?.webContents.send('appearance', value)
      pet.webContents.send('appearance', value)
    }
    ipcMain.handle('appearance', () => appearance(settings))
    ipcMain.on('appearance', (event, value) => {
      if (event.sender !== panel?.webContents || !value) return
      Object.assign(settings, appearance(value))
      save(prefs, settings, logError)
      sync()
    })
  }

  const hours = [null, [1, 6], [22, 7], [23, 8]]
  const menu = [
    { label: '작업 보고', click: toggle },
    { id: 'edit-name', label: '이름 설정…', click: () => openPanel(true) },
    { id: 'glasses', label: '안경', type: 'checkbox', checked: settings.glasses, click(item) {
      change('glasses', item.checked)
      panel?.webContents.send('appearance', appearance(settings))
      pet.webContents.send('appearance', appearance(settings))
    } },
    { label: '말풍선 끄기', type: 'checkbox', checked: settings.mute, click: i => change('mute', i.checked) },
    { label: '방해 금지 시간', submenu: hours.map(range => ({
      label: range ? range.map(h => String(h).padStart(2, '0') + ':00').join(' – ') : '사용 안 함',
      type: 'radio', checked: String(range) === String(settings.quiet), click: () => change('quiet', range)
    })) },
    { label: '보고서 열 때 워커 상세 조회', type: 'checkbox', checked: settings.workerDetails,
      click: i => change('workerDetails', i.checked) },
    { type: 'separator' }
  ]

  let timer, quitting = false
  function greet(event) {
    const now = Date.now()
    say(speech.greet(event, now, settings, phrases.lines))
    // Launch or wake also counts as the first activity if they coincide.
    change('day', new Date(now).toDateString())
  }
  async function poll() {
    const now = Date.now()
    if (await reader.tick(now) && !quitting) {
      lastPanelUpdate = 0
      render()
    }
  }
  function start() {
    greet('launch')
    poll()
    timer = setInterval(poll, 250)
    const refresh = setInterval(() => {
      if (new Date().toDateString() !== settings.day && powerMonitor.getSystemIdleTime() < 3) greet('first')
      render()
    }, 1000)
    powerMonitor.on('resume', () => {
      reader.wake()
      greet('wake')
      poll()
    })
    app.once('before-quit', () => {
      quitting = true
      phrases.close()
      clearInterval(timer)
      clearInterval(refresh)
      clearTimeout(hide)
      clearTimeout(fade)
      panel?.destroy()
      bubble?.destroy()
    })
  }
  return { start, toggle, menu, bind }
}

module.exports = { desktop }
