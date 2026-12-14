// Run with Node. Resolve inputs and compile the Mac sampler before Electron starts.
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync, spawn } = require('node:child_process')
const { constants } = require('node:os')

function check(file) {
  const absolute = path.resolve(__dirname, '..', file)
  fs.accessSync(absolute, fs.constants.R_OK)
  return absolute
}

function launch(target, args) {
  if (!['app', 'm1-preview', 'm2-preview', 'm2-idle'].includes(target)) {
    throw Error('Unknown Electron entry')
  }
  check('src/startup.js')
  check('src/native.js')
  check('out/vendor/pixi.min.js')
  for (const file of ['src/main.js', 'src/index.html', 'src/pose-v3.js', 'src/lines.js',
    'src/lines.ko.json', 'src/lines.en.json', 'out/vendor/parts-v3.json', 'out/vendor/parts-v3.png']) check(file)
  if (target === 'm2-idle') {
    if (process.platform !== 'darwin') throw Error('Physical footprint sampling requires macOS')
    const source = check('scripts/footprint.c')
    const binary = path.resolve(__dirname, '../out/footprint')
    execFileSync('clang', [source, '-o', binary], { stdio: 'inherit' })
    fs.accessSync(binary, fs.constants.X_OK)
  }
  const entry = target === 'app' ? check('.') : check('scripts/' + target + '.js')
  const child = spawn(require('electron'), [entry, ...args], { stdio: 'inherit' })
  // npm or a supervisor can signal just this launcher. Stay alive until
  // Electron finishes shutting down and propagate its actual exit status.
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP']
  function forward(signal) {
    child.kill(process.platform === 'win32' && signal === 'SIGHUP' ? 'SIGTERM' : signal)
  }
  for (const signal of signals) process.on(signal, forward)
  child.on('error', error => {
    console.error(error)
    process.exitCode = 1
  })
  child.once('close', (code, signal) => {
    for (const name of signals) process.off(name, forward)
    if (code !== null && code >= 0) process.exitCode = code
    else if (signal) process.exitCode = 128 + constants.signals[signal]
  })
}

try {
  launch(process.argv[2], process.argv.slice(3))
} catch (error) {
  console.error(error)
  process.exitCode = 1
}
