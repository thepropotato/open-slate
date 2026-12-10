import { Fragment, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useSettings } from '@/core/settings/SettingsProvider'
import { BackgroundLayer } from '@/features/background/BackgroundLayer'
import { SearchBar } from '@/features/search/SearchBar'
import { TileGrid } from '@/features/tiles/TileGrid'
import { WidgetCanvas } from '@/features/widgets'
import type { DashboardView, Pane } from '@/core/settings/schema'
import { PaneSwitch } from './PaneSwitch'
import { DashboardShell } from './dashboard/DashboardShell'
import type { ShellActions } from './dashboard/Sidebar'
import './App.css'

/**
 * The page itself: which bands appear, in what order, and how they are wrapped.
 * Mounted by both the new tab and the settings preview, so the two cannot drift.
 * Anything a picture of the page must not do (shortcuts, sync, clicks) is passed in.
 */
export function PageShell(props: ShellProps & DashboardProps) {
  const { layout } = useSettings()
  if (layout.shell === 'dashboard') {
    return (
      <DashboardShell
        contentRef={props.contentRef}
        onContextMenu={props.onContextMenu}
        drawerOpen={props.drawerOpen ?? false}
        onSelectView={props.onSelectView}
        onToggleSidebar={props.onToggleSidebar}
        actions={props.actions}
      >
        {props.children}
      </DashboardShell>
    )
  }
  return <ClassicShell {...props} />
}

interface DashboardProps {
  /** Omitted by the preview, like `onSelectPane`. */
  onSelectView?: (view: DashboardView) => void
  onToggleSidebar?: () => void
  actions?: ShellActions
}

interface ShellProps {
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
}

/** The single page of bands: search, tiles and widgets, scrolled or switched between. */
function ClassicShell({
  active,
  onSelectPane,
  switched = false,
  contentRef,
  onContextMenu,
  drawerOpen = false,
  children,
}: ShellProps) {
  const { layout, widgets, tiles } = useSettings()

  const panes = derivePanes({ layout, widgets, tiles })
  const tabbed = layout.viewMode === 'tabs'
  const showSwitch = tabbed && panes.length > 1
  const bands = orderBands(layout.order)
  const firstPane = bands.find((band) => band !== 'search')

  const pageRef = useRef<HTMLDivElement>(null)
  const panesRef = useRef<HTMLDivElement>(null)

  // In tabs mode, we anchor the top margin to the tallest pane so that switching
  // between tabs keeps the search bar and switcher at the exact same position.
  // The shorter tab's container only takes its own height, eliminating phantom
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
      let maxPaneHeight = 0
      if (panesEl) {
        const paneEls = panesEl.querySelectorAll<HTMLElement>('.pane')
        paneEls.forEach((el) => {
          const isInactive = el.getAttribute('aria-hidden') === 'true'
          const h = isInactive ? el.scrollHeight : el.getBoundingClientRect().height
          if (h > maxPaneHeight) maxPaneHeight = h
        })
      }

      const offsetTop = panesEl ? panesEl.offsetTop : 0
      const paddingBottom = layout.paddingY
      const tallerTotal = offsetTop + maxPaneHeight + paddingBottom
      const viewportH = page.clientHeight || window.innerHeight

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
