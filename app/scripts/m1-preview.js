require('../src/startup')
/* Offline Electron smoke test. Optional --capture writes the two sanitized README images. */
const { app, BrowserWindow, clipboard, ipcMain, Menu } = require('electron')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const assert = require('node:assert/strict')
const wait = require('node:timers/promises').setTimeout
const reader = require('../src/reader')
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'nuna-preview-'))
app.setPath('userData', profile)
app.on('quit', () => {
  try { fs.rmSync(profile, { force: true, recursive: true, maxRetries: 2 }) } catch {}
})

const calls = []
reader.readCLI = async (_, kind) => {
  calls.push(kind)
  const filename = { bots: 'bots', items: 'items', probe: 'items', details: 'work' }[kind]
  const data = structuredClone(require('../test/fixtures/' + filename + '.json'))
  const shift = Date.now() - 1700000120000
  for (const item of data.result.items || []) {
    for (const row of [item, ...(item.links || [])]) {
      for (const key of ['startedAt', 'settledAt', 'lastActivityAt']) if (row[key]) row[key] += shift
    }
  }
  if (filename === 'items') {
    data.result.items.unshift({ number: 20, title: '엽서 시안 골라 주기', status: 'needs_you',
      lastActivityAt: Date.now() - 240000, links: [] })
    data.result.counts.needs_you = 1
  }
  return data
}
let copied, menu
clipboard.writeText = text => { copied = text }
const build = Menu.buildFromTemplate.bind(Menu)
Menu.buildFromTemplate = template => {
  if (template[0]?.label === '작업 보고') menu = template
  return build(template)
}
const find = hash => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('#' + hash))
async function capture(win, name) {
  if (!process.argv.includes('--capture')) return
  const image = await win.webContents.capturePage()
  assert.ok(!image.isEmpty())
  fs.writeFileSync(path.join(__dirname, '../docs/m1-' + name + '.png'), image.toPNG())
}

async function verify() {
  await wait(6100)
  const bubble = find('bubble')
  assert.ok(bubble.isVisible())
  assert.match(await bubble.webContents.executeJavaScript('document.body.innerText'), /그림팀이/)
  await capture(bubble, 'bubble')
  menu[0].click()
  await wait(5200)
  const panel = find('panel')
  const js = code => panel.webContents.executeJavaScript(code)
  assert.ok(panel.isVisible())
  assert.deepEqual(await js("['needs','waiting','live','finished'].map(id => document.querySelectorAll('#' + id + ' button').length)"), [1, 1, 2, 5])
  await capture(panel, 'panel')
  await js("document.querySelector('#needs button').click()")
  await wait(150)
  assert.equal(copied, 'item:20')
  await js("document.querySelectorAll('#live button')[1].click()")
  await wait(150)
  assert.equal(copied, '눈송이 그리기')
  await wait(2500)
  assert.ok(bubble.isDestroyed())
  menu[0].click()
  assert.ok(panel.isDestroyed())
  assert.deepEqual(calls.filter(kind => kind !== 'probe'), ['bots', 'items', 'details'])
  console.log('Offline preview passed: bubble, fade, panel, worker details, both copy paths.')
  app.exit(0)
}

ipcMain.once('ready', () => verify().catch(error => {
  console.error(error)
  app.exit(1)
}))
setTimeout(() => app.exit(2), 25000).unref()
require('../src/main')
