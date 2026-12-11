# Chrome Web Store listing copy

Paste-ready fields for the listing. The permission justifications and the
single-purpose statement live in [`../STORE.md`](../STORE.md), which is the file
a reviewer's questions map to.

## Name

```
Open Slate - New Tab Dashboard
```

## Short description (132 characters max)

```
A blank tab is a blank page. Sketch on it. A speed dial and dashboard for the new tab. No analytics.
```

*100 characters.*

## Detailed description

```
A blank tab is a blank page. Sketch on it.

You open a new tab dozens of times a day and never chose what's on it. Open
Slate replaces it with a speed dial and dashboard - tiles, widgets, a dock and a
wallpaper engine, with close to everything about the look under your control.

It sets itself up from the sites you visit most: they become your tiles and your
dock, and they choose a few widgets to start with. The welcome card says what it
chose and why, and all of it can be changed.

NEW IN VERSION 2
A dock along the foot of the page with your sites and every tool one click away.
Stats, a private record of where your time online goes. Twelve more built-in
wallpapers. A Liquid glass surface. Sharper site icons. And sync on by default, so
a reinstall or a new computer gets everything back.

SEE WHERE YOUR HOURS GO
Stats shows how long you spend on each site today, this week and this month, how
this week compares with the last, your busiest sites, and twelve weeks of days
with your streak and busiest day. Time counts only while a site's tab is in front
and you are at the keyboard. It is off until you turn it on, and then keeps only
each site's name and the seconds, on your device, for 90 days. A Screen time
widget puts today's total on the page.

TILES THAT LOOK LIKE THE SITES THEY OPEN
Logos for 233 sites come bundled, drawn in the brand's own colour. Every other
site gets the large icon it publishes for phones, or its favicon where it has
none, on a plate tinted by sampling that icon, so the grid stays coherent even for sites nobody has a logo for. Drag to
reorder, drop onto a folder to file it away, split tiles across named pages, or
open by position with Alt+1 to Alt+9.

NINETEEN WIDGETS, AND NONE OF THEM OVERLAP
A grid of square cells with five standard sizes that widgets snap to, the way
phone widgets do. Growing or dropping one moves whatever was in the way - at
every window size, not just the one you are looking at.

Clock (ten faces), weather, calendar, notes, greeting, tasks (priorities, due
dates and filters, all typed rather than clicked), timer (pomodoro, countdown,
stopwatch), RSS feeds, crypto prices, Claude and ChatGPT usage, Spotify,
recently closed tabs, most visited, open tabs with a duplicate finder,
bookmarks, history, downloads and screen time.

YOUR AI LIMITS, WITHOUT OPENING A TAB TO CHECK
The Claude and ChatGPT widgets show what those services already show you - what
you have spent, what is left, and when it resets - on the page you open in every
new tab. They read the account you are already signed in to, so there is no API
key and no second login, and a widget too small for every meter shows the one
closest to its limit. The readings refresh themselves, and the dock opens both at
full size beside Stats. Nothing is read until you add the widget and grant access
to that one site, and the readings stay on your device.

WHAT IS PLAYING, AND THE BUTTONS TO CHANGE IT
The Spotify widget shows the track, the artist and how far through it you are,
with play, pause and skip. Because it talks to Spotify's own API rather than a
browser tab, those buttons reach whichever device is actually playing - your
phone, the desktop app, a speaker - not just this browser. Controlling playback
needs Premium; seeing what is playing does not.

Spotify grants this kind of access per registered application, and its free tier
covers only a handful of named testers unless a company applies for a commercial
allowance, so an extension given away to everyone cannot sit inside one shared
registration. Instead the widget walks you through making your own, in a built-in
page that links to the right place and gives you the exact line to paste. It
takes about two minutes, once, and the access is yours: registered under your
account, kept on your device, and revocable without going through us.

SEARCH AND A COMMAND PALETTE
Searches run on your browser's own default engine, with address detection so
typing a host navigates, and an inline calculator. Cmd/Ctrl+K searches your tabs,
tiles, bookmarks, history and every settings command at once. Suggestions come
from your own data, with web completions alongside them - turn those off and the
box sends nothing anywhere as you type.

MAKE IT YOURS
Eight palettes, automatic light and dark, a corner radius from fully round to
fully square, five surface styles including Liquid glass, three densities, and an
accent that can be sampled from your wallpaper. Pick from 23 built-in wallpapers -
hills, sea, cities, space, pattern and pure colour - or use a solid colour, a
gradient, an image, a video or a slideshow, with dim, blur, brightness,
saturation, zoom, vignette and a slow-drift option.

Every preference is searchable and applies live across every open tab. Export
your whole configuration to a file, or share a theme code that carries the look
and a slate code that carries the arrangement - neither carrying your tiles,
notes or tasks. Four starter layouts get a new grid going in one click, and
the community gallery at openslate.byvenu.com/slates has more that people have
shared.

IT ASKS FOR NOTHING
No analytics, no telemetry, no crash reporting, no identifiers. No content
scripts - the extension runs on its own page and does not read the sites you
visit. The one exception is the Claude and ChatGPT widgets, which, once you add
one and allow that site, read your own usage figures from it and nothing else. It installs with eight permissions, none of which
can read the content of a page you visit (the toolbar button's activeTab only
sees the current page's address and title when you click it); tabs, history, bookmarks, downloads, sessions and
access to any site are requested the moment you add the widget that needs one,
Stats asks for tabs and idle when you turn it on, and declining leaves the rest
working.

Settings and tiles are stored locally. Wallpapers live in IndexedDB and are
never uploaded. Tiles, widgets and settings sync through your Chrome profile
so a new computer gets them back; turn that off in Settings, Backup.

TWO THINGS WORTH KNOWING
Chrome does not expose an installed theme's colours to extensions, only whether
you are in light or dark mode - so "match Chrome" here means automatic
light/dark, eight palettes and a wallpaper-sampled accent.

Geolocation is never declared and never called. The weather widget places itself
from an approximate, city-level lookup, which you can correct by typing a town.

Free and open source.
```

## Category

`Workflow & Planning`

## Screenshots

The store allows five. In order, from `screenshots/`:

| # | File | Caption |
| --- | --- | --- |
| 1 | `wallpaper.png` | Your wallpaper, with the accent drawn out of it |
| 2 | `dashboard.png` | Your day, your tabs and your AI limits, on one grid |
| 3 | `speed-dial.png` | Your sites, drawn in their own brand colours |
| 4 | `command-palette.png` | Tabs, tiles, bookmarks and history, one keystroke away |
| 5 | `make-it-yours.png` | The same grid, four settings apart |

`npm run marketing:shots` writes several more scenes to `marketing/site/img/`
than the store takes - Stats, the settings page, the widget gallery, the ten clock
faces, the two AI usage widgets at three sizes each, folders and pages, the four
tile plate styles, the light dashboard, and two more settings sections. Those
carry the website; the five above are the store's.

The dashboard and wallpaper shots reproduce the layout this project's author
actually runs, with curated content: the calendar and feed are subscribed to
small demos served locally for the capture, the tabs, bookmarks and history are
invented and seeded into a throwaway profile, and nothing personal appears.

## Promo tiles

- Small tile, 440x280 - `promo/small-tile-440x280.png`
- Marquee, 1400x560 - `promo/marquee-1400x560.png`

## Privacy practices

Single purpose and per-permission justifications: [`../STORE.md`](../STORE.md).

Data usage certification: **no** data is collected for every category. The
extension has no analytics, no remote code and no server.
