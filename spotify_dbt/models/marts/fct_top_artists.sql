-- One row per artist: minutes, full plays, distinct tracks and skip rate, ranked by minutes.

with plays as (

    select * from {{ ref('stg_spotify__music_plays') }}

),

artists as (

    select
        artist_name,
        round(sum(ms_played) / 60000, 1)                  as minutes_played,
        count(*)                                          as plays,
        countif(not is_skip)                              as full_plays,
        count(distinct track_name)                        as tracks,
        round(safe_divide(countif(is_skip), count(*)), 3) as skip_rate,
        min(played_date_local)                            as first_played
    from plays
    group by 1

)

select
    row_number() over (order by minutes_played desc, artist_name) as artist_rank,
    *
from artists
