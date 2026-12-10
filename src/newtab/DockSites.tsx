import { Suspense, useCallback, useMemo, useState } from 'react'
import { openUrl } from '@/core/platform/browser'
import { useSettings, useSettingsActions } from '@/core/settings/SettingsProvider'
import { lazyChunk } from '@/core/util/lazyChunk'
import { useContextMenu } from '@/features/menu/useContextMenu'
import type { MenuItem } from '@/features/menu/ContextMenu'
import { Tile as TileSchema, type Tile as TileModel, type Tiles as TilesSettings } from '@/core/settings/schema'
import { daysBack, emptyDay, totals } from '@/core/stats/store'
import { useStats } from '@/core/stats/useStats'
import { TileArtwork } from '@/features/tiles/Tile'
import { hostOf } from '@/features/tiles/brand'
import { dockPinned, firstTiles, toggleDockPin } from '@/features/tiles/dock'
import { folderChildren, removeTile } from '@/features/tiles/folders'
import { useTileVisual } from '@/features/tiles/useTileVisual'

const TileEditor = lazyChunk(() => import('@/features/tiles/TileEditor').then((m) => ({ default: m.TileEditor })))

/**
 * The sites at the start of the dock: the ones you pinned, or your most used from Stats. Always
 * there, even with the tiles on screen: a dock that came and went with the scroll or the tab
 * would never be where you reached. Right-click edits one in place or takes it out of the dock.
 */
export function DockSites({ onAllSites, onChooseSites }: { onAllSites: () => void; onChooseSites: () => void }) {
  const { tiles, layout } = useSettings()
  if (!tiles.enabled || layout.dockSites === 'off') return null
  return layout.dockSites === 'top' ? (
    <TopDock onAllSites={onAllSites} onChooseSites={onChooseSites} />
  ) : (
    <PinnedDock onAllSites={onAllSites} onChooseSites={onChooseSites} />
  )
}

interface DockProps {
  onAllSites: () => void
  onChooseSites: () => void
}

function PinnedDock(props: DockProps) {
  const settings = useSettings()
  return <DockRow {...props} items={dockPinned(settings)} pinned />
}

// Separate from the pinned dock so a page with pins never reads ninety days of stats.
function TopDock(props: DockProps) {
  const settings = useSettings()
  const stats = useStats()
  const items = useMemo(() => {
    const week = totals(daysBack(7).map((key) => stats.days[key] ?? emptyDay()))
    if (!week.length) return firstTiles(settings)
    // A site that is also a tile keeps the tile's artwork, title and editor.
    const byHost = new Map<string, TileModel>()
    for (const tile of settings.tiles.items) {
      if (tile.kind === 'link' && !byHost.has(hostOf(tile.url))) byHost.set(hostOf(tile.url), tile)
    }
    return week
      .slice(0, settings.layout.dockCount)
      .map(({ host }) => byHost.get(host) ?? TileSchema.parse({ id: `top:${host}`, url: `https://${host}/` }))
  }, [stats.days, settings])
  if (!stats.ready) return null
  return <DockRow {...props} items={items} pinned={false} />
}

function DockRow({ items, pinned, onAllSites, onChooseSites }: DockProps & { items: TileModel[]; pinned: boolean }) {
  const { tiles } = useSettings()
  const { update } = useSettingsActions()
  const [editing, setEditing] = useState<string | null>(null)

  const write = useCallback(
    (next: TileModel[]) => update((current) => ({ ...current, tiles: { ...current.tiles, items: next } })),
    [update],
  )

  const build = useCallback(
    (event: React.MouseEvent): MenuItem[] => {
      const id = (event.target as HTMLElement).closest<HTMLElement>('[data-tile-id]')?.dataset.tileId
      const shown = id ? items.find((item) => item.id === id) : undefined
      // A most-used site that is not a tile has nothing to edit.
      const tile = shown && tiles.items.some((item) => item.id === shown.id) ? shown : undefined
      const choose: MenuItem = {
        id: 'choose',
        label: 'Choose dock sites',
        icon: 'sliders',
        separatorBefore: Boolean(shown),
        onSelect: onChooseSites,
      }
      if (!shown) return [choose, { id: 'all', label: 'All sites', icon: 'layout', onSelect: onAllSites }]
      return [
        ...(shown.kind === 'folder'
          ? []
          : [{ id: 'open-new', label: 'Open in a new tab', icon: 'external' as const, onSelect: () => openUrl(shown.url, 'newTab') }]),
        ...(tile
          ? [{ id: 'edit', label: tile.kind === 'folder' ? 'Rename' : 'Edit', icon: 'edit' as const, onSelect: () => setEditing(tile.id) }]
          : []),
        ...(pinned && tile
          ? [{ id: 'unpin', label: 'Remove from dock', icon: 'pin' as const, onSelect: () => update((current) => toggleDockPin(current, tile.id)) }]
          : []),
        choose,
      ]
    },
    [items, tiles.items, pinned, update, onAllSites, onChooseSites],
  )
  const menu = useContextMenu(build)
  const editTile = editing ? tiles.items.find((tile) => tile.id === editing) ?? null : null
  if (items.length === 0) return null

  return (
    <>
    {menu.menu}
    {editTile ? (
      <Suspense fallback={null}>
        <TileEditor
          tile={editTile}
          onClose={() => setEditing(null)}
          onSave={(tile) => {
            write(tiles.items.map((item) => (item.id === tile.id ? tile : item)))
            setEditing(null)
          }}
          onDelete={() => {
            write(removeTile(tiles.items, editTile.id))
            setEditing(null)
          }}
        />
      </Suspense>
    ) : null}
    <div className="dock__sites" onContextMenu={menu.onContextMenu}>
      {items.map((tile) => (
        <DockItem key={tile.id} tile={tile} settings={tiles} all={tiles.items} onFolder={onAllSites} />
      ))}
    </div>
    </>
  )
}

function DockItem({
  tile,
  settings,
  all,
  onFolder,
}: {
  tile: TileModel
  settings: TilesSettings
  all: TileModel[]
  onFolder?: () => void
}) {
  const children = tile.kind === 'folder' ? folderChildren(all, tile.id).map((child) => child.url) : []
  const visual = useTileVisual(tile, settings, children)
  const plate = <span className="dock__plate" style={{ background: visual.plate ?? undefined, color: visual.ink }}>
    <TileArtwork art={visual.art} title={visual.title} />
  </span>

  if (tile.kind === 'folder') {
    return (
      <button type="button" className="dock__site" data-label={visual.title} data-tile-id={tile.id} onClick={onFolder}>
        {plate}
      </button>
    )
  }
  return (
    <a
      className="dock__site"
      data-tile-id={tile.id}
      href={tile.url}
      data-label={visual.title}
      aria-label={visual.title}
      draggable={false}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
        event.preventDefault()
        openUrl(tile.url, settings.openIn)
      }}
    >
      {plate}
    </a>
  )
}
