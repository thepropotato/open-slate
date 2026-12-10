import { Suspense, useCallback, useState } from 'react'
import { Icon } from '@/core/icons'
import { openUrl } from '@/core/platform/browser'
import { useSettings, useSettingsActions } from '@/core/settings/SettingsProvider'
import { lazyChunk } from '@/core/util/lazyChunk'
import { useContextMenu } from '@/features/menu/useContextMenu'
import type { MenuItem } from '@/features/menu/ContextMenu'
import type { Tile as TileModel, Tiles as TilesSettings } from '@/core/settings/schema'
import { TileArtwork } from '@/features/tiles/Tile'
import { ROOT, folderChildren, removeTile, tilesIn } from '@/features/tiles/folders'
import { useTileVisual } from '@/features/tiles/useTileVisual'

const TileEditor = lazyChunk(() => import('@/features/tiles/TileEditor').then((m) => ({ default: m.TileEditor })))

/**
 * The first page's first tiles, always on screen at the foot of every view, the way an app dock
 * is. The full grid, with folders and pages, is the Sites view, one click from the end of it.
 */
export function SiteDock({ onAllSites, live }: { onAllSites?: () => void; live: boolean }) {
  const { tiles, layout } = useSettings()
  const { update } = useSettingsActions()
  const items = tilesIn(tiles.items, tiles.pages, ROOT, ROOT).slice(0, layout.dockCount)
  const [editing, setEditing] = useState<string | null>(null)

  const write = useCallback(
    (next: TileModel[]) => update((current) => ({ ...current, tiles: { ...current.tiles, items: next } })),
    [update],
  )

  // The same choices as a tile in Sites, so editing a dock site does not mean going there first.
  const build = useCallback(
    (event: React.MouseEvent): MenuItem[] => {
      const id = (event.target as HTMLElement).closest<HTMLElement>('[data-tile-id]')?.dataset.tileId
      const tile = id ? tiles.items.find((item) => item.id === id) : undefined
      const all: MenuItem = { id: 'all', label: 'All sites', icon: 'layout', onSelect: () => onAllSites?.() }
      if (!tile) return [all]
      return [
        ...(tile.kind === 'folder'
          ? []
          : [{ id: 'open-new', label: 'Open in a new tab', icon: 'external' as const, onSelect: () => openUrl(tile.url, 'newTab') }]),
        { id: 'edit', label: tile.kind === 'folder' ? 'Rename' : 'Edit', icon: 'edit', onSelect: () => setEditing(tile.id) },
        { id: 'remove', label: 'Remove', icon: 'remove', danger: true, onSelect: () => write(removeTile(tiles.items, tile.id)) },
        { ...all, separatorBefore: true },
      ]
    },
    [tiles.items, write, onAllSites],
  )
  const menu = useContextMenu(build)
  const editTile = editing ? tiles.items.find((tile) => tile.id === editing) ?? null : null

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
    <nav className="sdock" aria-label="Your sites" data-tour="tiles" inert={!live || undefined} onContextMenu={menu.onContextMenu}>
      {items.map((tile) => (
        <DockItem key={tile.id} tile={tile} settings={tiles} all={tiles.items} onFolder={onAllSites} />
      ))}
      {items.length ? <span className="sdock__sep" aria-hidden /> : null}
      <button type="button" className="sdock__item sdock__item--all" data-label="All sites" onClick={onAllSites}>
        <span className="sdock__plate">
          <Icon name="layout" />
        </span>
      </button>
    </nav>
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
  const plate = <span className="sdock__plate" style={{ background: visual.plate ?? undefined, color: visual.ink }}>
    <TileArtwork art={visual.art} title={visual.title} />
  </span>

  if (tile.kind === 'folder') {
    return (
      <button type="button" className="sdock__item" data-label={visual.title} data-tile-id={tile.id} onClick={onFolder}>
        {plate}
      </button>
    )
  }
  return (
    <a
      className="sdock__item"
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
