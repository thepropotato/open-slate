import { useNow } from '@/core/hooks'
import { useSettings } from '@/core/settings/SettingsProvider'
import { timeParts } from '@/core/util/time'

/** The time, the date and a greeting, which every dashboard opens on; no widget to add first. */
export function HomeHeader() {
  const { behavior } = useSettings()
  const now = useNow('minute')
  const timeZone = behavior.timezone || undefined
  const locale = behavior.locale || undefined
  const { hours24 } = timeParts(now, timeZone)
  const name = behavior.greetingName.trim()
  const part = hours24 < 5 ? 'Good night' : hours24 < 12 ? 'Good morning' : hours24 < 18 ? 'Good afternoon' : 'Good evening'

  const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone }).format(now)
  const date = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(now)

  return (
    <header className="home-head">
      <p className="home-head__greeting">{name ? `${part}, ${name}` : part}</p>
      <div className="home-head__row">
        <time className="home-head__time" dateTime={now.toISOString()}>
          {time}
        </time>
        <span className="home-head__date">{date}</span>
      </div>
    </header>
  )
}
