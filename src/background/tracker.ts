import { DAY_PREFIX, ENABLED_KEY, KEEP_DAYS, dayKey, daysBack, emptyDay, trackableHost, type DayStats } from '@/core/stats/store'

/**
 * Time per site. A segment starts when a site becomes the focused tab of a focused window and
 * ends when anything changes that: another tab, another page, the window losing focus, the
 * person going idle. The open segment lives in session storage, because the worker is stopped
 * between events and must not lose it; a minute alarm banks it, so a crash loses a minute.
 */

const SEGMENT_KEY = 'stats:segment'
const FLUSH_ALARM = 'stats-flush'
const IDLE_SECONDS = 120
// One segment never counts for more than this: a sleep the idle detector missed is not browsing.
const MAX_SEGMENT_SECONDS = 15 * 60

interface Segment {
  host: string
  since: number
}

async function enabled(): Promise<boolean> {
  const stored = await chrome.storage.local.get(ENABLED_KEY)
  if (stored[ENABLED_KEY] !== true) return false
  return chrome.permissions.contains({ permissions: ['tabs', 'idle'] })
}

async function bank(host: string, seconds: number, visit: boolean, at = new Date()) {
  const key = DAY_PREFIX + dayKey(at)
  const stored = (await chrome.storage.local.get(key))[key] as DayStats | undefined
  const day = stored ?? emptyDay()
  if (seconds > 0) day.seconds[host] = Math.round((day.seconds[host] ?? 0) + seconds)
  if (visit) day.visits[host] = (day.visits[host] ?? 0) + 1
  await chrome.storage.local.set({ [key]: day })
  if (!stored) await prune(at)
}

async function prune(now: Date) {
  const keep = new Set(daysBack(KEEP_DAYS, now).map((day) => DAY_PREFIX + day))
  const all = Object.keys(await chrome.storage.local.get(null))
  const old = all.filter((key) => key.startsWith(DAY_PREFIX) && !keep.has(key))
  if (old.length) await chrome.storage.local.remove(old)
}

/** Closes the open segment, banking its time. */
async function close(now = Date.now()) {
  const segment = (await chrome.storage.session.get(SEGMENT_KEY))[SEGMENT_KEY] as Segment | undefined
  if (!segment) return
  await chrome.storage.session.remove(SEGMENT_KEY)
  const seconds = Math.min(MAX_SEGMENT_SECONDS, Math.max(0, (now - segment.since) / 1000))
  await bank(segment.host, seconds, false)
}

/** Re-reads what has focus now and starts a segment for it, if it is a site. */
async function refresh() {
  if (!(await enabled())) {
    await chrome.storage.session.remove(SEGMENT_KEY)
    return
  }
  const previous = (await chrome.storage.session.get(SEGMENT_KEY))[SEGMENT_KEY] as Segment | undefined
  const host = await focusedHost()
  if (previous && previous.host === host) return
  await close()
  if (!host) return
  await chrome.storage.session.set({ [SEGMENT_KEY]: { host, since: Date.now() } satisfies Segment })
  await bank(host, 0, true)
}

async function focusedHost(): Promise<string | null> {
  const state = await chrome.idle.queryState(IDLE_SECONDS)
  if (state !== 'active') return null
  const window = await chrome.windows.getLastFocused().catch(() => null)
  if (!window?.focused) return null
  const [tab] = await chrome.tabs.query({ active: true, windowId: window.id })
  return trackableHost(tab?.url)
}

/** Banks the open segment and restarts it, so a long stay on one site is saved as it goes. */
async function flush() {
  const segment = (await chrome.storage.session.get(SEGMENT_KEY))[SEGMENT_KEY] as Segment | undefined
  if (!segment) return refresh()
  const now = Date.now()
  // A segment that spans midnight is banked to the day it started; a minute's error at most.
  await bank(segment.host, Math.min(MAX_SEGMENT_SECONDS, (now - segment.since) / 1000), false, new Date(segment.since))
  await chrome.storage.session.set({ [SEGMENT_KEY]: { host: segment.host, since: now } satisfies Segment })
  await refresh()
}

let idleListening = false

function listenForIdle() {
  // `chrome.idle` exists only once the optional permission is granted.
  if (idleListening || !chrome.idle) return
  idleListening = true
  chrome.idle.setDetectionInterval(IDLE_SECONDS)
  chrome.idle.onStateChanged.addListener(() => void refresh())
}

/**
 * Called synchronously at the top of the worker: a stopped worker is woken only for listeners
 * registered in its first turn. Each one checks that stats are on before doing anything.
 */
export function registerTracker() {
  chrome.tabs.onActivated.addListener(() => void refresh())
  chrome.tabs.onUpdated.addListener((_id, change, tab) => {
    if (tab.active && change.url) void refresh()
  })
  chrome.windows.onFocusChanged.addListener(() => void refresh())
  listenForIdle()
  chrome.permissions.onAdded.addListener(() => {
    listenForIdle()
    void syncTracker()
  })
  chrome.permissions.onRemoved.addListener(() => void syncTracker())
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && ENABLED_KEY in changes) void syncTracker()
  })
}

/** Starts or stops the flush alarm and the open segment to match the switch and permissions. */
export async function syncTracker() {
  if (!(await enabled())) {
    await close()
    await chrome.alarms.clear(FLUSH_ALARM)
    return
  }
  if (!(await chrome.alarms.get(FLUSH_ALARM))) await chrome.alarms.create(FLUSH_ALARM, { periodInMinutes: 1 })
  await refresh()
}

export const isFlushAlarm = (name: string) => name === FLUSH_ALARM
export const flushTracker = () => flush()
