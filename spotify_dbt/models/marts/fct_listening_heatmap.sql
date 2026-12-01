-- One row per weekday x hour (7 x 24 = 168 rows, including empty slots):
-- when in the week I listen, in Nairobi time.

with plays as (

    select
        extract(dayofweek from ended_at_local) as weekday_number,   -- 1 = Sunday
        extract(hour from ended_at_local)      as hour,
        ms_played
    from {{ ref('stg_spotify__music_plays') }}

),

grid as (

    select weekday_number, hour
    from unnest(generate_array(1, 7)) as weekday_number
    cross join unnest(generate_array(0, 23)) as hour

)

select
    grid.weekday_number,
    grid.hour,
    count(plays.ms_played)                              as plays,
    round(coalesce(sum(plays.ms_played), 0) / 60000, 1) as minutes_played
from grid
left join plays using (weekday_number, hour)
group by 1, 2
