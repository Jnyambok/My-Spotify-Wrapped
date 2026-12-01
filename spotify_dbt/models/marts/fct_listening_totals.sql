-- One row of headline numbers for the dashboard header, including the
-- longest run of consecutive days with at least one play.
--
-- Streaks use the "gaps and islands" trick: for days I listened, subtract the
-- row number from the date. Consecutive days share the same result, so each
-- streak becomes one group I can count.

with plays as (

    select * from {{ ref('stg_spotify__music_plays') }}

),

days as (

    select * from {{ ref('fct_daily_listening') }}

),

islands as (

    select
        day,
        date_sub(day, interval row_number() over (order by day) day) as island
    from days
    where listened

),

streaks as (

    select count(*) as streak_days, min(day) as streak_start, max(day) as streak_end
    from islands
    group by island

),

longest as (

    select * from streaks
    order by streak_days desc, streak_start desc
    limit 1

),

totals as (

    select
        round(sum(ms_played) / 3600000, 1) as hours_played,
        count(*)                           as plays,
        countif(not is_skip)               as full_plays,
        count(distinct artist_name)        as artists,
        count(distinct concat(artist_name, '|', track_name)) as tracks,
        min(played_date_local)             as window_start,
        max(played_date_local)             as window_end
    from plays

),

day_stats as (

    select
        countif(listened) as days_listened,
        count(*)          as days_in_window
    from days

)

select
    totals.*,
    day_stats.days_listened,
    day_stats.days_in_window,
    longest.streak_days  as longest_streak_days,
    longest.streak_start as longest_streak_start,
    longest.streak_end   as longest_streak_end
from totals
cross join day_stats
cross join longest
