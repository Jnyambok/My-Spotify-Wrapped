-- One row per liked song. Mirrors library_tracks one to one.

with source as (

    select * from {{ source('spotify', 'library_tracks') }}

)

select
    uri as track_uri,
    -- "spotify:track:25fvND4h7BT76CB77Mjsm3" -> "25fvND4h7BT76CB77Mjsm3"
    split(uri, ':')[safe_offset(2)] as track_id,
    trim(track)  as track_name,
    trim(artist) as artist_name,
    trim(album)  as album_name,
    _loaded_at
from source