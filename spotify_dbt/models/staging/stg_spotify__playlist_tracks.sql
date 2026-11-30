-- One row per track per playlist. Mirrors playlist_tracks one to one.
-- No unique key: Spotify allows two playlists with the same name and the
-- same song twice in one playlist, and both happen in this export.

with source as (

    select * from {{ source('spotify', 'playlist_tracks') }}

)

select
    trim(playlist_name) as playlist_name,
    safe.parse_date('%Y-%m-%d', added_date) as added_date,
    track_uri,
    split(track_uri, ':')[safe_offset(2)] as track_id,
    trim(track_name)  as track_name,
    trim(artist_name) as artist_name,
    trim(album_name)  as album_name,
    _loaded_at
from source