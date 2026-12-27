-- Quiz Masters schema. Run in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  role text not null default 'student' check (role in ('admin','student')),
  created_at timestamptz not null default now()
);

create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  starts_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes between 1 and 240),
  status text not null default 'draft' check (status in ('draft','scheduled','live','completed')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  prompt text not null,
  options jsonb not null check (jsonb_typeof(options)='array' and jsonb_array_length(options)=4),
  correct_option integer not null check (correct_option between 0 and 3),
  points integer not null default 1 check (points > 0),
  position integer not null default 0
);

create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  score integer not null default 0,
  completed_at timestamptz,
  elapsed_seconds integer,
  assisted boolean not null default false,
  unique (quiz_id, student_id)
);

create table if not exists public.attempt_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  selected_option integer not null,
  is_correct boolean not null,
  points_awarded integer not null default 0
);

alter table public.profiles enable row level security;
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.attempts enable row level security;
alter table public.attempt_answers enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin') $$;

-- Profiles: a user can read their own profile; admins can read all profiles.
create policy "profile self read" on public.profiles for select using (id=auth.uid() or public.is_admin());
create policy "profile self insert student" on public.profiles for insert with check (id=auth.uid() and role='student');
create policy "profile self update" on public.profiles for update using (id=auth.uid() and role='student') with check (id=auth.uid() and role='student');

-- Students can read published quizzes. Admins can manage all quizzes.
create policy "quiz read" on public.quizzes for select using (status in ('scheduled','live','completed') or public.is_admin());
create policy "quiz admin insert" on public.quizzes for insert with check (public.is_admin());
create policy "quiz admin update" on public.quizzes for update using (public.is_admin()) with check (public.is_admin());
create policy "quiz admin delete" on public.quizzes for delete using (public.is_admin());

-- Correct options are protected from the browser: students only receive question text/options via a safe view.
create policy "questions admin full access" on public.questions for all using (public.is_admin()) with check (public.is_admin());
create or replace view public.student_questions as
  select q.id,q.quiz_id,q.prompt,q.options,q.points,q.position
  from public.questions q
  join public.quizzes z on z.id = q.quiz_id
  where z.status = 'live' or (z.status = 'scheduled' and z.starts_at <= now());
revoke all on public.student_questions from public, anon;
grant select on public.student_questions to authenticated;

-- Students can read own attempts; admins can read all.
create policy "attempt read" on public.attempts for select using (student_id=auth.uid() or public.is_admin());
create policy "attempt answer read" on public.attempt_answers for select using (
  exists(select 1 from public.attempts a where a.id=attempt_id and (a.student_id=auth.uid() or public.is_admin()))
);

-- Scoring is server-side in a SECURITY DEFINER function. The client cannot write scores.
create or replace function public.submit_quiz_attempt(
  p_quiz_id uuid,
  p_answers jsonb,
  p_elapsed_seconds integer
) returns uuid
language plpgsql security definer set search_path=public
as $$
declare
  v_attempt uuid;
  v_score integer := 0;
  q record;
  answer jsonb;
  v_selected integer;
  v_correct boolean;
  v_awarded integer;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if exists(select 1 from public.attempts where quiz_id=p_quiz_id and student_id=auth.uid()) then
    raise exception 'You have already submitted this quiz';
  end if;
  if not exists(select 1 from public.quizzes where id=p_quiz_id and (status='live' or (status='scheduled' and starts_at<=now()))) then
    raise exception 'This quiz is not live';
  end if;
  insert into public.attempts(quiz_id,student_id,elapsed_seconds)
  values(p_quiz_id,auth.uid(),greatest(0,p_elapsed_seconds))
  returning id into v_attempt;

  for q in select * from public.questions where quiz_id=p_quiz_id order by position loop
    select elem into answer from jsonb_array_elements(coalesce(p_answers,'[]'::jsonb)) elem
    where elem->>'question_id'=q.id::text limit 1;
    v_selected := coalesce((answer->>'selected_option')::integer,-1);
    v_correct := v_selected=q.correct_option;
    v_awarded := case when v_correct then q.points else 0 end;
    v_score := v_score+v_awarded;
    insert into public.attempt_answers(attempt_id,question_id,selected_option,is_correct,points_awarded)
    values(v_attempt,q.id,v_selected,v_correct,v_awarded);
  end loop;
  update public.attempts set score=v_score,completed_at=now() where id=v_attempt;
  return v_attempt;
end;
$$;

revoke all on function public.submit_quiz_attempt(uuid,jsonb,integer) from public;
grant execute on function public.submit_quiz_attempt(uuid,jsonb,integer) to authenticated;

-- Do not expose answer keys through normal table access.
revoke all on public.questions from anon, authenticated;
grant select on public.student_questions to authenticated;
grant all on public.questions to authenticated;

-- IMPORTANT: The broad table grant above is constrained by RLS admin-only policy.
-- Admin provisioning: create the admin user in Supabase Auth, then insert/update their profile
-- using the SQL editor with their auth.users UUID and role='admin'.


-- Automatically create student profiles on signup. Existing profiles (including admins)
-- are not modified by this trigger.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1)),
    new.email,
    'student'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- A server-timestamped attempt session prevents clients from choosing their own
-- start time or extending the official duration by changing their device clock.
create table if not exists public.quiz_sessions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  unique (quiz_id, student_id)
);
alter table public.quiz_sessions enable row level security;
drop policy if exists "session self read" on public.quiz_sessions;
create policy "session self read" on public.quiz_sessions
  for select using (student_id = auth.uid() or public.is_admin());
revoke all on public.quiz_sessions from anon, authenticated;

create or replace function public.start_quiz_attempt(p_quiz_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_started_at timestamptz;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;

  if not exists (
    select 1 from public.quizzes
    where id = p_quiz_id
      and (status = 'live' or (status = 'scheduled' and starts_at <= now()))
  ) then
    raise exception 'This quiz is not live';
  end if;

  if not exists (select 1 from public.questions where quiz_id = p_quiz_id) then
    raise exception 'The host has not added questions yet';
  end if;

  if exists (
    select 1 from public.attempts
    where quiz_id = p_quiz_id and student_id = auth.uid()
  ) then
    raise exception 'You have already submitted this quiz';
  end if;

  insert into public.quiz_sessions (quiz_id, student_id)
  values (p_quiz_id, auth.uid())
  on conflict (quiz_id, student_id) do nothing;

  select started_at into v_started_at
  from public.quiz_sessions
  where quiz_id = p_quiz_id and student_id = auth.uid();

  return v_started_at;
end;
$$;

create or replace function public.submit_quiz_attempt(
  p_quiz_id uuid,
  p_answers jsonb,
  p_elapsed_seconds integer default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt uuid;
  v_score integer := 0;
  v_started_at timestamptz;
  v_duration integer;
  v_status text;
  v_elapsed integer;
  q record;
  answer jsonb;
  v_selected integer;
  v_correct boolean;
  v_awarded integer;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'array' then
    raise exception 'Invalid answer payload';
  end if;

  select s.started_at, z.duration_minutes, z.status
    into v_started_at, v_duration, v_status
  from public.quiz_sessions s
  join public.quizzes z on z.id = s.quiz_id
  where s.quiz_id = p_quiz_id and s.student_id = auth.uid()
  for update of s;

  if v_started_at is null then
    raise exception 'Start the quiz before submitting';
  end if;
  if v_status = 'completed' then
    raise exception 'This quiz has ended';
  end if;

  if exists(select 1 from public.attempts where quiz_id=p_quiz_id and student_id=auth.uid()) then
    raise exception 'You have already submitted this quiz';
  end if;

  v_elapsed := greatest(0, floor(extract(epoch from (now() - v_started_at)))::integer);
  if now() > v_started_at + make_interval(mins => v_duration) then
    raise exception 'The quiz time limit has expired';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_answers) a
    group by a->>'question_id'
    having count(*) > 1
  ) then
    raise exception 'Duplicate question answers are not allowed';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_answers) a
    where not exists (
      select 1 from public.questions q
      where q.id::text = a->>'question_id' and q.quiz_id = p_quiz_id
    )
  ) then
    raise exception 'Answer contains a question outside this quiz';
  end if;

  insert into public.attempts(quiz_id,student_id,elapsed_seconds)
  values(p_quiz_id,auth.uid(),v_elapsed)
  returning id into v_attempt;

  for q in select * from public.questions where quiz_id=p_quiz_id order by position loop
    answer := null;
    select elem into answer
    from jsonb_array_elements(p_answers) elem
    where elem->>'question_id'=q.id::text
    limit 1;

    begin
      v_selected := coalesce((answer->>'selected_option')::integer, -1);
    exception when others then
      raise exception 'Invalid selected option';
    end;

    if v_selected < -1 or v_selected > 3 then
      raise exception 'Selected option is out of range';
    end if;

    v_correct := v_selected=q.correct_option;
    v_awarded := case when v_correct then q.points else 0 end;
    v_score := v_score+v_awarded;

    insert into public.attempt_answers(attempt_id,question_id,selected_option,is_correct,points_awarded)
    values(v_attempt,q.id,v_selected,v_correct,v_awarded);
  end loop;

  update public.attempts
  set score=v_score, completed_at=now(), elapsed_seconds=v_elapsed
  where id=v_attempt;

  return v_attempt;
end;
$$;

revoke all on function public.start_quiz_attempt(uuid) from public;
grant execute on function public.start_quiz_attempt(uuid) to authenticated;
revoke all on function public.submit_quiz_attempt(uuid,jsonb,integer) from public;
grant execute on function public.submit_quiz_attempt(uuid,jsonb,integer) to authenticated;

-- Keep answer keys inaccessible to browser roles. Admins retain access through RLS.
revoke all on public.questions from anon, authenticated;
grant select, insert, update, delete on public.questions to authenticated;
grant select on public.student_questions to authenticated;


-- The public student question view only publishes questions once the quiz opens.
create or replace view public.student_questions as
select q.id, q.quiz_id, q.prompt, q.options, q.points, q.position
from public.questions q
join public.quizzes z on z.id = q.quiz_id
where z.status = 'live' or (z.status = 'scheduled' and z.starts_at <= now());

-- Student-safe leaderboard: returns names and final scores only, never answer data.
create or replace function public.get_quiz_leaderboard(p_quiz_id uuid)
returns table (
  position bigint,
  full_name text,
  score integer,
  elapsed_seconds integer,
  student_id uuid
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if not exists (select 1 from public.quizzes where id = p_quiz_id) then
    raise exception 'Quiz not found';
  end if;

  return query
  select
    rank() over (order by a.score desc, a.elapsed_seconds asc nulls last, a.completed_at asc)::bigint,
    p.full_name,
    a.score,
    a.elapsed_seconds,
    a.student_id
  from public.attempts a
  join public.profiles p on p.id = a.student_id
  where a.quiz_id = p_quiz_id and a.completed_at is not null
  order by a.score desc, a.elapsed_seconds asc nulls last, a.completed_at asc;
end;
$$;
revoke all on function public.get_quiz_leaderboard(uuid) from public;
grant execute on function public.get_quiz_leaderboard(uuid) to authenticated;


-- Freeze question content and official timing after any student has started.
create or replace function public.prevent_started_quiz_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_quiz_id uuid;
begin
  if tg_table_name = 'questions' then
    if tg_op = 'DELETE' then
      v_quiz_id := old.quiz_id;
      if exists (select 1 from public.quiz_sessions where quiz_id = v_quiz_id) then
        raise exception 'Quiz questions are locked after a student starts';
      end if;
      return old;
    elsif tg_op = 'UPDATE' then
      if exists (
        select 1 from public.quiz_sessions
        where quiz_id in (old.quiz_id, new.quiz_id)
      ) then
        raise exception 'Quiz questions are locked after a student starts';
      end if;
      return new;
    else
      if exists (select 1 from public.quiz_sessions where quiz_id = new.quiz_id) then
        raise exception 'Quiz questions are locked after a student starts';
      end if;
      return new;
    end if;
  end if;

  if exists (select 1 from public.quiz_sessions where quiz_id = old.id)
     and (new.starts_at is distinct from old.starts_at
          or new.duration_minutes is distinct from old.duration_minutes) then
    raise exception 'Quiz timing is locked after a student starts';
  end if;
  if old.status = 'live'
     and (new.starts_at is distinct from old.starts_at
          or new.duration_minutes is distinct from old.duration_minutes) then
    raise exception 'Quiz timing cannot be changed while live';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_quiz_question_changes on public.questions;
create trigger protect_quiz_question_changes
  before insert or update or delete on public.questions
  for each row execute procedure public.prevent_started_quiz_changes();

drop trigger if exists protect_quiz_timing_changes on public.quizzes;
create trigger protect_quiz_timing_changes
  before update on public.quizzes
  for each row execute procedure public.prevent_started_quiz_changes();
