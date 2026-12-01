-- How long a play lasts before I move on: three buckets, for the skip-time donut.

with plays as (

    select
        case
            when ms_played < 30000 then 'Under 30 s'
            when ms_played < 90000 then '30-90 s'
            else 'Over 90 s'
        end as bucket,
        case
            when ms_played < 30000 then 1
            when ms_played < 90000 then 2
            else 3
        end as bucket_order
    from {{ ref('stg_spotify__music_plays') }}

)

select
    bucket,
    bucket_order,
    count(*) as plays,
    round(count(*) / sum(count(*)) over (), 3) as share
from plays
group by 1, 2
