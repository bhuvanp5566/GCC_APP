-- Trainer payouts computed in the database: one row per trainer per month (completed sessions only),
-- instead of the app downloading every completed session ever (the API caps a request at 1,000 rows,
-- which a few months of normal use would exceed, silently dropping sessions from the totals).
-- security_invoker = true: staff see every trainer; a trainer would only see their own rows; others see nothing.
create or replace view payout_summary with (security_invoker = true) as
select to_char(s.date, 'YYYY-MM') as month,
       s.trainer_id,
       t.name,
       t.employment_type,
       t.hourly_rate_inr as rate,
       count(*)::int as sessions,
       round(sum(extract(epoch from (s.end_time - s.start_time)) / 3600)::numeric, 2) as hours,
       round(sum(extract(epoch from (s.end_time - s.start_time)) / 3600 * t.hourly_rate_inr)::numeric, 2) as amount
from sessions s
join trainers t on t.trainer_id = s.trainer_id
where s.status = 'Completed'
group by 1, s.trainer_id, t.name, t.employment_type, t.hourly_rate_inr;

grant select on payout_summary to authenticated;
revoke all on payout_summary from anon;
