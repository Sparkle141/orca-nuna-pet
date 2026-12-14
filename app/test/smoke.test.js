const { test } = require('node:test')
const assert = require('node:assert/strict')
const { parseResult, readCycle } = require('../scripts/smoke-checks')

const log = [
  'NUNA parts PASS parts-v3 layers=96 glasses=off painted=29947',
  'NUNA orca PASS item lists=10',
  'NUNA states PASS idle working needs-you waiting done limit night',
  'NUNA hidden PASS offscreen, no show or focus'
].join('\n')

test('smoke parser accepts a complete log and only skips Orca for unavailable credentials or CLI', () => {
  assert.ok(parseResult(log, 0).ok)
  for (const reason of ['CLI missing', 'signed out']) {
    const result = parseResult(log.replace('PASS item lists=10', 'SKIP ' + reason), 0)
    assert.equal(result.ok, true)
    assert.equal(result.checks.orca, 'SKIP ' + reason)
  }
  assert.equal(parseResult(log.replace('PASS item lists=10', 'SKIP timeout'), 0).ok, false)
  assert.equal(parseResult(log.replace('PASS parts-v3 layers=96 glasses=off painted=29947', 'SKIP signed out'), 0).ok, false)
})

test('smoke parser counts each error line once, ignoring Chromium task policy diagnostics', () => {
  const benign = log + '\r\n[Chromium] Error: task_policy_set TASK_SUPPRESSION_POLICY'
  assert.equal(parseResult(benign, 0).ok, true)
  const result = parseResult(benign + '\nApp threw an error during load\nUncaught\nError: example\nunhandledRejection Error: example', 0)
  assert.equal(result.ok, false)
  assert.equal(result.checks.log, 'FAIL matched lines=4')
})

test('smoke parser fails closed on incomplete, repeated, failed, crashed or timed out checks', () => {
  for (const bad of ['', log + '\nNUNA parts PASS', log.replace('states PASS', 'states FAIL'),
    log.replace('NUNA hidden', 'hidden')]) {
    assert.equal(parseResult(bad, 0).ok, false)
  }
  assert.equal(parseResult(log, 1).ok, false)
  assert.equal(parseResult(log, 'SIGKILL', '90 s deadline').checks.run, 'FAIL 90 s deadline')
})

test('reader distinguishes sign-out and missing CLI from invalid JSON shape or other failures', async () => {
  const unavailable = async error => readCycle(async () => { throw error })
  assert.equal(await unavailable({ code: 'ENOENT' }), 'SKIP CLI missing')
  assert.equal(await unavailable({ orca: { code: 'not_signed_in' } }), 'SKIP signed out')
  assert.equal(await unavailable(Error('Please sign in to Orca')), 'SKIP signed out')
  assert.equal(await readCycle(async () => ({ ok: false, error: 'auth_required' })), 'SKIP signed out')
  assert.match(await unavailable({ code: 'EACCES' }), /^FAIL/)
  assert.match(await readCycle(async () => ({ ok: true, result: {} })), /^FAIL/)
})
