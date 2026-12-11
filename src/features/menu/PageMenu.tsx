import { createContext, useContext } from 'react'
import type { MenuItem } from './ContextMenu'

/**
 * The page's own right-click actions - add, arrange, wallpaper, find, customise - built once by
 * the new tab, for a right-click on empty space in any band. Outside the new tab (the settings
 * preview) there are none.
 */
export type PageMenuItems = (options?: { pageId?: string }) => MenuItem[]

const PageMenuContext = createContext<PageMenuItems>(() => [])

export const PageMenuProvider = PageMenuContext.Provider

export const usePageMenu = (): PageMenuItems => useContext(PageMenuContext)

/**
 * A tile's or a widget's own actions when one was clicked, the page's otherwise. Mixing the two put
 * Customise beside Configure and Edit, page-wide actions in a menu about one thing.
 */
export function scopedItems(own: MenuItem[], page: MenuItem[]): MenuItem[] {
  return own.length > 0 ? own : page
}
