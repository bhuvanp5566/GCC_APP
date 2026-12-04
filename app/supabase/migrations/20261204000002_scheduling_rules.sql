-- Scheduling rules engine. One function is the single source of truth for every check,
-- used both for "what's wrong with the current schedule" and "is this proposed change OK?".
--
--   R1 trainer double-booked      block
--   R2 venue double-booked        block
--   R3 trainer on approved leave  block
--   R4 weekend or holiday         block
--   R5 trainer lacks course skill warn
--   R6 outside weekly availability warn
--   R7 batch larger than venue    warn
--   R8 trainer inactive           block

create or replace function _session_rules(
  p_session_id text,      -- session being edited (excluded from clash checks); null for a new one
  p_batch_id   text,
  p_date       date,
  p_start      time,
  p_end        time,
  p_trainer_id text,
  p_venue_id   text
) returns table (rule text, severity text, message text)
language sql stable security definer set search_path = public as $$
  -- R1
  select 'R1', 'block',
         format('%s is already teaching %s (%s) at this time', t.name, s.batch_id, s.session_id)
  from sessions s join trainers t on t.trainer_id = s.trainer_id
  where s.trainer_id = p_trainer_id and s.date = p_date and s.status <> 'Cancelled'
    and s.session_id is distinct from p_session_id
    and s.start_time < p_end and s.end_time > p_start
  union all
  -- R2
  select 'R2', 'block',
         format('%s is already booked by %s (%s)', v.name, s.batch_id, s.session_id)
  from sessions s join venues v on v.venue_id = s.venue_id
  where s.venue_id = p_venue_id and s.date = p_date and s.status <> 'Cancelled'
    and s.session_id is distinct from p_session_id
    and s.start_time < p_end and s.end_time > p_start
  union all
  -- R3
  select 'R3', 'block',
         format('%s is on approved leave (%s, %s)', t.name, l.leave_id, coalesce(l.reason, 'leave'))
  from trainer_leaves l join trainers t on t.trainer_id = l.trainer_id
  where l.trainer_id = p_trainer_id and l.status = 'Approved'
    and p_date between l.from_date and l.to_date
  union all
  -- R4
  select 'R4', 'block', 'Date falls on a weekend'
  where extract(isodow from p_date) in (6, 7)
  union all
  select 'R4', 'block', format('Date is a holiday: %s', h.name)
  from holidays h where h.date = p_date
  union all
  -- R5
  select 'R5', 'warn', format('%s does not have the required skill: %s', t.name, sk.name)
  from batches b
  join courses c on c.course_id = b.course_id
  join skills sk on sk.skill_id = c.required_skill_id
  join trainers t on t.trainer_id = p_trainer_id
  where b.batch_id = p_batch_id
    and not exists (select 1 from trainer_skills ts
                    where ts.trainer_id = p_trainer_id and ts.skill_id = c.required_skill_id)
  union all
  -- R6
  select 'R6', 'warn', format('%s is not normally available on this day/slot', t.name)
  from trainer_availability a join trainers t on t.trainer_id = a.trainer_id
  where a.trainer_id = p_trainer_id
    and a.day_of_week = extract(isodow from p_date)
    and a.slot = (case when p_start < '12:00' then 'AM' else 'PM' end)::slot_code
    and not a.available
  union all
  -- R7
  select 'R7', 'warn', format('Batch has %s trainees but %s holds %s', b.planned_trainees, v.name, v.capacity)
  from batches b join venues v on v.venue_id = p_venue_id
  where b.batch_id = p_batch_id and b.planned_trainees > v.capacity
  union all
  -- R8
  select 'R8', 'block', format('%s is marked Inactive', t.name)
  from trainers t where t.trainer_id = p_trainer_id and t.status <> 'Active'
$$;

revoke all on function _session_rules(text, text, date, time, time, text, text) from public, anon, authenticated;

-- Public entry point: staff only.
create or replace function check_session(
  p_session_id text, p_batch_id text, p_date date, p_start time, p_end time,
  p_trainer_id text, p_venue_id text
) returns table (rule text, severity text, message text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then
    raise exception 'Only admin, program manager or coordinator can run schedule checks';
  end if;
  return query select * from _session_rules(p_session_id, p_batch_id, p_date, p_start, p_end, p_trainer_id, p_venue_id);
end $$;

-- Every rule broken by every live session (staff only; everyone else gets an empty list).
create or replace function all_session_conflicts()
returns table (session_id text, batch_id text, date date, slot slot_code, trainer_id text, venue_id text,
               rule text, severity text, message text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then
    return;
  end if;
  return query
    select s.session_id, s.batch_id, s.date, s.slot, s.trainer_id, s.venue_id, r.rule, r.severity, r.message
    from sessions s
    cross join lateral _session_rules(s.session_id, s.batch_id, s.date, s.start_time, s.end_time,
                                     s.trainer_id, s.venue_id) r
    where s.status <> 'Cancelled';
end $$;

create or replace view session_conflicts as select * from all_session_conflicts();

-- Ranked trainer suggestions for one session: who has the skill, and what each would break.
create or replace function trainer_candidates(p_session_id text)
returns table (trainer_id text, name text, proficiency int, certified boolean,
               blocks int, warnings int, issues text[])
language sql stable security definer set search_path = public as $$
  select t.trainer_id, t.name, ts.proficiency, coalesce(ts.certified, false),
         count(*) filter (where r.severity = 'block')::int,
         count(*) filter (where r.severity = 'warn')::int,
         coalesce(array_agg(r.message) filter (where r.message is not null), '{}')
  from sessions s
  join batches b on b.batch_id = s.batch_id
  join courses c on c.course_id = b.course_id
  cross join trainers t
  left join trainer_skills ts on ts.trainer_id = t.trainer_id and ts.skill_id = c.required_skill_id
  left join lateral _session_rules(s.session_id, s.batch_id, s.date, s.start_time, s.end_time,
                                  t.trainer_id, s.venue_id) r on true
  where s.session_id = p_session_id and is_staff()
  group by t.trainer_id, t.name, ts.proficiency, ts.certified
  order by count(*) filter (where r.severity = 'block'), count(*) filter (where r.severity = 'warn'),
           ts.proficiency desc nulls last, t.name
$$;
