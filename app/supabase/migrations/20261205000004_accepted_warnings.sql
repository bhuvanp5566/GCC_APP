-- Accepted warnings: when an admin saves a session over a warning (or a holiday) with a written reason,
-- the rules they accepted are stored on the session. Those rules are then reported as accepted = true,
-- so dashboards can stop nagging about them. Blocking rules can never be accepted.

alter table sessions add column if not exists override_rules text[] not null default '{}';

-- Sessions saved with a reason before this column existed: treat their current warnings as accepted.
update sessions s
set override_rules = coalesce((
  select array_agg(distinct r.rule)
  from _session_rules(s.session_id, s.batch_id, s.date, s.start_time, s.end_time, s.trainer_id, s.venue_id) r
  where r.severity = 'warn' or r.rule = 'R4'), '{}')
where s.override_reason is not null and s.override_rules = '{}';

drop view if exists session_conflicts;
drop function if exists all_session_conflicts();

create function all_session_conflicts()
returns table (session_id text, batch_id text, date date, slot slot_code, trainer_id text, venue_id text,
               rule text, severity text, message text, accepted boolean, override_reason text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then
    return;
  end if;
  return query
    select s.session_id, s.batch_id, s.date, s.slot, s.trainer_id, s.venue_id, r.rule, r.severity, r.message,
           (r.rule = any(s.override_rules) and (r.severity = 'warn' or r.rule = 'R4')) as accepted,
           s.override_reason
    from sessions s
    cross join lateral _session_rules(s.session_id, s.batch_id, s.date, s.start_time, s.end_time,
                                     s.trainer_id, s.venue_id) r
    where s.status <> 'Cancelled';
end $$;

create view session_conflicts as select * from all_session_conflicts();

grant select on session_conflicts to authenticated;
grant execute on function all_session_conflicts() to authenticated;
revoke execute on function all_session_conflicts() from anon;
revoke all on session_conflicts from anon;
