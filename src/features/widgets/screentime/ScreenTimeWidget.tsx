import { z } from 'zod'
import { Icon } from '@/core/icons'
import { faviconUrl } from '@/core/platform/browser'
import { useSettingsActions } from '@/core/settings/SettingsProvider'
import { dayKey, daySeconds, daysBack, emptyDay, formatDuration, totals } from '@/core/stats/store'
import { enableStats, useStats } from '@/core/stats/useStats'
import { registerWidget } from '@/core/widgets/registry'
import type { WidgetProps } from '@/core/widgets/types'
import './screentime.css'

// Today's time online at a glance, from the same tracker as the Stats view, which it opens.

const ScreenTimeConfig = z.object({})
type ScreenTimeConfig = z.infer<typeof ScreenTimeConfig>

function ScreenTimeWidget({ sizeName }: WidgetProps<ScreenTimeConfig>) {
  const stats = useStats()
  const { update } = useSettingsActions()
  const openStats = () => update((current) => ({ ...current, layout: { ...current.layout, view: 'stats' } }))

  if (!stats.ready) return <div className="screentime" />
  if (!stats.on && Object.keys(stats.days).length === 0) {
    return (
      <div className="screentime screentime--off">
        <Icon name="stats" />
        <p>See how long you spend on each site, kept on this device.</p>
        <button type="button" className="screentime__on" onClick={() => void enableStats()}>
          Turn on stats
        </button>
      </div>
    )
  }

  const today = stats.days[dayKey(new Date())] ?? emptyDay()
  const yesterday = stats.days[daysBack(2)[0]!] ?? emptyDay()
  const seconds = daySeconds(today)
  const before = daySeconds(yesterday)
  const sites = totals([today]).slice(0, sizeName === 'medium' ? 2 : 4)
  const max = sites[0]?.seconds || 1

  return (
    <button type="button" className="screentime" onClick={openStats} title="Open Stats">
      <span className="screentime__label">Today online</span>
      <span className="screentime__total">{formatDuration(seconds)}</span>
      <span className="screentime__compare">
        {before ? `Yesterday: ${formatDuration(before)}` : 'Counting since you turned it on'}
      </span>
      {sites.length ? (
        <ul className="screentime__sites">
          {sites.map((site) => (
            <li key={site.host}>
              <img src={faviconUrl(`https://${site.host}/`, 32)} alt="" />
              <span className="screentime__host">{site.host}</span>
              <span className="screentime__time">{formatDuration(site.seconds)}</span>
              <span className="screentime__bar" style={{ width: `${(site.seconds / max) * 100}%` }} />
            </li>
          ))}
        </ul>
      ) : null}
    </button>
  )
}

registerWidget<ScreenTimeConfig>({
  type: 'screentime',
  name: 'Screen time',
  description: 'Time online today and the sites it went to. Opens Stats.',
  icon: 'stats',
  category: 'glance',
  configSchema: ScreenTimeConfig,
  sizes: ['medium', 'large'],
  defaultSize: 'large',
  Component: ScreenTimeWidget,
})
