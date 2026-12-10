import type { ReactNode } from 'react'

/** The title row every view after Home opens with. */
export function ViewHead({ title, lede, children }: { title: string; lede?: string; children?: ReactNode }) {
  return (
    <header className="view__head">
      <div>
        <h1 className="view__title">{title}</h1>
        {lede ? <p className="view__lede">{lede}</p> : null}
      </div>
      {children}
    </header>
  )
}
