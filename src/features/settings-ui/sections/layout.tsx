import type { Section } from '../types'
import { BandOrder } from '../BandOrder'

export const layoutSection: Section = {
  id: 'layout',
  label: 'Layout',
  icon: 'columns',
  groups: [
    {
      id: 'view',
      label: 'View',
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
    {
      id: 'dock',
      label: 'Dock',
      fields: [
        {
          path: 'layout.dockSites',
          label: 'Sites in the dock',
          help: 'Your picks: right-click any tile and choose Add to dock. Most used: your top sites from Stats over the last week, kept up to date.',
          keywords: 'dock taskbar sites bottom bar pin pinned most used top',
          control: {
            kind: 'segmented',
            options: [
              { value: 'pinned', label: 'Your picks' },
              { value: 'top', label: 'Most used' },
              { value: 'off', label: 'Off' },
            ],
          },
        },
        {
          path: 'layout.dockCount',
          label: 'How many',
          help: 'The most the dock shows when it chooses for you. Your picks are never cut short.',
          keywords: 'dock count number sites',
          when: (s) => s.layout.dockSites !== 'off',
          control: { kind: 'slider', min: 3, max: 16, step: 1 },
        },
      ],
    },
  ],
}
