// Run in Node so even a failed Electron startup or stalled main process is observable.
const start = performance.now()
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawn, spawnSync } = require('node:child_process')
const { parseResult } = require('./smoke-checks')
const hiddenElectron = require('./hidden-electron')

const root = path.resolve(__dirname, '..')
const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'nuna-smoke-'))
const log = path.join(dir, 'run.log')
const profile = path.join(dir, 'profile')
const bundle = path.join(dir, 'Electron.app')
const output = path.join(root, 'out', 'smoke-last.json')
const windows = process.platform === 'win32'

function preflight() {
  for (const file of ['scripts/smoke.js', 'scripts/smoke.html', 'src/startup.js', 'src/native.js',
    'src/appearance.js', 'src/motion.js', 'src/pose.js', 'src/parts.js', 'out/vendor/pixi.min.js',
    'src/pose-v3.js', 'out/vendor/parts-v3.png', 'out/vendor/parts-v3.json']) {
    fs.accessSync(path.join(root, file), fs.constants.R_OK)
  }
  return hiddenElectron(bundle)
}

function stopTree(pid) {
  if (!pid) return
  if (windows) {
    spawnSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, timeout: 1000 })
  } else {
    // The isolated process group also contains Chromium helpers and any pending CLI call.
    try { process.kill(-pid, 'SIGKILL') } catch (error) {
      if (error.code !== 'ESRCH') throw error
    }
  }
}

async function run() {
  let child, timer, problem, exit
  const fd = fs.openSync(log, 'wx', 0o600)
  function abort(reason) {
    problem = reason
    stopTree(child?.pid)
  }
  try {
    const binary = preflight()
    child = spawn(binary, [path.join(__dirname, 'smoke.js'), '--user-data-dir=' + profile], {
      cwd: root, windowsHide: true, detached: !windows, stdio: ['ignore', fd, fd]
    })
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => abort(signal))
    // Leave time within the 90-second budget for teardown and writing the result.
    timer = setTimeout(() => abort('90 s deadline'), Math.max(0, 88000 - (performance.now() - start)))
    exit = await new Promise((resolve, reject) => {
      child.once('error', reject)
      child.once('close', (code, signal) => resolve(code ?? signal))
    })
    if (!windows) stopTree(child.pid)
  } catch (error) {
    problem = 'cannot launch smoke test: ' + error.message.split('\n')[0]
  } finally {
    clearTimeout(timer)
    if (problem) fs.writeSync(fd, problem + '\n')
    fs.closeSync(fd)
  }
  const result = parseResult(fs.readFileSync(log, 'utf8'), exit, problem)
  for (const folder of [profile, bundle]) {
    try { fs.rmSync(folder, { recursive: true, force: true }) } catch {}
  }
  Object.assign(result, { log, pid: child?.pid, finished: new Date().toISOString(),
    elapsedMs: Math.round(performance.now() - start) })
  fs.mkdirSync(path.dirname(output), { recursive: true })
  const temp = output + '.' + process.pid
  fs.writeFileSync(temp, JSON.stringify(result, null, 2) + '\n', { mode: 0o600 })
  fs.renameSync(temp, output)
  if (!result.ok) {
    for (const [key, value] of Object.entries(result.checks)) {
      if (value.startsWith('FAIL')) console.error(key, value)
    }
    console.error('Log', log)
    process.exitCode = 1
  }
}

run().catch(error => {
  console.error('run FAIL', error.message.split('\n')[0])
  console.error('Log', log)
  process.exitCode = 1
})
