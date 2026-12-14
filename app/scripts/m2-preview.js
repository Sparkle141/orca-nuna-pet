require('../src/startup')
// Offline desktop smoke test.
const { app, BrowserWindow, ipcMain, Menu, screen, shell } = require('electron')
const { setTimeout: wait } = require('node:timers/promises')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const assert = require('node:assert/strict')
const { windowSize } = require('../src/appearance')
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'nuna-m2-'))
const prefs = path.join(profile, 'nuna.json')
fs.writeFileSync(prefs, '{"renderer":"unknown"}')
app.setPath('userData', profile)
require('../src/reader').readCLI = async () => ({ ok: true, result: { bots: [] } })
let revealed
shell.showItemInFolder = file => { revealed = file }

let menu
const build = Menu.buildFromTemplate.bind(Menu)
Menu.buildFromTemplate = template => {
  const result = build(template)
  if (template[0]?.label === '작업 보고') menu = result
  return result
}
const errors = []
ipcMain.on('renderer-error', (_, e) => errors.push(e))
ipcMain.on('failed', (_, e) => errors.push(e))

async function verify(sender) {
  const win = BrowserWindow.fromWebContents(sender)
  const settings = () => JSON.parse(fs.readFileSync(prefs))
  const pos = win.getBounds()
  const { width, height } = windowSize()
  assert.deepEqual(win.getSize(), [width, height])
  const head = { x: Math.round(width / 2), y: Math.round(height * 183 / 1160) }
  const saved = screen.getCursorScreenPoint
  let ignores
  const ignore = win.setIgnoreMouseEvents.bind(win)
  win.setIgnoreMouseEvents = value => {
    ignores = value
    ignore(value)
  }
  // Feed global DIP coordinates without moving the user's pointer.
  async function point(x, y) {
    screen.getCursorScreenPoint = () => ({ x: pos.x + x, y: pos.y + y })
    await wait(350)
  }
  await point(310, 240)
  await point(head.x, head.y)
  assert.equal(ignores, false)
  const bubble = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('#bubble'))
  const tip = await bubble.webContents.executeJavaScript(`{
    const bubble = document.querySelector('aside')
    bubble.getBoundingClientRect().left + parseFloat(getComputedStyle(bubble).getPropertyValue('--tip'))
  }`)
  assert.ok(Math.abs(bubble.getBounds().x + tip - (pos.x + width / 2)) < 3)
  await sender.executeJavaScript(`{
    const tap = Motion.prototype.tap
    Motion.prototype.tap = function (t) {
      window.tapped = true
      tap.call(this, t)
    }
    const update = Motion.prototype.update
    Motion.prototype.update = function (t) {
      window.currentBackend = this.backend.name
      update.call(this, t)
    }
    void 0
  }`)
  for (const type of ['mouseDown', 'mouseUp']) {
    sender.sendInputEvent({ type, ...head, button: 'left', clickCount: 1 })
    await wait(110)
  }
  assert.equal(await sender.executeJavaScript('window.tapped'), true)
  menu.items[0].click() // Close the report opened by the tap.
  await point(3, 5)
  assert.equal(ignores, true)
  await point(head.x, 150)
  assert.equal(ignores, false)
  await point(310, 240)
  assert.equal(ignores, true)
  screen.getCursorScreenPoint = saved
  const glasses = menu.getMenuItemById('glasses')
  assert.equal(glasses.checked, false)
  glasses.click()
  await wait(150)
  assert.equal(settings().glasses, true)
  menu.items[0].click()
  await wait(450)
  const panel = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('#panel'))
  const js = code => panel.webContents.executeJavaScript(code)
  assert.equal(await js("document.querySelector('#skip').hidden"), false)
  await js("document.querySelector('#skip').click()")
  await wait(100)
  assert.equal(settings().userName, '')
  assert.equal(settings().nameSkipped, true)
  menu.getMenuItemById('edit-name').click()
  await wait(100)
  assert.equal(await js("document.activeElement.id"), 'user-name')
  await js(`{
    document.activeElement.value = '  <b>Ocean</b>  '
    document.querySelector('#name-form').requestSubmit()
    const language = document.querySelector('#language')
    language.value = 'en'
    language.dispatchEvent(new Event('change'))
    document.querySelector('#open-lines').click()
  }`)
  await wait(150)
  assert.equal(settings().userName, '<b>Ocean</b>')
  assert.equal(settings().language, 'en')
  assert.equal(revealed, path.join(profile, 'lines.json'))
  assert.deepEqual(JSON.parse(fs.readFileSync(revealed)), require('../src/lines.en.json'))
  bubble.webContents.send('line', settings().userName)
  await wait(100)
  assert.equal(await bubble.webContents.executeJavaScript("document.querySelector('#line').innerHTML"),
    '&lt;b&gt;Ocean&lt;/b&gt;')
  assert.equal(await js("document.querySelector('#glasses').checked"), true)
  await js("document.querySelector('#glasses').click()")
  await wait(150)
  assert.equal(settings().glasses, false)
  assert.equal(glasses.checked, false)
  assert.equal(settings().renderer, 'parts-v3')
  assert.equal(await sender.executeJavaScript('window.currentBackend'), 'parts-v3')
  assert.equal(await sender.executeJavaScript("document.querySelectorAll('canvas').length"), 1)
  assert.deepEqual(win.getSize(), [width, height])
  const pet = win.getBounds(), report = panel.getBounds()
  assert.equal(pet.y + pet.height, pos.y + height)
  assert.equal(report.x + report.width, pet.x)
  assert.equal(report.y + report.height, pet.y + height)
  const image = await sender.capturePage()
  assert.ok(image.toPNG().length > 10000)
  menu.items[0].click()
  assert.deepEqual(errors, [])
  assert.equal(fs.existsSync(path.join(profile, 'main-errors.log')), false)
  console.log('Alpha, click-through, head tap, bubble, panel speech settings and glasses OK')
}

app.once('quit', () => {
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 2 }) } catch {}
})
setTimeout(() => app.exit(2), 16000).unref()
ipcMain.once('ready', ({ sender }) => verify(sender).then(() => app.exit(0), error => {
  console.error(error, errors)
  app.exit(1)
}))
require('../src/main')
