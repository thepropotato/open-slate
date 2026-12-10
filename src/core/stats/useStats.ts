import { useEffect, useState } from 'react'
import { isExtension, localStore, permissions } from '@/core/platform/browser'
import { DAY_PREFIX, ENABLED_KEY, KEEP_DAYS, daysBack, type DayStats } from './store'

export interface StatsState {
  ready: boolean
  /** The switch is on and the permissions it needs are granted. */
  on: boolean
  /** Day key to its stats, for the days kept. */
  days: Record<string, DayStats>
}

/** Live: the tracker writes every minute and on every switch, and the view follows. */
export function useStats(): StatsState {
  const [state, setState] = useState<StatsState>({ ready: false, on: false, days: {} })

  useEffect(() => {
    let alive = true
    const load = async () => {
      const on = (await localStore.get<boolean>(ENABLED_KEY)) === true && (await permissions.has(['tabs', 'idle']))
      const days: Record<string, DayStats> = {}
      for (const key of daysBack(KEEP_DAYS)) {
        const day = await localStore.get<DayStats>(DAY_PREFIX + key)
        if (day) days[key] = day
      }
      if (alive) setState({ ready: true, on, days })
    }
    void load()
    if (!isExtension()) return () => void (alive = false)
    const onChange = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && Object.keys(changes).some((key) => key.startsWith('stats:'))) void load()
    }
    chrome.storage.onChanged.addListener(onChange)
    return () => {
      alive = false
      chrome.storage.onChanged.removeListener(onChange)
    }
  }, [])

  return state
}

/** Asks for `tabs` and `idle` in one prompt, then turns tracking on. */
export async function enableStats(): Promise<boolean> {
  const granted = await permissions.request(['tabs', 'idle'])
  if (granted) await localStore.set(ENABLED_KEY, true)
  return granted
}

export async function disableStats(): Promise<void> {
  await localStore.set(ENABLED_KEY, false)
}

export async function clearStats(): Promise<void> {
  for (const key of daysBack(KEEP_DAYS)) await localStore.remove(DAY_PREFIX + key)
}
