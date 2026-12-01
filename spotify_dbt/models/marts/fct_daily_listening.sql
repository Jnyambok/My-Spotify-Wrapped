-- One row per Nairobi calendar day from the first play to the last, including
-- days with no listening (date spine), so averages and streaks stay honest.

with plays as (

    select * from {{ ref('stg_spotify__music_plays') }}

),

spine as (

    select day
    from unnest(generate_date_array(
        (select min(played_date_local) from plays),
        (select max(played_date_local) from plays)
    )) as day

),

daily as (

    select
        played_date_local            as day,
        count(*)                     as plays,
        countif(not is_skip)         as full_plays,
        countif(is_skip)             as skips,
        sum(ms_played)               as ms_played,
        count(distinct artist_name)  as artists
    from plays
    group by 1

)

select
    spine.day,
    format_date('%A', spine.day)                   as weekday,
    extract(dayofweek from spine.day)              as weekday_number,   -- 1 = Sunday
    coalesce(daily.plays, 0)                       as plays,
    coalesce(daily.full_plays, 0)                  as full_plays,
    coalesce(daily.skips, 0)                       as skips,
    round(coalesce(daily.ms_played, 0) / 60000, 1) as minutes_played,
    coalesce(daily.artists, 0)                     as artists,
    coalesce(daily.plays, 0) > 0                   as listened
from spine
left join daily using (day)
