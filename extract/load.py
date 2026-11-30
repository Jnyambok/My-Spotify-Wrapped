"""
Load the Spotify export into BigQuery's raw layer.

Run it with:  python extract/load.py

It reads the zip in data/raw/ directly (nothing is unzipped to disk) and
creates, or fully replaces, five tables in the `spotify_raw` dataset:

  streaming_music    one row per music play       (StreamingHistory_music_*.json)
  streaming_podcast  one row per podcast play     (StreamingHistory_podcast_*.json)
  library_tracks     one row per liked song       (YourLibrary.json)
  playlist_tracks    one row per playlist entry   (Playlist*.json)
  wrapped_2025       one row per Wrapped section  (Wrapped2025.json)

Privacy: the export also holds search history, messages, inferences,
payments and identifiers. We never open those. Files are picked from an
allowlist, so a file Spotify adds to the export later is ignored until we
choose to load it.

Raw-layer rules (same as the Strava project):
  - every column is STRING; dbt does the typing in staging
  - column names become snake_case ("msPlayed" -> "ms_played")
  - a `_loaded_at` timestamp on every row
  - WRITE_TRUNCATE: each export holds the full window, so every load replaces
    the table. Run it once or ten times, the result is identical (idempotent).
"""

import json
import os
import re
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from google.cloud import bigquery

load_dotenv()

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"


def require_env(name: str) -> str:
    """Read a required setting, or stop with a clear message (no silent defaults)."""
    value = os.getenv(name)
    if not value:
        raise SystemExit(f"Missing {name}. Copy .env.example to .env and fill it in.")
    return value


PROJECT_ID = require_env("GCP_PROJECT_ID")
DATASET = require_env("BQ_RAW_DATASET")


def find_export(raw_dir: Path = RAW_DIR) -> Path:
    """
    Return the single export zip in data/raw/.

    Exactly one zip, or we stop loudly. Guessing the "newest" by file date is
    unreliable, and the same input must always give the same output.
    """
    zips = list(raw_dir.glob("*.zip"))
    if len(zips) != 1:
        found = ", ".join(z.name for z in zips) or "none"
        raise SystemExit(
            f"Expected exactly 1 export zip in {raw_dir}, found {len(zips)} ({found}).\n"
            "Keep only the newest Spotify export and run again."
        )
    return zips[0]


def snake_case(name: str) -> str:
    """'msPlayed' -> 'ms_played', 'endTime' -> 'end_time'."""
    return re.sub(r"(?<!^)(?=[A-Z])", "_", name).lower()


def as_string(value) -> str | None:
    """Raw layer is all STRING. Keep NULLs as NULLs; never turn them into 'None'."""
    return None if value is None else str(value)


def files_matching(archive: zipfile.ZipFile, pattern: str) -> list[str]:
    """Names of files in the zip whose basename matches `pattern`, in a stable order."""
    regex = re.compile(pattern)
    return sorted(n for n in archive.namelist() if regex.fullmatch(Path(n).name))


def read_json(archive: zipfile.ZipFile, name: str):
    return json.loads(archive.read(name).decode("utf-8"))


# --- one reader per table ------------------------------------------------------

def read_streaming(archive: zipfile.ZipFile, kind: str) -> list[dict]:
    """
    All StreamingHistory_<kind>_N.json files stacked into one list.

    Spotify splits long histories across several numbered files; `source_file`
    records which one each row came from, which helps when debugging counts.
    """
    rows = []
    for name in files_matching(archive, rf"StreamingHistory_{kind}_\d+\.json"):
        for play in read_json(archive, name):
            row = {"source_file": Path(name).name}
            row.update({snake_case(k): as_string(v) for k, v in play.items()})
            rows.append(row)
    return rows


def read_library_tracks(archive: zipfile.ZipFile) -> list[dict]:
    rows = []
    for name in files_matching(archive, r"YourLibrary\.json"):
        for track in read_json(archive, name).get("tracks", []):
            rows.append({
                "artist": as_string(track.get("artist")),
                "album": as_string(track.get("album")),
                "track": as_string(track.get("track")),
                "uri": as_string(track.get("uri")),
            })
    return rows


def read_playlist_tracks(archive: zipfile.ZipFile) -> list[dict]:
    """
    One row per track per playlist.

    Collaborators and follower counts are left out on purpose: collaborators
    are other people's usernames, and we don't need them.
    """
    rows = []
    for name in files_matching(archive, r"Playlist\d+\.json"):
        for playlist in read_json(archive, name).get("playlists", []):
            for item in playlist.get("items", []):
                track = item.get("track") or {}  # podcast episodes have no "track"
                if not track:
                    continue
                rows.append({
                    "playlist_name": as_string(playlist.get("name")),
                    "added_date": as_string(item.get("addedDate")),
                    "track_name": as_string(track.get("trackName")),
                    "artist_name": as_string(track.get("artistName")),
                    "album_name": as_string(track.get("albumName")),
                    "track_uri": as_string(track.get("trackUri")),
                })
    return rows


def read_wrapped(archive: zipfile.ZipFile) -> list[dict]:
    """
    Spotify's own Wrapped, one row per section, the section kept as JSON text.

    The sections all have different shapes, so the raw layer stores them as-is
    and dbt pulls out only what it needs (e.g. the yearly total for a
    reconciliation test).
    """
    rows = []
    for name in files_matching(archive, r"Wrapped2025\.json"):
        for section, payload in read_json(archive, name).items():
            rows.append({"section": section, "payload_json": json.dumps(payload)})
    return rows


# --- loading -------------------------------------------------------------------

def load_table(client: bigquery.Client, table_name: str, rows: list[dict], loaded_at: str) -> None:
    """Replace one raw table with `rows`, every column typed as STRING."""
    table_id = f"{PROJECT_ID}.{DATASET}.{table_name}"
    if not rows:
        print(f"  {table_id}: no rows in this export, skipped")
        return

    schema = [bigquery.SchemaField(col, "STRING") for col in rows[0]]
    schema.append(bigquery.SchemaField("_loaded_at", "TIMESTAMP"))
    job_config = bigquery.LoadJobConfig(
        schema=schema,
        write_disposition=bigquery.WriteDisposition.WRITE_TRUNCATE,
    )

    rows = [{**row, "_loaded_at": loaded_at} for row in rows]
    client.load_table_from_json(rows, table_id, job_config=job_config).result()

    table = client.get_table(table_id)
    print(f"  {table_id}: {table.num_rows:,} rows, {len(table.schema)} columns")


def main() -> None:
    export = find_export()
    loaded_at = datetime.now(timezone.utc).isoformat()
    print(f"Loading {export.name} into {PROJECT_ID}.{DATASET}")

    with zipfile.ZipFile(export) as archive:
        tables = {
            "streaming_music": read_streaming(archive, "music"),
            "streaming_podcast": read_streaming(archive, "podcast"),
            "library_tracks": read_library_tracks(archive),
            "playlist_tracks": read_playlist_tracks(archive),
            "wrapped_2025": read_wrapped(archive),
        }

    client = bigquery.Client(project=PROJECT_ID)
    # Creates the dataset on the first run; does nothing after that.
    # US, like the Strava datasets: BigQuery can only join tables that live
    # in the same location, and Phase 2 joins plays to runs.
    dataset = bigquery.Dataset(f"{PROJECT_ID}.{DATASET}")
    dataset.location = "US"
    client.create_dataset(dataset, exists_ok=True)

    for table_name, rows in tables.items():
        load_table(client, table_name, rows, loaded_at)
    print("Done.")


if __name__ == "__main__":
    main()
