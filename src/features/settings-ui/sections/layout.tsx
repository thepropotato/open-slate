import type { Section } from '../types'
import { BandOrder } from '../BandOrder'

export const layoutSection: Section = {
  id: 'layout',
  label: 'Layout',
  icon: 'layout',
  groups: [
    {
      id: 'style',
      label: 'Style',
      fields: [
        {
          path: 'layout.shell',
          label: 'Layout',
          help: 'A dashboard with a sidebar, views and a dock, or the classic single page of search, tiles and widgets.',
          keywords: 'dashboard classic sidebar old layout page',
          control: {
            kind: 'segmented',
            options: [
              { value: 'dashboard', label: 'Dashboard' },
              { value: 'classic', label: 'Classic' },
            ],
          },
        },
        {
          path: 'layout.sidebar',
          label: 'Sidebar',
          help: 'Icons with their names, or icons alone. Narrow windows always get icons alone.',
          keywords: 'sidebar collapse rail labels',
          when: (s) => s.layout.shell === 'dashboard',
          control: {
            kind: 'segmented',
            options: [
              { value: 'expanded', label: 'Names' },
              { value: 'collapsed', label: 'Icons' },
            ],
          },
        },
        {
          path: 'layout.dock',
          label: 'Dock',
          help: 'Your first sites along the foot of every view.',
          keywords: 'dock taskbar sites bottom bar',
          when: (s) => s.layout.shell === 'dashboard',
          control: { kind: 'toggle' },
        },
        {
          path: 'layout.dockCount',
          label: 'Sites in the dock',
          keywords: 'dock count number',
          when: (s) => s.layout.shell === 'dashboard' && s.layout.dock,
          control: { kind: 'slider', min: 3, max: 16, step: 1 },
        },
      ],
    },
    {
      id: 'view',
      label: 'View',
      // Bands and panes are the classic page's; the dashboard has views instead.
      when: (s) => s.layout.shell === 'classic',
      fields: [
        {
          path: 'layout.viewMode',
          label: 'Widgets and tiles',
          help: 'One scrolling page, or two tabs behind a switch.',
          control: {
            kind: 'segmented',
            options: [
              { value: 'scroll', label: 'One page' },
              { value: 'tabs', label: 'Two tabs' },
            ],
          },
        },
        {
          path: 'layout.order',
          label: 'Order',
          help: 'Which comes first on the page, below search.',
          keywords: 'swap reorder sections widgets tiles first',
          when: (s) => s.layout.viewMode === 'scroll',
          control: { kind: 'custom', render: () => <BandOrder /> },
        },
        {
          path: 'layout.defaultPane',
          label: 'Open on',
          help: 'Which side a new tab starts on.',
          when: (s) => s.layout.viewMode === 'tabs',
          control: {
            kind: 'segmented',
            options: [
              { value: 'last', label: 'Last used' },
              { value: 'widgets', label: 'Widgets' },
              { value: 'tiles', label: 'Tiles' },
            ],
          },
        },
      ],
    },
    {
      id: 'page',
      label: 'Page',
      fields: [
        {
          path: 'layout.align',
          label: 'Vertical position',
          control: {
            kind: 'segmented',
            options: [
              { value: 'top', label: 'Top' },
              { value: 'center', label: 'Centre' },
              { value: 'bottom', label: 'Bottom' },
            ],
          },
        },
        {
          path: 'layout.maxWidth',
          label: 'Content width',
          control: { kind: 'slider', min: 600, max: 2400, step: 20, unit: 'px' },
        },
        {
          path: 'layout.paddingY',
          label: 'Vertical padding',
          control: { kind: 'slider', min: 0, max: 200, step: 4, unit: 'px' },
        },
        {
          path: 'layout.gap',
          label: 'Gap between bands',
          control: { kind: 'slider', min: 0, max: 120, step: 2, unit: 'px' },
        },
      ],
    },
  ],
}
