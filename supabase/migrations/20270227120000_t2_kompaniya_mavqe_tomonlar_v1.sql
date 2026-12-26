-- MAVQE: Laboratoriya, Texnik nazorat, Yetkazuvchi, Subpudratchi (egasi qarori). QO'LLANMAYDI (egasi tasdiqlaydi). BEGIN/COMMIT yo'q.
-- 1) t2_kompaniya.mavqe cheklovi: eski qiymatlar saqlanadi + 'zakazchik' (funksiya qabul qilardi, jadval cheklovi yo'q edi) + yangi tomonlar.
-- 2) t2_kompaniya_yangila_v1: mavjud ta'rif (13 yoki 16 parametrli вЂ” qaysi biri bazada bo'lsa) ichidagi ruxsat ro'yxati kengaytiriladi.
--    Tana qayta yozilmaydi; grantlar o'zgarmaydi (create or replace).
set local statement_timeout = '60s';

alter table public.t2_kompaniya drop constraint if exists t2_kompaniya_mavqe_check;
alter table public.t2_kompaniya add constraint t2_kompaniya_mavqe_check check (
  mavqe is null or mavqe in ('zakazchik','buyurtmachi','bosh_pudratchi','pudratchi','subpudratchi','loyihachi','yetkazuvchi','laboratoriya','texnadzor')
);

do $mig$
declare
  v_eski constant text := $q$p_mavqe not in ('zakazchik','pudratchi','loyihachi')$q$;
  v_yangi constant text := $q$p_mavqe not in ('zakazchik','pudratchi','loyihachi','subpudratchi','yetkazuvchi','laboratoriya','texnadzor')$q$;
  v_fn record;
  v_def text;
  v_soni integer := 0;
begin
  for v_fn in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 't2_kompaniya_yangila_v1'
  loop
    v_def := pg_get_functiondef(v_fn.oid);
    if position(v_yangi in v_def) > 0 then v_soni := v_soni + 1; continue; end if;
    if position(v_eski in v_def) = 0 then raise exception 'MAVQE_TEKSHIRUVI_TOPILMADI: %', v_fn.oid::regprocedure; end if;
    execute replace(v_def, v_eski, v_yangi);
    v_soni := v_soni + 1;
  end loop;
  if v_soni = 0 then raise exception 't2_kompaniya_yangila_v1 topilmadi'; end if;
end
$mig$;
