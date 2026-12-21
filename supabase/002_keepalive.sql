-- Tinker Stack: «пульс» для бесплатного проекта Supabase (он засыпает после недели без запросов).
-- Выполнить один раз в Supabase: Dashboard → SQL Editor → вставить файл целиком → Run.
-- Вызывает workflow .github/workflows/supabase-keepalive.yml: POST /rest/v1/rpc/keepalive на публичном ключе.
-- Таблица saves анонимам закрыта (RLS и права только у authenticated), поэтому запрос идёт в отдельную функцию:
-- она доходит до самой базы и ничего не читает и не пишет.

create or replace function public.keepalive()
returns timestamptz
language sql
stable
security invoker
set search_path = ''
as $$
  select now();
$$;

revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
