const fs = require('node:fs')
const path = require('node:path')
const { PNG } = require('pngjs')

// Keep the full-canvas coordinate system. Only store the nonempty texels on the GPU.
function crop(file, canvas) {
  const png = PNG.sync.read(fs.readFileSync(file))
  const { width, height, data } = png
  if (width !== canvas.width || height !== canvas.height) throw Error('Wrong canvas ' + file)
  let x = width, y = height, right = 0, bottom = 0
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      if (!data[(j * width + i) * 4 + 3]) continue
      x = Math.min(x, i)
      y = Math.min(y, j)
      right = Math.max(right, i + 1)
      bottom = j + 1
    }
  }
  if (!right) throw Error('Empty layer ' + file)
  x -= x % 2
  y -= y % 2
  right += right % 2
  bottom += bottom % 2
  const tile = new PNG({ width: right - x, height: bottom - y })
  PNG.bitblt(png, tile, x, y, tile.width, tile.height, 0, 0)
  return { x, y, tile }
}

function atlas(destination) {
  const name = 'parts-v3'
  const folder = path.resolve(__dirname, '../../design', name)
  const rig = JSON.parse(fs.readFileSync(path.join(folder, 'parts.json')))
  if (rig.version !== 3) throw Error('Wrong manifest version')
  const tiles = rig.parts.map(part => ({ part, ...crop(path.join(folder, part.file), rig.canvas) }))
  const width = 2048
  let u = 2, v = 2, row = 0
  for (const { part, x, y, tile } of tiles.sort((a, b) => b.tile.height - a.tile.height)) {
    if (u + tile.width + 2 > width) {
      u = 2
      v += row + 4
      row = 0
    }
    part.frame = { x, y, u, v, width: tile.width, height: tile.height }
    row = Math.max(row, tile.height)
    u += tile.width + 4
  }
  const image = new PNG({ width, height: v + row + 2, fill: true })
  for (const { part: { frame }, tile } of tiles) {
    PNG.bitblt(tile, image, 0, 0, frame.width, frame.height, frame.u, frame.v)
  }
  rig.resolution = 1
  fs.writeFileSync(path.join(destination, name + '.png'), PNG.sync.write(image))
  fs.writeFileSync(path.join(destination, name + '.json'), JSON.stringify(rig))
  console.log(name, tiles.length, 'layers ready', image.width, image.height)
}

module.exports = { atlas }
