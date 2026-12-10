import { Suspense, useEffect } from 'react'
import { Icon } from '@/core/icons'
import type { PanelView } from '@/core/events'
import { lazyChunk } from '@/core/util/lazyChunk'
import './views.css'

const StatsView = lazyChunk(() => import('./StatsView').then((m) => ({ default: m.StatsView })))
const AiView = lazyChunk(() => import('./AiView').then((m) => ({ default: m.AiView })))

const TABS: { id: PanelView; label: string; icon: 'stats' | 'magic' }[] = [
  { id: 'stats', label: 'Stats', icon: 'stats' },
  { id: 'ai', label: 'AI limits', icon: 'magic' },
]

/**
 * Stats and AI limits, over the page rather than instead of it: the page underneath keeps its
 * place, and Esc or a click outside puts it back.
 */
export function ViewPanel({
  view,
  onView,
  onClose,
}: {
  view: PanelView
  onView: (view: PanelView) => void
  onClose: () => void
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="vpanel" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="vpanel__card" role="dialog" aria-label={TABS.find((tab) => tab.id === view)?.label}>
        <div className="vpanel__bar">
          <div className="seg" role="tablist">
            {TABS.map((tab) => (
              <button key={tab.id} type="button" role="tab" aria-selected={view === tab.id} onClick={() => onView(tab.id)}>
                <Icon name={tab.icon} /> {tab.label}
              </button>
            ))}
          </div>
          <button type="button" className="vpanel__close is-icon-btn" title="Close (Esc)" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="vpanel__body">
          <Suspense fallback={null}>{view === 'stats' ? <StatsView /> : <AiView />}</Suspense>
        </div>
      </div>
    </div>
  )
}
