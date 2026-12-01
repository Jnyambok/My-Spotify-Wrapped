-- The heatmap grid must have exactly 7 x 24 = 168 unique weekday-hour slots.
-- Returns a row (= fail) otherwise.

select count(*) as slots, count(distinct format('%d-%d', weekday_number, hour)) as distinct_slots
from {{ ref('fct_listening_heatmap') }}
having count(*) != 168 or count(distinct format('%d-%d', weekday_number, hour)) != 168
