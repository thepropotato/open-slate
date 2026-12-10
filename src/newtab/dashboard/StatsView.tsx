import { useMemo, useState } from 'react'
import { Icon } from '@/core/icons'
import { Button } from '@/core/ui'
import { faviconUrl } from '@/core/platform/browser'
import {
  dayKey,
  daySeconds,
  daysBack,
  emptyDay,
  formatDuration,
  totals,
  type DayStats,
} from '@/core/stats/store'
import { clearStats, disableStats, enableStats, useStats } from '@/core/stats/useStats'
import { ViewHead } from './ViewHead'

type Range = 'today' | 'week' | 'month'
const RANGE_DAYS: Record<Range, number> = { today: 1, week: 7, month: 30 }
const RANGE_LABEL: Record<Range, string> = { today: 'Today', week: '7 days', month: '30 days' }

export function StatsView() {
  const stats = useStats()
  if (!stats.ready) return <section className="view view--stats" />
  return (
    <section className="view view--stats">
      <ViewHead title="Stats" lede="Where your time online goes: time on each site while its tab is in front and you are at the keyboard." />
      {stats.on || Object.keys(stats.days).length ? <Dashboard days={stats.days} on={stats.on} /> : <TurnOn />}
    </section>
  )
}

function TurnOn() {
  const [denied, setDenied] = useState(false)
  return (
    <div className="stats-intro surface">
      <Icon name="stats" className="stats-intro__icon" />
      <h2>See how many hours go to GitHub, YouTube or anything else</h2>
      <ul>
        <li>Time per site today, this week and this month, and how this week compares with the last.</li>
        <li>Only the site's name and the seconds are kept: never the page, its address or its content.</li>
        <li>Kept on this device for 90 days. Nothing is sent anywhere.</li>
      </ul>
      <div className="stats-intro__actions">
        <Button
          variant="primary"
          icon="stats"
          onClick={async () => setDenied(!(await enableStats()))}
        >
          Turn on stats
        </Button>
        <span>Chrome asks to let Open Slate see your tabs and when you are idle.</span>
      </div>
      {denied ? <p className="stats-intro__note">Chrome did not grant access, so nothing is tracked.</p> : null}
    </div>
  )
}

function Dashboard({ days, on }: { days: Record<string, DayStats>; on: boolean }) {
  const today = dayKey(new Date())
  // An empty "today" first thing in the morning is a blank card; the week says more.
  const [range, setRange] = useState<Range>(() => (daySeconds(days[today] ?? emptyDay()) > 0 ? 'today' : 'week'))
  const week = daysBack(7)
  const lastWeek = daysBack(14).slice(0, 7)
  const get = (key: string) => days[key] ?? emptyDay()

  const todaySeconds = daySeconds(get(today))
  const weekSeconds = week.reduce((sum, key) => sum + daySeconds(get(key)), 0)
  const lastWeekSeconds = lastWeek.reduce((sum, key) => sum + daySeconds(get(key)), 0)
  const todaySites = totals([get(today)])
  const sites = useMemo(() => totals(daysBack(RANGE_DAYS[range]).map((key) => days[key] ?? emptyDay())), [days, range])

  const change = lastWeekSeconds > 0 ? Math.round(((weekSeconds - lastWeekSeconds) / lastWeekSeconds) * 100) : null

  return (
    <>
      {!on ? (
        <p className="stats-paused">
          <Icon name="pause" /> Stats are off, so nothing new is being counted. <TurnBackOn />
        </p>
      ) : null}

      <div className="stat-tiles">
        <StatTile label="Today" value={formatDuration(todaySeconds)} note={`${todaySites.length} sites`} />
        <StatTile
          label="This week"
          value={formatDuration(weekSeconds)}
          note={change === null ? 'No week before to compare' : `${change > 0 ? 'Up' : change < 0 ? 'Down' : 'Level'} ${Math.abs(change)}% on last week`}
        />
        <StatTile
          label="Top site today"
          value={todaySites[0]?.host ?? 'None yet'}
          note={todaySites[0] ? formatDuration(todaySites[0].seconds) : 'Browse a little'}
          host={todaySites[0]?.host}
        />
        <StatTile
          label="Daily average"
          value={formatDuration(weekSeconds / 7)}
          note="Over the last 7 days"
        />
      </div>

      <div className="stats-grid">
        <div className="stats-card surface">
          <h3>Time online, last 7 days</h3>
          <WeekBars keys={week} days={days} today={today} />
        </div>

        <div className="stats-card surface stats-card--sites">
          <div className="stats-card__head">
            <h3>Top sites</h3>
            <div className="seg" role="tablist" aria-label="Range">
              {(Object.keys(RANGE_DAYS) as Range[]).map((key) => (
                <button key={key} type="button" role="tab" aria-selected={range === key} onClick={() => setRange(key)}>
                  {RANGE_LABEL[key]}
                </button>
              ))}
            </div>
          </div>
          <SiteList sites={sites.slice(0, 10)} />
        </div>

        <div className="stats-card surface stats-card--wide">
          <h3>Last 12 weeks</h3>
          <Heatmap days={days} />
        </div>
      </div>

      <StatsFooter on={on} />
    </>
  )
}

function TurnBackOn() {
  return (
    <button type="button" className="link-btn" onClick={() => void enableStats()}>
      Turn back on
    </button>
  )
}

function StatTile({ label, value, note, host }: { label: string; value: string; note: string; host?: string }) {
  return (
    <div className="stat-tile surface">
      <span className="stat-tile__label">{label}</span>
      <span className="stat-tile__value">
        {host ? <img src={faviconUrl(`https://${host}/`, 32)} alt="" /> : null}
        {value}
      </span>
      <span className="stat-tile__note">{note}</span>
    </div>
  )
}

function WeekBars({ keys, days, today }: { keys: string[]; days: Record<string, DayStats>; today: string }) {
  const values = keys.map((key) => daySeconds(days[key] ?? emptyDay()))
  const max = Math.max(...values, 60)
  const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
  return (
    <div className="week-bars" role="img" aria-label={`Time online each day: ${keys.map((key, i) => `${key} ${formatDuration(values[i]!)}`).join(', ')}`}>
      {keys.map((key, i) => {
        const [y, m, d] = key.split('-').map(Number)
        const label = weekday.format(new Date(y!, m! - 1, d!))
        return (
          <div key={key} className="week-bars__col" data-today={key === today || undefined} data-tip={`${label}: ${formatDuration(values[i]!)}`}>
            <div className="week-bars__track">
              <div className="week-bars__bar" style={{ height: `${(values[i]! / max) * 100}%` }} />
            </div>
            <span className="week-bars__label">{label}</span>
          </div>
        )
      })}
    </div>
  )
}

function SiteList({ sites }: { sites: ReturnType<typeof totals> }) {
  if (!sites.length) return <p className="stats-empty">Nothing counted in this range yet.</p>
  const max = sites[0]!.seconds || 1
  return (
    <ol className="site-list">
      {sites.map((site) => (
        <li key={site.host}>
          <a href={`https://${site.host}/`} className="site-list__row">
            <img src={faviconUrl(`https://${site.host}/`, 32)} alt="" />
            <span className="site-list__host">{site.host}</span>
            <span className="site-list__time">{formatDuration(site.seconds)}</span>
            <span className="site-list__visits">{site.visits} {site.visits === 1 ? 'visit' : 'visits'}</span>
            <span className="site-list__bar" style={{ width: `${(site.seconds / max) * 100}%` }} />
          </a>
        </li>
      ))}
    </ol>
  )
}

/** Twelve weeks of days, a column per week from Monday, shaded by time online. */
function Heatmap({ days }: { days: Record<string, DayStats> }) {
  const now = new Date()
  // Back to the Monday eleven weeks before this week's.
  const offset = (now.getDay() + 6) % 7
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset - 77)
  const cells: { key: string; seconds: number; future: boolean }[] = []
  for (let i = 0; i < 84; i += 1) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
    const key = dayKey(date)
    cells.push({ key, seconds: daySeconds(days[key] ?? emptyDay()), future: date > now })
  }
  const max = Math.max(...cells.map((cell) => cell.seconds), 1)
  const format = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
  return (
    <div className="heatmap" role="img" aria-label="Time online each day over the last twelve weeks">
      {cells.map((cell) => {
        const [y, m, d] = cell.key.split('-').map(Number)
        // Five steps of one hue; zero stays the empty cell, not the lightest step.
        const step = cell.seconds === 0 ? 0 : Math.min(4, Math.ceil((cell.seconds / max) * 4))
        return (
          <span
            key={cell.key}
            className="heatmap__cell"
            data-step={step}
            data-future={cell.future || undefined}
            data-tip={cell.future ? undefined : `${format.format(new Date(y!, m! - 1, d!))}: ${formatDuration(cell.seconds)}`}
          />
        )
      })}
    </div>
  )
}

function StatsFooter({ on }: { on: boolean }) {
  const [confirm, setConfirm] = useState(false)
  return (
    <footer className="stats-foot">
      <span>
        <Icon name="lock" /> Site names and seconds only, kept on this device. Video watched without touching the keyboard or mouse stops counting after two minutes.
      </span>
      <span className="stats-foot__actions">
        {on ? (
          <button type="button" className="link-btn" onClick={() => void disableStats()}>
            Turn off
          </button>
        ) : null}
        {confirm ? (
          <button type="button" className="link-btn link-btn--danger" onClick={() => void clearStats().then(() => setConfirm(false))}>
            Delete all stats
          </button>
        ) : (
          <button type="button" className="link-btn" onClick={() => setConfirm(true)}>
            Clear stats
          </button>
        )}
      </span>
    </footer>
  )
}
