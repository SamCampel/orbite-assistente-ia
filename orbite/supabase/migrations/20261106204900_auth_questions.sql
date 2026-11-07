create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'user' check (role in ('user', 'admin')),
  questions_limit integer not null default 10 check (questions_limit >= 0),
  questions_used integer not null default 0 check (questions_used >= 0),
  created_at timestamptz not null default now()
);

create table public.questions_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  question text not null,
  created_at timestamptz not null default now()
);

create table public.login_audit (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  event text not null check (event in ('login_success', 'login_failure', 'registration')),
  ip_hash text,
  created_at timestamptz not null default now()
);

create table public.auth_rate_limits (
  ip_hash text primary key,
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0,
  blocked_until timestamptz
);

alter table public.profiles enable row level security;
alter table public.questions_log enable row level security;
alter table public.login_audit enable row level security;
alter table public.auth_rate_limits enable row level security;

create policy "Users can view their own profile"
  on public.profiles for select to authenticated
  using (auth.uid() = id);

create policy "Users can view their own question history"
  on public.questions_log for select to authenticated
  using (auth.uid() = user_id);

create policy "Users can view their own login audit"
  on public.login_audit for select to authenticated
  using (auth.uid() = user_id);

grant select on public.profiles, public.questions_log, public.login_audit to authenticated;
grant insert on public.login_audit to service_role;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();

create or replace function public.increment_questions_used(
  p_user_id uuid,
  p_question text
)
returns table (questions_used integer, questions_limit integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_used integer;
  v_limit integer;
begin
  if auth.uid() is distinct from p_user_id then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  update public.profiles as profile
    set questions_used = profile.questions_used + 1
    where profile.id = p_user_id
      and profile.questions_used < profile.questions_limit
    returning profile.questions_used, profile.questions_limit
    into v_used, v_limit;

  if not found then
    if not exists (select 1 from public.profiles where id = p_user_id) then
      raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002';
    end if;
    raise exception 'LIMIT_REACHED' using errcode = 'P0001';
  end if;

  insert into public.questions_log (user_id, question)
    values (p_user_id, left(p_question, 4000));

  return query select v_used, v_limit;
end;
$$;

revoke all on function public.increment_questions_used(uuid, text) from public, anon;
grant execute on function public.increment_questions_used(uuid, text) to authenticated;

create or replace function public.check_auth_rate_limit(p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_started_at timestamptz;
  v_attempts integer;
  v_blocked_until timestamptz;
begin
  insert into public.auth_rate_limits (ip_hash)
    values (p_ip_hash)
    on conflict (ip_hash) do nothing;

  select window_started_at, attempts, blocked_until
    into v_started_at, v_attempts, v_blocked_until
    from public.auth_rate_limits
    where ip_hash = p_ip_hash
    for update;

  if v_blocked_until is not null and v_blocked_until > now() then
    return false;
  end if;

  if v_started_at <= now() - interval '15 minutes' then
    v_started_at := now();
    v_attempts := 0;
  end if;

  v_attempts := v_attempts + 1;
  v_blocked_until := case
    when v_attempts > 5 then now() + interval '15 minutes'
    else null
  end;

  update public.auth_rate_limits
    set window_started_at = v_started_at,
        attempts = v_attempts,
        blocked_until = v_blocked_until
    where ip_hash = p_ip_hash;

  return v_attempts <= 5;
end;
$$;

revoke all on function public.check_auth_rate_limit(text) from public, anon, authenticated;
grant execute on function public.check_auth_rate_limit(text) to service_role;

revoke all on public.auth_rate_limits from anon, authenticated;
