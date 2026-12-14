const { test } = require('node:test')
const assert = require('node:assert/strict')
const { Reader, argumentsFor, readCLI } = require('../src/reader')
const { mood } = require('../src/state')
const bots = require('./fixtures/bots.json')
const items = require('./fixtures/items.json')
const work = require('./fixtures/work.json')

const bot = bots.result.bots[0].name
const now = new Date(2026, 11, 14, 12).getTime()
const fixture = kind => structuredClone({ bots, items, details: work, probe: items }[kind])

test('exact allowlist, no generic commands, option injection or positional arguments', () => {
  for (const verb of ['item set', 'bot item add', 'bot item comment', 'orchestration send', 'orchestration reply',
    'worker-start', 'automations', 'bot reply', 'memory', 'new-chat', 'worktree ps', 'agent list',
    'bot list --json', 'items --status done', 'constructor', '__proto__']) {
    assert.throws(() => readCLI('never-invoked', verb, bot), /Refusing/)
  }
  for (const name of ['', null, 5, '--all', '-x', 'name\0arg']) assert.throws(() => argumentsFor('items', name))
  assert.throws(() => argumentsFor('bots', bot))
  assert.deepEqual(argumentsFor('bots'), ['bot', 'list', '--json'])
  assert.deepEqual(argumentsFor('items', bot), ['bot', 'item', 'list', '--bot', bot, '--json', '--limit', '100'])
  assert.deepEqual(argumentsFor('probe', bot), ['bot', 'item', 'list', '--bot', bot, '--json', '--limit', '1'])
  assert.deepEqual(argumentsFor('details', bot), ['bot', 'work', 'list', '--bot', bot, '--json'])
})

test('open items, deduplicated follow-ups, panel details, model fallback and ordered history', async () => {
  const calls = []
  const reader = new Reader(kind => {
    calls.push(kind)
    const json = fixture(kind)
    if (kind === 'items') {
      const links = json.result.items[0].links
      links.push({ ...links[0], ref: 'old', latest: links[0].ref })
    }
    return json
  })
  await reader.tick(now)
  await reader.tick(now + 4999)
  assert.deepEqual(calls, ['bots'])
  await reader.tick(now + 5000)
  const report = reader.report(now + 5000)
  assert.equal(mood(report, now + 5000), 'working')
  assert.deepEqual(report.live.map(w => [w.number, w.agent, w.model]), [[21, 'codex', '모델 미제공']])
  assert.equal(report.waiting[0].number, 22)
  assert.deepEqual(report.finished.map(w => w.id), ['ctx_1', 'ctx_2', 'ctx_3', 'ctx_4', 'ctx_5'])
  reader.open(now + 6000)
  await reader.tick(now + 10000)
  assert.equal(reader.report(now + 10000).live.length, 2)
  reader.open(now + 10001)
  for (let t = 15000; t <= 135000; t += 5000) await reader.tick(now + t)
  assert.equal(calls.filter(c => c === 'details').length, 1)
  assert.equal(reader.report(now + 135000).live.length, 1)
  reader.open(now + 140000)
  await reader.tick(now + 140000)
  assert.equal(calls.filter(c => c === 'details').length, 2)
})

test('simulated needs-you, worker completion, failed dispatch, increased done count, no historical alerts', () => {
  const reader = new Reader()
  reader.catalog(bots.result)
  const data = fixture('items').result
  const update = t => reader.accept('items', bot, data, now + t)
  const state = t => mood(reader.report(now + t), now + t)
  data.items[0].links[5].state = 'failed'
  update(0)
  assert.equal(state(0), 'working')
  data.items[0].links[0].state = 'completed'
  update(60000)
  assert.equal(state(60000), 'done')
  assert.equal(state(70000), 'waiting')
  data.counts.done++
  update(120000)
  assert.equal(state(120000), 'done')
  data.items[0].links[1].reason = 'usage_limit'
  update(180000)
  assert.equal(state(180000), 'limit')
  data.items[0].status = 'needs_you'
  update(185000)
  assert.equal(state(185000), 'needs-you')
  data.items[0].status = 'in_progress'
  data.items[0].links[2].state = 'failed'
  update(240000)
  assert.equal(state(240000), 'limit')
  update(300000)
  assert.equal(state(300000), 'waiting')
})

test('probe does not delete older rows, refreshes on changes and wake', async () => {
  const calls = []
  const reader = new Reader(kind => {
    calls.push(kind)
    const json = fixture(kind)
    if (kind === 'probe') {
      json.result.nextCursor = 'more'
      json.result.items.pop()
      if (calls.length > 3) json.result.items[0].version++
    }
    return json
  })
  for (const t of [0, 5, 10, 15, 25]) await reader.tick(now + t * 1000)
  assert.deepEqual(calls, ['bots', 'items', 'probe', 'probe'])
  assert.equal(reader.report(now + 25000).waiting.length, 1)
  await reader.tick(now + 30000)
  assert.equal(calls.at(-1), 'items')
  reader.wake()
  await reader.tick(now + 35000)
  assert.equal(calls.at(-1), 'items')
})

test('one start per five seconds, discovery ten minutes apart, no automatic details', async () => {
  let at
  const calls = []
  const reader = new Reader((kind, name) => {
    calls.push([at, kind, name])
    const data = fixture(kind)
    if (kind === 'bots') data.result.bots = Array.from({ length: 10 }, (_, i) => ({ name: 'team' + i }))
    else data.result.botName = name
    return data
  })
  for (at = 0; at < 650000; at += 250) await reader.tick(now + at)
  assert.equal(reader.report(now + at).loaded, 10)
  assert.ok(calls.every(([t, kind], i) => kind !== 'details' && (!i || t - calls[i - 1][0] >= 5000)))
  assert.deepEqual(calls.filter(c => c[1] === 'bots').map(c => c[0]), [0, 600000])
})

test('malformed data, timeout, backoff, cached rows and recovery', async () => {
  let count = 0
  const reader = new Reader(kind => {
    count++
    if (count === 3) return { ok: false }
    if (count === 4) throw Error('timed out')
    return fixture(kind)
  })
  for (const t of [0, 5, 10, 20]) await reader.tick(now + t * 1000)
  assert.equal(count, 3)
  assert.ok(reader.report(now + 20000).offline)
  assert.equal(reader.report(now + 20000).live.length, 1)
  await reader.tick(now + 25000)
  await reader.tick(now + 54000)
  assert.equal(count, 4)
  await reader.tick(now + 55000)
  assert.equal(reader.report(now + 55000).offline, false)
})

test('failed catalog stays quiet through wake and preserves the ten-minute interval', async () => {
  const calls = []
  const reader = new Reader(kind => {
    calls.push(kind)
    return calls.length === 1 ? { ok: true, result: {} } : fixture(kind)
  })
  await reader.tick(now)
  reader.wake()
  await reader.tick(now + 599999)
  assert.equal(reader.report(now + 599999).offline, true)
  assert.deepEqual(calls, ['bots'])
  await reader.tick(now + 600000)
  assert.equal(reader.report(now + 600000).offline, false)
  assert.deepEqual(calls, ['bots', 'bots'])
})

test('closing the panel cancels a queued lookup, and reads cannot overlap', async () => {
  const calls = []
  let finish
  const reader = new Reader(kind => {
    calls.push(kind)
    if (kind === 'bots') return new Promise(resolve => { finish = resolve })
    return fixture(kind)
  })
  const first = reader.tick(now)
  reader.open(now + 1000)
  await reader.tick(now + 5500)
  reader.close()
  finish(fixture('bots'))
  await first
  await reader.tick(now + 6000)
  assert.deepEqual(calls, ['bots', 'items'])
})

test('idle, stopped and unknown workers are not reported as active', () => {
  const reader = new Reader()
  reader.catalog(bots.result)
  const snapshot = fixture('items').result
  const link = snapshot.items[0].links[0]
  for (const state of ['unknown', 'stopped', 'unverifiable']) {
    link.state = state
    reader.accept('items', bot, snapshot, now)
    assert.equal(reader.report(now).live.length, 0)
  }
  const extra = fixture('details').result
  extra.items[1].idle = true
  reader.accept('details', bot, extra, now)
  assert.equal(reader.report(now).live.length, 0)
})
