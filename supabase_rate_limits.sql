-- Shared rate limits and photo upload limits. Run once in the Supabase SQL Editor,
-- after supabase_security_fix.sql. It is safe to run again.
begin;

create table if not exists public.rate_limits (
    key text primary key,
    hits integer not null,
    reset_at timestamp with time zone not null
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.rate_limits to service_role;

-- Counts one attempt. Returns 0 if it is allowed, or the number of seconds to wait.
create or replace function public.check_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
    v_hits integer;
    v_reset timestamp with time zone;
begin
    -- Clear out expired rows now and then.
    if random() < 0.01 then
        delete from public.rate_limits where reset_at < now() - interval '1 day';
    end if;

    insert into public.rate_limits as r (key, hits, reset_at)
    values (p_key, 1, now() + make_interval(secs => p_window_seconds))
    on conflict (key) do update set
        hits = case when r.reset_at <= now() then 1 else least(r.hits + 1, 1000000) end,
        reset_at = case when r.reset_at <= now() then excluded.reset_at else r.reset_at end
    returning r.hits, r.reset_at into v_hits, v_reset;

    if v_hits <= p_limit then
        return 0;
    end if;
    return greatest(1, ceil(extract(epoch from v_reset - now()))::integer);
end;
$$;
revoke all on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;

-- Storage also enforces the photo rules: JPG, PNG or WebP, up to 3 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('school-media', 'school-media', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

commit;
