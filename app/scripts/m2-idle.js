require('../src/startup')
// Visible Mac run, real window and cursor polling. No live bot queries.
const { app, ipcMain, BrowserWindow, Menu } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { execFileSync } = require('node:child_process')
const { setTimeout: wait } = require('node:timers/promises')
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'nuna-perf-'))
app.setPath('userData', profile)
require('../src/reader').readCLI = async () => ({ ok: true, result: { bots: [] } })
require('../src/state').mood = () => 'idle'

// Leave other apps usable during the visible run. Alpha sampling and gaze stay active.
let clickThrough
const build = Menu.buildFromTemplate.bind(Menu)
Menu.buildFromTemplate = template => {
  const menu = build(template)
  if (template[0]?.label === '작업 보고') clickThrough = menu.items.find(i => i.label === '클릭 통과')
  return menu
}

function sample() {
  const processes = app.getAppMetrics().sort((a, b) => a.pid - b.pid)
  const t = performance.now() / 1000
  const bytes = execFileSync(path.join(__dirname, '../out/footprint'), processes.map(p => String(p.pid)))
    .toString().trim().split(/\s+/).map(Number)
  return {
    t, cpu: processes.reduce((total, p) => total + p.cpu.cumulativeCPUUsage, 0),
    footprint: bytes.reduce((a, b) => a + b, 0) / 1e6,
    rss: processes.reduce((total, p) => total + p.memory.workingSetSize * 1024, 0) / 1e6,
    pids: processes.map(p => p.pid).join(',')
  }
}

async function measure() {
  clickThrough.click()
  await wait(12000) // Let the launch greeting and fade finish.
  const rows = []
  for (let i = 0; i <= 12; i++) {
    if (i) await wait(5000)
    const row = sample()
    if (BrowserWindow.getAllWindows().length !== 1 || (i && row.pids !== rows[0].pids)) {
      throw Error('Idle sample interrupted, windows ' + BrowserWindow.getAllWindows().length + ', pids ' + row.pids)
    }
    rows.push(row)
    console.log(JSON.stringify(row))
  }
  const last = rows.at(-1)
  const elapsed = last.t - rows[0].t
  const mean = key => rows.reduce((sum, row) => sum + row[key], 0) / rows.length
  console.log({ elapsed, corePercent: 100 * (last.cpu - rows[0].cpu) / elapsed,
    meanMB: mean('footprint'), peakSampleMB: Math.max(...rows.map(r => r.footprint)), meanRSS_MB: mean('rss') })
  if (fs.existsSync(path.join(profile, 'main-errors.log'))) throw Error('Unexpected errors logged')
}

app.once('quit', () => {
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 2 }) } catch {}
})
setTimeout(() => app.exit(2), 80000).unref()
ipcMain.once('ready', () => measure().then(() => app.exit(0), error => {
  console.error(error)
  app.exit(1)
}))
require('../src/main')
