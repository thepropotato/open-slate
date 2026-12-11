import { Fragment, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useSettings } from '@/core/settings/SettingsProvider'
import { BackgroundLayer } from '@/features/background/BackgroundLayer'
import { SearchBar } from '@/features/search/SearchBar'
import { TileGrid } from '@/features/tiles/TileGrid'
import { WidgetCanvas } from '@/features/widgets'
import type { Pane } from '@/core/settings/schema'
import { PaneSwitch } from './PaneSwitch'
import './App.css'

/**
 * The page itself: which bands appear, in what order, and how they are wrapped.
 * Mounted by both the new tab and the settings preview, so the two cannot drift.
 * Anything a picture of the page must not do (shortcuts, sync, clicks) is passed in.
 */
export function PageShell({
  active,
  onSelectPane,
  switched = false,
  contentRef,
  onContextMenu,
  drawerOpen = false,
  children,
}: {
  active: Pane
  /** Omitted by the preview, which takes the switch out of the tab order instead. */
  onSelectPane?: (pane: Pane) => void
  /** Whether a real tab switch has happened; gates the entrance animation. */
  switched?: boolean
  contentRef?: React.Ref<HTMLElement>
  onContextMenu?: (event: React.MouseEvent) => void
  /** Settings is open beside the page, so the page makes room for it. */
  drawerOpen?: boolean
  /** Page-level chrome the new tab adds and the preview does not. */
  children?: ReactNode
}) {
  const { layout, widgets, tiles } = useSettings()

  const panes = derivePanes({ layout, widgets, tiles })
  const tabbed = layout.viewMode === 'tabs'
  const showSwitch = tabbed && panes.length > 1
  const bands = orderBands(layout.order)
  const firstPane = bands.find((band) => band !== 'search')

  const pageRef = useRef<HTMLDivElement>(null)
  const panesRef = useRef<HTMLDivElement>(null)

  // In tabs mode, the top margin is set from the pane in view, so it sits where the vertical
  // position asks. The shorter tab's container only takes its own height, eliminating phantom
  // scrollbars and dead vertical space.
  useLayoutEffect(() => {
    const page = pageRef.current
    const content = page?.querySelector<HTMLElement>('.page__content')
    const panesEl = panesRef.current
    if (!page || !content) return

    if (!tabbed || panes.length <= 1) {
      content.style.marginTop = ''
      content.style.marginBottom = ''
      return
    }

    const updateAlignment = () => {
      const activePane = panesEl?.querySelector<HTMLElement>('.pane:not([aria-hidden="true"])')
      const activePaneHeight = activePane ? activePane.getBoundingClientRect().height : 0

      const offsetTop = panesEl ? panesEl.offsetTop : 0
      const paddingBottom = layout.paddingY
      const viewportH = page.clientHeight || window.innerHeight
      // The pane in view is the one placed. Anchoring to the taller one, so switching never moved
      // the search bar, put a short tiles pane wherever a tall widgets pane would sit, which is the
      // top once it outgrows the window: narrowing the content threw the tiles up there. The
      // margin glides instead (App.css), so a switch between panes of different heights is a move,
      // not a jump.
      const tallerTotal = offsetTop + activePaneHeight + paddingBottom

      if (layout.align === 'center') {
        const topMargin = Math.max(0, (viewportH - tallerTotal) / 2)
        content.style.marginTop = `${topMargin}px`
        content.style.marginBottom = 'auto'
      } else if (layout.align === 'bottom') {
        const topMargin = Math.max(0, viewportH - tallerTotal)
        content.style.marginTop = `${topMargin}px`
        content.style.marginBottom = '0px'
      } else {
        content.style.marginTop = '0px'
        content.style.marginBottom = 'auto'
      }
    }

    updateAlignment()

    const ro = new ResizeObserver(() => {
      updateAlignment()
    })

    ro.observe(page)
    if (panesEl) {
      ro.observe(panesEl)
      for (const child of panesEl.children) {
        ro.observe(child)
      }
    }

    window.addEventListener('resize', updateAlignment)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', updateAlignment)
    }
  }, [tabbed, panes.length, layout.align, layout.paddingY, active, widgets, tiles])

  return (
    <div
      className="page"
      ref={pageRef}
      data-align={layout.align}
      data-view={layout.viewMode}
      data-switched={switched}
      data-drawer={drawerOpen || undefined}
      onContextMenu={onContextMenu}
    >
      <BackgroundLayer />

      <main
        className="page__content"
        ref={contentRef}
        style={{
          maxWidth: layout.maxWidth,
          paddingBlock: layout.paddingY,
          gap: layout.gap,
        }}
      >
        {/* Snap point for the top: without it a scrolling page snaps past the top on load. */}
        <div className="page__snaptop" aria-hidden="true" />

        {bands.map((band) => {
          // Search sits outside the switch: it belongs to both panes.
          if (band === 'search') return <Band key="search" name="search" />

          // Every pane is rendered at the first one's position, so the stored
          // order still decides whether the panes sit above or below search.
          if (tabbed && band !== firstPane) return null

          return (
            <Fragment key={band}>
              {/* Above the first switchable band, wherever the order puts it. */}
              {band === firstPane && showSwitch ? (
                <div className="page__switch">
                  <PaneSwitch active={active} panes={panes} onSelect={onSelectPane} />
                </div>
              ) : null}

              {tabbed ? (
                <div className="page__panes" ref={panesRef}>
                  {panes.map((pane) => (
                    <SwitchablePane key={pane} name={pane} active={active === pane} tabbed first>
                      <Band name={pane} />
                    </SwitchablePane>
                  ))}
                </div>
              ) : (
                <SwitchablePane
                  name={band}
                  active={active === band}
                  tabbed={false}
                  first={band === bands[0]}
                >
                  <Band name={band} />
                </SwitchablePane>
              )}
            </Fragment>
          )
        })}
      </main>

      {children}
    </div>
  )
}

/**
 * The panes that actually exist; a band switched off does not get a tab. A plain
 * function, not a hook, so the preview can ask it about its unsaved draft.
 */
export function derivePanes({
  layout,
  widgets,
  tiles,
}: Pick<ReturnType<typeof useSettings>, 'layout' | 'widgets' | 'tiles'>): Pane[] {
  const out: Pane[] = []
  if (widgets.enabled && layout.order.includes('widgets')) out.push('widgets')
  if (tiles.enabled && layout.order.includes('tiles')) out.push('tiles')
  return out
}

/** The two panes, plus search, which is neither. */
type BandName = Pane | 'search'

/** Search leads, whatever the stored order says. */
export function orderBands(order: readonly BandName[]): BandName[] {
  return [
    ...order.filter((band) => band === 'search'),
    ...order.filter((band) => band !== 'search'),
  ]
}

/** The inactive pane is hidden, not unmounted: timers, drafts and open folders
 * live in component state. */
function SwitchablePane({
  name,
  active,
  tabbed,
  first,
  children,
}: {
  name: 'tiles' | 'widgets'
  active: boolean
  tabbed: boolean
  /** The topmost band is not a snap target - see the stylesheet. */
  first: boolean
  children: ReactNode
}) {
  const away = tabbed && !active
  return (
    <div
      className="pane"
      data-band={name}
      data-active={active}
      data-first={first}
      /*
       * Inactive pane stays mounted so drafts, timers, and component state live on.
       * In tabs mode, CSS removes it from normal height flow while keeping full width.
       */
      inert={away || undefined}
      aria-hidden={away}
    >
      {children}
    </div>
  )
}

/** Band router. */
function Band({ name }: { name: BandName }) {
  if (name === 'tiles') return <TileGrid />
  if (name === 'widgets') return <WidgetCanvas />
  if (name === 'search') return <SearchBar />
  return null
}
