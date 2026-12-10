import { Icon, type IconName } from '@/core/icons'
import type { DashboardView } from '@/core/settings/schema'

export interface ShellActions {
  onAdd: () => void
  onArrange: () => void
  onSettings: () => void
  /** Fetch the settings chunk early, since a pointer heading for the button is about to click. */
  onWarm: () => void
  /** Absent when the palette is switched off in settings. */
  onPalette?: () => void
  arranging: boolean
}

export const VIEWS: { id: DashboardView; label: string; icon: IconName; key: string }[] = [
  { id: 'home', label: 'Home', icon: 'home', key: '1' },
  { id: 'sites', label: 'Sites', icon: 'layout', key: '2' },
  { id: 'stats', label: 'Stats', icon: 'stats', key: '3' },
  { id: 'ai', label: 'AI limits', icon: 'magic', key: '4' },
]

/**
 * Every view and every action is on this rail, so nothing on the page is more than one click
 * from it. Without `onSelect` (the settings preview) it is a picture: nothing takes focus.
 */
export function Sidebar({
  view,
  collapsed,
  onSelect,
  onToggle,
  actions,
}: {
  view: DashboardView
  collapsed: boolean
  onSelect?: (view: DashboardView) => void
  onToggle?: () => void
  actions?: ShellActions
}) {
  const live = Boolean(onSelect)
  return (
    <nav className="sidebar" data-collapsed={collapsed} aria-label="Open Slate" inert={!live || undefined}>
      <div className="sidebar__group">
        {VIEWS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="sidebar__item"
            aria-current={view === item.id ? 'page' : undefined}
            title={`${item.label} (${shortcut(item.key)})`}
            onClick={() => onSelect?.(item.id)}
          >
            <Icon name={item.icon} />
            <span className="sidebar__label">{item.label}</span>
          </button>
        ))}
      </div>

      <div className="sidebar__group sidebar__group--end" data-tour="dock">
        {actions?.onPalette ? (
          <button type="button" className="sidebar__item" title={`Search tabs, sites, history and settings (${shortcut('K')})`} onClick={actions.onPalette}>
            <Icon name="search" />
            <span className="sidebar__label">Find anything</span>
          </button>
        ) : null}
        <button type="button" className="sidebar__item" title="Add a tile, folder or widget" onClick={actions?.onAdd}>
          <Icon name="add" />
          <span className="sidebar__label">Add</span>
        </button>
        <button
          type="button"
          className="sidebar__item"
          data-hot={actions?.arranging || undefined}
          title={actions?.arranging ? 'Done arranging (Esc)' : 'Arrange the page (E)'}
          onClick={actions?.onArrange}
        >
          <Icon name={actions?.arranging ? 'check' : 'drag'} />
          <span className="sidebar__label">{actions?.arranging ? 'Done' : 'Arrange'}</span>
        </button>
        <button
          type="button"
          className="sidebar__item"
          title={`Customise (${shortcut(',')})`}
          onClick={() => actions?.onSettings()}
          onPointerEnter={actions?.onWarm}
          onFocus={actions?.onWarm}
        >
          <Icon name="sliders" />
          <span className="sidebar__label">Customise</span>
        </button>
        <button
          type="button"
          className="sidebar__item sidebar__toggle"
          title={collapsed ? 'Show labels' : 'Hide labels'}
          onClick={onToggle}
        >
          <Icon name={collapsed ? 'chevronRight' : 'chevronLeft'} />
          <span className="sidebar__label">Collapse</span>
        </button>
      </div>
    </nav>
  )
}

const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? 'Cmd+' : 'Ctrl+'
const shortcut = (key: string) => `${MOD}${key}`
