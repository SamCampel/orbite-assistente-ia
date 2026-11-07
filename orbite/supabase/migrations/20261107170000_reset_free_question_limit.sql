alter table public.profiles
  add column if not exists questions_window_started_at timestamptz;

with recent_usage as (
  select
    user_id,
    count(*)::integer as questions_used,
    min(created_at) as window_started_at
  from public.questions_log
  where created_at > now() - interval '15 hours'
  group by user_id
)
update public.profiles as profile
set questions_used = coalesce(recent_usage.questions_used, 0),
    questions_window_started_at = recent_usage.window_started_at
from recent_usage
where profile.id = recent_usage.user_id
  and profile.questions_window_started_at is null;

update public.profiles
set questions_used = 0
where questions_window_started_at is null
  and questions_used > 0;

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
  v_window_started_at timestamptz;
begin
  if auth.uid() is distinct from p_user_id then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  update public.profiles as profile
    set questions_used = case
          when profile.questions_window_started_at is null
            or profile.questions_window_started_at <= now() - interval '15 hours'
          then 1
          else profile.questions_used + 1
        end,
        questions_window_started_at = case
          when profile.questions_window_started_at is null
            or profile.questions_window_started_at <= now() - interval '15 hours'
          then now()
          else profile.questions_window_started_at
        end
    where profile.id = p_user_id
      and (
        profile.role = 'admin'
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
      profile.questions_limit,
      profile.questions_window_started_at
    into v_used, v_limit, v_window_started_at;

  if not found then
    if not exists (select 1 from public.profiles where id = p_user_id) then
      raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002';
    end if;
    raise exception 'LIMIT_REACHED' using errcode = 'P0001';
  end if;

  insert into public.questions_log (user_id, question)
    values (p_user_id, left(p_question, 4000));

  return query
    select v_used, v_limit, v_window_started_at + interval '15 hours';
end;
$$;

revoke all on function public.increment_questions_used(uuid, text) from public, anon;
grant execute on function public.increment_questions_used(uuid, text) to authenticated;
