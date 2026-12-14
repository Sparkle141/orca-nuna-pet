// Load this before any app, fixture or asset initialization in every Electron
// main entry. A synchronous module load failure can reach showErrorBox directly.
const { app, dialog } = require('electron')
dialog.showErrorBox = (title, detail) => report(title, detail)
process.prependListener('uncaughtException', error => fatal('uncaughtException', error))
process.prependListener('unhandledRejection', error => fatal('unhandledRejection', error))

function report(source, error) {
  // A preview can replace or delete its profile. Keep a synchronous stderr
  // copy for the run log even if the profile isn't writable yet.
  try { require('node:fs').writeSync(2, source + ' ' + String(error?.stack || error) + '\n') } catch {}
  try { require('./native').errorLog(app.getPath('userData'))(error, source) } catch {}
}

function fatal(source, error) {
  report(source, error)
  process.exit(1)
}
