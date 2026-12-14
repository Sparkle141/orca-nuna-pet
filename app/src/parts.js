// The transform tree and paint order are independent. A hand carries its tablet,
// for example, while the thumb and fingers draw on opposite sides of the screen.
function buildRig(rig, texture) {
  const root = new PIXI.Container()
  const { draw } = layers(rig)
  const joints = {}
  for (const part of draw) {
    const { u, v, width, height } = part.frame
    const region = new PIXI.Texture(texture.baseTexture, new PIXI.Rectangle(u, v, width, height))
    const tail = part.id === 'ponytail'
    const sprite = tail ? new PIXI.SimplePlane(region, 4, 10) : new PIXI.Sprite(region)
    root.addChild(sprite)
    const bone = new PIXI.Transform()
    bone.pivot.set(...part.pivot)
    bone.position.copyFrom(bone.pivot)
    joints[part.id] = { bone, sprite }
  }
  const recipes = {}
  for (const state of rig.toggles.pose) {
    const recipe = recipes[state] = poseRecipe(rig, state)
    const bind = {}
    for (const part of recipe.bones) {
      // Convert the absolute recipe to a relative bind once. At rest the
      // parent cancels out, so even the iris and tilted tablet draw once.
      const matrix = bind[part.id] = new PIXI.Matrix(...part.matrix)
      part.relative = part.parent ? bind[part.parent].clone().invert().append(matrix) : matrix
    }
  }
  function move(id, dx = 0, dy = 0, angle = 0, sx = 1, sy = 1) {
    const { bone } = joints[id]
    bone.position.set(bone.pivot.x + dx, bone.pivot.y + dy)
    bone.rotation = angle
    bone.scale.set(sx, sy)
  }
  const buffer = joints.ponytail.sprite.geometry.getBuffer('aVertexPosition')
  const rest = buffer.data.slice()
  let previous
  function paint(switches, bend, recipe, faceBind) {
    if (recipe !== previous) {
      for (const sprite of root.children) sprite.visible = false
      previous = recipe
    }
    for (let i = 0; i < rest.length; i += 2) {
      const row = Math.floor(i / 8) / 9
      buffer.data[i] = rest[i] + bend * row * row
    }
    buffer.update()
    for (const part of recipe.bones) {
      const { bone, sprite } = joints[part.id]
      const parent = part.parent ? joints[part.parent].bone : PIXI.Transform.IDENTITY
      bone.updateLocalTransform()
      // In v3 the direct children of face carry the expression in their
      // relative matrix. A tap replaces that matrix, preserving head tilt.
      const relative = faceBind && part.parent === 'face' ? faceBind[part.id] || PIXI.Matrix.IDENTITY : part.relative
      bone.worldTransform.copyFrom(parent.worldTransform).append(relative).append(bone.localTransform)
      sprite.visible = visible(part, switches)
      if (!sprite.visible) continue
      const m = bone.worldTransform
      sprite.transform.setFromMatrix(m)
      const { x, y } = part.frame
      sprite.x += m.a * x + m.c * y
      sprite.y += m.b * x + m.d * y
    }
  }
  return { root, joints, paint, move, recipes }
}

async function partsBackend() {
  const name = 'parts-v3'
  const file = '../out/vendor/' + name
  const rig = await (await fetch(file + '.json')).json()
  if (rig.version !== 3) throw Error('Unexpected rig version')
  const texture = await PIXI.Texture.fromURL(file + '.png')
  texture.baseTexture.setResolution(rig.resolution)
  const model = buildRig(rig, texture)
  const { root, joints } = model
  const { frame, blink } = animateV3(model, rig)
  let glasses = rig.defaults.glasses === 'on'
  const { width, height } = rig.canvas
  const faceFrame = rig.parts.find(p => p.id === 'face').frame
  root.pivot.set(width / 2, height / 2)
  return {
    root, name, eyeLine: rig.reference.eyeLine / height,
    frame(input) { frame(input, glasses) },
    blinking: now => now >= blink.next - 0.05,
    nextBlink: () => blink.next,
    glasses(value) { glasses = value },
    layout(w, h) {
      root.position.set(w / 2, h / 2)
      // Trim transparent side margins beyond the widest gesture.
      root.scale.set(Math.min(w / 610, h / height))
    },
    head(px, py) {
      const p = joints.face.sprite.toLocal(new PIXI.Point(px, py))
      // Map the trimmed sprite back to the 720 × 1160 canvas. Include
      // bangs and ears in the tap zone, but leave neck and ponytail out.
      const { crown, chin } = rig.reference
      const { x, y } = faceFrame
      return Math.hypot((p.x + x - width / 2) / 82, (p.y + y - (crown + chin) / 2) / 84) < 1
    }
  }
}
