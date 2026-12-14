const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { defaults, preferences, mergeLines, lineFile } = require('../src/lines')
const { format, greeting, Speech } = require('../src/state')

test('every greeting and state has an independent name-free variant in each language', () => {
  assert.deepEqual(preferences({}), { language: 'ko', userName: '' })
  const keys = ['launch', 'wake', 'first', 'idle', 'working', 'needs-you', 'waiting', 'done', 'limit', 'night']
  for (const [language, base] of Object.entries(defaults)) {
    assert.deepEqual(Object.keys(base).sort(), [...keys, 'language'].sort())
    assert.deepEqual(mergeLines(base, base), base)
    for (const key of keys) {
      for (const text of [base[key].anonymous].flat()) assert.doesNotMatch(text, /\{name\}|님/)
      for (const text of [base[key].named].flat()) assert.match(text, /\{name\}/)
    }
    assert.equal(greeting('wake', 7, { language, userName: '   ' }), base.wake.anonymous[0])
  }
})

test('names, bot labels, markup and replacement characters are interpolated once as text', () => {
  const userName = '<img src=x onerror=alert()> $& {bot}'
  assert.equal(format('{name}: {bot}', '{name}', userName), userName + ': {name}')
  assert.equal(greeting('launch', 12, { language: 'en', userName }), 'Hi, ' + userName + ". Let's get started!")
  assert.match(greeting('launch', 12, { userName: ' 봄 ' }), /^봄아, /)
  assert.match(greeting('launch', 12, { userName: '하루' }), /^하루야, /)
  const report = { needs: [{ bot: '그림팀' }], live: [], waiting: [] }
  assert.equal(new Speech().update(report, 0, {}), '그림팀이 네 답을 기다려.')
  assert.equal(new Speech().update(report, 0, { language: 'en', userName }), userName + ', 그림팀 needs your reply.')
})

test('partial overrides retain missing keys and variants without mutating defaults', () => {
  const partial = { idle: { named: 'Hello {name}' }, wake: { anonymous: ['One', 'Two', 'Three'] } }
  const merged = mergeLines(defaults.en, partial)
  assert.equal(merged.idle.anonymous, defaults.en.idle.anonymous)
  assert.notEqual(defaults.en.idle.named, merged.idle.named)
  assert.deepEqual(merged.done, defaults.en.done)
  assert.equal(greeting('wake', 23, {}, merged), 'Three')
  assert.throws(() => mergeLines(defaults.en, { launch: { anonymous: ['Bad'] } }))
  assert.throws(() => mergeLines(defaults.en, { night: { anonymous: 1 } }))
})

test('file creation, atomic replacement, language selection and invalid JSON recovery', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nuna-lines-'))
  const file = path.join(dir, 'lines.json')
  const settings = preferences({})
  const errors = []
  let changed
  const store = lineFile(dir, settings, (err, source) => errors.push([err, source]), () => changed?.())
  t.after(() => { store.close(); fs.rmSync(dir, { recursive: true }) })
  const checkPath = value => assert.equal(value, file)
  settings.language = 'en'
  store.reload()
  assert.equal(store.lines.language, 'en')
  store.reveal(checkPath)
  assert.deepEqual(JSON.parse(fs.readFileSync(file)), defaults.en)
  const custom = '{"language":"en","done":{"anonymous":"Great!"}}'
  fs.writeFileSync(file, custom)
  store.reveal(checkPath)
  assert.equal(fs.readFileSync(file, 'utf8'), custom)
  store.reload()
  assert.equal(store.lines.done.anonymous, 'Great!')
  settings.language = 'ko'
  store.reload()
  assert.equal(store.lines, defaults.ko)
  fs.writeFileSync(file, '{private')
  store.reload()
  assert.equal(store.lines, defaults.ko)
  assert.ok(store.notice)
  assert.deepEqual(errors, [['Invalid JSON', 'lines.json']])
  const reloaded = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('No file change observed')), 5000)
    changed = () => {
      if (store.lines.night.anonymous === '잘 자!') {
        clearTimeout(timer)
        resolve()
      }
    }
  })
  fs.writeFileSync(file + '.tmp', '{"night":{"anonymous":"잘 자!"}}')
  fs.renameSync(file + '.tmp', file)
  await reloaded
  assert.equal(store.notice, '')
  fs.unlinkSync(file)
  store.reload()
  assert.equal(store.lines, defaults.ko)
})
