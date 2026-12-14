const { setTimeout: wait } = require('node:timers/promises')
const { Reader, readCLI, defaultCLI } = require('../src/reader')

function signedOut(error) {
  const code = typeof error === 'string' ? error : [error?.code, error?.message].join(' ')
  return /\b(?:unauthenticated|not[_ -]?(?:signed|logged)[_ -]?in|signed[_ -]?out|(?:login|sign[_ -]?in|auth(?:entication)?)[_ -]?required|please (?:log|sign) in)\b/i.test(code)
}

// Run through the real parser and scheduler with the panel permanently closed.
// Never log the CLI response, exception, bot names, item titles or dispatch links.
async function readCycle(read = readCLI) {
  const cli = process.env.NUNA_ORCA_CLI || defaultCLI()
  let skip
  const reader = new Reader(async (kind, bot) => {
    if (kind !== 'bots' && kind !== 'items') throw Error('Unexpected read')
    try {
      const data = await read(cli, kind, bot)
      if (data?.ok === false && signedOut(data.error)) skip = 'signed out'
      return data
    } catch (error) {
      if (error.code === 'ENOENT') skip = 'CLI missing'
      else if (signedOut(error.orca) || signedOut(error)) skip = 'signed out'
      throw error
    }
  })
  do {
    await wait(Math.max(0, reader.nextCall - Date.now()))
    await reader.tick(Date.now())
    if (skip) return 'SKIP ' + skip
    if (reader.errors) return 'FAIL Orca command or response invalid'
    const { total, loaded } = reader.report(Date.now())
    if (!total) return 'FAIL no bots available for item lists'
    if (loaded === total) return 'PASS item lists=' + loaded
  } while (true)
}

// Only the explicit markers from the harness count. A crash, missing marker,
// invalid SKIP or duplicate result must never turn into a green daily check.
function parseResult(log, exit, problem) {
  const checks = {}
  const lines = log.split(/\r?\n/)
  for (const key of ['parts', 'orca', 'states', 'hidden']) {
    const prefix = 'NUNA ' + key + ' '
    const rows = lines.filter(line => line.startsWith(prefix))
    const status = rows[0]?.slice(prefix.length)
    if (rows.length === 1 && (/^(PASS|FAIL)\b/.test(status) ||
        (key === 'orca' && /^SKIP (CLI missing|signed out)$/.test(status)))) {
      checks[key] = status
    } else if (!problem) checks[key] = 'FAIL missing or invalid result'
  }
  // Chromium occasionally logs TASK_SUPPRESSION_POLICY on macOS. It is an
  // OS scheduling diagnostic unrelated to a JavaScript or startup failure.
  const errors = lines.filter(line => !line.includes('TASK_SUPPRESSION_POLICY') &&
    /App threw an error during load|Uncaught|Error:|unhandledRejection/.test(line))
  checks.log = errors.length ? 'FAIL matched lines=' + errors.length : 'PASS'
  if (problem) checks.run = 'FAIL ' + problem
  else if (exit !== 0) checks.run = 'FAIL Electron exit ' + exit
  const ok = !Object.values(checks).some(status => status.startsWith('FAIL'))
  return { ok, checks }
}

module.exports = { readCycle, parseResult }
