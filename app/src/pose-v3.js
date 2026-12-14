// The seven authored poses already include the base expression and gaze.
// A blink or syllable should never reset the brow, arm or tablet switches.
const waveSeconds = 3.3, cheerSeconds = 1.08

function faceV3(defaults, { mouth, tapAge, age }, blink, glasses, expressions) {
  const tap = tapAge < 0.46 ? 'surprised' : tapAge < 1.65 ? 'happy' : null
  const switches = { ...defaults, ...expressions[tap]?.switches, glasses: glasses ? 'on' : 'off' }
  const open = 1 - blink
  if (open < 0.21 && switches.eye_R === 'open') switches.eye_R = switches.eye_L = 'blink'
  // Speech includes explicit closed beats for punctuation and syllable gaps.
  // The held wave and fist poses outlast their brief mouth reactions.
  if (mouth) switches.mouth = mouth
  else if (tap) switches.mouth = tap === 'surprised' ? 'O' : 'A'
  else if (defaults.pose === 'needs-you' && age < waveSeconds) switches.mouth = 'E'
  else if (defaults.pose === 'done' && age < cheerSeconds) switches.mouth = 'A'
  return { switches, open, tap }
}

// Positions are in the unscaled 720 × 1160 canvas. The tablet turns broadside
// and foreshortens as it lands inside the oval at the soles of the shoes.
function tabletDrop(age) {
  const fall = Math.max(0, Math.min(1, (age - 0.18) / 0.48))
  const bounce = Math.max(0, Math.min(1, (age - 0.66) / 0.12))
  return {
    drift: fall, gravity: fall * fall,
    turn: fall * fall * (3 - 2 * fall),
    lift: 4 * 11 * bounce * (1 - bounce)
  }
}

function dropTransition(joints, recipes) {
  // The loose night hand shares the wrist pivot and already includes its thumb.
  const hand = id => recipes[id].bones.find(part => part.id === 'hand_R_' + id)
  hand('limit').frame = hand('night').frame
  joints.hand_R_limit.sprite.texture = joints.hand_R_night.sprite.texture
  const sprites = Object.values(joints).map(j => j.sprite)
  const tablet = joints.tablet.sprite
  const raised = [joints.tablet_working.sprite, joints.tablet_waiting.sprite]
  const floor = new PIXI.Matrix(0.48, 0.31, -0.87, 0.08, 337, 1120)
  const mix = (a, b, t) => a + (b - a) * t
  function local(sprite) {
    sprite.transform.updateLocalTransform()
    return sprite.transform.localTransform
  }
  function release(age) {
    joints.thumb_R_limit.sprite.visible = false
    if (age <= 0.18) return
    const { drift, gravity, turn, lift } = tabletDrop(age)
    const x = tablet.texture.orig.width / 2
    const y = tablet.texture.orig.height / 2
    const m = local(tablet).clone()
    const center = m.apply({ x, y })
    for (const key of ['a', 'b', 'c', 'd']) m[key] = mix(m[key], floor[key], turn)
    m.tx = mix(center.x, floor.tx, drift) - m.a * x - m.c * y
    m.ty = mix(center.y, floor.ty, gravity) - m.b * x - m.d * y - lift
    tablet.transform.setFromMatrix(m)
  }

  let previous, from, exiting
  function before(state) {
    if (previous !== state) {
      exiting = previous === 'limit'
      from = undefined
      if (previous && (exiting || state === 'limit')) {
        // Snapshot the last displayed frame, including interrupted transitions.
        from = new Map()
        for (const sprite of sprites) {
          if (sprite.visible) from.set(sprite, { matrix: local(sprite).clone(), alpha: sprite.alpha })
        }
      }
      for (const sprite of sprites) sprite.alpha = 1
      previous = state
    }
    if (from) {
      for (const sprite of sprites) {
        sprite.visible = false
        sprite.alpha = 1
      }
    }
  }
  function after(state, age) {
    if (state === 'limit') release(age)
    if (!from) return
    const body = ease(age / 0.18)
    const prop = exiting ? ease(age / 0.3) : body
    if (prop === 1) {
      from = undefined
      return
    }
    for (const sprite of sprites) {
      const t = sprite === tablet || raised.includes(sprite) ? prop : body
      const old = from.get(sprite)
      if (!old) {
        sprite.alpha = t
      } else if (exiting && sprite === tablet && sprite.visible) {
        // The same sprite can't occupy both positions. Fade fully between them.
        if (t < 0.5) sprite.transform.setFromMatrix(old.matrix)
        sprite.alpha = t < 0.5 ? old.alpha * (1 - 2 * t) : 2 * t - 1
      } else if (!sprite.visible) {
        sprite.visible = true
        sprite.transform.setFromMatrix(old.matrix)
        sprite.alpha = old.alpha * (1 - t)
      } else {
        const m = local(sprite).clone()
        for (const key of ['a', 'b', 'c', 'd', 'tx', 'ty']) m[key] = mix(old.matrix[key], m[key], t)
        sprite.transform.setFromMatrix(m)
        sprite.alpha = mix(old.alpha, 1, t)
      }
    }
    // A raised screen is a separately painted perspective. Keep both views
    // centered on one moving prop for the short handoff to the base layer.
    if (!exiting) {
      const source = raised.find(sprite => from.has(sprite))
      if (source) {
        const center = sprite => local(sprite).apply({
          x: sprite.texture.orig.width / 2, y: sprite.texture.orig.height / 2
        })
        const a = center(source), b = center(tablet)
        source.x += (b.x - a.x) * prop
        source.y += (b.y - a.y) * prop
        tablet.x += (a.x - b.x) * (1 - prop)
        tablet.y += (a.y - b.y) * (1 - prop)
      }
    }
  }
  return { before, after }
}

function animateV3({ joints, move, paint, recipes }, rig) {
  const drop = dropTransition(joints, recipes)
  const blink = new Blink()
  const tail = new Spring(), lock = new Spring(), hem = new Spring(), card = new Spring()
  const tapBinds = {}
  for (const name of ['surprised', 'happy']) {
    const bind = tapBinds[name] = {}
    for (const { ids, matrix } of Object.values(rig.expressions[name].transforms)) {
      for (const id of ids) bind[id] = new PIXI.Matrix(...matrix)
    }
  }
  let x = 0, y = 0

  function frame(input, glasses) {
    const { state, now: t, dt, age, cue, tapAge } = input
    const recipe = recipes[state]
    const face = faceV3(recipe.defaults, input, blink.sample(t), glasses, rig.expressions)
    const { sin, cos, exp } = Math
    const focus = aim(input.x, input.y)
    const direct = face.tap || cue.call || cue.cheer || cue.sleep || cue.read
    const glance = cue.tilt ? pulse(age % 6, 1.3, 2.65, 0.4) : 0
    const ease = 1 - exp(-11 * dt)
    x += ((direct ? 0 : focus.x * (1 - glance)) - x) * ease
    y += ((direct ? 0 : focus.y * (1 - glance) + glance) - y) * ease

    const breath = sin(t * (cue.sleep ? 1.12 : 1.62))
    const sway = sin(t * 1.12)
    const cheer = cue.cheer ? pulse(age, 0, cheerSeconds, 0.4) : 0
    const wave = cue.call ? pulse(age, 0, waveSeconds, 0.38) * sin(8 * age) : 0
    const nod = cue.read ? pulse(age % 5.8, 1.36, 2.16, 0.36) : 0
    const startle = tapAge < 1 ? sin(11 * tapAge) * exp(-5 * tapAge) : 0
    const roll = 0.009 * sway + 0.007 * x + (cue.tilt ? 0.022 * sin(1.8 * age) : 0)
    const stretch = 1 + 0.011 * breath + 0.021 * cheer
    move('hoodie', 0, 0, roll, 1, stretch)
    const active = id => recipe.replace[id] || id
    // In waiting both hands share the torso motion, locking the two grips.
    move(active('arm_upper_L'), 0, 0, cue.tilt ? 0 : 0.008 * breath - 0.028 * cheer)
    move(active('arm_lower_L'), 0, 0, 0.093 * wave + 0.125 * cheer)
    // Keep the inward thumb readable even at the outer edge of the wave.
    const wrist = 0.16 * wave - 0.06 * wave * wave
    move(active('hand_L'), 0, 0, wrist - 0.065 * cheer)
    move(active('arm_lower_R'), 0, 0, cue.tilt ? 0 : 0.012 * sway - 0.032 * nod)
    const swing = card.step(-roll + 0.013 * breath - 0.043 * cheer + 0.008 * wave, dt, 54)
    move('lanyard', 0, 0, swing)
    move('card', 0, 0, 0.7 * swing + 0.026 * card.speed)
    const flutter = hem.step(-roll + 0.012 * breath - 0.04 * cheer, dt, 67)
    move('hood_back', 0, 0, -0.5 * flutter)
    move('hood', 0, 0, 0.22 * flutter)

    const angle = clamp(0.068 * x + 0.012 * sway - 0.046 * nod - 0.076 * startle, -0.14, 0.14)
    move('face', 3 * x, 3 * y + 4 * nod - 4 * startle, angle, 1, 1 / stretch)
    move('hair_back', -3 * x, -2 * y)
    move('bangs', 1.6 * x, y)
    move('glasses', 2 * x, y)
    move('cheeks', 2 * x, y)
    const drag = tail.step(angle + 0.023 * sway - 0.047 * cheer, dt, 36)
    move('ponytail', -2 * x, -y, -0.55 * angle + 0.41 * drag)
    const curl = lock.step(-0.63 * angle + 0.02 * cos(2.1 * t) + 0.07 * startle, dt, 87)
    for (const side of ['R', 'L']) {
      const sign = side === 'R' ? 1 : -1
      move('hem_' + side, 0, 0, flutter + sign * 0.016 * breath)
      move('side_hair_' + side, x, y, curl + sign * 0.012 * breath)
      move('brow_' + side, 2 * x, y)
      move('closed_happy_' + side, 2 * x, y)
      move('blink_' + side, 2 * x, y)
      // The painted blink lines straddle reference.eyeLine at y=186 and 180.
      const line = joints['blink_' + side].bone.pivot.y
      for (const name of ['white', 'iris', 'upper_lash', 'lower_lash', 'lid']) {
        const id = name + '_' + side
        const iris = name === 'iris'
        const offset = (line - joints[id].bone.pivot.y) * (1 - face.open)
        move(id, (iris ? 4.7 : 2) * x, y + offset + (iris ? 1.25 * y * face.open : 0), 0, 1, face.open)
      }
    }
    move('mouth_' + face.switches.mouth, 2 * x, 1.4 * y)
    drop.before(state)
    paint(face.switches, 91 * (drag - angle) + 4 * sin(1.9 * t), recipe, tapBinds[face.tap])
    drop.after(state, age)
  }
  return { frame, blink }
}

if (typeof module !== 'undefined') module.exports = { faceV3, tabletDrop }
