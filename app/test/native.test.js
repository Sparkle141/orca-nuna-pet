const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, rmSync, readFileSync } = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { coordinate, errorLog } = require('../src/native')

test('Electron entries guard load errors before requiring app or fixture code', () => {
  const { runInNewContext } = require('node:vm')
  const { EventEmitter } = require('node:events')
  const entries = ['src/main', 'scripts/m1-preview', 'scripts/m2-preview', 'scripts/m2-idle', 'scripts/smoke']
  for (const entry of entries) {
    const source = readFileSync(path.join(__dirname, '..', entry + '.js'), 'utf8')
    assert.ok(source.startsWith(entry === 'src/main' ? "require('./startup')" : "require('../src/startup')"), entry)
  }
  const dialog = {}, events = new EventEmitter(), exits = [], log = []
  events.exit = code => exits.push(code)
  const modules = {
    electron: { app: { getPath: () => 'profile' }, dialog },
    'node:fs': { writeSync() {} },
    './native': { errorLog: () => (error, source) => log.push([source, error]) }
  }
  runInNewContext(readFileSync(require.resolve('../src/startup'), 'utf8'), {
    process: events, require: name => modules[name]
  })
  dialog.showErrorBox('load', 'early')
  events.emit('uncaughtException', 'sync')
  events.emit('unhandledRejection', 'async')
  assert.deepEqual(log, [['load', 'early'], ['uncaughtException', 'sync'], ['unhandledRejection', 'async']])
  assert.deepEqual(exits, [1, 1])
})

test('missing footprint source stops the Node launcher before Electron starts', { skip: process.platform !== 'darwin' }, t => {
  const { mkdirSync, writeFileSync, copyFileSync } = require('node:fs')
  const { spawnSync } = require('node:child_process')
  const dir = mkdtempSync(path.join(os.tmpdir(), 'nuna-launch-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const folder of ['scripts', 'src', 'out/vendor']) mkdirSync(path.join(dir, folder), { recursive: true })
  for (const file of ['src/startup.js', 'src/native.js', 'src/main.js', 'src/index.html',
    'src/pose-v3.js', 'src/lines.js', 'src/lines.ko.json', 'src/lines.en.json',
    'out/vendor/pixi.min.js', 'out/vendor/parts-v3.json', 'out/vendor/parts-v3.png']) {
    writeFileSync(path.join(dir, file), '')
  }
  copyFileSync(require.resolve('../scripts/launch'), path.join(dir, 'scripts/launch.js'))
  const result = spawnSync(process.execPath, ['scripts/launch.js', 'm2-idle'], { cwd: dir, encoding: 'utf8' })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /ENOENT.*footprint\.c/)
})

test('native window positions never receive fractional values or negative zero', () => {
  assert.equal(coordinate(100.5), 101)
  assert.equal(coordinate(-0.25), 0)
  assert.equal(coordinate(-0), 0)
  assert.equal(coordinate(-1200.7), -1201)
  for (const n of [NaN, 1e12, -1e12, Infinity]) {
    const value = coordinate(n)
    assert.equal(value, value | 0)
  }
})

test('main error log suppresses repeated stacks and tolerates a missing profile', t => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'nuna-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const log = errorLog(dir)
  const error = new Error('fixture')
  log(error, 'uncaughtException')
  log(error, 'uncaughtException')
  log('second fixture', 'unhandledRejection')
  const output = readFileSync(path.join(dir, 'main-errors.log'), 'utf8')
  assert.equal(output.split('uncaughtException').length, 2)
  assert.match(output, /unhandledRejection second fixture/)
  assert.doesNotThrow(() => errorLog(path.join(dir, 'missing'))(error, 'uncaughtException'))
})
