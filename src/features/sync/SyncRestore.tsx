import { useState } from 'react'
import { Button } from '@/core/ui'
import { useSyncOffer, useSyncOfferActions } from '@/core/settings/useSettingsSync'
import './SyncRestore.css'

/**
 * Offers the slate another device left in Chrome sync. Shown inside the welcome card on a
 * fresh install, and on its own anywhere else, until the person restores or declines it.
 */
export function SyncRestore({ inline = false, onRestored }: { inline?: boolean; onRestored?: () => void }) {
  const offer = useSyncOffer()
  const { restore, keep } = useSyncOfferActions()
  const [busy, setBusy] = useState(false)
  if (!offer) return null

  const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(offer.at)
  const what = [plural(offer.tiles, 'tile'), plural(offer.widgets, 'widget')].join(' and ')

  return (
    <section className={inline ? 'sync-restore sync-restore--inline' : 'sync-restore'} aria-label="Restore your slate">
      <div className="sync-restore__text">
        <strong>Your slate is in Chrome sync</strong>
        <span>
          {what}, saved {when}.
        </span>
      </div>
      <div className="sync-restore__actions">
        {inline ? null : (
          <Button variant="ghost" disabled={busy} onClick={() => void keep()}>
            Keep this one
          </Button>
        )}
        <Button
          variant="primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            await restore()
            onRestored?.()
          }}
        >
          Restore it
        </Button>
      </div>
    </section>
  )
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
