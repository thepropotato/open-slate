/**
 * Service worker: only what must survive the page being closed - the wallpaper
 * slideshow alarm, install-time setup, and on-demand LLM usage reads.
 */

import { CHATGPT } from '@/features/widgets/llm/chatgpt'
import { CLAUDE } from '@/features/widgets/llm/claude'
import { nextSlide } from '@/features/background/slideshow'
import { flushTracker, isFlushAlarm, registerTracker, syncTracker } from './tracker'

const SLIDESHOW_ALARM = 'wallpaper-slideshow'

registerTracker()

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    // Only a fresh install gets the first-run tour; an update finds no record and skips it.
    await chrome.storage.local.set({
      installedAt: Date.now(),
      onboarding: { stage: 'welcome', seed: true, tasks: [] },
    })
    await chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html') })
  }
  await syncSlideshowAlarm()
  await syncTracker()
})

chrome.runtime.onStartup.addListener(() => {
  void syncSlideshowAlarm()
  void syncTracker()
})

// The page writes settings; the worker only reacts to them.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && 'settings' in changes) void syncSlideshowAlarm()
})

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === SLIDESHOW_ALARM) void advanceSlideshow()
  if (isFlushAlarm(alarm.name)) void flushTracker()
})

interface SlideshowSettings {
  background?: {
    type?: string
    slideshow?: {
      intervalMinutes?: number
      onNewTab?: boolean
      shuffle?: boolean
      blobIds?: string[]
      urls?: string[]
    }
  }
}

async function readSettings(): Promise<SlideshowSettings> {
  const { settings } = await chrome.storage.local.get('settings')
  return (settings ?? {}) as SlideshowSettings
}

async function syncSlideshowAlarm(): Promise<void> {
  const settings = await readSettings()
  const active = settings.background?.type === 'slideshow'
  // Turning with the tab: the page picks as it opens, nothing to wake up for.
  if (!active || settings.background?.slideshow?.onNewTab) {
    await chrome.alarms.clear(SLIDESHOW_ALARM)
    return
  }
  const minutes = Math.max(1, settings.background?.slideshow?.intervalMinutes ?? 30)
  const existing = await chrome.alarms.get(SLIDESHOW_ALARM)
  if (existing && existing.periodInMinutes === minutes) return
  await chrome.alarms.create(SLIDESHOW_ALARM, { periodInMinutes: minutes, delayInMinutes: minutes })
}

/** The page reads `slideshowCursor` rather than deciding, so every tab agrees. */
async function advanceSlideshow(): Promise<void> {
  const settings = await readSettings()
  const slideshow = settings.background?.slideshow
  const count = (slideshow?.blobIds?.length ?? 0) + (slideshow?.urls?.length ?? 0)
  if (count <= 1) return

  const { slideshowCursor = 0 } = await chrome.storage.local.get('slideshowCursor')
  const current = typeof slideshowCursor === 'number' ? slideshowCursor : 0
  await chrome.storage.local.set({
    slideshowCursor: nextSlide(current, count, Boolean(slideshow?.shuffle)),
  })
}

/* LLM usage reader */

/**
 * Reads one LLM provider's usage on demand. The endpoint is session-authed, so the
 * fetch runs inside a tab on that origin via `chrome.scripting` and the browser
 * attaches the session; no cookie or token is ever read. An already-open tab is
 * borrowed, otherwise a background one is opened and closed again.
 */

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'usage:refresh') {
    void readProviderUsage(String(message.provider), message.quiet === true).then(sendResponse, (error: unknown) =>
      sendResponse({ ok: false, reason: describeError(error) }),
    )
    return true // keep the message channel open for the async response
  }
  if (message?.type === 'suggest:query') {
    void fetchSuggestions(String(message.url)).then(sendResponse, () => sendResponse({ ok: false }))
    return true
  }
  return
})

/**
 * Proxies a search-suggestion lookup. Fetching here rather than from the newtab
 * page means the request carries the extension's host permission, which the
 * engines' varying CORS policies otherwise make unreliable.
 */
async function fetchSuggestions(
  url: string,
): Promise<{ ok: true; terms: string[] } | { ok: false }> {
  let target: URL
  try {
    target = new URL(url)
  } catch {
    return { ok: false }
  }
  // Only ever call an origin the user has actually granted.
  if (target.protocol !== 'https:') return { ok: false }
  if (!(await chrome.permissions.contains({ origins: [`${target.origin}/*`] }))) {
    return { ok: false }
  }

  // Suggestions are worthless once the next keystroke lands; fail fast instead.
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 3000)
  try {
    const response = await fetch(target.toString(), {
      signal: abort.signal,
      credentials: 'omit',
      cache: 'no-store',
    })
    if (!response.ok) return { ok: false }
    const payload: unknown = await response.json()
    if (!Array.isArray(payload) || !Array.isArray(payload[1])) return { ok: false }
    return { ok: true, terms: payload[1].filter((t): t is string => typeof t === 'string') }
  } catch {
    return { ok: false }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Reads usage the least visible way that works: straight from the worker with the session's
 * cookies, then from a tab on the provider that is already open, and only for a refresh the
 * person asked for (`quiet` false) by opening one in the background. Automatic refreshes run on
 * every new tab, so they must never make a tab appear.
 */
async function readProviderUsage(
  providerId: string,
  quiet = false,
): Promise<{ ok: true; usage: unknown } | { ok: false; reason: string }> {
  const provider = [CLAUDE, CHATGPT].find((p) => p.id === providerId)
  if (!provider) return { ok: false, reason: `Unknown provider "${providerId}".` }

  const hostAllowed = await chrome.permissions.contains({
    permissions: ['tabs', 'scripting'],
    origins: provider.origins,
  })
  if (!hostAllowed) return { ok: false, reason: `Access to ${provider.host} has not been granted.` }

  const direct = await provider.fetchInPage(new URL(provider.tabUrl).origin).catch(() => undefined)
  if (direct && 'usage' in direct) return { ok: true, usage: direct.usage }

  const existing = (await chrome.tabs.query({ url: provider.origins[0] }))[0]
  if (!existing && quiet) {
    return { ok: false, reason: (direct && 'error' in direct && direct.error) || 'No usage data.' }
  }
  const tab = existing ?? (await chrome.tabs.create({ url: provider.tabUrl, active: false }))
  const opened = !existing

  try {
    if (opened) await waitForComplete(tab.id!)
    const [{ result } = { result: undefined }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id! },
      world: 'MAIN',
      func: provider.fetchInPage,
      args: [''],
    })
    const parsed = result as { usage: unknown } | { error: string } | undefined
    if (!parsed || 'error' in parsed) {
      return { ok: false, reason: (parsed as { error?: string })?.error ?? 'No usage data.' }
    }
    return { ok: true, usage: parsed.usage }
  } finally {
    // Only close what we opened.
    if (opened && tab.id != null) await chrome.tabs.remove(tab.id).catch(() => {})
  }
}

function waitForComplete(tabId: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      chrome.tabs.onUpdated.removeListener(listener)
      clearTimeout(timer)
      resolve()
    }
    const listener = (id: number, info: chrome.tabs.OnUpdatedInfo) => {
      if (id === tabId && info.status === 'complete') done()
    }
    chrome.tabs.onUpdated.addListener(listener)
    // Don't hang forever if the load event never fires.
    const timer = setTimeout(done, 15000)
  })
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not read usage.'
}
