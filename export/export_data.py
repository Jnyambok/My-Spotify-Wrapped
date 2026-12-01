"""
Export the dbt marts to the website's data file.

Run it with:  python export/export_data.py

It reads the finished tables in the `spotify` dataset (built by dbt) and
writes them to docs/data.json, which the static dashboard in docs/ loads.
GitHub Pages serves docs/ as the public site.

Why a JSON file instead of querying BigQuery from the page?
  - The page needs no credentials, so nothing secret is ever public.
  - The site keeps working even if the sandbox tables expire (60-day rule).
  - It's small and loads instantly.

This file is public, so it holds aggregates only: top artists and tracks,
patterns and totals. No play-by-play log, no playlist names, and nothing
from the private files the loader never opens.
"""

import json
import os
from datetime import date, datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from google.cloud import bigquery

load_dotenv()

PROJECT_ID = os.getenv("GCP_PROJECT_ID")
if not PROJECT_ID:
    raise SystemExit("Missing GCP_PROJECT_ID. Copy .env.example to .env and fill it in.")

# Where dbt builds the marts: must match `dataset:` in spotify_dbt/profiles.yml.
MARTS_DATASET = "spotify"

OUTPUT = Path(__file__).resolve().parent.parent / "docs" / "data.json"

# One query per section of the dashboard. Sorting happens here, because
# tables have no guaranteed order.
QUERIES = {
    "totals": "select * from `{d}.fct_listening_totals`",
    "top_tracks": """
        select track_rank, artist_name, track_name, plays, full_plays, minutes_played, skip_rate
        from `{d}.fct_top_tracks`
        where track_rank <= 50
        order by track_rank
    """,
    "top_artists": """
        select artist_rank, artist_name, minutes_played, plays, full_plays, tracks, skip_rate
        from `{d}.fct_top_artists`
        where artist_rank <= 20
        order by artist_rank
    """,
    # The five most-played tracks of each top-10 artist, for the artist panel.
    "artist_tracks": """
        select artist_name, track_name, full_plays, minutes_played
        from (
            select
                t.*,
                row_number() over (partition by t.artist_name order by t.full_plays desc, t.minutes_played desc) as rn
            from `{d}.fct_top_tracks` t
            join `{d}.fct_top_artists` a using (artist_name)
            where a.artist_rank <= 10
        )
        where rn <= 5
        order by artist_name, rn
    """,
    "daily": """
        select day, weekday_number, plays, full_plays, minutes_played
        from `{d}.fct_daily_listening`
        order by day
    """,
    "heatmap": """
        select weekday_number, hour, plays, minutes_played
        from `{d}.fct_listening_heatmap`
        order by weekday_number, hour
    """,
    "skip_buckets": """
        select bucket, plays, share
        from `{d}.fct_skip_buckets`
        order by bucket_order desc
    """,
    "monthly": """
        select month, hours_played, plays, skip_rate, artists, top_artist
        from `{d}.fct_monthly_listening`
        order by month
    """,
    "obsessions": """
        select obsession_rank, artist_name, track_name, peak_window_start, peak_window_end,
               peak_4_week_plays, total_full_plays, share_in_peak
        from `{d}.fct_obsessions`
        order by obsession_rank
        limit 10
    """,
    "library": """
        select
            count(*)                as liked_songs,
            countif(never_played)   as never_played,
            countif(full_plays >= 10) as played_10_plus
        from `{d}.fct_library_unplayed`
    """,
    "wrapped": "select * from `{d}.fct_wrapped_2025`",
}

SINGLE_ROW = ("totals", "library", "wrapped")


def to_json_value(value):
    """Make BigQuery values JSON-friendly: dates as ISO strings, floats rounded."""
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, float):
        return round(value, 3)
    return value


def run_query(client: bigquery.Client, sql: str) -> list[dict]:
    rows = client.query(sql.format(d=f"{PROJECT_ID}.{MARTS_DATASET}")).result()
    return [{key: to_json_value(val) for key, val in row.items()} for row in rows]


def main() -> None:
    client = bigquery.Client(project=PROJECT_ID)
    data = {name: run_query(client, sql) for name, sql in QUERIES.items()}

    # These marts have exactly one row (dbt tests guarantee the totals one).
    for name in SINGLE_ROW:
        data[name] = data[name][0]

    # When this file was written. The page shows it as "Last updated on ...".
    data["exported_at"] = datetime.now(timezone.utc).isoformat()

    OUTPUT.parent.mkdir(exist_ok=True)
    OUTPUT.write_text(json.dumps(data, indent=1), encoding="utf-8")

    sizes = ", ".join(f"{k}: {len(v)}" for k, v in data.items() if isinstance(v, list))
    print(f"Wrote {OUTPUT} ({OUTPUT.stat().st_size / 1024:.0f} KB) - {sizes}")


if __name__ == "__main__":
    main()
