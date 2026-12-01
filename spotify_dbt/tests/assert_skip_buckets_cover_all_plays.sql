-- Every play lands in exactly one skip bucket: bucket counts must sum to the
-- number of plays in staging. Returns a row (= fail) if they don't.

with buckets as (
    select sum(plays) as plays from {{ ref('fct_skip_buckets') }}
),

source as (
    select count(*) as plays from {{ ref('stg_spotify__music_plays') }}
)

select buckets.plays as bucket_plays, source.plays as source_plays
from buckets cross join source
where buckets.plays != source.plays
