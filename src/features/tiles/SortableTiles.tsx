import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
} from '@dnd-kit/core'
import { restrictToParentElement } from '@dnd-kit/modifiers'
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  type SortingStrategy,
} from '@dnd-kit/sortable'
import { useState } from 'react'
import { CSS } from '@dnd-kit/utilities'
import type { Tile as TileModel, Tiles as TilesSettings } from '@/core/settings/schema'
import { Tile } from './Tile'

// Drag-to-reorder, mounted only while arranging: the drag library is a
// meaningful share of the new tab's bundle.
export function SortableTiles({
  items,
  settings,
  showHint,
  childUrlsFor,
  onReorder,
  onMoveToFolder,
  onOpenFolder,
}: {
  items: TileModel[]
  settings: TilesSettings
  showHint: boolean
  childUrlsFor?: (id: string) => string[]
  onReorder: (next: TileModel[]) => void
  /** Called when a tile is dropped onto a folder. */
  onMoveToFolder?: (tileId: string, folderId: string) => void
  onOpenFolder?: (id: string) => void
}) {
  const sensors = useSensors(
    // A short distance threshold keeps clicks clicking and drags dragging.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const ids = items.map((tile) => tile.id)

  // While a tile is over a folder, nothing shifts to make room. Otherwise the folder slid out
  // from under the pointer as it was reached, still lit as the target, and letting go where it now
  // showed reordered the tile instead of filing it.
  const [overFolder, setOverFolder] = useState(false)
  const intoFolder = (activeId: string, overId: string | undefined) =>
    items.find((tile) => tile.id === overId)?.kind === 'folder' &&
    items.find((tile) => tile.id === activeId)?.kind !== 'folder'
  const onDragOver = ({ active, over }: DragOverEvent) =>
    setOverFolder(Boolean(onMoveToFolder) && intoFolder(String(active.id), over ? String(over.id) : undefined))
  const strategy: SortingStrategy = (args) => (overFolder ? null : rectSortingStrategy(args))

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setOverFolder(false)
    if (!over || active.id === over.id) return
    const activeId = String(active.id)
    const overId = String(over.id)

    // Dropping onto a folder files the tile away. Folders do not nest, so a
    // folder dropped on a folder still just reorders.
    if (onMoveToFolder && intoFolder(activeId, overId)) {
      onMoveToFolder(activeId, overId)
      return
    }

    const from = ids.indexOf(activeId)
    const to = ids.indexOf(overId)
    if (from < 0 || to < 0) return
    onReorder(arrayMove(items, from, to))
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToParentElement]}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => setOverFolder(false)}
    >
      <SortableContext items={ids} strategy={strategy}>
        {items.map((tile, index) => (
          <SortableTile
            key={tile.id}
            tile={tile}
            index={index}
            settings={settings}
            showHint={showHint}
            childUrls={childUrlsFor?.(tile.id)}
            onOpenFolder={onOpenFolder}
            filing={overFolder}
          />
        ))}
      </SortableContext>
    </DndContext>
  )
}

function SortableTile({
  tile,
  index,
  settings,
  showHint,
  childUrls,
  onOpenFolder,
  filing,
}: {
  tile: TileModel
  index: number
  settings: TilesSettings
  showHint: boolean
  childUrls?: string[]
  onOpenFolder?: (id: string) => void
  /** A tile is being held over a folder. */
  filing: boolean
}) {
  const { setNodeRef, transform, transition, isDragging, isOver, attributes, listeners } =
    useSortable({ id: tile.id })

  return (
    <Tile
      tile={tile}
      index={index}
      settings={settings}
      showHint={showHint}
      childUrls={childUrls}
      onOpenFolder={onOpenFolder}
      drag={{
        ref: setNodeRef,
        handleProps: { ...attributes, ...listeners },
        style: {
          // The held tile shrinks over a folder, so the folder's highlight shows around it.
          transform: CSS.Transform.toString(
            transform && isDragging && filing ? { ...transform, scaleX: 0.6, scaleY: 0.6 } : transform,
          ),
          transition: transition ?? undefined,
          opacity: isDragging ? 0.85 : undefined,
        },
        dragging: isDragging,
        // Highlights a folder that is about to receive the dragged tile.
        dropTarget: isOver && tile.kind === 'folder',
      }}
    />
  )
}
