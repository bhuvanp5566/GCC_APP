-- Row-level security. Staff (admin, program_manager, coordinator) see and edit everything;
-- trainers, trainees and GCC clients see only their own slice.

alter table clients              enable row level security;
alter table skills               enable row level security;
alter table trainers             enable row level security;
alter table trainer_skills       enable row level security;
alter table trainer_availability enable row level security;
alter table trainer_leaves       enable row level security;
alter table courses              enable row level security;
alter table venues               enable row level security;
alter table holidays             enable row level security;
alter table batches              enable row level security;
alter table sessions             enable row level security;
alter table trainees             enable row level security;
alter table enrollments          enable row level security;
alter table attendance           enable row level security;
alter table feedback             enable row level security;
alter table profiles             enable row level security;

-- Staff: full access everywhere
do $$
declare t text;
begin
  foreach t in array array['clients','skills','trainers','trainer_skills','trainer_availability',
    'trainer_leaves','courses','venues','holidays','batches','sessions','trainees','enrollments',
    'attendance','feedback','profiles']
  loop
    execute format('create policy staff_all on %I for all to authenticated using (is_staff()) with check (is_staff())', t);
  end loop;
end $$;

-- Reference data: readable by any logged-in user
create policy read_all on skills   for select to authenticated using (true);
create policy read_all on courses  for select to authenticated using (true);
create policy read_all on venues   for select to authenticated using (true);
create policy read_all on holidays for select to authenticated using (true);

-- Profiles: your own
create policy own_profile on profiles for select to authenticated using (user_id = auth.uid());

-- Clients: a client user sees its own company
create policy client_self on clients for select to authenticated using (client_id = my_client_id());

-- Trainers: full record only for yourself (rates and phone are private).
create policy trainer_self on trainers for select to authenticated using (trainer_id = my_trainer_id());
create policy trainer_self on trainer_skills for select to authenticated using (trainer_id = my_trainer_id());
create policy trainer_self_read on trainer_availability for select to authenticated using (trainer_id = my_trainer_id());
create policy trainer_self_write on trainer_availability for update to authenticated
  using (trainer_id = my_trainer_id()) with check (trainer_id = my_trainer_id());
create policy trainer_self_read on trainer_leaves for select to authenticated using (trainer_id = my_trainer_id());
create policy trainer_self_request on trainer_leaves for insert to authenticated
  with check (trainer_id = my_trainer_id() and status = 'Pending');

-- Public trainer directory (name and rating only) for clients and trainees
create view trainer_directory as
  select trainer_id, name, city, avg_rating from trainers where status = 'Active';
grant select on trainer_directory to authenticated;

-- Which batches each login may see
create or replace function can_see_batch(p_batch_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from batches b where b.batch_id = p_batch_id and (
         b.client_id = my_client_id()
      or b.lead_trainer_id = my_trainer_id()
      or exists (select 1 from sessions s where s.batch_id = b.batch_id and s.trainer_id = my_trainer_id())
      or exists (select 1 from enrollments e where e.batch_id = b.batch_id and e.trainee_id = my_trainee_id())
    ))
$$;

create policy scoped on batches     for select to authenticated using (can_see_batch(batch_id));
create policy scoped on enrollments for select to authenticated using (can_see_batch(batch_id));

-- Sessions: trainers see their own; clients and trainees see their batches'
create policy scoped on sessions for select to authenticated using (
  trainer_id = my_trainer_id()
  or (my_role() in ('client', 'trainee') and can_see_batch(batch_id)));

-- Trainees: self, own company (client), or someone you teach (trainer)
create policy scoped on trainees for select to authenticated using (
  trainee_id = my_trainee_id()
  or client_id = my_client_id()
  or exists (select 1 from enrollments e join sessions s on s.batch_id = e.batch_id
             where e.trainee_id = trainees.trainee_id and s.trainer_id = my_trainer_id()));

-- Attendance: trainers record it for their own sessions
create or replace function teaches_session(p_session_id text) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from sessions where session_id = p_session_id and trainer_id = my_trainer_id()) $$;

create policy trainer_rw on attendance for all to authenticated
  using (teaches_session(session_id)) with check (teaches_session(session_id));
create policy scoped_read on attendance for select to authenticated using (
  trainee_id = my_trainee_id()
  or exists (select 1 from trainees t where t.trainee_id = attendance.trainee_id and t.client_id = my_client_id()));

-- Feedback: trainees give it, trainers read their own
create policy trainee_own on feedback for all to authenticated
  using (trainee_id = my_trainee_id()) with check (trainee_id = my_trainee_id());
create policy trainer_read on feedback for select to authenticated using (trainer_id = my_trainer_id());

-- Explicit API grants (new Supabase projects may not auto-expose tables). RLS above still decides which rows.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
revoke all on function _session_rules(text, text, date, time, time, text, text) from public, anon, authenticated;

-- Nobody anonymous gets anything
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon;
