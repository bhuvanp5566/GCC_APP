-- 1. Saving attendance marks the session as held.
--    Trainers can't change session status themselves (RLS), so a trigger does it for them:
--    when attendance is recorded for a Scheduled session on or before today (India time), it becomes Completed.
create or replace function mark_session_completed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update sessions
  set status = 'Completed', updated_at = now()
  where session_id = new.session_id
    and status = 'Scheduled'
    and date <= (now() at time zone 'Asia/Kolkata')::date;
  return new;
end $$;
revoke execute on function mark_session_completed() from public, anon, authenticated;

drop trigger if exists attendance_marks_session_completed on attendance;
create trigger attendance_marks_session_completed
  after insert or update on attendance
  for each row execute function mark_session_completed();

-- Sessions that already have attendance but were never marked Completed.
update sessions s set status = 'Completed', updated_at = now()
where s.status = 'Scheduled'
  and s.date <= (now() at time zone 'Asia/Kolkata')::date
  and exists (select 1 from attendance a where a.session_id = s.session_id);

-- 2. Attendance totals computed in the database: one row per trainee per batch instead of every
--    attendance mark (the API returns at most 1,000 rows per request, which large batches exceed).
--    security_invoker = true: each viewer's row-level security still applies (a client only gets
--    totals for its own employees, a trainee only their own).
create or replace view attendance_summary with (security_invoker = true) as
select s.batch_id,
       a.trainee_id,
       count(*) filter (where a.status <> 'Absent')::int as attended,
       count(*)::int as total
from attendance a
join sessions s on s.session_id = a.session_id
group by s.batch_id, a.trainee_id;

grant select on attendance_summary to authenticated;
revoke all on attendance_summary from anon;
