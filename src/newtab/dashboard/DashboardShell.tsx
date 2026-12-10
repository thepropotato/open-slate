import { Suspense, type ReactNode } from 'react'
import { lazyChunk } from '@/core/util/lazyChunk'
import { useSettings } from '@/core/settings/SettingsProvider'
import type { DashboardView } from '@/core/settings/schema'
import { BackgroundLayer } from '@/features/background/BackgroundLayer'
import { SearchBar } from '@/features/search/SearchBar'
import { TileGrid } from '@/features/tiles/TileGrid'
import { WidgetCanvas } from '@/features/widgets'
import { HomeHeader } from './HomeHeader'
import { Sidebar, type ShellActions } from './Sidebar'
import { SiteDock } from './SiteDock'
import { ViewHead } from './ViewHead'
import './dashboard.css'

const AiView = lazyChunk(() => import('./AiView').then((m) => ({ default: m.AiView })))
const StatsView = lazyChunk(() => import('./StatsView').then((m) => ({ default: m.StatsView })))

/**
 * The dashboard: a sidebar of views, the view, and a dock of sites. Home stays mounted while
 * another view is open, because running timers and half-written notes live in its widgets.
 * Mounted by the settings preview too, which passes no handlers and gets a picture.
 */
export function DashboardShell({
  contentRef,
  onContextMenu,
  drawerOpen,
  onSelectView,
  onToggleSidebar,
  actions,
  children,
}: {
  contentRef?: React.Ref<HTMLElement>
  onContextMenu?: (event: React.MouseEvent) => void
  drawerOpen: boolean
  onSelectView?: (view: DashboardView) => void
  onToggleSidebar?: () => void
  actions?: ShellActions
  children?: ReactNode
}) {
  const { layout, tiles } = useSettings()
  const view = layout.view
  const collapsed = layout.sidebar === 'collapsed'
  const showDock = layout.dock && tiles.enabled && view !== 'sites'

  return (
    <div
      className="page page--dashboard"
      data-drawer={drawerOpen || undefined}
      data-sidebar={layout.sidebar}
      data-dock={showDock || undefined}
      onContextMenu={onContextMenu}
    >
      <BackgroundLayer />
      <Sidebar view={view} collapsed={collapsed} onSelect={onSelectView} onToggle={onToggleSidebar} actions={actions} />

      <main className="dash" ref={contentRef} style={{ ['--dash-max' as string]: `${layout.maxWidth}px` }}>
        <section className="view view--home" hidden={view !== 'home'} data-band="widgets">
          <HomeHeader />
          <SearchBar />
          <WidgetCanvas />
        </section>

        {view === 'sites' ? (
          <section className="view view--sites" data-band="tiles">
            <ViewHead title="Sites" lede="Every tile, folder and page. The first ones also sit in the dock." />
            <TileGrid />
          </section>
        ) : null}

        {view === 'stats' || view === 'ai' ? (
          <Suspense fallback={null}>{view === 'stats' ? <StatsView /> : <AiView />}</Suspense>
        ) : null}
      </main>

      {showDock ? <SiteDock live={Boolean(onSelectView)} onAllSites={() => onSelectView?.('sites')} /> : null}

      {children}
    </div>
  )
}
