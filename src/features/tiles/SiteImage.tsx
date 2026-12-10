import { useState } from 'react'
import { MIN_TOUCH_ICON, rememberMiss } from './touchIcon'

/**
 * A site's icon: the first of the site's own large icons that exists, Chrome's favicon when none
 * does. Each candidate is tried on the previous one's error, so a missing icon costs one failed
 * request and then nothing, since the miss is remembered.
 */
export function SiteImage({
  sharp,
  fallback,
  className,
  size,
}: {
  sharp: string[]
  fallback: string
  className: string
  size?: number
}) {
  const [failed, setFailed] = useState<string[]>([])
  const candidate = sharp.find((src) => !failed.includes(src))
  const useSharp = candidate !== undefined
  const miss = () => {
    if (!candidate) return
    rememberMiss(candidate)
    setFailed((before) => [...before, candidate])
  }
  return (
    <img
      key={candidate ?? 'fallback'}
      className={`${className}${useSharp ? ' site-image--sharp' : ''}`}
      src={candidate ?? fallback}
      width={size}
      height={size}
      alt=""
      loading="lazy"
      decoding="async"
      // No referrer: the site learns that its icon was asked for, not from where.
      referrerPolicy="no-referrer"
      onError={useSharp ? miss : undefined}
      onLoad={
        useSharp
          ? (event) => {
              if (event.currentTarget.naturalWidth < MIN_TOUCH_ICON) miss()
            }
          : undefined
      }
    />
  )
}
