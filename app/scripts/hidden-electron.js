const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

// The caller owns the temporary bundle directory and removes it after exit.
module.exports = function hiddenElectron(bundle) {
  // Avoid Electron's automatic binary download and its unbounded install time.
  const pkg = path.dirname(require.resolve('electron'))
  const binary = path.join(pkg, 'dist', fs.readFileSync(path.join(pkg, 'path.txt'), 'utf8').trim())
  fs.accessSync(binary, fs.constants.X_OK)
  if (process.platform !== 'darwin') return binary

  // The development binary registers with the Dock before JS can call hide().
  // Give only this launch an LSUIElement bundle. Leave node_modules untouched.
  const contents = path.dirname(path.dirname(binary))
  const dest = path.join(bundle, 'Contents')
  const exe = path.join(dest, 'MacOS', 'Electron')
  fs.cpSync(contents, dest, { recursive: true, verbatimSymlinks: true, mode: fs.constants.COPYFILE_FICLONE })
  const plist = path.join(dest, 'Info.plist')
  execFileSync('/usr/bin/plutil', ['-replace', 'LSUIElement', '-bool', 'YES', plist], { timeout: 3000 })
  return exe
}
