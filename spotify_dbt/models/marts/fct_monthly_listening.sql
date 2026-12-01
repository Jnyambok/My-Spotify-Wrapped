-- One row per calendar month: hours, plays, skip rate and that month's top artist.

with plays as (

    select
        date_trunc(played_date_local, month) as month,
        artist_name,
        ms_played,
        is_skip
    from {{ ref('stg_spotify__music_plays') }}

),

monthly as (

    select
        month,
        round(sum(ms_played) / 3600000, 1)                as hours_played,
        count(*)                                          as plays,
        countif(not is_skip)                              as full_plays,
        round(safe_divide(countif(is_skip), count(*)), 3) as skip_rate,
        count(distinct artist_name)                       as artists
    from plays
    group by 1

),

artist_month as (

    select
        month,
        artist_name,
        row_number() over (partition by month order by sum(ms_played) desc, artist_name) as rn
    from plays
    group by 1, 2

)

select
    monthly.*,
    artist_month.artist_name as top_artist
from monthly
left join artist_month
    on artist_month.month = monthly.month
   and artist_month.rn = 1
