import { PageManager } from '@/features/tiles/PageManager'
import { TopSitesAction } from '@/features/tiles/TopSitesAction'
import type { Section } from '../types'

export const tilesSection: Section = {
  id: 'tiles',
  label: 'Tiles',
  icon: 'layers',
  groups: [
    {
      id: 'general',
      fields: [
        { path: 'tiles.enabled', label: 'Show tiles', control: { kind: 'toggle' } },
        {
          path: 'tiles.openIn',
          label: 'Open links in',
          control: {
            kind: 'segmented',
            options: [
              { value: 'current', label: 'This tab' },
              { value: 'newTab', label: 'New tab' },
            ],
          },
        },
        {
          path: 'tiles.showAddButton',
          label: 'Show the add button',
          control: { kind: 'toggle' },
        },
        {
          label: 'Most-visited sites',
          help: 'Adds the sites you visit most, skipping any already pinned.',
          control: { kind: 'custom', render: () => <TopSitesAction /> },
          keywords: 'top sites frequent',
        },
      ],
    },
    {
      id: 'pages',
      label: 'Pages',
      help: 'Split your tiles across pages. Deleting a page moves its tiles to Main.',
      when: (s) => s.tiles.enabled,
      fields: [
        {
          label: 'Your pages',
          control: { kind: 'custom', render: () => <PageManager />, stacked: true },
          keywords: 'page multiple screens groups',
        },
        {
          path: 'tiles.pageSwitcher',
          label: 'Page switcher',
          control: {
            kind: 'segmented',
            options: [
              { value: 'dots', label: 'Dots' },
              { value: 'tabs', label: 'Names' },
              { value: 'hidden', label: 'Hidden' },
            ],
          },
          when: (s) => s.tiles.pages.length > 0,
        },
      ],
    },
    {
      id: 'shape',
      label: 'Size and shape',
      when: (s) => s.tiles.enabled,
      fields: [
        {
          path: 'tiles.style',
          label: 'Style',
          help: 'Tiles are plates with the title on them; icons are round marks with the title underneath.',
          control: {
            kind: 'segmented',
            options: [
              { value: 'plate', label: 'Tiles' },
              { value: 'icon', label: 'Icons' },
            ],
          },
          keywords: 'plate favicon circle chrome default shortcut',
        },
        {
          path: 'tiles.columns',
          label: 'Columns',
          help: 'A row of this many, filling the width. Zero fits as many as the tile width allows.',
          control: { kind: 'slider', min: 0, max: 16, format: (v) => (v === 0 ? 'Auto' : String(v)) },
        },
        {
          path: 'tiles.width',
          label: 'Tile width',
          help: 'With a column count the tiles fill the row instead, matching the widgets.',
          when: (s) => s.tiles.columns === 0,
          control: { kind: 'slider', min: 60, max: 400, step: 2, unit: 'px' },
        },
        {
          path: 'tiles.aspect',
          label: 'Shape',
          help: 'Ratio of width to height. 1.0 is a square.',
          // Icons are round, so there is no ratio to set.
          when: (s) => s.tiles.style === 'plate',
          control: { kind: 'slider', min: 0.5, max: 3, step: 0.05, format: (v) => `${v.toFixed(2)}:1` },
        },
        {
          path: 'tiles.gap',
          label: 'Spacing',
          control: { kind: 'slider', min: 0, max: 64, unit: 'px' },
        },
        {
          path: 'tiles.radius',
          label: 'Corner radius',
          help: 'Inherits the global radius unless overridden here.',
          control: {
            kind: 'nullableSlider',
            min: 0,
            max: 60,
            unit: 'px',
            inheritLabel: 'Inherit',
            fallback: (s) => s.appearance.radius,
          },
          keywords: 'rounded boxy square',
        },
      ],
    },
    {
      id: 'artwork',
      label: 'Artwork',
      when: (s) => s.tiles.enabled,
      fields: [
        {
          path: 'tiles.sharpIcons',
          label: 'Sharp site icons',
          help: "For a site without a built-in logo, asks the site itself for its large icon instead of using the browser's small one. Only that site is asked, and the icon is kept by the browser.",
          keywords: 'favicon blurry icon quality high resolution apple touch network',
          control: { kind: 'toggle' },
        },
        {
          path: 'tiles.plateStyle',
          label: 'Plate colour',
          help: 'Brand paints the tile in the site colour; neutral keeps the theme surface.',
          // Nothing to colour without a plate.
          when: (s) => s.tiles.style === 'plate',
          control: {
            kind: 'segmented',
            options: [
              { value: 'brand', label: 'Brand' },
              { value: 'neutral', label: 'Neutral' },
              { value: 'tinted', label: 'Tinted' },
              { value: 'transparent', label: 'None' },
            ],
          },
        },
        {
          path: 'tiles.imageFit',
          label: 'Image fit',
          control: {
            kind: 'segmented',
            options: [
              { value: 'contain', label: 'Contain' },
              { value: 'cover', label: 'Cover' },
            ],
          },
        },
        {
          path: 'tiles.imagePadding',
          label: 'Image padding',
          control: { kind: 'slider', min: 0, max: 40, unit: 'px' },
        },
        {
          path: 'tiles.hoverEffect',
          label: 'Hover effect',
          control: {
            kind: 'select',
            options: [
              { value: 'none', label: 'None' },
              { value: 'lift', label: 'Lift' },
              { value: 'zoom', label: 'Zoom' },
              { value: 'glow', label: 'Glow' },
              { value: 'tilt', label: 'Tilt' },
            ],
          },
        },
      ],
    },
    {
      id: 'labels',
      label: 'Labels',
      when: (s) => s.tiles.enabled,
      fields: [
        {
          path: 'tiles.labelPlacement',
          label: 'Title position',
          // An icon's name always sits underneath: inside a plate that is not
          // drawn, it would be text floating over the wallpaper.
          when: (s) => s.tiles.style === 'plate',
          control: {
            kind: 'select',
            options: [
              { value: 'below', label: 'Below the tile' },
              { value: 'inside-bottom', label: 'Inside, bottom' },
              { value: 'inside-top', label: 'Inside, top' },
              { value: 'none', label: 'Hidden' },
            ],
          },
        },
        {
          path: 'tiles.labelVisibility',
          label: 'Show title',
          control: {
            kind: 'segmented',
            options: [
              { value: 'always', label: 'Always' },
              { value: 'hover', label: 'On hover' },
              { value: 'never', label: 'Never' },
            ],
          },
          when: (s) => s.tiles.style === 'icon' || s.tiles.labelPlacement !== 'none',
        },
        {
          path: 'tiles.labelAlign',
          label: 'Title alignment',
          control: {
            kind: 'segmented',
            options: [
              { value: 'start', label: 'Left' },
              { value: 'center', label: 'Centre' },
              { value: 'end', label: 'Right' },
            ],
          },
          when: (s) => s.tiles.style === 'icon' || s.tiles.labelPlacement !== 'none',
        },
      ],
    },
  ],
}
