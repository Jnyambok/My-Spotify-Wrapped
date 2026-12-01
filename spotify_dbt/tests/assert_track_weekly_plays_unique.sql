-- One row per artist, track and week. Returns the offenders (zero rows = pass).
select artist_name, track_name, week_start, count(*) as n
from {{ ref('int_track_weekly_plays') }}
group by 1, 2, 3
having count(*) > 1
