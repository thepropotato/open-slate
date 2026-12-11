import { useEffect, useRef, useState, type RefObject } from 'react'
import { Icon, type IconName } from '@/core/icons'
import type { PanelView } from '@/core/events'
import { DockSites } from './DockSites'
import './Dock.css'

const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? 'Cmd' : 'Ctrl'

const BASE = 40
const PEAK = 60
// How far either side of the pointer an item still grows, in pixels.
const REACH = 140

/**
 * The magnification: each item grows with its nearness to the pointer, on a cosine falloff, so
 * the one under it is largest and its neighbours rise less and less. Sizes ease toward their
 * targets every frame rather than jumping, which is what keeps the motion smooth as the pointer
 * sweeps across, and as the items it has pushed apart move under it.
 */
function useMagnify(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const dock = ref.current
    if (!dock || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let pointer: number | null = null
    let frame = 0
    const sizes = new WeakMap<HTMLElement, number>()

    const tick = () => {
      frame = 0
      let settling = false
      for (const item of dock.querySelectorAll<HTMLElement>('.dock__site, .dock__tool')) {
        let target = BASE
        if (pointer !== null) {
          const box = item.getBoundingClientRect()
          const distance = Math.abs(pointer - (box.left + box.width / 2))
          if (distance < REACH) target = BASE + (PEAK - BASE) * ((Math.cos((Math.PI * distance) / REACH) + 1) / 2)
        }
        const now = sizes.get(item) ?? BASE
        const next = now + (target - now) * 0.24
        const done = Math.abs(target - next) < 0.15
        sizes.set(item, done ? target : next)
        item.style.setProperty('--size', `${done ? target : next}px`)
        if (!done) settling = true
      }
      if (settling) frame = requestAnimationFrame(tick)
    }
    const kick = () => {
      if (!frame) frame = requestAnimationFrame(tick)
    }
    const move = (event: PointerEvent) => {
      // A touch has no hover to follow; growing under a finger only hides what it is pressing.
      if (event.pointerType === 'touch') return
      pointer = event.clientX
      kick()
    }
    const leave = () => {
      pointer = null
      kick()
    }
    dock.addEventListener('pointermove', move)
    dock.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(frame)
      dock.removeEventListener('pointermove', move)
      dock.removeEventListener('pointerleave', leave)
    }
  }, [ref])
}

/**
 * The page's one bar of controls, at the foot of the page: your first sites, then Stats and AI
 * limits, then the tools. Every item keeps its slot - labels float above rather than widening
 * anything - so the pointer never lands on a neighbour. It fades when the pointer is still.
 */
export function Dock({
  arranging,
  zen,
  onAdd,
  onArrange,
  onSettings,
  onWarm,
  onPalette,
  onPanel,
  onAllSites,
  onChooseSites,
}: {
  arranging: boolean
  zen: boolean
  onAdd: () => void
  onArrange: () => void
  onSettings: () => void
  /** Fetch the settings chunk early, since a pointer heading for the button is about to click. */
  onWarm: () => void
  /** Absent when the palette is switched off. */
  onPalette?: () => void
  onPanel: (view: PanelView) => void
  onAllSites: () => void
  onChooseSites: () => void
}) {
  const [idle, setIdle] = useState(false)
  const ref = useRef<HTMLElement>(null)
  useMagnify(ref)

  useEffect(() => {
    let timer = window.setTimeout(() => setIdle(true), 2200)
    const wake = () => {
      setIdle(false)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setIdle(true), 2200)
    }
    const events = ['pointermove', 'pointerdown', 'keydown', 'touchstart'] as const
    for (const name of events) window.addEventListener(name, wake, { passive: true })
    return () => {
      window.clearTimeout(timer)
      for (const name of events) window.removeEventListener(name, wake)
    }
  }, [])

  return (
    <nav
      ref={ref}
      className="dock"
      aria-label="Sites and controls"
      data-zen={zen}
      data-idle={idle && !arranging}
      data-arranging={arranging}
    >
      <DockSites onAllSites={onAllSites} onChooseSites={onChooseSites} />

      <div className="dock__group">
        <Tool icon="stats" label="Stats" onClick={() => onPanel('stats')} />
        <Tool icon="magic" label="AI limits" onClick={() => onPanel('ai')} />
      </div>

      <div className="dock__group" data-tour="dock">
        {onPalette ? <Tool icon="search" label={`Find anything (${MOD} K)`} onClick={onPalette} /> : null}
        <Tool icon="add" label="Add a tile, folder or widget" onClick={onAdd} />
        <Tool
          icon={arranging ? 'check' : 'arrange'}
          label={arranging ? 'Done arranging' : 'Arrange the page (E)'}
          hot={arranging}
          onClick={onArrange}
        />
        <Tool icon="settings" label={`Customise (${MOD} ,)`} onClick={onSettings} onWarm={onWarm} />
      </div>
    </nav>
  )
}

function Tool({
  icon,
  label,
  onClick,
  onWarm,
  hot,
}: {
  icon: IconName
  label: string
  onClick: () => void
  onWarm?: () => void
  hot?: boolean
}) {
  return (
    <button
      type="button"
      className="dock__tool"
      data-label={label}
      aria-label={label}
      aria-pressed={hot}
      data-hot={hot || undefined}
      onClick={onClick}
      onPointerEnter={onWarm}
      onFocus={onWarm}
    >
      <Icon name={icon} />
    </button>
  )
}

/** Says what arrange mode is and how to leave it, so the faint dashed slots are not the only clue. */
export function ArrangeBanner({ onDone }: { onDone: () => void }) {
  return (
    <div className="arrange-banner" role="status">
      <strong>Arranging</strong>
      <span>Drag to move, pull a corner to resize</span>
      <button type="button" className="arrange-banner__done" onClick={onDone}>
        Done
      </button>
    </div>
  )
}
