import { createContext, useContext } from 'react'
import type { MenuItem } from './ContextMenu'

/**
 * The page's own right-click actions - add, arrange, wallpaper, find, customise - built once by
 * the new tab and appended by every band, so a right-click on a tile or a widget offers the same
 * page actions as one on empty space, instead of a shorter menu that depends on where you clicked.
 * Outside the new tab (the settings preview) there are none.
 */
export type PageMenuItems = (options?: { pageId?: string }) => MenuItem[]

const PageMenuContext = createContext<PageMenuItems>(() => [])

export const PageMenuProvider = PageMenuContext.Provider

export const usePageMenu = (): PageMenuItems => useContext(PageMenuContext)

/** An item's own actions, then the page's, with a rule between when there are both. */
export function withPageItems(own: MenuItem[], page: MenuItem[]): MenuItem[] {
  if (own.length === 0 || page.length === 0) return [...own, ...page]
  const [first, ...rest] = page
  return [...own, { ...first!, separatorBefore: true }, ...rest]
}
