const { execFile } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

function defaultCLI() {
  if (process.platform === 'darwin') return '/Applications/Orca.app/Contents/Resources/bin/orca'
  const roots = [process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs'),
    process.env.ProgramFiles].filter(Boolean)
  return roots.map(root => path.join(root, 'Orca', 'resources', 'bin', 'orca.exe'))
    .find(file => fs.existsSync(file)) || 'orca.exe'
}

// Closed argument grammar. No renderer input, generic command strings, shells or extra flags.
function argumentsFor(kind, bot) {
  if (kind === 'bots' && bot === undefined) return ['bot', 'list', '--json']
  if (typeof bot !== 'string' || !bot.trim() || /^-|\0/.test(bot)) throw Error('Invalid bot')
  switch (kind) {
    case 'items':
    case 'probe':
      return ['bot', 'item', 'list', '--bot', bot, '--json', '--limit', kind === 'probe' ? '1' : '100']
    case 'details':
      return ['bot', 'work', 'list', '--bot', bot, '--json']
    default: throw Error('Refusing unsupported Orca command')
  }
}

function readCLI(file, kind, bot) {
  const args = argumentsFor(kind, bot)
  const env = { ...process.env }
  for (const key of ['ORCA_CLI_COMMAND', 'ORCA_ENVIRONMENT', 'ORCA_PAIRING_CODE']) delete env[key]
  return new Promise((resolve, reject) => {
    execFile(file, args, { timeout: 10000, killSignal: 'SIGKILL', maxBuffer: 32 * 1024 * 1024,
      shell: false, windowsHide: true, env }, (error, stdout) => {
      if (error) {
        // Some CLI failures put the sign-in status in JSON on stdout only.
        try { error.orca = JSON.parse(stdout).error } catch {}
        return reject(error)
      }
      try { resolve(JSON.parse(stdout)) } catch (err) { reject(err) }
    })
  })
}

function worker(bot, row, number) {
  const id = row.latest || row.ref || row.dispatchId || row.id
  if (!id || typeof id !== 'string') throw Error('Missing dispatch id')
  const limited = /usage[_ -]?limit|rate[_ -]?limit|quota[_ -]?exceeded/i.test(row.reason || '')
  return { bot, id, number, title: row.title || bot, agent: row.agent || '—',
    model: row.model || '모델 미제공', start: row.startedAt, end: row.settledAt,
    status: row.idle ? 'idle' : limited ? 'limit' : row.state }
}

function itemsFor(bot, rows) {
  const workers = new Map()
  const items = rows.map(item => {
    if (!Number.isSafeInteger(item.number) || typeof item.title !== 'string' ||
        typeof item.status !== 'string') throw Error('Bad item')
    for (const link of item.links || []) {
      if (link.kind !== 'dispatch') continue
      const row = worker(bot, link, item.number)
      workers.set(row.id, row)
    }
    return { number: item.number, status: item.status, bot, title: item.title,
      start: item.lastActivityAt || item.updatedAt || item.createdAt }
  })
  return { items, workers }
}

const latestFirst = (a, b) => (b.end || b.start || 0) - (a.end || a.start || 0)
const failed = status => ['failed', 'limit', 'usage_limit', 'rate_limit'].includes(status)
const minute = 60000

class Reader {
  bots = new Map()
  history = new Map()
  nextBots = -Infinity
  nextCall = -Infinity
  nextProbe = -Infinity
  nextDetails = -Infinity
  errors = 0
  ready = false
  busy = false

  constructor(read) {
    this.read = read
  }

  open(now) {
    this.panel = now >= this.nextDetails
  }

  close() {
    this.panel = false
  }

  wake() {
    for (const entry of this.bots.values()) entry.due = 0
    this.nextProbe = 0
  }

  plan(now) {
    if (now >= this.nextBots) return ['bots']
    const entries = [...this.bots.values()].sort((a, b) => a.due - b.due)
    if (!entries.length) return
    if (this.panel && now >= this.nextDetails) {
      const live = entry => [...entry.workers.values()].filter(w => w.status === 'working').length
      const target = entries.sort((a, b) => live(b) - live(a) || a.detailAt - b.detailAt)[0]
      return ['details', target.bot]
    }
    const first = entries[0]
    if (first.due <= now) {
      // A one-row list is already complete for a bot with zero or one open item.
      return [first.small ? 'probe' : 'items', first.bot]
    }
    if (now >= this.nextProbe) {
      const target = entries.sort((a, b) => a.checked - b.checked)[0]
      return ['probe', target.bot]
    }
  }

  async tick(now) {
    if (this.busy || now < this.nextCall) return
    const job = this.plan(now)
    if (!job) return
    const [kind, bot] = job
    this.busy = true
    this.nextCall = now + 5000
    if (kind === 'bots') this.nextBots = now + 10 * minute
    if (kind === 'details') {
      this.panel = false
      this.nextDetails = now + 2 * minute
    }
    if (kind === 'probe') this.nextProbe = now + 15000
    try {
      const data = await this.read(kind, bot)
      if (data?.ok !== true || !data.result) throw Error('No response')
      if (kind === 'bots') this.catalog(data.result)
      else this.accept(kind, bot, data.result, now)
      this.errors = 0
    } catch {
      this.errors++
      this.nextCall = now + Math.min(5 * minute, 15000 * 2 ** (this.errors - 1))
      const entry = this.bots.get(bot)
      if (entry) entry.due = this.nextCall
    } finally {
      this.busy = false
    }
    return true
  }

  catalog(result) {
    const next = new Map()
    for (const { name } of result.bots) {
      argumentsFor('items', name)
      next.set(name, this.bots.get(name) || { bot: name, due: 0, checked: 0,
        items: [], workers: new Map(), details: [], detailAt: -Infinity })
    }
    this.bots = next
    this.ready = !next.size || [...next.values()].some(b => b.loaded)
    this.partial = Boolean(result.unreachable?.length)
  }

  accept(kind, bot, result, now) {
    if (result.botName !== bot || !Array.isArray(result.items)) throw Error('Wrong bot or format')
    const entry = this.bots.get(bot)
    if (kind === 'details') {
      entry.details = result.items.map(row => worker(bot, row))
        .filter(row => !entry.workers.has(row.id))
      entry.detailAt = now
      return
    }
    const { items, workers } = itemsFor(bot, result.items)
    const top = result.items[0]
    const stamp = JSON.stringify([top?.number, top?.version, top?.lastActivityAt, result.counts,
      top?.links?.filter(l => l.kind === 'dispatch').map(l => [l.latest || l.ref, l.state])])
    entry.checked = now
    if (kind === 'probe' && result.nextCursor) {
      if (stamp !== entry.stamp || entry.due <= now) {
        entry.small = false
        entry.due = 0
      }
      return
    }

    const done = result.counts?.done || 0
    let success = entry.loaded && done > entry.done
    entry.details = entry.details.filter(row => !workers.has(row.id))
    for (const row of workers.values()) {
      const prior = entry.workers.get(row.id)
      const changed = prior ? row.status !== prior.status : entry.loaded && (!row.end || row.end > entry.readAt)
      if (row.status === 'completed') {
        this.history.set(row.id, row)
        if (changed) success = true
      } else this.history.delete(row.id)
      // Historical failures must not permanently hide live activity.
      const current = !entry.loaded && (!row.end || row.end > now - minute)
      if (failed(row.status) && (changed || current)) {
        this.limitUntil = now + minute
        this.limitBot = bot
      }
    }
    if (success) {
      this.doneUntil = now + 10000
      this.doneBot = bot
    }
    const recent = [...this.history.values()].sort(latestFirst).slice(0, 5)
    this.history = new Map(recent.map(row => [row.id, row]))
    Object.assign(entry, { loaded: true, stamp, items, workers, done, readAt: now,
      due: now + minute, small: items.length <= 1, truncated: Boolean(result.nextCursor) })
    this.ready = true
  }

  report(now) {
    const entries = [...this.bots.values()]
    const items = entries.flatMap(entry => entry.items)
    const workers = new Map(this.history)
    for (const entry of entries) {
      if (now - entry.detailAt < 2 * minute) {
        for (const row of entry.details) if (!workers.has(row.id)) workers.set(row.id, row)
      }
      for (const [id, row] of entry.workers) workers.set(id, row)
    }
    const rows = [...workers.values()]
    return {
      needs: items.filter(row => row.status === 'needs_you').sort(latestFirst),
      waiting: items.filter(row => row.status === 'waiting').sort(latestFirst),
      live: rows.filter(row => row.status === 'working').sort(latestFirst),
      finished: rows.filter(row => row.status === 'completed').sort(latestFirst).slice(0, 5),
      doneUntil: this.doneUntil, doneBot: this.doneBot,
      limitUntil: this.limitUntil, limitBot: this.limitBot,
      offline: this.errors > 0, partial: this.partial || entries.some(e => e.truncated),
      loaded: entries.filter(e => e.loaded).length, total: entries.length
    }
  }
}

module.exports = { Reader, defaultCLI, readCLI, argumentsFor }
