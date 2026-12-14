const { defaults, preferences } = require('./lines')

function particle(name, pair) {
  const end = String(name).normalize().trim().at(-1) || ''
  const n = end.charCodeAt(0) - 0xac00
  const final = n >= 0 && n < 11172 ? n % 28 !== 0 : /[LMNR013678]/i.test(end)
  return pair.split('/')[final ? 0 : 1]
}

function format(template, bot = '', userName = '') {
  // One pass keeps replacement syntax and placeholders in either name literal.
  return template.replace(/\{(bot|name)\}(이\/가|은\/는|을\/를|과\/와|아\/야)?/g, (_, key, pair) => {
    const value = key === 'bot' ? bot : userName
    return value + (pair && value ? particle(value, pair) : '')
  })
}

function line(key, settings, lines, bot, hour) {
  const { language, userName } = preferences(settings)
  const entry = (lines ?? defaults[language])[key]
  const variant = userName ? entry.named : entry.anonymous
  const template = Array.isArray(variant) ? variant[hour < 6 || hour >= 22 ? 2 : hour < 12 ? 0 : 1] : variant
  return format(template, bot, userName)
}

function greeting(event, hour, settings = {}, lines) {
  return line(event, settings, lines, undefined, hour)
}

function quietAt(range, hour) {
  if (!range) return false
  const [start, end] = range
  return start > end ? hour >= start || hour < end : hour >= start && hour < end
}

function mood(report, now) {
  const hour = new Date(now).getHours()
  if (report.needs.length) return 'needs-you'
  if (hour >= 1 && hour < 6) return 'night'
  if (report.limitUntil > now) return 'limit'
  if (report.doneUntil > now) return 'done'
  if (report.live.length) return 'working'
  if (report.waiting.length) return 'waiting'
  return 'idle'
}

// Run independently of CLI reads so timers, greetings and quiet hours work offline.
class Speech {
  lastNeed = -Infinity
  until = 0

  greet(event, now, settings, lines) {
    const hour = new Date(now).getHours()
    if (settings.mute || quietAt(settings.quiet, hour)) return
    this.until = now + 8000
    return greeting(event, hour, settings, lines)
  }

  update(report, now, settings, lines) {
    const state = mood(report, now)
    if (settings.mute || quietAt(settings.quiet, new Date(now).getHours()) || report.offline) {
      this.until = 0
      this.previous = state
      return
    }
    if (now < this.until && state !== 'needs-you') return
    if (state === 'needs-you') {
      if (now - this.lastNeed < 1800000) {
        this.previous = state
        return
      }
      this.lastNeed = now
    } else if (state === this.previous || (!this.previous && state === 'idle')) {
      this.previous = state
      return
    }
    this.previous = state
    const bot = { 'needs-you': report.needs[0]?.bot, working: report.live[0]?.bot,
      waiting: report.waiting[0]?.bot, done: report.doneBot, limit: report.limitBot }[state]
    this.until = now + 8000
    return line(state, settings, lines, bot)
  }
}

module.exports = { particle, format, greeting, quietAt, mood, Speech }
