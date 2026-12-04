-- GCC Skill Development: core schema
-- IDs are readable text codes (TR001, B01, S0001) matching the dummy-data workbook.

create type app_role as enum ('admin', 'program_manager', 'coordinator', 'trainer', 'trainee', 'client');
create type slot_code as enum ('AM', 'PM');

create table clients (
  client_id text primary key,
  name text not null,
  city text,
  industry text,
  contact_name text,
  contact_email text,
  status text not null default 'Active'
);

create table skills (
  skill_id text primary key,
  name text not null unique,
  category text
);

create table trainers (
  trainer_id text primary key,
  name text not null,
  email text not null unique,
  phone text,
  employment_type text not null check (employment_type in ('Full-time', 'Freelance')),
  city text,
  hourly_rate_inr numeric(10,2) not null default 0,
  experience_years int,
  avg_rating numeric(3,2),
  status text not null default 'Active' check (status in ('Active', 'Inactive'))
);

create table trainer_skills (
  trainer_id text references trainers on delete cascade,
  skill_id text references skills,
  proficiency int not null check (proficiency between 1 and 5),
  certified boolean not null default false,
  primary key (trainer_id, skill_id)
);

create table trainer_availability (
  trainer_id text references trainers on delete cascade,
  day_of_week int not null check (day_of_week between 1 and 7), -- ISO: 1 = Mon
  slot slot_code not null,
  available boolean not null,
  primary key (trainer_id, day_of_week, slot)
);

create table trainer_leaves (
  leave_id text primary key,
  trainer_id text not null references trainers on delete cascade,
  from_date date not null,
  to_date date not null,
  reason text,
  status text not null default 'Pending' check (status in ('Pending', 'Approved', 'Rejected')),
  check (to_date >= from_date)
);

create table courses (
  course_id text primary key,
  name text not null,
  required_skill_id text not null references skills,
  duration_hours int not null,
  level text
);

create table venues (
  venue_id text primary key,
  name text not null,
  type text not null check (type in ('Classroom', 'Lab', 'Virtual')),
  city text,
  capacity int not null,
  facilities text
);

create table holidays (
  date date primary key,
  name text not null
);

create table batches (
  batch_id text primary key,
  batch_code text not null unique,
  client_id text not null references clients,
  course_id text not null references courses,
  start_date date not null,
  end_date date not null,
  mode text not null check (mode in ('Classroom', 'Online', 'Hybrid')),
  default_venue_id text references venues,
  lead_trainer_id text references trainers,
  slot slot_code not null,
  planned_trainees int not null default 0,
  status text not null default 'Planned' check (status in ('Planned', 'In Progress', 'Completed', 'Cancelled'))
);

create table sessions (
  session_id text primary key,
  batch_id text not null references batches on delete cascade,
  day_no int not null,
  topic text,
  date date not null,
  slot slot_code not null,
  start_time time not null,
  end_time time not null,
  trainer_id text not null references trainers,
  venue_id text not null references venues,
  status text not null default 'Scheduled' check (status in ('Scheduled', 'Completed', 'Cancelled')),
  notes text,
  override_reason text,
  updated_at timestamptz not null default now()
);
create index on sessions (date);
create index on sessions (trainer_id, date);
create index on sessions (venue_id, date);

create table trainees (
  trainee_id text primary key,
  name text not null,
  email text not null unique,
  client_id text not null references clients,
  employee_id text,
  designation text,
  experience_years int
);

create table enrollments (
  enrollment_id text primary key,
  trainee_id text not null references trainees on delete cascade,
  batch_id text not null references batches on delete cascade,
  status text not null default 'Active',
  unique (trainee_id, batch_id)
);

create table attendance (
  attendance_id text primary key default ('AT' || substr(md5(random()::text), 1, 10)),
  session_id text not null references sessions on delete cascade,
  trainee_id text not null references trainees on delete cascade,
  status text not null check (status in ('Present', 'Late', 'Absent')),
  unique (session_id, trainee_id)
);

create table feedback (
  feedback_id text primary key,
  batch_id text not null references batches,
  trainee_id text not null references trainees,
  trainer_id text not null references trainers,
  trainer_rating int check (trainer_rating between 1 and 5),
  content_rating int check (content_rating between 1 and 5),
  comment text
);

-- Links a login (auth.users) to a role and, where relevant, to the trainer / trainee / client record.
create table profiles (
  user_id uuid primary key references auth.users on delete cascade,
  name text not null,
  email text not null,
  role app_role not null,
  trainer_id text references trainers,
  trainee_id text references trainees,
  client_id text references clients
);

-- Helpers for row-level security: who is the current login?
create or replace function my_role() returns app_role
language sql stable security definer set search_path = public as
$$ select role from profiles where user_id = auth.uid() $$;

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select role in ('admin', 'program_manager', 'coordinator') from profiles where user_id = auth.uid()), false) $$;

create or replace function my_trainer_id() returns text
language sql stable security definer set search_path = public as
$$ select trainer_id from profiles where user_id = auth.uid() $$;

create or replace function my_trainee_id() returns text
language sql stable security definer set search_path = public as
$$ select trainee_id from profiles where user_id = auth.uid() $$;

create or replace function my_client_id() returns text
language sql stable security definer set search_path = public as
$$ select client_id from profiles where user_id = auth.uid() $$;
