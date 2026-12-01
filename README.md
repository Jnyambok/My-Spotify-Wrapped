# My Spotify Wrapped

A personal "Wrapped before Wrapped": my own Spotify listening year, modelled and tested with dbt and published as a dashboard, weeks before Spotify releases its version.

It's built from Spotify's free **Download your data** export. It uses the same stack as my [Strava running stats](https://github.com/Jnyambok/My-Strava-Running-Stats) project, and a later phase joins my listening history to my runs.

> Not affiliated with or endorsed by Spotify. "Spotify" is a trademark of Spotify AB.

---

## The problem

Spotify Wrapped arrives once a year, in early December, and only shows what Spotify chooses to show. Your full listening history is already downloadable, but it arrives as raw JSON nobody reads. This project turns that export into a tested data model and a dashboard I can refresh whenever I want. It also answers questions Wrapped never asks: how often I skip, which songs I was obsessed with for a few weeks, and what I listen to while I run.

## Stack

| Step | Tool |
|---|---|
| Extract and load | Python (reads the export zip, loads raw tables) |
| Warehouse | BigQuery sandbox (free, no billing account) |
| Transform and test | dbt (staging → intermediate → marts) |
| Export | Python (marts → `docs/data.json`) |
| Dashboard | Static HTML, CSS and Chart.js on GitHub Pages |

## The data

**Account Data** export, requested in Settings → Privacy → Download your data (arrives in about 5 days):

| File | Contents | Used? |
|---|---|---|
| `StreamingHistory_music_*.json` | Every music play in the last 12 months: `endTime` (UTC), `artistName`, `trackName`, `msPlayed` | Yes, the core dataset |
| `StreamingHistory_podcast_*.json` | Podcast plays | Yes, a side stat |
| `Wrapped2025.json` | Spotify's own 2025 Wrapped figures | Yes, as a reconciliation test |
| `YourLibrary.json`, `Playlist1.json` | Liked songs and playlists | Yes, "saved vs actually played" |
| `Marquee.json` | Spotify's listener segment per artist | Maybe |
| `SearchQueries`, `MessageData`, `Inferences`, `Payments`, `Identifiers`, `Identity`, `UserAttributes` | Private account data | **Never loaded** |

**Extended Streaming History** has also been requested (it arrives in up to 30 days). It adds my full history since I joined, plus track IDs, real skip and shuffle flags, and platform. The staging layer is designed so those files slot in later without changing the marts.

### Limits of the account export

- There are only four fields per play. There's no album, genre, track ID or skip flag, so skips are defined as plays under 30 seconds.
- Timestamps are UTC, rounded to the minute, and they mark when a play *ended*. Staging converts them to Nairobi time.
- It covers only the last 12 months. The extended history fixes that.

## First look (export of 24 Nov 2026)

- **23,844 plays** between 24 Nov 2025 and 24 Nov 2026: **709 hours**, 4,628 tracks, 1,247 artists.
- **Top artists by hours:** Drake (92 h), Tory Lanez (51 h), Central Cee (33 h), Dave (24 h), Sus (19 h).
- **Top tracks by full plays:** Plot Twist by Drake (100), then The Color Violet by Tory Lanez (99).
- **Skip time:** 52% of plays ran past 90 seconds, 6% stopped between 30 and 90 seconds, and **42% stopped within 30 seconds**.
- **Busiest month:** April 2026 (2,789 plays). Listening peaks around 2 pm and 6 pm Nairobi time.

## What the dashboard will show

- **Header:** hours listened, plays, artists, tracks.
- **Top tracks table:** rank, track, artist, full plays, time listened.
- **Top artist panel:** the #1 artist with their most-played tracks.
- **Stream activity:** listening by weekday, with the busiest day highlighted. It has a day / week / month / year toggle.
- **Skip time:** a donut chart of plays under 30 s, 30–90 s and over 90 s.
- **Listening heatmap:** hour × weekday.
- **Obsessions:** tracks that spiked hard for a few weeks and then dropped off.
- **Monthly listening:** hours per month.
- **Saved but never played:** liked songs with zero plays.
- **Run soundtrack (Phase 3):** what plays during my Strava runs.

## Design

The look is based on a clean music-dashboard layout:

- White cards on a soft off-white background, with generous whitespace.
- A main column holding a hero header and a top tracks table with rounded rows; the highlighted row is tinted.
- A right-hand sidebar card stacking the artist panel, stream activity bars (rounded, with the top day filled in the accent colour) and the skip-time donut.
- One accent colour, used sparingly. Green replaces the reference's red.
- **A soft green translucent glow behind the dashboard that follows the cursor.** It's a radial gradient positioned with CSS variables set on `mousemove`. It stays still on touch devices and when the visitor prefers reduced motion.
- The export has no album art, so track and artist tiles use generated initials on gradients.

## Privacy

- The export zip and the unzipped folder are git-ignored and never committed.
- Only the streaming, podcast, library, playlist and Wrapped files are loaded. Searches, messages, inferences, payments and identifiers are never read.
- The public page shows aggregates: top artists and tracks, patterns and totals. It never shows a raw play-by-play log.

## Project structure (planned)

```
My-Spotify-Wrapped/
├── data/raw/              # export zip goes here (git-ignored)
├── extract/load.py        # zip -> BigQuery raw tables
├── spotify_dbt/           # dbt project: staging, intermediate, marts, tests
├── export/export_data.py  # marts -> docs/data.json
├── docs/                  # the dashboard (GitHub Pages)
└── pipeline.py            # load -> dbt build -> export, in one command
```

## Progress

### Phase 1: my own dashboard
- [x] Request the account data and extended streaming history exports
- [x] Profile the export and plan the build
- [x] Set up the repo, venv and BigQuery dataset
- [x] Load the streaming, podcast, library, playlist and Wrapped files to BigQuery
- [x] dbt staging models (UTC → Nairobi, cleaned names, skip flag) with 19 tests
- [ ] Intermediate and mart models (top tracks and artists, activity, skips, obsessions, monthly)
- [ ] Wrapped 2025 comparison: Spotify's 2025 figures next to my last 12 months
- [ ] Export to `docs/data.json`
- [ ] Build the dashboard (design above, cursor glow)
- [ ] Publish on GitHub Pages
- [ ] One-command `pipeline.py`

### Phase 2: public upload tool (after Phase 1 ships)
- [ ] A site where anyone drops in their own export and gets their dashboard
- [ ] Runs entirely in the browser (DuckDB-WASM), so no file ever leaves the visitor's computer
- [ ] Its own name and branding, not Spotify's

### Phase 3: run soundtrack
- [ ] Join plays to Strava runs by time window
- [ ] Run soundtrack section on the dashboard

### Later
- [ ] Switch to the extended streaming history when it arrives
- [ ] Reconciliation test against Spotify's Wrapped 2025 total (needs the extended history: the account export starts on 24 Nov 2025, so it barely overlaps calendar 2025)

## Key Attributes

*The decisions worth explaining in an interview, added as the build goes.*

### Loading
- **Allowlist, not blocklist.** The loader opens only the files it names. Searches, messages, inferences and payments are never read, even if Spotify adds new files to the export.
- **Reads straight from the zip.** Nothing is unzipped to disk.
- **Raw layer is all STRING.** Every load replaces the table (`WRITE_TRUNCATE`), so it's idempotent. Typing happens in dbt, where it's tested.
- **Same BigQuery location as the Strava data (US).** BigQuery can only join tables in the same location, and Phase 3 joins plays to runs.

### Staging
- **One to one with the source.** 23,844 raw plays in, 23,844 out. No filters, joins or aggregation; the 571 plays with 0 ms are kept and flagged.
- **A surrogate key where the export has none.** `play_id` is an md5 hash of end time, artist, track and ms played. The raw data was checked for duplicates first, and a `unique` test keeps that true.
- **Not every table gets a unique key.** Playlists can share names and hold the same song twice, so `stg_spotify__playlist_tracks` is documented as non-unique instead of being forced into a fake key.
- **Time zones done at the date, not after.** `date(ended_at_utc, 'Africa/Nairobi')` converts before taking the date, so a song finishing at 21:19 UTC on 30 Oct counts as 31 Oct in Nairobi.
- **One definition of a skip.** `is_skip` (under 30 seconds, the same point at which Spotify counts a stream) is set once in staging and reused everywhere.
- **Semi-structured data stays JSON.** The Wrapped sections all have different shapes, so staging parses them to BigQuery's JSON type, and later models extract only the fields they need.
