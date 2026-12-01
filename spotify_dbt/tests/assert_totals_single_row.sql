-- The header reads exactly one row of totals. Returns a row (= fail) otherwise.
select count(*) as n
from {{ ref('fct_listening_totals') }}
having count(*) != 1
