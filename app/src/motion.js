const cues = {
  idle: {}, working: { read: true }, 'needs-you': { call: true }, waiting: { tilt: true },
  done: { cheer: true }, limit: {}, night: { sleep: true }
}

function syllables(text) {
  // Hangul medial vowel order from ㅏ through ㅣ. Keep spaces and punctuation as rests.
  const vowels = 'AEAEAEAEOAEEOUAEIUUII'
  return Array.from(text.normalize(), letter => {
    const n = letter.charCodeAt(0) - 0xac00
    if (n >= 0 && n < 11172) return vowels[Math.floor(n / 28) % 21]
    return /[a-z0-9]/i.test(letter) ? 'E' : 'closed'
  })
}

class Motion {
  state = 'idle'
  since = 0
  tapped = -Infinity
  line = []
  x = 0
  y = 0

  constructor(backend) {
    this.backend = backend
  }

  mood(state, now) {
    if (!Object.hasOwn(cues, state) || state === this.state) return
    this.state = state
    this.since = now
  }

  say(text, now) {
    this.line = syllables(text)
    this.start = now
    this.duration = Math.min(0.21, 7.9 / this.line.length)
  }

  tap(now) {
    this.tapped = now
  }

  update(now) {
    const cue = cues[this.state]
    const age = now - this.since
    const tapAge = now - this.tapped
    const beat = (now - this.start) / this.duration
    const mouth = this.line[Math.floor(beat)]
    this.backend.frame({
      state: this.state, cue, age, tapAge, now, dt: Math.min(0.25, now - (this.previous ?? now)),
      mouth: mouth && beat % 1 > 0.8 ? 'closed' : mouth, x: this.x, y: this.y
    })
    this.previous = now
  }
}

if (typeof module !== 'undefined') module.exports = { Motion, cues, syllables }
