-- One row per track: full plays, minutes and skip rate, ranked.
-- Ranked by full plays (30 s or more), not raw plays, so a song skipped
-- forty times can't beat one I actually listened to.

with plays as (

    select * from {{ ref('stg_spotify__music_plays') }}

),

tracks as (

    select
        artist_name,
        track_name,
        count(*)                                          as plays,
        countif(not is_skip)                              as full_plays,
        round(sum(ms_played) / 60000, 1)                  as minutes_played,
        round(safe_divide(countif(is_skip), count(*)), 3) as skip_rate,
        min(played_date_local)                            as first_played,
        max(played_date_local)                            as last_played
    from plays
    group by 1, 2

)

select
    row_number() over (order by full_plays desc, minutes_played desc, artist_name, track_name) as track_rank,
    *
from tracks
