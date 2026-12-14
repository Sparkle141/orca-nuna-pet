const { test } = require('node:test')
const assert = require('node:assert/strict')
const { particle, format, greeting, quietAt, mood, Speech } = require('../src/state')
const lines = require('../src/lines.ko.json')

const noon = new Date(2026, 11, 14, 12).getTime()
const row = { bot: '그림팀' }
const empty = { live: [], waiting: [], needs: [] }

test('particles use Hangul jongseong, letter names and Sino-Korean digits', () => {
  const pairs = ['이/가', '은/는', '을/를', '과/와']
  for (const name of ['그림팀', '봇', '봇'.normalize('NFD'), 'AI Lab M', 'L', 'N', 'R', '1', '0', '3', '6', '7', '8']) {
    assert.equal(pairs.map(pair => particle(name, pair)).join(''), '이은을과', name)
  }
  for (const name of ['누나', '바다', 'AI', 'GPT', 'z', 'X', 'F', 'S', '2', '4', '5', '9']) {
    assert.equal(pairs.map(pair => particle(name, pair)).join(''), '가는를와', name)
  }
  assert.equal(format('{bot}이/가 {bot}을/를 {bot}과/와 {bot}은/는 {bot}', '봇'), '봇이 봇을 봇과 봇은 봇')
})

test('priority, exact ten-second completion, local night boundaries', () => {
  const report = { live: [row], needs: [row], waiting: [row], limitUntil: noon + 100, doneUntil: noon + 10000 }
  assert.equal(mood(report, noon), 'needs-you')
  report.needs = []
  assert.equal(mood(report, noon), 'limit')
  assert.equal(mood(report, noon + 9999), 'done')
  assert.equal(mood(report, noon + 10000), 'working')
  report.live = []
  assert.equal(mood(report, noon + 10000), 'waiting')
  assert.equal(mood(empty, noon), 'idle')
  for (const h of [0, 1, 5, 6, 23]) {
    const at = new Date(2026, 11, 14, h).getTime()
    assert.equal(mood(empty, at), h >= 1 && h < 6 ? 'night' : 'idle')
    assert.equal(mood({ ...empty, needs: [row] }, at), 'needs-you')
  }
})

test('needs-you throttles across state changes, mute and quiet hours', () => {
  const speech = new Speech()
  const needs = { ...empty, needs: [row] }
  assert.match(speech.update(needs, noon, {}), /그림팀이/)
  assert.equal(speech.update(empty, noon + 4000, {}), undefined)
  assert.equal(speech.update(empty, noon + 8000, {}), lines.idle.anonymous)
  assert.equal(speech.update(empty, noon + 9000, {}), undefined)
  assert.equal(speech.update(needs, noon + 1799999, {}), undefined)
  assert.ok(speech.update(needs, noon + 1800000, {}))
  assert.equal(speech.update(needs, noon + 3600000, { mute: true }), undefined)
  assert.equal(speech.update(needs, noon + 3600000, { quiet: [10, 15] }), undefined)
  assert.equal(speech.update({ ...needs, offline: true }, noon + 3600000, {}), undefined)
  assert.ok(speech.update(needs, noon + 3600000, {}))
})

test('greeting periods and quiet intervals crossing midnight', () => {
  for (const event of ['launch', 'wake', 'first']) {
    assert.equal(new Set([7, 15, 23].map(h => greeting(event, h))).size, 3)
    assert.equal(new Speech().greet(event, noon, { mute: true }), undefined)
  }
  for (const h of [23, 0, 6]) assert.ok(quietAt([23, 7], h))
  assert.equal(quietAt([23, 7], 7), false)
  assert.equal(quietAt([23, 7], 22), false)
})
