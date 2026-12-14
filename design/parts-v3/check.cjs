// Node + pngjs 7. Run with --write only when updating the reference stack.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { version, parts, canvas, toggles, defaults, poses, expressions } = require('./parts.json')
const { width, height } = canvas
const byId = new Map(parts.map(p => [p.id, p]))
const identity = [1, 0, 0, 1, 0, 0]

function matricesFor({ transforms, switches }) {
  for (const [key, value] of Object.entries(switches)) assert(toggles[key].includes(value), key)
  const matrices = new Map()
  for (const { ids, matrix } of Object.values(transforms)) {
    assert(matrix.length === 6 && matrix.every(Number.isFinite))
    for (const id of ids) {
      assert(byId.has(id) && !matrices.has(id), id)
      matrices.set(id, matrix)
    }
  }
  return matrices
}

function poseLayers(name, overrides = {}) {
  const { replace, hide, switches } = poses[name]
  const active = { ...defaults, ...switches, ...overrides, pose: name }
  const skip = new Set([...Object.keys(replace), ...hide])
  const matrices = matricesFor(poses[name])
  return parts.filter(p => !skip.has(p.id) && (!p.toggle || p.state === active[p.toggle]))
    .sort((a, b) => a.z - b.z)
    .map(p => ({ ...p, parent: replace[p.parent] || p.parent, matrix: matrices.get(p.id) || identity }))
}

function read(file) {
  const { PNG } = require('pngjs')
  const image = PNG.sync.read(fs.readFileSync(path.join(__dirname, file)))
  assert.equal(image.width, width, file)
  assert.equal(image.height, height, file)
  assert.equal(image.colorType, 6, file)
  return image.data
}

function verifyRig() {
  assert.equal(version, 3)
  assert.equal(defaults.glasses, 'off')
  for (const key of ['id', 'file', 'z']) {
    assert.equal(new Set(parts.map(p => p[key])).size, parts.length, key)
  }
  for (const [key, values] of Object.entries(toggles)) assert(values.includes(defaults[key]))
  for (const expression of Object.values(expressions)) matricesFor(expression)
  const covered = new Set()
  for (const name of toggles.pose) {
    const selected = poseLayers(name)
    const chosen = new Set(selected.map(p => p.id))
    const { replace, hide } = poses[name]
    for (const [base, variant] of Object.entries(replace)) {
      assert(byId.has(base) && !chosen.has(base) && chosen.has(variant), variant)
      covered.add(variant)
    }
    for (const id of hide) assert(byId.has(id) && !chosen.has(id), id)
    for (const p of selected) assert(p.parent === null || chosen.has(p.parent), p.id)
    for (const side of ['L', 'R']) {
      for (const role of ['arm_upper_', 'arm_lower_', 'hand_']) {
        assert.equal(selected.filter(p => p.id.startsWith(role + side)).length, 1, name)
      }
    }
    assert.equal(selected.filter(p => p.id.startsWith('tablet')).length, name === 'night' ? 0 : 1, name)
  }
  const idle = poseLayers('idle')
  for (const p of parts) {
    const chain = new Set()
    for (let q = p; q; q = byId.get(q.parent)) {
      assert(!chain.has(q.id), q.id)
      chain.add(q.id)
      assert(q.parent === null || byId.has(q.parent), q.id)
    }
    const [x, y] = p.pivot
    assert(x >= 0 && x < width && y >= 0 && y < height, p.id)
    if (p.toggle) assert(toggles[p.toggle].includes(p.state), p.id)
    if (p.toggle === 'pose') assert(covered.has(p.id), p.id)
    assert.equal(p.visible, idle.some(q => q.id === p.id), p.id)
  }
}

// Straight RGBA source-over. Keep the alpha weights integral until rounding.
function overlay(dest, src) {
  for (let i = 0; i < src.length; i += 4) {
    const alpha = src[i + 3]
    if (!alpha) continue
    const top = 255 * alpha
    const bottom = (255 - alpha) * dest[i + 3]
    const total = top + bottom
    for (let k = i; k < i + 3; k++) {
      dest[k] = Math.round((src[k] * top + dest[k] * bottom) / total)
    }
    dest[i + 3] = Math.round(total / 255)
  }
}

function compare(stack, file) {
  const target = read('../sheets/v3/' + file)
  let changed = 0, alphaChanged = 0, maxChannelDelta = 0
  for (let i = 0; i < target.length; i += 4) {
    let delta = 0
    for (let k = i; k < i + 4; k++) delta = Math.max(delta, Math.abs(stack.data[k] - target[k]))
    if (delta) changed++
    if (stack.data[i + 3] !== target[i + 3]) alphaChanged++
    maxChannelDelta = Math.max(maxChannelDelta, delta)
  }
  console.log({ file, pixels: width * height, changed, alphaChanged, maxChannelDelta })
  assert.equal(changed, 0, file)
}

function verify() {
  const { PNG } = require('pngjs')
  verifyRig()
  const idle = poseLayers('idle')
  const glasses = poseLayers('idle', { glasses: 'on' })
  assert.deepEqual(glasses.filter(p => p.id !== 'glasses'), idle)
  assert.equal(glasses.length, idle.length + 1)
  for (const p of glasses) assert.deepEqual(p.matrix, identity, p.id)
  const off = new PNG({ width, height, fill: true })
  const on = new PNG({ width, height, fill: true })
  const selected = new Set(glasses.map(p => p.id))
  for (const part of [...parts].sort((a, b) => a.z - b.z)) {
    const src = read(part.file)
    let count = 0
    for (let i = 3; i < src.length; i += 4) if (src[i]) count++
    assert(count && count < width * height, part.id)
    if (selected.has(part.id)) overlay(on.data, src)
    if (part.visible) overlay(off.data, src)
  }
  console.log({ layers: parts.length, idle: idle.length, withGlasses: glasses.length, poses: toggles.pose.length })
  compare(off, 'front.png')
  compare(on, 'front-glasses.png')
  assert(!off.data.equals(on.data), 'Glasses are obscured')
  if (process.argv.includes('--write')) {
    fs.writeFileSync(path.join(__dirname, 'recomposed.png'), PNG.sync.write(off))
  }
  assert(off.data.equals(read('recomposed.png')), 'Stale recomposition')
}
if (require.main === module) verify()
module.exports = { poseLayers }
