-- Spotify's own 2025 Wrapped, one row per section. Mirrors wrapped_2025 one to one.
-- Sections all have different shapes, so the payload stays JSON and later
-- models pull out only what they need with json_value / json_query.

with source as (

    select * from {{ source('spotify', 'wrapped_2025') }}

)

select
    section,
    safe.parse_json(payload_json) as payload,
    _loaded_at
from source