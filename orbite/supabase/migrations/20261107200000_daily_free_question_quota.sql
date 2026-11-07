with recent_usage as (
  select
    user_id,
    count(*)::integer as questions_used,
    min(created_at) as window_started_at
  from public.questions_log
  where created_at > now() - interval '24 hours'
  group by user_id
)
update public.profiles as profile
set questions_used = coalesce((
      select recent_usage.questions_used
      from recent_usage
      where recent_usage.user_id = profile.id
    ), 0),
    questions_window_started_at = (
      select recent_usage.window_started_at
      from recent_usage
      where recent_usage.user_id = profile.id
    )
from public.organizations as organization
where profile.organization_id = organization.id
  and profile.role <> 'admin'
  and organization.plan = 'free';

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
            or profile.questions_window_started_at <= now() - interval '24 hours'
          then 1
          else profile.questions_used + 1
        end,
        questions_window_started_at = case
          when profile.role = 'admin' or organization.plan <> 'free'
          then profile.questions_window_started_at
          when profile.questions_window_started_at is null
            or profile.questions_window_started_at <= now() - interval '24 hours'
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
              or profile.questions_window_started_at <= now() - interval '24 hours'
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
        else profile.questions_window_started_at + interval '24 hours'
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
