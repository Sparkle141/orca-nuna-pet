const fs = require('node:fs')
const path = require('node:path')
const defaults = { ko: require('./lines.ko.json'), en: require('./lines.en.json') }

function preferences({ userName, language }) {
  return {
    userName: typeof userName === 'string' ? userName.trim() : '',
    language: language === 'en' ? 'en' : 'ko'
  }
}

function mergeLines(base, overrides) {
  const object = value => value && typeof value === 'object' && !Array.isArray(value)
  const text = value => typeof value === 'string' && value.trim()
  if (!object(overrides)) throw Error('Expected a lines object')
  if (Object.hasOwn(overrides, 'language') && !['ko', 'en'].includes(overrides.language)) {
    throw Error('Unknown lines language')
  }
  const result = { ...base }
  for (const [key, entry] of Object.entries(overrides)) {
    if (key === 'language') continue
    if (!Object.hasOwn(base, key) || !object(entry)) throw Error('Invalid line key or entry')
    result[key] = { ...base[key] }
    for (const [variant, value] of Object.entries(entry)) {
      if (!Object.hasOwn(base[key], variant)) throw Error('Invalid line variant')
      const timed = Array.isArray(base[key][variant])
      if (timed ? !Array.isArray(value) || value.length !== 3 || !value.every(text) : !text(value)) {
        throw Error('Expected a line or three time-of-day greetings')
      }
      result[key][variant] = value
    }
  }
  return overrides.language && overrides.language !== base.language ? base : result
}

// Watch the path, including when an editor replaces the file via a rename.
function lineFile(directory, settings, logError, notify) {
  const file = path.join(directory, 'lines.json')
  let lines, notice
  function problem(message, error) {
    // JSON.parse errors can include private fragments from the user's file.
    logError(error instanceof SyntaxError ? 'Invalid JSON' : error, 'lines.json')
    notice = message
  }
  function reload() {
    notice = ''
    lines = defaults[settings.language]
    try {
      const source = fs.readFileSync(file, 'utf8')
      lines = mergeLines(lines, JSON.parse(source))
    } catch (error) {
      if (error.code !== 'ENOENT') problem('문구 파일을 읽을 수 없어 기본 문구를 사용해요.', error)
    }
    notify(notice)
  }
  function reveal(show) {
    try {
      try {
        fs.writeFileSync(file, JSON.stringify(defaults[settings.language], null, 2) + '\n',
          { flag: 'wx', mode: 0o600 })
      } catch (error) {
        if (error.code !== 'EEXIST') throw error
      }
      show(file)
    } catch (error) {
      problem('문구 파일을 열 수 없어요.', error)
      notify(notice)
    }
  }
  reload()
  fs.watchFile(file, { persistent: false, interval: 500 }, reload)
  return {
    get lines() { return lines },
    get notice() { return notice },
    reload, reveal, close: () => fs.unwatchFile(file, reload)
  }
}

module.exports = { defaults, preferences, mergeLines, lineFile }
