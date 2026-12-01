# My Spotify Wrapped

A personal "Wrapped before Wrapped": my own Spotify listening year, modelled and tested with dbt and published as a dashboard, weeks before Spotify releases its version.

It's built from Spotify's free **Download your data** export. It uses the same stack as my [Strava running stats](https://github.com/Jnyambok/My-Strava-Running-Stats) project, and a later phase joins my listening history to my runs.

> Not affiliated with or endorsed by Spotify. "Spotify" is a trademark of Spotify AB.

**Live dashboard:** https://jnyambok.github.io/My-Spotify-Wrapped/

![The dashboard](docs/screenshot.png)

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
| `Wrapped2025.json` | Spotify's own 2025 Wrapped figures | Yes, as a comparison (it covers calendar 2025, which this export barely overlaps) |
| `YourLibrary.json`, `Playlist1.json` | Liked songs and playlists | Yes, "saved vs actually played" |
| `Marquee.json` | Spotify's listener segment per artist | Maybe |
| `SearchQueries`, `MessageData`, `Inferences`, `Payments`, `Identifiers`, `Identity`, `UserAttributes` | Private account data | **Never loaded** |

**Extended Streaming History** has also been requested (it arrives in up to 30 days). It adds my full history since I joined, plus track IDs, real skip and shuffle flags, and platform. The staging layer is designed so those files slot in later without changing the marts.

### Limits of the account export

- There are only four fields per play. There's no album, genre, track ID or skip flag, so skips are defined as plays under 30 seconds.
- Timestamps are UTC, rounded to the minute, and they mark when a play *ended*. Staging converts them to Nairobi time.
- It covers only the last 12 months. The extended history fixes that.

## Top insights (export of 24 Nov 2026)

- **709 hours in 12 months:** 23,844 plays of 4,628 tracks by 1,247 artists. That's 1 h 56 min a day.
- **Music every single day:** a 367-day streak, from the first day of the export to the last.
- **Drake ran away with it:** 92 hours, 13% of all my listening, almost double Tory Lanez in second (51 h). Central Cee, Dave and Sus round out the top five.
- **Top track:** Plot Twist by Drake with 100 full plays, one ahead of The Color Violet by Tory Lanez.
- **I skip a lot:** 42% of plays end inside 30 seconds. Only 52% make it past 90 seconds.
- **Saturday is my music day:** 20% of all listening, against 11% on a Tuesday. The single busiest hour of the week is Saturday at 4 pm.
- **Biggest month:** August 2026, 84 hours, with my lowest skip rate of the year (27%).
- **Obsessions:** Get It How You Live by Marnz Malone got 22 full plays in four weeks from 28 Sept, which is 96% of all its plays all year.
- **More than Spotify's 2025 Wrapped:** 709 hours in the last 12 months vs 522 hours in Spotify's 2025 Wrapped (+36%).
- **Liked but ignored:** 40 of my 741 liked songs never got a full play.

## What the dashboard shows

- **Header:** hours listened, plays, artists, tracks, the listening streak.
- **Top tracks table:** top 10, 25 or 50 by full plays, with time listened.
- **Artist panel:** pick any top-10 artist to see their five most-played tracks and skip rate.
- **Stream activity:** hours by hour of day (D), weekday (W) or month (M), with the busiest bar highlighted.
- **Skip time:** a donut of plays under 30 s, 30–90 s and over 90 s.
- **When I listen:** an hour × weekday heatmap in Nairobi time.
- **Obsessions:** tracks that burst for four weeks and then faded.
- **Month by month:** hours per month, labelled with each month's top artist.
- **Facts:** Spotify's 2025 Wrapped vs my last 12 months, days with music, liked-but-never-played, daily average.
- **Run soundtrack (Phase 3):** what plays during my Strava runs.

## Design

The layout follows a music-dashboard reference: a main column with a top tracks table, and a sidebar with the artist panel, stream activity and skip time. The visual pass followed the [unslop](https://github.com/heydamir/unslop) method by Damir Sokolovsky (CC BY 4.0): quiet chrome, one accent, and the richness saved for one or two moments.

- **Direction:** one person's year of listening, read like a record's liner notes. Personal, late-night, exact.
- **Quiet chrome:** a graphite neutral ramp, hairline borders, one moss-green accent used for the #1 row, the peak bar and the peak point.
- **Type:** Instrument Sans for the interface, Instrument Serif for the title and the record sleeve, Geist Mono with tabular figures for every number.
- **The moment:** the #1 track drawn in CSS as a vinyl record sliding out of its sleeve, with the play count on the label.
- **Signature:** top tracks are numbered like record sides, A1 to A5 then B1 to B5.
- **Charts by kind:** the monthly line is the one main chart; stream activity is small bars; skip time is one stacked bar; obsessions are a ranked list with thin bars.
- **The cursor light:** a faint green radial gradient that follows the pointer behind the cards. It stays still on touch screens and for visitors who prefer reduced motion.

## Privacy

- The export zip and the unzipped folder are git-ignored and never committed.
- Only the streaming, podcast, library, playlist and Wrapped files are loaded. Searches, messages, inferences, payments and identifiers are never read.
- The public page shows aggregates: top artists and tracks, patterns and totals. It never shows a raw play-by-play log.

## Project structure

```
My-Spotify-Wrapped/
├── data/raw/                  # export zip goes here (git-ignored)
├── extract/load.py            # zip -> BigQuery raw tables (spotify_raw)
├── spotify_dbt/               # dbt project, builds into the `spotify` dataset
│   ├── models/staging/        # 5 views: typed, cleaned, one to one with raw
│   ├── models/intermediate/   # int_track_weekly_plays
│   ├── models/marts/          # 10 tables the dashboard reads
│   └── tests/                 # singular tests (reconciliations, grid checks)
├── export/export_data.py      # marts -> docs/data.json
├── docs/                      # the dashboard (GitHub Pages)
└── pipeline.py                # load -> dbt build -> export, in one command
```

| Mart | One row per | Feeds |
|---|---|---|
| `fct_listening_totals` | the whole export | Header, streak, facts |
| `fct_top_tracks` | track | Top tracks table, artist panel |
| `fct_top_artists` | artist | Artist panel, also in rotation |
| `fct_daily_listening` | day (date spine) | Stream activity by weekday |
| `fct_listening_heatmap` | weekday × hour (168) | Heatmap, activity by hour |
| `fct_skip_buckets` | skip bucket (3) | Skip-time donut |
| `fct_monthly_listening` | month | Month by month, activity by month |
| `fct_obsessions` | obsession track | Obsessions cards |
| `fct_library_unplayed` | liked song | Liked but never played |
| `fct_wrapped_2025` | the whole export | Wrapped comparison |

## Running it locally

1. Request your data in Spotify: Settings → Privacy → Download your data → Account data.
2. Put the zip in `data/raw/` (exactly one zip).
3. Set up once:
   ```
   python -m venv .venv
   .venv\Scripts\activate
   pip install -r requirements.txt
   copy .env.example .env        (then fill in GCP_PROJECT_ID)
   gcloud auth application-default login
   ```
4. Run everything:
   ```
   python pipeline.py
   ```
   It loads the zip, runs `dbt build` (16 models, 48 tests) and writes `docs/data.json`. It stops at the first failure, so the site only ever shows tested data.
5. Preview: `python -m http.server 8000 --directory docs`, then open http://localhost:8000.
6. Commit and push `docs/data.json`; GitHub Pages serves `docs/`.

## Progress

### Phase 1: my own dashboard
- [x] Request the account data and extended streaming history exports
- [x] Profile the export and plan the build
- [x] Set up the repo, venv and BigQuery dataset
- [x] Load the streaming, podcast, library, playlist and Wrapped files to BigQuery
- [x] dbt staging models (UTC → Nairobi, cleaned names, skip flag) with 19 tests
- [x] Intermediate and mart models (top tracks and artists, activity, skips, obsessions, monthly, streak)
- [x] Wrapped 2025 comparison: Spotify's 2025 figures next to my last 12 months
- [x] Export to `docs/data.json`
- [x] Build the dashboard (design above, cursor glow)
- [ ] Publish on GitHub Pages
- [x] One-command `pipeline.py`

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

### Marts
- **Rank by full plays, not raw plays.** A song skipped forty times shouldn't outrank one I actually listened to, so the top tracks count only plays of 30 seconds or more.
- **Date spine.** `fct_daily_listening` generates every day between the first and last play and left-joins the plays onto it, so a day with no music would count as zero instead of disappearing. A singular test checks the mart still holds exactly the minutes in staging.
- **Gaps and islands for the streak.** For days with music, `day - row_number()` is the same for every day in an unbroken run, so grouping by it turns each streak into one row.
- **RANGE, not ROWS, for obsessions.** The 4-week window sums plays over a week number with `range between 3 preceding and current row`. ROWS would look back three *played* weeks, which could span months for a song I only play now and then.
- **A full grid for the heatmap.** All 168 weekday-hour slots are generated first (a cross join), so a quiet hour shows as empty instead of missing. A test checks there are exactly 168.
- **Reconciliation tests between layers.** The skip buckets must add up to every play in staging, and the daily mart must hold exactly staging's listening time.
- **A comparison, not a check, for Wrapped.** Spotify's Wrapped 2025 covers calendar 2025; this export starts on 24 Nov 2025. Calling the 522 vs 709 hours a reconciliation would be wrong, so the page labels it as a comparison.
- **Matching without IDs.** The play history has no track IDs, so liked songs are matched to plays on lower-cased artist and track name. It's documented as an approximation.

### Dashboard
- **A static JSON file, not live queries.** The page needs no credentials, loads instantly, and keeps working if the sandbox tables expire.
- **Aggregates only.** `data.json` holds top-50 lists, daily totals and patterns. There's no play-by-play log and no playlist names.
- **The cursor glow** is one fixed radial gradient whose position is set from `pointermove` through CSS variables, throttled with `requestAnimationFrame`. It's off on touch screens and for visitors who prefer reduced motion.
- **The right chart for the data.** A trend is a line, a comparison is bars, a share is one stacked bar instead of a donut. Only one chart is big, so the page has a hierarchy.
- **No album art needed.** The export has no images, so the one visual moment is a record built in CSS, and artists get neutral initial avatars instead of colourful gradient tiles.
