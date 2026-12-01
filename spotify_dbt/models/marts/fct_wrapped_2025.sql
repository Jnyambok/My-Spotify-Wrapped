-- Spotify's own 2025 Wrapped (calendar 2025) next to my last 12 months. One row.
-- Wrapped covers a different period from the export, so this is a
-- comparison, not a reconciliation.

with wrapped as (

    select cast(json_value(payload, '$.totalMsListened') as int64) as wrapped_ms
    from {{ ref('stg_spotify__wrapped_2025') }}
    where section = 'yearlyMetrics'

),

recent as (

    select
        sum(ms_played)         as recent_ms,
        min(played_date_local) as window_start,
        max(played_date_local) as window_end
    from {{ ref('stg_spotify__music_plays') }}

)

select
    round(wrapped.wrapped_ms / 3600000, 1) as wrapped_2025_hours,
    round(recent.recent_ms / 3600000, 1)   as last_12_months_hours,
    recent.window_start,
    recent.window_end
from wrapped
cross join recent
