const fs = require('node:fs')
const path = require('node:path')

// Chromium accepts signed 32-bit integers. Even Math.round(-0.2) is rejected as -0.
function coordinate(value) {
  return Math.max(-2147483648, Math.min(2147483647, Math.round(value))) || 0
}

function errorLog(directory) {
  let last, time
  return (error, source) => {
    try {
      const detail = String(error?.stack || error).slice(0, 4096)
      if (last === detail && Date.now() - time < 60000) return
      last = detail
      time = Date.now()
      fs.appendFileSync(path.join(directory, 'main-errors.log'),
        new Date(time).toISOString() + ' ' + source + ' ' + detail + '\n', { mode: 0o600 })
    } catch {
      // A missing or unwritable log directory must not cause another exception.
    }
  }
}

module.exports = { coordinate, errorLog }
