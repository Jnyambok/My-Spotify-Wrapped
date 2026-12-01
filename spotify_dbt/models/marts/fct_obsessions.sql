-- Tracks I was obsessed with: a burst of full plays inside four weeks that
-- holds most of the track's plays for the whole year.
--
-- For every track and week, a window sums the full plays in that week and the
-- three before it. It uses RANGE over a week number, so a gap between weeks
-- counts as empty weeks instead of being skipped over (ROWS would look back
-- three *played* weeks, which could span months).

with weekly as (

    select
        *,
        date_diff(week_start, date '2000-01-03', week) as week_number   -- 2000-01-03 was a Monday
    from {{ ref('int_track_weekly_plays') }}

),

rolling as (

    select
        artist_name,
        track_name,
        week_start,
        sum(full_plays) over (
            partition by artist_name, track_name
            order by week_number
            range between 3 preceding and current row
        ) as plays_in_4_weeks
    from weekly

),

peaks as (

    select
        artist_name,
        track_name,
        week_start       as peak_window_end,
        plays_in_4_weeks as peak_4_week_plays,
        row_number() over (
            partition by artist_name, track_name
            order by plays_in_4_weeks desc, week_start
        ) as rn
    from rolling

),

totals as (

    select artist_name, track_name, sum(full_plays) as total_full_plays
    from weekly
    group by 1, 2

)

select
    row_number() over (order by peaks.peak_4_week_plays desc, totals.total_full_plays desc, peaks.artist_name, peaks.track_name) as obsession_rank,
    peaks.artist_name,
    peaks.track_name,
    date_sub(peaks.peak_window_end, interval 3 week)            as peak_window_start,
    peaks.peak_window_end,
    peaks.peak_4_week_plays,
    totals.total_full_plays,
    round(peaks.peak_4_week_plays / totals.total_full_plays, 3) as share_in_peak
from peaks
join totals using (artist_name, track_name)
where peaks.rn = 1
  and peaks.peak_4_week_plays >= 15                              -- a real burst, not a handful of plays
  and peaks.peak_4_week_plays / totals.total_full_plays >= 0.6   -- and it faded afterwards
