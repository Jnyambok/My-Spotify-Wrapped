-- One row per music play, typed and cleaned. Mirrors streaming_music one to one.

with source as (

    select * from {{ source('spotify', 'streaming_music') }}

),

typed as (

    select
        -- No natural ID in the export, so we build one from the columns that
        -- together make a play unique (checked: no duplicates in the raw data).
        to_hex(md5(concat(end_time, '|', artist_name, '|', track_name, '|', ms_played))) as play_id,

        -- Spotify gives UTC, to the minute, at the moment the play ENDED.
        parse_timestamp('%Y-%m-%d %H:%M', end_time) as ended_at_utc,

        trim(artist_name) as artist_name,
        trim(track_name)  as track_name,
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
    artist_name,
    track_name,
    ms_played,
    round(ms_played / 1000, 1) as seconds_played,

    -- A skip = stopped within 30 seconds. That's also the point at which
    -- Spotify itself counts a stream, so this is the industry definition.
    ms_played < 30000 as is_skip,

    source_file,
    _loaded_at

from typed