-- One row per podcast play, typed and cleaned. Mirrors streaming_podcast one to one.

with source as (

    select * from {{ source('spotify', 'streaming_podcast') }}

),

typed as (

    select
        to_hex(md5(concat(end_time, '|', podcast_name, '|', episode_name, '|', ms_played))) as play_id,
        parse_timestamp('%Y-%m-%d %H:%M', end_time) as ended_at_utc,
        trim(podcast_name) as podcast_name,
        trim(episode_name) as episode_name,
        cast(ms_played as int64) as ms_played,
        source_file,
        _loaded_at
    from source

)

select
    play_id,
    ended_at_utc,
    datetime(ended_at_utc, '{{ var("timezone") }}') as ended_at_local,
    date(ended_at_utc, '{{ var("timezone") }}')     as played_date_local,
    podcast_name,
    episode_name,
    ms_played,
    source_file,
    _loaded_at
from typed