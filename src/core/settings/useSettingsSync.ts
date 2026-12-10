import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react'
import { localStore } from '@/core/platform/browser'
import { useSettings, useSettingsActions } from './SettingsProvider'
import {
  adopt,
  noteLocalChange,
  peekRemote,
  pullSettings,
  pushSettings,
  readSyncState,
  subscribeSync,
  type RemoteSummary,
} from './sync'

// Wait after the last change before pushing, to stay well inside quota.
const PUSH_DEBOUNCE_MS = 8000

// Chrome downloads a profile's synced extension data some time after a fresh install, not
// before it. An empty synced area in the first minutes proves nothing.
const FRESH_INSTALL_GRACE_MS = 2 * 60_000
const ADOPTION_RECHECK_MS = 30_000

/*
 * The restore offer lives outside React so the welcome card and the notice read the same one
 * as the hook that finds it.
 */
let offer: RemoteSummary | null = null
const listeners = new Set<() => void>()
function setOffer(next: RemoteSummary | null) {
  offer = next
  listeners.forEach((listener) => listener())
}
const subscribeOffer = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** A slate from another device that this one has not yet restored or declined. */
export const useSyncOffer = (): RemoteSummary | null => useSyncExternalStore(subscribeOffer, () => offer)

/** Applies the offered slate and makes this device a normal syncing one. */
export function useSyncOfferActions() {
  const { replace } = useSettingsActions()
  const settings = useSettings()
  return {
    restore: async () => {
      const result = await pullSettings(settings)
      if (result) replace(result.settings)
      await adopt()
      setOffer(null)
    },
    keep: async () => {
      setOffer(null)
      await pushSettings(settings, { force: true })
    },
  }
}

/**
 * Pulls on load and on remote pushes; pushes debounced after local changes. A remote copy
 * older than this device's last change is refused, so offline edits survive. Nothing is
 * pushed until the device is adopted - see `SyncState.adopted`.
 */
export function useSettingsSync(): void {
  const settings = useSettings()
  const { replace } = useSettingsActions()

  const enabled = settings.sync.enabled && settings.sync.auto

  // A ref, not a dependency, so the subscription is not rebuilt on every keystroke.
  const latest = useRef(settings)
  useEffect(() => {
    latest.current = settings
  }, [settings])

  const adopted = useRef(false)

  // What we last saw, so a pull is not pushed straight back.
  const lastSeen = useRef('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const pull = useCallback(async () => {
    const state = await readSyncState()
    const result = await pullSettings(latest.current)
    if (!result || result.at <= state.lastLocalChangeAt) return
    lastSeen.current = JSON.stringify(result.settings)
    // A pull arrives on its own schedule; it must not discard edits in progress.
    replace(result.settings, { keepDraft: true })
  }, [replace])

  /** Settles whether this device may push, offering a restore when there is something to restore. */
  const settle = useCallback(async (): Promise<boolean> => {
    if ((await readSyncState()).adopted) return true
    const remote = await peekRemote(latest.current)
    if (remote) {
      setOffer(remote)
      return false
    }
    if (!(await mayStartFresh())) return false
    await adopt()
    setOffer(null)
    return true
  }, [])

  useEffect(() => {
    if (!enabled) return
    let alive = true
    let recheck: ReturnType<typeof setInterval> | null = null

    const run = async () => {
      const ok = await settle()
      if (!alive) return
      adopted.current = ok
      if (ok) {
        if (recheck) clearInterval(recheck)
        recheck = null
        await pull()
      } else if (!recheck) {
        recheck = setInterval(() => void run(), ADOPTION_RECHECK_MS)
      }
    }

    void run()
    const stop = subscribeSync(() => void run())
    // The restore notice resolving adoption elsewhere must start pushes here too.
    const stopOffer = subscribeOffer(() => {
      if (offer === null) void run()
    })
    return () => {
      alive = false
      if (recheck) clearInterval(recheck)
      stop()
      stopOffer()
    }
  }, [enabled, pull, settle])

  // Push, debounced, after this device changes something.
  useEffect(() => {
    if (!enabled) return
    const serialised = JSON.stringify(settings)
    if (serialised === lastSeen.current) return
    lastSeen.current = serialised

    void noteLocalChange()
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      // Checked at send time: adoption may have settled while the timer ran.
      if (adopted.current) void pushSettings(latest.current)
    }, PUSH_DEBOUNCE_MS)

    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [enabled, settings])
}

/**
 * An empty synced area means "start fresh" only once a fresh install has had time to receive
 * the profile's data. Installs from before `installedAt` was recorded are not fresh.
 */
async function mayStartFresh(): Promise<boolean> {
  const installedAt = await localStore.get<number>('installedAt')
  if (!installedAt) return true
  return Date.now() - installedAt > FRESH_INSTALL_GRACE_MS
}
