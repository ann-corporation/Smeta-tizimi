-- 20270303150300_t2_f2_svod_qoida_v1: hujjatning o'z podvali bor F-2 da «svod» bo'limi ham hujjat foizlari bilan hisoblanadi (egasi 2026-11-14 qoidasi qaytadi).
--
-- Sabab: 20261219200000 shu qoidani kiritgan, 20270120200000 (transport turi) `_t2_summa_agg_v1` ni undan oldingi matndan qayta yozib, qoidani o'chirib yuborgan. Oqibat: imzolangan
-- fayldan import qilingan F-2 da svod bo'limidagi material va uskunaga прочие qo'shilmaydi va jami imzolangan hujjatdan kam chiqadi. Keyingi importlarda ham shunday bo'lardi.
-- Tartib: AVVAL MUZLATISH, KEYIN TUZATISH. Qoida har (akt, blok) da `t2_akt_podval.tekshiruv.svod_qoida` = 'hujjat' bo'lsagina ishlaydi. Uni yangi yozuvga trigger qo'yadi; ilgari
-- tasdiqlangan F-2 larda belgi yo'q, ular eski qoidada qoladi. Fayl oxirida har bir tasdiqlangan F-2 oldingi summasi bilan solishtiriladi: bittasi ham farq qilsa hammasi bekor bo'ladi.
-- Eski F-2 faqat egasining alohida «ha» sidan keyin `_t2_f2_imzo_tikla_v1` bilan tuzatiladi. Talab: 20270303150200.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '600s';

create temp table _svod_oldin on commit drop as
select a.id as akt_id, x.paket from public.t2_akt a cross join lateral public._t2_summa_paket_v1(array[a.obyekt_id], 'aktlar', array[a.id]) x
 where a.tur = 'f2' and a.holat = 'tasdiqlangan' and exists (select 1 from public.t2_svod_yaxlit y where y.obyekt_id = a.obyekt_id and y.faol);

-- 1) Qoida belgisi yozuv yaratilganda bir marta qo'yiladi va foiz yoki manba almashmaguncha o'zgarmaydi: 'hujjat' (foiz faylning o'z podvalidan) yoki 'smeta' (foiz smeta podvalidan).
--    Storno manba aktning belgisini oladi, aks holda storno asl summani aynan qaytarmasdi. Belgisiz eski manba: 'smeta'.
create or replace function public._t2_akt_podval_svod_qoida_trg_v1() returns trigger language plpgsql security definer set search_path = public, pg_temp as $f$
begin
  if tg_op = 'UPDATE' and new.manba = old.manba and new.nk = old.nk then
    if old.tekshiruv ? 'svod_qoida' and not new.tekshiruv ? 'svod_qoida' then new.tekshiruv := new.tekshiruv || jsonb_build_object('svod_qoida', old.tekshiruv->'svod_qoida'); end if;
    return new;
  end if;
  new.tekshiruv := coalesce(new.tekshiruv, '{}'::jsonb) || jsonb_build_object('svod_qoida', case
    when new.manba = 'storno' and not coalesce(new.tekshiruv, '{}'::jsonb) ? 'toldirildi'
      then coalesce((select s.tekshiruv->>'svod_qoida' from public.t2_akt_podval s where s.akt_id = new.manba_akt_id and s.blok = ''), 'smeta')
    when new.manba in ('import', 'backfill') and not coalesce(new.tekshiruv, '{}'::jsonb) ? 'avto' then 'hujjat' else 'smeta' end);
  return new;
end $f$;
revoke all on function public._t2_akt_podval_svod_qoida_trg_v1() from public, anon, authenticated;
drop trigger if exists t2_akt_podval_svod_qoida_trg on public.t2_akt_podval;
create trigger t2_akt_podval_svod_qoida_trg before insert or update on public.t2_akt_podval for each row execute function public._t2_akt_podval_svod_qoida_trg_v1();

-- 2) Hali tasdiqlanmagan, fayldan olingan qoralamalar yangi qoidada davom etadi. Tasdiqlangan F-2 yozuvlariga tegilmaydi.
update public.t2_akt_podval p set tekshiruv = p.tekshiruv || '{"svod_qoida": "hujjat"}'::jsonb
  from public.t2_akt a where a.id = p.akt_id and a.holat = 'qoralama' and p.manba = 'import' and not p.tekshiruv ? 'svod_qoida';

create or replace function pg_temp.svod_yama(p_fn text, p_juft text[]) returns void language plpgsql as $y$
declare v_fn oid; d text; i integer;
begin
  if position('(' in p_fn) > 0 then v_fn := to_regprocedure(p_fn); else v_fn := to_regproc(p_fn); end if;
  if v_fn is null then raise exception 'F2_SVOD_DRIFT: % topilmadi (yoki bir nechta)', p_fn; end if;
  d := replace(pg_get_functiondef(v_fn), chr(13), '');
  for i in 1 .. array_length(p_juft, 1) loop
    if position(p_juft[i][2] in d) > 0 and (position(p_juft[i][1] in p_juft[i][2]) > 0 or position(p_juft[i][1] in d) = 0) then continue; end if; -- allaqachon shu holatda
    if (length(d) - length(replace(d, p_juft[i][1], ''))) <> length(p_juft[i][1]) then
      raise exception 'F2_SVOD_DRIFT: % - langar bitta emas: %', p_fn, left(p_juft[i][1], 120);
    end if;
    d := replace(d, p_juft[i][1], p_juft[i][2]);
  end loop;
  execute d;
end $y$;

-- Hujjatning o'z podvali bo'yicha hisoblanadigan (akt, blok) da «svod» bo'limi qatorlari oddiy kategoriya bo'lib, hujjat foizlarini oladi. «ustamasiz» va subpudrat bo'limlari, podvalsiz va belgisiz aktlar: avvalgidek.
select pg_temp.svod_yama('public._t2_summa_agg_v1(bigint[],text,bigint[],date,date,text,text,jsonb)', array[
  array[$eski$(p_olchov in ('f2', 'f2_qoralama', 'aktlar') and b.turi = 'svod' and q.kat in ('ЧЕЛ', 'МАШ')) as ustama_bor$eski$, $yangi$(p_olchov in ('f2', 'f2_qoralama', 'aktlar') and b.turi = 'svod' and (q.kat in ('ЧЕЛ', 'МАШ') or (select sq.hujjat from sq))) as ustama_bor$yangi$],
  array[$eski$  ov as (select x.* from public._t2_f2_qoralama_qator_v1(p_qoralama) x),
$eski$, $yangi$  ov as (select x.* from public._t2_f2_qoralama_qator_v1(p_qoralama) x),
  sq as (select coalesce(p_podval, '') = 'bor' and exists (select 1 from public.t2_akt_podval ap where ap.akt_id = any(p_akt_ids) and ap.blok = p_blok and ap.tekshiruv->>'svod_qoida' = 'hujjat') as hujjat),
$yangi$]]);

-- Egasi tasdiqlagan tiklash: hujjatning o'z podvali bor aktda foiz satrlari ham imzolangan hujjatdagidek chiqadi (jami baribir muhrdan).
select pg_temp.svod_yama('public._t2_f2_imzo_tikla_v1(bigint[],boolean)', array[
  array[$eski$jsonb_build_object('imzo', jsonb_build_object('ustamasiz', p.ishora * (v_o->>'ustamasiz')::numeric, 'manba', 'reestr'))$eski$, $yangi$jsonb_build_object('imzo', jsonb_build_object('ustamasiz', p.ishora * (v_o->>'ustamasiz')::numeric, 'manba', 'reestr'))
               || case when p.manba in ('import', 'backfill') and not p.tekshiruv ? 'avto' then '{"svod_qoida": "hujjat"}'::jsonb else '{}'::jsonb end$yangi$]]);

-- 3) Isbot: birorta tasdiqlangan F-2 summasi o'zgarmadi (o'zgargan bo'lsa butun migratsiya bekor).
do $tek$
declare v text;
begin
  select string_agg(coalesce(o.akt_id, k.akt_id)::text, ', ') into v
    from _svod_oldin o full join (select a.id as akt_id, x.paket from public.t2_akt a cross join lateral public._t2_summa_paket_v1(array[a.obyekt_id], 'aktlar', array[a.id]) x
 where a.tur = 'f2' and a.holat = 'tasdiqlangan' and exists (select 1 from public.t2_svod_yaxlit y where y.obyekt_id = a.obyekt_id and y.faol)) k using (akt_id) where o.paket is distinct from k.paket;
  if v is not null then raise exception 'F2_SVOD_QOIDA: tasdiqlangan F-2 summasi o''zgardi, bekor qilindi: %', left(v, 300); end if;
end $tek$;

notify pgrst, 'reload schema';
commit;
