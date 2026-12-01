-- Reconciliation: the daily mart must hold exactly the listening time in staging.
-- If a date-spine join ever dropped or duplicated days, the totals would differ.
-- Returns a row (= fail) when they differ by more than rounding (1 minute).

with mart as (
    select sum(minutes_played) as minutes from {{ ref('fct_daily_listening') }}
),

source as (
    select sum(ms_played) / 60000 as minutes from {{ ref('stg_spotify__music_plays') }}
)

select mart.minutes as mart_minutes, source.minutes as source_minutes
from mart cross join source
where abs(mart.minutes - source.minutes) > 1
