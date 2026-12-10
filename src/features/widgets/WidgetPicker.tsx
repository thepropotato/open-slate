import { useState } from 'react'
import { Icon } from '@/core/icons'
import { Button, TextInput } from '@/core/ui'
import { allWidgets } from '@/core/widgets/registry'
import type { AnyWidgetDefinition, WidgetCategory } from '@/core/widgets/types'
import { useSettings } from '@/core/settings/SettingsProvider'
import { permissions } from '@/core/platform/browser'
import './WidgetPicker.css'

// Widget gallery. Optional permissions are requested when a widget is added,
// not at install, so the extension asks only for what's actually used.

// In this order: what people come to a dashboard for first, the decorative last.
const SECTIONS: { id: WidgetCategory; label: string }[] = [
  { id: 'glance', label: 'At a glance' },
  { id: 'work', label: 'Get things done' },
  { id: 'browser', label: 'From your browser' },
  { id: 'extras', label: 'Extras' },
]
export function WidgetGallery({
  onAdd,
  onClose,
}: {
  onAdd: (definition: AnyWidgetDefinition) => void
  onClose?: () => void
}) {
  const [query, setQuery] = useState('')
  const [denied, setDenied] = useState<string | null>(null)

  const { layout, widgets } = useSettings()
  const needle = query.trim().toLowerCase()
  const items = allWidgets().filter(
    (w) =>
      !w.redundantIn?.includes(layout.shell) &&
      (!needle ||
        w.name.toLowerCase().includes(needle) ||
        w.description.toLowerCase().includes(needle)),
  )
  const onPage = (type: string) => widgets.instances.filter((instance) => instance.type === type).length

  const add = async (definition: AnyWidgetDefinition) => {
    const needs = definition.permissions ?? []
    const origins = definition.origins ?? []
    if (needs.length > 0 || origins.length > 0) {
      const granted =
        (await permissions.has(needs, origins)) || (await permissions.request(needs, origins))
      if (!granted) {
        setDenied(definition.name)
        return
      }
    }
    onAdd(definition)
  }

  return (
      <div className="picker">
        <TextInput value={query} onChange={setQuery} placeholder="Search widgets" wide type="search" />

        {denied ? (
          <p className="picker__denied">
            <Icon name="warning" /> {denied} needs browser access that was declined. It can be
            added once that permission is granted.
          </p>
        ) : null}

        {SECTIONS.map((section) => {
          const listed = items.filter((definition) => definition.category === section.id)
          if (!listed.length) return null
          return (
            <section key={section.id} className="picker__section" aria-label={section.label}>
              <h3 className="picker__heading">{section.label}</h3>
              <ul className="picker__grid">
                {listed.map((definition) => {
                  const count = onPage(definition.type)
                  return (
                    <li key={definition.type}>
                      <button type="button" className="picker__item" onClick={() => void add(definition)}>
                        <span className="picker__icon">
                          <Icon name={definition.icon} />
                        </span>
                        <span className="picker__text">
                          <span className="picker__name">
                            {definition.name}
                            {count ? <span className="picker__badge">{count === 1 ? 'On your page' : `${count} on your page`}</span> : null}
                            {definition.setupNote ? <span className="picker__badge picker__badge--setup">{definition.setupNote}</span> : null}
                          </span>
                          <span className="picker__desc">{definition.description}</span>
                        </span>
                        {definition.permissions?.length || definition.origins?.length ? (
                          <span className="picker__perm" title="Asks for browser access when added">
                            <Icon name="lock" />
                          </span>
                        ) : null}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}

        {items.length === 0 ? <p className="picker__empty">No widget matches that.</p> : null}

        {onClose ? (
          <div className="picker__foot">
            <Button variant="ghost" onClick={onClose}>
              Done
            </Button>
          </div>
        ) : null}
      </div>
  )
}
