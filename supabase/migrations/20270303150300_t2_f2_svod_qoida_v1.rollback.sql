-- ROLLBACK 20270303150300_t2_f2_svod_qoida_v1: hisob avvalgi ta'rifga qaytadi, 'svod_qoida' belgisi ma'lumot sifatida qoladi (hisobga ta'sir qilmaydi). 20270303150200 rollbackidan OLDIN yuritiladi.
-- DIQQAT: shu migratsiyadan KEYIN fayldan import qilingan, svod bo'limli F-2 lar yana kam summa ko'rsatadi.
begin;
set local lock_timeout = '5s';

create or replace function pg_temp.svod_yama(p_fn text, p_juft text[]) returns void language plpgsql as $y$
declare v_fn oid; d text; i integer;
begin
  if position('(' in p_fn) > 0 then v_fn := to_regprocedure(p_fn); else v_fn := to_regproc(p_fn); end if;
  if v_fn is null then raise exception 'F2_SVOD_DRIFT: % topilmadi (yoki bir nechta)', p_fn; end if;
  d := replace(pg_get_functiondef(v_fn), chr(13), '');
  for i in 1 .. array_length(p_juft, 1) loop
    if position(p_juft[i][2] in d) > 0 and position(p_juft[i][1] in d) = 0 then continue; end if; -- allaqachon shu holatda
    if (length(d) - length(replace(d, p_juft[i][1], ''))) <> length(p_juft[i][1]) then
      raise exception 'F2_SVOD_DRIFT: % - langar bitta emas: %', p_fn, left(p_juft[i][1], 120);
    end if;
    d := replace(d, p_juft[i][1], p_juft[i][2]);
  end loop;
  execute d;
end $y$;

-- Hujjatning o'z podvali bo'yicha hisoblanadigan (akt, blok) da «svod» bo'limi qatorlari oddiy kategoriya bo'lib, hujjat foizlarini oladi. «ustamasiz» va subpudrat bo'limlari, podvalsiz va belgisiz aktlar: avvalgidek.
select pg_temp.svod_yama('public._t2_summa_agg_v1(bigint[],text,bigint[],date,date,text,text,jsonb)', array[
  array[$eski$(p_olchov in ('f2', 'f2_qoralama', 'aktlar') and b.turi = 'svod' and (q.kat in ('ЧЕЛ', 'МАШ') or (select sq.hujjat from sq))) as ustama_bor$eski$, $yangi$(p_olchov in ('f2', 'f2_qoralama', 'aktlar') and b.turi = 'svod' and q.kat in ('ЧЕЛ', 'МАШ')) as ustama_bor$yangi$],
  array[$eski$  ov as (select x.* from public._t2_f2_qoralama_qator_v1(p_qoralama) x),
  sq as (select coalesce(p_podval, '') = 'bor' and exists (select 1 from public.t2_akt_podval ap where ap.akt_id = any(p_akt_ids) and ap.blok = p_blok and ap.tekshiruv->>'svod_qoida' = 'hujjat') as hujjat),
$eski$, $yangi$  ov as (select x.* from public._t2_f2_qoralama_qator_v1(p_qoralama) x),
$yangi$]]);

-- Egasi tasdiqlagan tiklash: hujjatning o'z podvali bor aktda foiz satrlari ham imzolangan hujjatdagidek chiqadi (jami baribir muhrdan).
select pg_temp.svod_yama('public._t2_f2_imzo_tikla_v1(bigint[],boolean)', array[
  array[$eski$jsonb_build_object('imzo', jsonb_build_object('ustamasiz', p.ishora * (v_o->>'ustamasiz')::numeric, 'manba', 'reestr'))
               || case when p.manba in ('import', 'backfill') and not p.tekshiruv ? 'avto' then '{"svod_qoida": "hujjat"}'::jsonb else '{}'::jsonb end$eski$, $yangi$jsonb_build_object('imzo', jsonb_build_object('ustamasiz', p.ishora * (v_o->>'ustamasiz')::numeric, 'manba', 'reestr'))$yangi$]]);

drop trigger if exists t2_akt_podval_svod_qoida_trg on public.t2_akt_podval;
drop function if exists public._t2_akt_podval_svod_qoida_trg_v1();

notify pgrst, 'reload schema';
commit;
