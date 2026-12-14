const fs = require('node:fs/promises')
const path = require('node:path')
const { atlas } = require('./atlas')

async function setup() {
  const vendor = path.resolve(__dirname, '../out/vendor')
  await fs.mkdir(vendor, { recursive: true })
  const pixi = path.resolve(__dirname, '../node_modules/pixi.js')
  await fs.copyFile(path.join(pixi, 'dist/browser/pixi.min.js'), path.join(vendor, 'pixi.min.js'))
  await fs.copyFile(path.join(pixi, 'LICENSE'), path.join(vendor, 'pixi.js-LICENSE.txt'))
  atlas(vendor)
}

setup().catch(error => {
  console.error(error)
  process.exitCode = 1
})
