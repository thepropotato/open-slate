import { WidgetInstance, type Settings, type GridItem, type Tile } from '@/core/settings/schema'
import { sizeOf } from '@/core/widgets/sizes'
import { getWidget } from '@/core/widgets/registry'
import { uid } from '@/core/util/id'
import { seedWithSource } from '@/features/tiles/seed'
import { hostOf } from '@/features/tiles/brand'

/**
 * A fresh install's first page, read from the browser's most-visited sites rather than fixed:
 * those sites become the tiles and the dock, and what they say about the person picks the
 * widgets. Nothing is fetched and nothing leaves the device; `topSites` is already granted.
 */

export interface SetupPlan {
  tiles: Tile[]
  widgets: string[]
  /** One line per choice, shown on the welcome card so the page explains itself. */
  reasons: string[]
}

interface Rule {
  widget: string
  hosts: string[]
  reason: string
}

// Most specific first; each widget is added once whatever matched it.
const RULES: Rule[] = [
  { widget: 'claude-usage', hosts: ['claude.ai'], reason: 'You use Claude, so your Claude limits are on your page' },
  { widget: 'chatgpt-usage', hosts: ['chatgpt.com', 'chat.openai.com'], reason: 'You use ChatGPT, so your ChatGPT limits are on your page' },
  {
    widget: 'timer',
    hosts: ['github.com', 'gitlab.com', 'linear.app', 'stackoverflow.com', 'atlassian.net', 'vercel.com', 'figma.com'],
    reason: 'You build things, so a focus timer is on your page',
  },
]

// The page has no header of its own, so the greeting and clock a new profile starts with stay first.
const FIRST = ['greeting', 'clock']
// Useful to anyone and needing no permission or account.
const ALWAYS = ['screentime', 'todo', 'notes']

export async function planSetup(): Promise<SetupPlan> {
  const { tiles, fromBrowser } = await seedWithSource()
  // Only the browser's own sites say anything about the person; the fallback says nothing.
  const hosts = new Set(tiles.slice(0, fromBrowser).map((tile) => hostOf(tile.url)))
  const matches = (host: string) => [...hosts].some((seen) => seen === host || seen.endsWith(`.${host}`))

  const widgets: string[] = [...FIRST]
  const reasons: string[] = []
  for (const rule of RULES) {
    if (!rule.hosts.some(matches) || widgets.includes(rule.widget)) continue
    widgets.push(rule.widget)
    reasons.push(rule.reason)
  }
  widgets.push(...ALWAYS)
  if (fromBrowser === 0) {
    reasons.unshift('A few common sites start your tiles and dock until you add your own')
  } else {
    const yours = fromBrowser === 1 ? 'Your most visited site starts' : `Your ${fromBrowser} most visited sites start`
    const rest = fromBrowser < tiles.length ? ', with a few common ones after them' : ''
    reasons.unshift(`${yours} your tiles and dock${rest}`)
  }
  return { tiles, widgets: widgets.filter((type) => getWidget(type)), reasons }
}

/** Replaces tiles and widgets with the plan, laying widgets out left to right in rows. */
export function applyPlan(current: Settings, plan: SetupPlan): Settings {
  const instances = plan.widgets.map((type) => WidgetInstance.parse({ id: uid('w'), type }))
  const columns = current.widgets.columns
  const layout: GridItem[] = []
  let x = 0
  let y = 0
  let rowHeight = 0
  for (const instance of instances) {
    const size = sizeOf(getWidget(instance.type)?.defaultSize ?? 'medium')
    if (x + size.w > columns) {
      x = 0
      y += rowHeight
      rowHeight = 0
    }
    layout.push({ i: instance.id, x, y, w: size.w, h: size.h })
    x += size.w
    rowHeight = Math.max(rowHeight, size.h)
  }
  return {
    ...current,
    tiles: { ...current.tiles, items: plan.tiles },
    widgets: { ...current.widgets, instances, layout },
  }
}
