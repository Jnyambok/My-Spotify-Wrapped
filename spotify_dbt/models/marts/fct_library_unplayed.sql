-- Liked songs vs what I actually played in the export window.
-- Matched on artist + track name (case-insensitive), because the play
-- history has no track IDs.

with library as (

    select * from {{ ref('stg_spotify__library_tracks') }}

),

played as (

    select
        lower(artist_name)   as artist_key,
        lower(track_name)    as track_key,
        countif(not is_skip) as full_plays
    from {{ ref('stg_spotify__music_plays') }}
    group by 1, 2

)

select
    library.track_uri,
    library.track_name,
    library.artist_name,
    coalesce(played.full_plays, 0)     as full_plays,
    coalesce(played.full_plays, 0) = 0 as never_played
from library
left join played
    on  played.artist_key = lower(library.artist_name)
    and played.track_key  = lower(library.track_name)
