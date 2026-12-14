window.addEventListener('error', e => pet.log(String(e.error?.stack || e.message)))
window.addEventListener('unhandledrejection', e => pet.log(String(e.reason)))

async function start() {
  const density = () => Math.min(devicePixelRatio, 1.5)
  const app = new PIXI.Application({
    width: innerWidth, height: innerHeight, resolution: density(), autoDensity: true,
    backgroundAlpha: 0, antialias: false, autoStart: false
  })
  app.renderer.plugins.interaction.useSystemTicker = false
  // Input goes through the DOM handlers and the single alpha sample below.
  app.renderer.plugins.interaction.removeEvents()
  document.body.append(app.view)
  const epoch = performance.now()
  const time = () => (performance.now() - epoch) / 1000
  const backend = await partsBackend()
  const motion = new Motion(backend)
  app.stage.addChild(backend.root)
  function layout() {
    app.renderer.resolution = density()
    app.renderer.resize(innerWidth, innerHeight)
    backend.layout(innerWidth, innerHeight)
  }

  backend.glasses((await pet.settings()).glasses)
  pet.onSettings(settings => { backend.glasses(settings.glasses); wake() })
  layout()
  window.addEventListener('resize', layout)
  // Wake immediately on interaction instead of waiting for a slow breath frame.
  function wake() {
    clearTimeout(timer)
    if (!document.hidden) timer = setTimeout(draw, 0)
  }
  pet.onMood(state => {
    motion.mood(state, time())
    // Begin the handoff on the current frame, even during slow idle.
    if (state === 'limit' && !document.hidden) {
      clearTimeout(timer)
      draw()
    } else wake()
  })
  pet.onLine(text => { motion.say(text, time()); wake() })

  let x = -1, y = -1, opaque = false, activeUntil = 0
  pet.onCursor((cx, cy) => {
    x = cx
    y = cy
    if (x >= 0 && y >= 0 && x < innerWidth && y < innerHeight) {
      if (time() > activeUntil) wake()
      activeUntil = time() + 0.25
    }
    const eye = backend.eyeLine ?? 0.2
    const distance = Math.max(innerHeight * 0.55, Math.hypot(x - innerWidth / 2, y - innerHeight * eye))
    motion.x = (x - innerWidth / 2) / distance
    motion.y = (y - innerHeight * eye) / distance
  })

  const gl = app.renderer.gl
  const pixel = new Uint8Array(4)
  let timer
  function draw() {
    const now = time()
    motion.update(now)
    app.render()
    // Read just the pointer pixel before WebGL discards the frame.
    let hit = false
    if (x >= 0 && y >= 0 && x < innerWidth && y < innerHeight && backend.root.getBounds(true).contains(x, y)) {
      const px = Math.floor(x * gl.drawingBufferWidth / innerWidth)
      const py = gl.drawingBufferHeight - 1 - Math.floor(y * gl.drawingBufferHeight / innerHeight)
      gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      // Ignore the very faint antialiasing fringe around the new hair and jacket.
      hit = pixel[3] > 8
    }
    if (hit !== opaque) pet.opaque(opaque = hit)
    const cue = cues[motion.state]
    const active = now - motion.tapped < 2 || now - motion.since < (cue.call ? 3.4 : 2.3) ||
      now - motion.start < motion.line.length * motion.duration
    const tracking = now < activeUntil || cue.tilt || cue.read
    const fps = active ? 30 : backend.blinking?.(now) ? 20 : tracking ? 15 : 5
    // A blink can be shorter than the slowest idle interval.
    const untilBlink = (backend.nextBlink?.() ?? Infinity) - now
    const delay = untilBlink > 0 ? Math.min(1 / fps, untilBlink) : 1 / fps
    if (!document.hidden) timer = setTimeout(draw, 1000 * delay)
  }
  document.addEventListener('visibilitychange', () => {
    clearTimeout(timer)
    if (!document.hidden) draw()
  })

  let head = false
  app.view.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return
    app.view.setPointerCapture(event.pointerId)
    head = backend.head(event.clientX, event.clientY)
    pet.grab(event.clientX, event.clientY)
  })
  app.view.addEventListener('pointerup', async event => {
    if (event.button !== 0 || !event.isPrimary) return
    if (await pet.release() && head) {
      motion.tap(time())
      wake()
    }
  })
  app.view.addEventListener('pointercancel', () => pet.release(true))
  app.view.addEventListener('wheel', event => {
    event.preventDefault()
    pet.zoom(-event.deltaY * (event.deltaMode === 0 ? 0.002 : 0.04))
  }, { passive: false })
  draw()
  pet.ready()
}

start().catch(error => pet.failed(String(error)))
