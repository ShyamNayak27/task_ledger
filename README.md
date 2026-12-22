# Verdant Watch

A free, open-source daily tracker that lives in a landscape.

**[Open the app](https://shyamnayak27.github.io/task_ledger/)** · no account, no subscription, works offline

![Verdant Watch on a laptop at noon: a flowering meadow above the sea, with today's ledger of eight areas](docs/desktop-day.jpg)

Most habit and life trackers want a monthly fee and an account, and they keep your days on their servers. Verdant Watch is one web page. It costs nothing, it has no sign-up, it runs with no connection, and what you log stays on your device unless you choose to sync it through a database that you own.

It is meant to be left open: on a laptop it reads as a wallpaper with a ledger on it, and on a phone it installs like any other app.

## What it tracks

Eight areas, each with a short form that asks only for what affects that area:

| Area | What a log captures |
| --- | --- |
| Workout | type, minutes, effort |
| Eating | meal, what it was, how clean, protein and calories if you count them |
| Spending | amount, category, need or want |
| Studying | minutes, topic, focus |
| Working | minutes, what on, focus |
| Socialising | who, how, how you felt after |
| A skill you are learning | minutes, what you practised |
| Sleep | bedtime, wake time, quality, what got in the way |

Timed areas have a start and stop timer, and water has a one-tap counter.

## What it does with that

- **Today.** Each area against its daily target. A fern frond grows one leaf per area and fills as you go.
- **Goals.** For the month, six months, the year and trips. A goal can count itself from your log (study hours, workout sessions, a spending limit) or be stepped by hand (books read, money saved for a trip).
- **Review.** The last seven days in one table, and plain-language patterns from the last fourteen, such as how your study time moves with your sleep.
- **Wrapped.** When a week, month or year ends, a small alert appears at the top. It opens a short summary: what you did, where you excelled, where you fell short and what that cost, where your time went, and a specific target for next time.
- **Time running out.** Optional, and deliberately uncomfortable: something walks towards you as the week ends, the lake drains with the month, and the land dies with the year.

| Goals at dusk | Review at night | Wrapped | Screen saver |
| --- | --- | --- | --- |
| ![Goals view](docs/desktop-dusk-goals.jpg) | ![Review view](docs/desktop-night-review.jpg) | ![Wrapped summary](docs/wrapped.jpg) | ![Screen saver with a large clock](docs/screen-saver.jpg) |

## The wallpaper

The background is drawn live in the browser and follows your clock from dawn to night. There are two scenes (a meadow above the sea and a forest lake), it reacts to the pointer, and you can put your own video clips or photos behind it instead. A screen saver mode hides everything except the scene and a large clock.

## Install it

The app is a web page that can be installed, so there is nothing to download from a store.

- **Android (Chrome):** open the link, then menu → *Add to Home screen* → *Install*. Press and hold the icon for a *Log something* shortcut.
- **Windows, macOS, Linux (Chrome or Edge):** open the link and use the install icon in the address bar, or *Settings → Install as an app* inside the tracker.
- **iPhone and iPad (Safari):** Share → *Add to Home Screen*.

After the first visit it opens with no connection.

<img src="docs/phone-today.jpg" alt="Verdant Watch on a phone at dusk" width="260"> <img src="docs/phone-log.jpg" alt="Logging a workout on a phone" width="260">

## Using it

1. Open the [app](https://shyamnayak27.github.io/task_ledger/) (or your own copy, see below). There is nothing to sign up for.
2. On **Today**, tap an area, such as Workout, and fill in the short form. Use the timer on timed areas, and the water counter for water.
3. Set targets and goals under **Goals**. Goals can count themselves from your log or be stepped by hand.
4. Check **Review** for the last seven days and the patterns in them. **Wrapped** appears by itself when a week, month or year ends.
5. Open **Settings** to pick a scene, add your own backdrop, turn on the time-running-out mode, download a backup, or set up sync.

Log a little each day. The review and wrapped summaries only get useful once there are a few days of entries.

## Your data

- Everything is stored on your device, in the browser's own database (IndexedDB).
- The app makes no network requests of its own: no analytics, no ads, no third-party fonts or scripts.
- *Settings → Download a backup* saves everything as one JSON file, and *Restore a backup* merges one back in.
- Clearing your browser's site data deletes the tracker's data too. Keep a backup, or turn on sync.

## Sync between your devices (optional)

Sync keeps a laptop and a phone the same. It uses a small Postgres database that **you** own; the free tier of [Supabase](https://supabase.com) is enough.

### Set it up

1. Create a free project at supabase.com.
2. Open its **SQL editor**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql) and run it.
3. In **Project Settings**, copy the **Project URL** and the **publishable key** (older projects call it the anon key).
4. In the tracker: *Settings → Sync between devices → Connect your own database*, paste both, then *Connect and start syncing*.
5. The same screen now shows a QR code. Scan it with your other device, or open the pairing link on it, and choose *Link this device*.

Free Supabase projects are paused after a week without activity. Opening the tracker on any linked device counts as activity, and a paused project can be restored from the Supabase dashboard. Your devices keep working offline in the meantime.

### How it works

- The first device makes a random 160-bit key. That key is the tracker's identity, and the pairing link carries it to your other devices.
- The database stores only a hash of the key. Its tables are in a private schema that the public API cannot read; the app talks to three functions that do nothing without the key.
- **Treat the pairing link like a password.** Anyone who has it can read and change that tracker.
- Every entry, goal and setting is its own record. When two devices change the same record, the newest change wins. Changes made offline are sent when the connection returns.
- Backdrop clips and photos stay on the device they were added on.

## Run or host your own copy

There is no build step and no dependency to install.

```sh
git clone https://github.com/ShyamNayak27/task_ledger.git
cd task_ledger
python3 -m http.server 8000   # then open http://localhost:8000
```

To host it, fork the repository and turn on GitHub Pages for the `main` branch, or put the folder on any static host.

## How the code is laid out

| Path | What it is |
| --- | --- |
| `index.html` | the page markup |
| `css/app.css` | all styles |
| `js/app.js` | the interface: forms, tables, goals, review, wrapped |
| `js/scene.js` | the wallpaper: a WebGL shader plus a 2D canvas overlay |
| `js/store.js` | storage on the device, sync, pairing and backup |
| `sw.js`, `manifest.webmanifest` | offline support and installing |
| `supabase/schema.sql` | the optional sync database |
| `js/vendor/qrcode.js` | QR code generator (third party) |

Plain JavaScript, HTML and CSS. Formatting is Prettier with the settings in `.prettierrc`.

## Planned

- An Android app with a home screen widget
- A desktop tray icon and a global shortcut for logging
- Areas you can rename, add and remove
- More languages

## Contributing

Issues and pull requests are welcome. Please keep it free of frameworks, build steps and network calls, and make sure it still works offline.

## Credits and license

Verdant Watch is released under the [MIT license](LICENSE).

- [Lexend](https://www.lexend.com) typeface, SIL Open Font License (`fonts/OFL.txt`)
- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase, MIT license
