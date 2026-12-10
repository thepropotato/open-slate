/**
 * Browsing stats: seconds and visits per site per day, written by the service worker's tracker
 * and read by the Stats view. Only a site's host is ever stored - never a path, a title or
 * anything on the page - and only in `chrome.storage.local`, on this device.
 */

export const ENABLED_KEY = 'stats:enabled'
export const DAY_PREFIX = 'stats:day:'
/** Days kept; older days are dropped as new ones are written. */
export const KEEP_DAYS = 90

export interface DayStats {
  /** Seconds the site was the focused tab of a focused window, with the person not idle. */
  seconds: Record<string, number>
  /** Times the site became the focused tab, including by navigating to it. */
  visits: Record<string, number>
}

export const emptyDay = (): DayStats => ({ seconds: {}, visits: {} })

/** Local calendar day, so "today" ends at the person's midnight rather than UTC's. */
export function dayKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function daysBack(count: number, from = new Date()): string[] {
  const out: string[] = []
  for (let i = count - 1; i >= 0; i -= 1) {
    const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() - i)
    out.push(dayKey(date))
  }
  return out
}

/** What is tracked: web pages only, by host, with `www.` folded into the bare domain. */
export function trackableHost(url: string | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    return parsed.hostname.replace(/^www\./, '') || null
  } catch {
    return null
  }
}

export interface SiteTotal {
  host: string
  seconds: number
  visits: number
}

/** Sites across the given days, longest first. */
export function totals(days: DayStats[]): SiteTotal[] {
  const by = new Map<string, SiteTotal>()
  for (const day of days) {
    for (const [host, seconds] of Object.entries(day.seconds)) {
      const entry = by.get(host) ?? { host, seconds: 0, visits: 0 }
      entry.seconds += seconds
      by.set(host, entry)
    }
    for (const [host, visits] of Object.entries(day.visits)) {
      const entry = by.get(host) ?? { host, seconds: 0, visits: 0 }
      entry.visits += visits
      by.set(host, entry)
    }
  }
  return [...by.values()].sort((a, b) => b.seconds - a.seconds || b.visits - a.visits)
}

export const daySeconds = (day: DayStats): number => Object.values(day.seconds).reduce((sum, s) => sum + s, 0)

/** "3 h 12 min", "12 min", "40 s": the largest two units, which is all a glance needs. */
export function formatDuration(seconds: number): string {
  const s = Math.round(seconds)
  if (s < 60) return `${s} s`
  const minutes = Math.floor(s / 60)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `${hours} h ${rest} min` : `${hours} h`
}

/** Consecutive days, ending today or yesterday, on which `qualifies` holds. */
export function streak(keys: string[], days: Record<string, DayStats>, qualifies: (day: DayStats) => boolean): number {
  let count = 0
  // Today not yet qualifying does not break a streak that ran to yesterday.
  let index = keys.length - 1
  if (index >= 0 && !qualifies(days[keys[index]!] ?? emptyDay())) index -= 1
  for (; index >= 0; index -= 1) {
    if (!qualifies(days[keys[index]!] ?? emptyDay())) break
    count += 1
  }
  return count
}
