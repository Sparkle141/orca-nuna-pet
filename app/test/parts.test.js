const { test } = require('node:test')
const assert = require('node:assert/strict')
const { appearance, windowSize } = require('../src/appearance')
const { Motion, cues, syllables } = require('../src/motion')
const { layers, visible, poseRecipe, Blink, Spring, aim } = require('../src/pose')
const { atlas } = require('../scripts/atlas')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { PNG } = require('pngjs')
const v3 = require('../../design/parts-v3/parts.json')
const { poseLayers: layersV3 } = require('../../design/parts-v3/check.cjs')
const { faceV3, tabletDrop } = require('../src/pose-v3')

test('manifest resolves transforms parent first, draws in independent z order', () => {
  const { bones, draw } = layers({ ...v3, parts: v3.parts.slice().reverse() })
  assert.equal(draw.length, 96)
  assert.equal(draw[0].id, 'ponytail')
  assert.equal(draw.at(-1).id, 'fin')
  assert.equal(draw.filter(p => visible(p, v3.defaults)).length, 49)
  const seen = new Set()
  for (const part of bones) {
    if (part.parent) assert.ok(seen.has(part.parent))
    assert.equal(visible(part, v3.defaults), part.visible)
    seen.add(part.id)
  }
  for (const parent of ['unknown', 'ponytail']) {
    const invalid = structuredClone(v3)
    invalid.parts[0].parent = parent
    assert.throws(() => layers(invalid), /hierarchy/)
  }
})

test('the v3 atlas retains all layers and logical coordinates', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nuna-parts-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  atlas(dir)
  const file = path.join(dir, 'parts-v3')
  const manifest = JSON.parse(fs.readFileSync(file + '.json'))
  const image = PNG.sync.read(fs.readFileSync(file + '.png'))
  const scale = manifest.resolution
  const { draw } = layers(manifest)
  assert.deepEqual(draw.map(({ frame, ...part }) => part), v3.parts)
  for (const { id, frame } of draw) {
    const { x, y, u, v, width, height } = frame
    assert.ok(x >= 0 && y >= 0 && x + width <= v3.canvas.width && y + height <= v3.canvas.height)
    assert.ok((u + width) * scale <= image.width && (v + height) * scale <= image.height)
    let opaque = false
    for (let j = v * scale; j < (v + height) * scale && !opaque; j++) {
      for (let i = u * scale; i < (u + width) * scale; i++) {
        if (image.data[(j * image.width + i) * 4 + 3]) opaque = true
      }
    }
    assert.ok(opaque, id)
  }
})

test('v3 uses the authored layers, grip, eyes, mouth and pose matrices for every state', () => {
  assert.equal(v3.parts.length, 96)
  assert.equal(layersV3('idle').length, 49)
  const keys = ({ id, matrix }) => [id, matrix]
  for (const state of Object.keys(cues)) {
    const { draw, bones, defaults, replace } = poseRecipe(v3, state)
    const tablet = bones.find(p => p.id.startsWith('tablet'))
    if (state === 'night') assert.equal(tablet, undefined)
    else assert.equal(tablet.parent, replace.hand_R || 'hand_R')
    assert.equal(bones.find(p => p.id === 'skirt').parent, null)
    for (const glasses of [true, false]) {
      for (const blink of [0, 1]) {
        for (const mouth of [undefined, ...v3.toggles.mouth]) {
          const { switches } = faceV3(defaults, { mouth, tapAge: Infinity }, blink, glasses, v3.expressions)
          const overrides = { glasses: glasses ? 'on' : 'off' }
          if (mouth) overrides.mouth = mouth
          if (blink && defaults.eye_R === 'open') overrides.eye_R = overrides.eye_L = 'blink'
          assert.deepEqual(draw.filter(p => visible(p, switches)).map(keys), layersV3(state, overrides).map(keys))
        }
      }
    }
  }
})

test('v3 raised thumbs face inward and the limit release starts at the fingertips', () => {
  const placed = ({ matrix: [a, b, c, d, e, f] }, x, y) => [a * x + c * y + e, b * x + d * y + f]
  // Sample the thumb pads in the source layers, then check their placement
  // relative to the wrists after applying the authored pose matrices.
  for (const [state, x, y] of [['needs-you', 508, 296], ['done', 523, 284]]) {
    const hand = poseRecipe(v3, state).draw.find(p => p.id === 'hand_L_' + state)
    const image = PNG.sync.read(fs.readFileSync(path.resolve(__dirname, '../../design/parts-v3', hand.file)))
    assert.ok(image.data[(y * image.width + x) * 4 + 3] > 200, state)
    assert.ok(placed(hand, x, y)[0] < placed(hand, ...hand.pivot)[0], state)
  }
  const { draw } = poseRecipe(v3, 'limit')
  const tablet = draw.find(p => p.id === 'tablet')
  const hand = draw.find(p => p.id === 'hand_R_limit')
  const [cx, cy] = placed(tablet, 256, 607)
  const [wx, wy] = placed(hand, ...hand.pivot)
  const [tx, ty] = placed(tablet, 292, 555)
  const [fx, fy] = placed(hand, 259, 673)
  assert.ok(cx < wx - 25 && cy > wy + 95)
  assert.ok(Math.hypot(tx - fx, ty - fy) < 16)
})

test('the tablet accelerates for 480 ms, bounces once and stays on the ground', () => {
  assert.equal(tabletDrop(0.18).gravity, 0)
  assert.ok(Math.abs(tabletDrop(0.42).gravity - 0.25) < 1e-6)
  assert.equal(tabletDrop(0.66).gravity, 1)
  assert.equal(tabletDrop(0.66).lift, 0)
  assert.ok(tabletDrop(0.72).lift > 10)
  assert.deepEqual(tabletDrop(0.8), { drift: 1, gravity: 1, turn: 1, lift: 0 })
  assert.deepEqual(tabletDrop(60), tabletDrop(0.8))
})

test('all v3 faces rest closed, including held poses after the wave and cheer', () => {
  assert.equal(v3.defaults.mouth, 'closed')
  assert.deepEqual(v3.parts.filter(p => p.toggle === 'mouth' && p.visible).map(p => p.id), ['mouth_closed'])
  for (const expression of Object.values(v3.expressions)) assert.equal(expression.switches.mouth, 'closed')
  for (const state of Object.keys(cues)) {
    assert.equal(v3.poses[state].switches.mouth, 'closed')
    const { defaults } = poseRecipe(v3, state)
    const mouth = (age, tapAge = Infinity, mouth) =>
      faceV3(defaults, { age, tapAge, mouth }, 0, false, v3.expressions).switches.mouth
    assert.equal(mouth(0.2), state === 'needs-you' ? 'E' : state === 'done' ? 'A' : 'closed', state)
    assert.equal(mouth(0.2, Infinity, 'closed'), 'closed')
    assert.equal(mouth(state === 'done' ? 1.08 : 3.3), 'closed')
    assert.equal(mouth(10, 0.1), 'O')
    assert.equal(mouth(10, 0.8), 'A')
    assert.equal(mouth(10, 1.65), 'closed')
    assert.equal(mouth(10, 0.8, 'I'), 'I')
  }
})

test('v3 taps replace the expression and speech returns to a closed mouth', () => {
  const { defaults } = poseRecipe(v3, 'limit')
  const sample = input => faceV3(defaults, input, 0, false, v3.expressions)
  assert.equal(sample({ tapAge: 0.1 }).switches.mouth, 'O')
  assert.equal(sample({ tapAge: 0.8 }).switches.eye_L, 'happy')
  const mouths = []
  const motion = new Motion({ frame: input => mouths.push(sample(input).switches.mouth) })
  motion.mood('limit', 0)
  motion.say('아이우에오', 0)
  for (let i = 0; i < 6; i++) motion.update(0.05 + i * 0.21)
  assert.deepEqual(mouths, ['A', 'I', 'U', 'E', 'O', 'closed'])
})

test('only the built-in renderer is accepted and glasses remain optional', () => {
  const preset = { renderer: 'parts-v3', glasses: false }
  assert.deepEqual(appearance({}), preset)
  assert.deepEqual(appearance({ renderer: '../external', glasses: 'off' }), preset)
  assert.deepEqual(appearance({ renderer: 'unknown', glasses: true }), { ...preset, glasses: true })
  assert.deepEqual(windowSize(), { width: 232, height: 440 })
})

test('Hangul medial vowel mapping and punctuation pauses', () => {
  for (const line of ['아이우에오!', '아이우에오!'.normalize('NFD'), '강빛국게옷 ']) {
    assert.deepEqual(syllables(line), ['A', 'I', 'U', 'E', 'O', 'closed'])
  }
})

test('motion preserves the current state age and overlays a tap and speech', () => {
  let last
  const motion = new Motion({ frame: input => { last = input } })
  for (const state of ['idle', 'working', 'needs-you', 'waiting', 'done', 'limit', 'night']) {
    motion.mood(state, 0)
    motion.mood(state, 1)
    motion.update(1.5)
    assert.equal(last.age, 1.5)
    assert.equal(last.cue, cues[state])
  }
  motion.tap(2)
  motion.say('아오', 2)
  motion.update(2.05)
  assert.ok(last.tapAge < 0.46)
  assert.equal(last.mouth, 'A')
  motion.update(2.27)
  assert.equal(last.mouth, 'O')
  motion.say('', 2.28)
  motion.update(2.29)
  assert.equal(last.mouth, undefined)
  motion.update(2.8)
  assert.ok(last.tapAge < 1.65)
  motion.update(4)
  assert.ok(last.tapAge > 1.65)
  assert.equal(last.cue.sleep, true)
})

test('double blink, directional clamps and spring convergence at different frame rates', () => {
  const blink = new Blink(() => 0)
  assert.deepEqual([1, 2.1, 2.23, 2.43, 2.56, 2.77].map(t => blink.sample(t)), [0, 1, 0, 1, 0, 0])
  const range = { left: 0.6, right: 0.9 }
  assert.deepEqual(aim(-8, 3, range), { x: -0.6, y: 1 })
  assert.deepEqual(aim(9, -2, range), { x: 0.9, y: -1 })
  function simulate(fps) {
    const spring = new Spring()
    for (let i = 0; i < fps; i++) spring.step(1, 1 / fps, 35)
    return spring.value
  }
  assert.ok(Math.abs(simulate(16) - simulate(60)) < 0.002)
})

test('packaging includes only the built-in atlas, PixiJS and its license from generated assets', () => {
  const { build } = require('../package.json')
  assert.deepEqual(build.files.filter(file => file.startsWith('out/')).sort(),
    ['parts-v3.json', 'parts-v3.png', 'pixi.js-LICENSE.txt', 'pixi.min.js'].map(file => 'out/vendor/' + file))
})
