import type { Settings, Tile } from '@/core/settings/schema'
import { ROOT, tilesIn } from './folders'

/** What the dock shows before any choice: the first page's first tiles. */
export function firstTiles(settings: Pick<Settings, 'tiles' | 'layout'>): Tile[] {
  return tilesIn(settings.tiles.items, settings.tiles.pages, ROOT, ROOT).slice(0, settings.layout.dockCount)
}

/** The pinned tiles, in pin order, skipping any since deleted. */
export function dockPinned(settings: Pick<Settings, 'tiles' | 'layout'>): Tile[] {
  const pins = settings.layout.dockPins
  if (pins === null) return firstTiles(settings)
  const byId = new Map(settings.tiles.items.map((tile) => [tile.id, tile]))
  return pins.map((id) => byId.get(id)).filter((tile): tile is Tile => Boolean(tile))
}

export const isDocked = (settings: Pick<Settings, 'tiles' | 'layout'>, id: string): boolean =>
  dockPinned(settings).some((tile) => tile.id === id)

/**
 * Pins or unpins a tile. The first change starts from what the dock already shows, so pinning
 * one site does not empty the dock of the nine it was showing a moment ago.
 */
export function toggleDockPin(current: Settings, id: string): Settings {
  const shown = dockPinned(current).map((tile) => tile.id)
  const pins = shown.includes(id) ? shown.filter((pin) => pin !== id) : [...shown, id]
  return { ...current, layout: { ...current.layout, dockPins: pins } }
}
