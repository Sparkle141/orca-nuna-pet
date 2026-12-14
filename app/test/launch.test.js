const { test } = require('node:test')
const assert = require('node:assert/strict')
const { execFileSync, spawn } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { setTimeout: wait } = require('node:timers/promises')
const hiddenElectron = require('../scripts/hidden-electron')

function groupMembers(group) {
  return execFileSync('ps', ['-axo', 'pid=,pgid='], { encoding: 'utf8' }).trim().split('\n')
    .map(line => line.trim().split(/\s+/).map(Number))
    .filter(([, pgid]) => pgid === group).map(([pid]) => pid)
}

test('stopping the launcher shuts down Electron and its helpers', { skip: process.platform !== 'darwin' }, async t => {
  if (!fs.existsSync(path.resolve(__dirname, '../node_modules/electron/path.txt')) ||
      !fs.existsSync(path.resolve(__dirname, '../out/vendor'))) {
    return t.skip('requires the local Electron binary and npm run setup')
  }
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'nuna-launch-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }))
  // Use the app launch path in an isolated copy with a hidden window instead
  // of the desktop entry, so tests never create a tray or make CLI calls.
  hiddenElectron(path.join(dir, 'Electron.app'))
  fs.mkdirSync(path.join(dir, 'scripts'))
  fs.copyFileSync(require.resolve('../scripts/launch'), path.join(dir, 'scripts/launch.js'))
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ main: 'test/fixtures/launch-entry.js' }))
  for (const name of ['test', 'src', 'out', 'node_modules']) {
    fs.symlinkSync(path.resolve(__dirname, '..', name), path.join(dir, name))
  }

  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', null]) {
    await t.test(signal || 'child exit status', async () => {
      const args = ['scripts/launch.js', 'app', '--user-data-dir=' + path.join(dir, signal || 'exit')]
      if (!signal) args.push('--test-exit')
      const child = spawn(process.execPath, args, {
        cwd: dir, detached: true, env: { ...process.env, ELECTRON_OVERRIDE_DIST_PATH: dir }
      })
      let log = ''
      child.stdout.on('data', data => { log += data })
      child.stderr.on('data', data => { log += data })
      const deadline = Date.now() + 10000
      try {
        if (signal) {
          const ready = /ready (\d+) (\d+)\n/
          while (!ready.test(log) && child.exitCode === null && !child.signalCode && Date.now() < deadline) await wait(25)
          assert.match(log, ready)
          const members = groupMembers(child.pid)
          for (const pid of log.match(ready).slice(1)) assert.ok(members.includes(Number(pid)))
          child.kill(signal) // Only signal Node. Electron must receive it via launch.js.
        }
        while (child.exitCode === null && !child.signalCode && Date.now() < deadline) await wait(25)
        assert.equal(child.exitCode, signal ? 0 : 17, log)
        while (groupMembers(child.pid).length && Date.now() < deadline) await wait(50)
        assert.deepEqual(groupMembers(child.pid), [])
        const errors = /App threw an error during load|Uncaught|Error:|unhandledRejection/
        assert.doesNotMatch(log.replace(/^.*TASK_SUPPRESSION_POLICY.*$/gm, ''), errors)
      } finally {
        if (groupMembers(child.pid).length) process.kill(-child.pid, 'SIGKILL')
      }
    })
  }
})
