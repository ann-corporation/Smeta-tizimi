-- T2 disk IO: arzon atribut jurnali. Qaysi soat va qaysi so'rov temp/IO ni yedi?
-- Soatiga BIR marta (pg_cron): pg_stat_database temp_bytes/blks_read + pg_stat_statements bo'yicha temp delta top-5.
-- 14 kundan eskisi o'chiriladi. Hajm: ~24 qator/sutka x 14 kun, har biri ~2 KB. O'qish: t2_tizim_io_atribut_v1(soat).
-- Eslatma: pg_stat_statements faqat top-level so'rovlarni sanaydi va unique so'rovlar siqib chiqariladi (delta manfiy -> kümulyativ qiymat olinadi).

create table if not exists public.t2_tizim_io_snapshot (
  id bigserial primary key,
  vaqt timestamptz not null default now(),
  temp_bytes bigint not null,
  blks_read bigint not null,
  blks_hit bigint not null,
  top jsonb not null default '[]'::jsonb
);
create index if not exists t2_tizim_io_snapshot_vaqt_idx on public.t2_tizim_io_snapshot (vaqt);

-- Oldingi soatdagi kümulyativ qiymatlar (delta hisobi uchun); faqat temp yozgan so'rovlar.
create table if not exists public.t2_tizim_io_pss_holat (
  userid oid not null,
  queryid bigint not null,
  temp_blks_written bigint not null,
  shared_blks_read bigint not null,
  calls bigint not null,
  primary key (userid, queryid)
);

alter table public.t2_tizim_io_snapshot enable row level security;
alter table public.t2_tizim_io_pss_holat enable row level security;
revoke all on table public.t2_tizim_io_snapshot, public.t2_tizim_io_pss_holat from public, anon, authenticated;
revoke all on sequence public.t2_tizim_io_snapshot_id_seq from public, anon, authenticated;

create or replace function public.t2_tizim_io_snapshot_yoz_v1()
returns bigint
language plpgsql
security definer
set search_path to 'public', 'extensions', 'pg_temp'
-- pg_stat_statements funksiyasi barcha so'rov matnlarini tuplestore'ga o'qiydi (prod'da ~9 MB); standart work_mem (2 MB) da
-- snapshotning o'zi ~19 MB temp yozardi. Matnsiz (showtext=false) skan + yagona matnli skan, work_mem 32 MB.
set work_mem = '32MB'
as $f$
declare v_id bigint; v_top jsonb;
begin
  select coalesce(jsonb_agg(z order by z.temp_mb desc), '[]'::jsonb) into v_top from (
    select round(d.dt * 8 / 1024.0, 2) as temp_mb, d.dc as calls, round(d.dr * 8 / 1024.0, 2) as read_mb,
           r.rolname as rol, left(regexp_replace(s.query, '\s+', ' ', 'g'), 300) as sorov
      from (select s2.userid, s2.queryid,
                   case when s2.temp_blks_written >= coalesce(h.temp_blks_written, 0) then s2.temp_blks_written - coalesce(h.temp_blks_written, 0) else s2.temp_blks_written end as dt,
                   case when s2.shared_blks_read >= coalesce(h.shared_blks_read, 0) then s2.shared_blks_read - coalesce(h.shared_blks_read, 0) else s2.shared_blks_read end as dr,
                   case when s2.calls >= coalesce(h.calls, 0) then s2.calls - coalesce(h.calls, 0) else s2.calls end as dc
              from extensions.pg_stat_statements(false) s2
              left join public.t2_tizim_io_pss_holat h on h.userid = s2.userid and h.queryid = s2.queryid
             where s2.temp_blks_written > 0) d
      join extensions.pg_stat_statements(true) s on s.userid = d.userid and s.queryid = d.queryid
      left join pg_roles r on r.oid = d.userid
     where d.dt > 0
     order by d.dt desc limit 5) z;

  insert into public.t2_tizim_io_snapshot (temp_bytes, blks_read, blks_hit, top)
  select temp_bytes, blks_read, blks_hit, v_top from pg_stat_database where datname = current_database()
  returning id into v_id;

  delete from public.t2_tizim_io_pss_holat;
  insert into public.t2_tizim_io_pss_holat (userid, queryid, temp_blks_written, shared_blks_read, calls)
  select userid, queryid, sum(temp_blks_written), sum(shared_blks_read), sum(calls)
    from extensions.pg_stat_statements(false) where temp_blks_written > 0 group by userid, queryid;

  delete from public.t2_tizim_io_snapshot where vaqt < now() - interval '14 days';
  return v_id;
end $f$;

-- O'qish: har soat uchun temp/blks_read o'sishi + shu soatdagi top so'rovlar.
create or replace function public.t2_tizim_io_atribut_v1(p_soat integer default 72)
returns table (vaqt timestamptz, temp_mb numeric, blks_read_delta bigint, top jsonb)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $f$
  select s.vaqt,
         round((s.temp_bytes - lag(s.temp_bytes) over w) / 1048576.0, 1),
         s.blks_read - lag(s.blks_read) over w,
         s.top
    from public.t2_tizim_io_snapshot s
   where s.vaqt >= now() - make_interval(hours => greatest(1, least(coalesce(p_soat, 72), 336)) + 1)
  window w as (order by s.vaqt)
  order by s.vaqt desc
$f$;

revoke all on function public.t2_tizim_io_snapshot_yoz_v1(), public.t2_tizim_io_atribut_v1(integer) from public, anon, authenticated;
grant execute on function public.t2_tizim_io_snapshot_yoz_v1(), public.t2_tizim_io_atribut_v1(integer) to service_role;

do $c$ begin
  if exists (select 1 from cron.job where jobname = 't2_tizim_io_atribut_soatlik') then perform cron.unschedule('t2_tizim_io_atribut_soatlik'); end if;
  perform cron.schedule('t2_tizim_io_atribut_soatlik', '7 * * * *', $$select public.t2_tizim_io_snapshot_yoz_v1()$$);
end $c$;
