-- Reproduz o mínimo do Supabase que as migrations usam, para testar
-- as funções SQL num Postgres comum (local ou no GitHub Actions).
create extension if not exists pgcrypto;

do $$ begin
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin;
exception when duplicate_object then null; end $$;

create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb
);

-- No Supabase, auth.uid() lê o "sub" do JWT da requisição.
-- Nos testes, o valor vem de: set local request.jwt.claim.sub = '<uuid>'
create or replace function auth.uid() returns uuid
language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

grant usage on schema public, auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
