create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Meu escritório',
  plan text not null default 'free'
    check (plan in ('free', 'essential', 'professional', 'corporate')),
  owner_id uuid not null unique references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists organization_id uuid;

insert into public.organizations (id, name, plan, owner_id)
select profile.id, 'Meu escritório', 'free', profile.id
from public.profiles as profile
on conflict (id) do nothing;

update public.profiles
set organization_id = id
where organization_id is null;

alter table public.profiles
  alter column organization_id set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_organization_id_fkey'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_organization_id_fkey
      foreign key (organization_id) references public.organizations (id) on delete restrict;
  end if;
end;
$$;

alter table public.organizations enable row level security;

drop policy if exists "Organization members can view their organization" on public.organizations;

create policy "Organization members can view their organization"
  on public.organizations for select to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where profiles.organization_id = organizations.id
        and profiles.id = auth.uid()
    )
  );

grant select on public.organizations to authenticated;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organization_id uuid;
  v_organization_name text;
begin
  v_organization_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'organization_name'), ''),
    'Meu escritório'
  );

  insert into public.organizations (name, owner_id)
    values (v_organization_name, new.id)
    returning id into v_organization_id;

  insert into public.profiles (id, organization_id)
    values (new.id, v_organization_id);

  return new;
end;
$$;

create or replace function public.enforce_organization_seat_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan text;
  v_seat_limit integer;
  v_member_count integer;
begin
  if tg_op = 'UPDATE' and new.organization_id = old.organization_id then
    return new;
  end if;

  select organization.plan
    into v_plan
    from public.organizations as organization
    where organization.id = new.organization_id
    for update;

  if not found then
    raise exception 'ORGANIZATION_NOT_FOUND' using errcode = '23503';
  end if;

  v_seat_limit := case v_plan
    when 'free' then 1
    when 'essential' then 1
    when 'professional' then 3
    when 'corporate' then null
  end;

  if v_seat_limit is null then
    return new;
  end if;

  select count(*)::integer
    into v_member_count
    from public.profiles as profile
    where profile.organization_id = new.organization_id
      and profile.id <> new.id;

  if v_member_count >= v_seat_limit then
    raise exception 'ORGANIZATION_SEAT_LIMIT_REACHED'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_organization_seat_limit on public.profiles;
create trigger enforce_organization_seat_limit
  before insert or update of organization_id on public.profiles
  for each row execute function public.enforce_organization_seat_limit();

create or replace function public.enforce_organization_plan_seat_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seat_limit integer;
  v_member_count integer;
begin
  if new.plan = old.plan then
    return new;
  end if;

  v_seat_limit := case new.plan
    when 'free' then 1
    when 'essential' then 1
    when 'professional' then 3
    when 'corporate' then null
  end;

  if v_seat_limit is null then
    return new;
  end if;

  select count(*)::integer
    into v_member_count
    from public.profiles as profile
    where profile.organization_id = new.id;

  if v_member_count > v_seat_limit then
    raise exception 'PLAN_DOWNGRADE_EXCEEDS_SEAT_LIMIT'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_organization_plan_seat_limit on public.organizations;
create trigger enforce_organization_plan_seat_limit
  before update of plan on public.organizations
  for each row execute function public.enforce_organization_plan_seat_limit();

create or replace function public.get_current_plan()
returns table (
  plan text,
  organization_name text,
  member_count integer,
  member_limit integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    organization.plan,
    organization.name,
    count(member.id)::integer,
    case organization.plan
      when 'free' then 1
      when 'essential' then 1
      when 'professional' then 3
      when 'corporate' then null
    end
  from public.profiles as current_profile
  join public.organizations as organization
    on organization.id = current_profile.organization_id
  join public.profiles as member
    on member.organization_id = organization.id
  where current_profile.id = auth.uid()
  group by organization.id;
$$;

revoke all on function public.get_current_plan() from public, anon;
grant execute on function public.get_current_plan() to authenticated;

drop function if exists public.increment_questions_used(uuid, text);

create function public.increment_questions_used(
  p_user_id uuid,
  p_question text
)
returns table (
  questions_used integer,
  questions_limit integer,
  questions_reset_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_used integer;
  v_limit integer;
  v_reset_at timestamptz;
begin
  if auth.uid() is distinct from p_user_id then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  update public.profiles as profile
    set questions_used = case
          when profile.role = 'admin' or organization.plan <> 'free'
          then profile.questions_used + 1
          when profile.questions_window_started_at is null
            or profile.questions_window_started_at <= now() - interval '15 hours'
          then 1
          else profile.questions_used + 1
        end,
        questions_window_started_at = case
          when profile.role = 'admin' or organization.plan <> 'free'
          then profile.questions_window_started_at
          when profile.questions_window_started_at is null
            or profile.questions_window_started_at <= now() - interval '15 hours'
          then now()
          else profile.questions_window_started_at
        end
    from public.organizations as organization
    where profile.id = p_user_id
      and organization.id = profile.organization_id
      and (
        profile.role = 'admin'
        or organization.plan <> 'free'
        or (
          case
            when profile.questions_window_started_at is null
              or profile.questions_window_started_at <= now() - interval '15 hours'
            then 0
            else profile.questions_used
          end
        ) < profile.questions_limit
      )
    returning
      profile.questions_used,
      case
        when profile.role = 'admin' or organization.plan <> 'free' then null
        else profile.questions_limit
      end,
      case
        when profile.role = 'admin' or organization.plan <> 'free' then null
        else profile.questions_window_started_at + interval '15 hours'
      end
    into v_used, v_limit, v_reset_at;

  if not found then
    if not exists (select 1 from public.profiles where id = p_user_id) then
      raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002';
    end if;
    raise exception 'LIMIT_REACHED' using errcode = 'P0001';
  end if;

  insert into public.questions_log (user_id, question)
    values (p_user_id, left(p_question, 4000));

  return query select v_used, v_limit, v_reset_at;
end;
$$;

revoke all on function public.increment_questions_used(uuid, text) from public, anon;
grant execute on function public.increment_questions_used(uuid, text) to authenticated;
