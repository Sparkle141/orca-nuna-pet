function layers({ canvas, parts, toggles, defaults }) {
  if (!(canvas.width > 0 && canvas.height > 0 && parts.length)) throw Error('Invalid rig')
  const nodes = new Map(parts.map(part => [part.id, part]))
  if (nodes.size !== parts.length) throw Error('Duplicate layer')
  const bones = new Set()
  const visiting = new Set()
  function visit(part) {
    if (bones.has(part)) return
    if (!part || visiting.has(part)) throw Error('Invalid parent hierarchy')
    visiting.add(part)
    if (part.parent) visit(nodes.get(part.parent))
    if (!Number.isFinite(part.z) || part.pivot.length !== 2 || !part.pivot.every(Number.isFinite) ||
        (part.toggle && !toggles[part.toggle]?.includes(part.state))) throw Error('Invalid part ' + part.id)
    bones.add(part)
  }
  parts.forEach(visit)
  for (const [key, values] of Object.entries(toggles)) {
    if (!values.includes(defaults[key])) throw Error('Invalid default ' + key)
  }
  return { bones: [...bones], draw: parts.slice().sort((a, b) => a.z - b.z) }
}

function visible(part, switches) {
  return !part.toggle || switches[part.toggle] === part.state
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v))
}

function ease(t) {
  const u = clamp(t, 0, 1)
  return u * u * (3 - 2 * u)
}

function pulse(t, start, end, ramp) {
  return ease((t - start) / ramp) * ease((end - t) / ramp)
}

class Blink {
  constructor(random = Math.random) {
    this.random = random
    this.next = 2 + random() * 3
  }

  sample(t) {
    const age = t - this.next
    if (age < 0) return 0
    if (age < 0.22) return Math.min(1, age / 0.065, (0.22 - age) / 0.095)
    this.double = !this.double && this.random() < 0.16
    this.next = t + (this.double ? 0.105 : 2.2 + this.random() * 4.1)
    return 0
  }
}

// Small bounded substeps keep the damped springs stable even on a slow frame.
class Spring {
  value = 0
  speed = 0

  step(target, dt, stiffness) {
    const count = Math.ceil(dt * 120)
    const damping = Math.sqrt(stiffness) * 0.84
    for (let i = 0; i < count; i++) {
      this.speed += ((target - this.value) * stiffness - damping * this.speed) * dt / count
      this.value += this.speed * dt / count
    }
    return this.value
  }
}

const turn = { left: 0.84, right: 1 }
function aim(x, y, range = turn) {
  return { x: Math.max(-1, Math.min(1, x)) * (x < 0 ? range.left : range.right),
    y: Math.max(-1, Math.min(1, y)) }
}

// The art supplies final canvas matrices, including special eye and tablet
// transforms. Keep every face switch available for speech, blinks and taps.
function poseRecipe(rig, name) {
  const { replace, hide, transforms, switches } = rig.poses[name]
  const skip = new Set([...Object.keys(replace), ...hide])
  const matrices = new Map()
  for (const { ids, matrix } of Object.values(transforms)) {
    if (matrix.length !== 6 || !matrix.every(Number.isFinite)) throw Error('Invalid pose matrix')
    for (const id of ids) matrices.set(id, matrix)
  }
  const parts = rig.parts.filter(p => !skip.has(p.id) && (p.toggle !== 'pose' || p.state === name))
    .map(p => ({
      ...p,
      // Keep the feet planted, and let the active hand carry the shared tablet.
      parent: p.id === 'skirt' ? null : replace[p.parent] || p.parent,
      matrix: matrices.get(p.id) || [1, 0, 0, 1, 0, 0]
    }))
  const { bones, draw } = layers({ ...rig, parts })
  return { bones, draw, defaults: { ...rig.defaults, ...switches, pose: name }, replace }
}

if (typeof module !== 'undefined') module.exports = { layers, visible, poseRecipe, Blink, Spring, aim }
