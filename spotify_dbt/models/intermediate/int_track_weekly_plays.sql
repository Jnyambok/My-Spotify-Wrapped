-- One row per track per week it was played: full plays and minutes.
-- The building block for spotting "obsessions" (a track that spikes for a few
-- weeks and then fades).

with plays as (

    select * from {{ ref('stg_spotify__music_plays') }}

)

select
    artist_name,
    track_name,
    date_trunc(played_date_local, week(monday)) as week_start,
    countif(not is_skip)                       as full_plays,
    count(*)                                   as plays,
    round(sum(ms_played) / 60000, 1)           as minutes_played
from plays
group by 1, 2, 3
