-- Security fixes found by supabase/tests/security.test.mjs
--  1. Trainers could record attendance for any trainee, even one not enrolled in that session's batch.
--  2. Trainees could list their classmates' enrollments.

-- Is this trainee enrolled in the batch this session belongs to?
create or replace function session_has_trainee(p_session_id text, p_trainee_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from sessions s join enrollments e on e.batch_id = s.batch_id
    where s.session_id = p_session_id and e.trainee_id = p_trainee_id)
$$;
grant execute on function session_has_trainee(text, text) to authenticated;
revoke execute on function session_has_trainee(text, text) from anon;

drop policy if exists trainer_rw on attendance;
create policy trainer_rw on attendance for all to authenticated
  using (teaches_session(session_id))
  with check (teaches_session(session_id) and session_has_trainee(session_id, trainee_id));

-- Trainees see only their own enrollment; trainers and clients see enrollments of batches they can see.
drop policy if exists scoped on enrollments;
create policy scoped on enrollments for select to authenticated using (
  trainee_id = my_trainee_id()
  or (my_role() in ('trainer', 'client') and can_see_batch(batch_id)));
