-- ORQAGA: 20270227120000. BEGIN/COMMIT yo'q. Ma'lumot o'chirilmaydi: yangi mavqe bilan saqlangan qator bo'lsa cheklov NOT VALID qo'shiladi
-- (mavjud qatorlar qoladi, yangi yozuv eski ro'yxatga bo'ysunadi).
set local statement_timeout = '60s';

do $mig$
declare
  v_eski constant text := $q$p_mavqe not in ('zakazchik','pudratchi','loyihachi')$q$;
  v_yangi constant text := $q$p_mavqe not in ('zakazchik','pudratchi','loyihachi','subpudratchi','yetkazuvchi','laboratoriya','texnadzor')$q$;
  v_fn record;
begin
  for v_fn in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 't2_kompaniya_yangila_v1'
  loop
    execute replace(pg_get_functiondef(v_fn.oid), v_yangi, v_eski);
  end loop;
end
$mig$;

alter table public.t2_kompaniya drop constraint if exists t2_kompaniya_mavqe_check;
alter table public.t2_kompaniya add constraint t2_kompaniya_mavqe_check check (
  mavqe is null or mavqe in ('buyurtmachi','bosh_pudratchi','pudratchi','subpudratchi','loyihachi','yetkazuvchi')
) not valid;
