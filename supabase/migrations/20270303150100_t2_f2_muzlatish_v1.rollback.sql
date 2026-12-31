-- ROLLBACK 20270303150100_t2_f2_muzlatish_v1: parchalar eski holiga qaytadi, shu ish yozgan foiz yozuvlari o'chiriladi (qo'lda/hujjatdan yozilganlarga tegilmaydi).
-- DIQQAT: shundan keyin podvali yo'q obyektdagi tasdiqlangan F-2 yana joriy foiz bilan hisoblanadi.
begin;
set local lock_timeout = '5s';

create or replace function pg_temp.muz_yama(p_fn text, p_juft text[]) returns void language plpgsql as $y$
declare v_fn oid; d text; i integer;
begin
  if position('(' in p_fn) > 0 then v_fn := to_regprocedure(p_fn); else v_fn := to_regproc(p_fn); end if;
  if v_fn is null then raise exception 'F2_MUZLATISH_DRIFT: % topilmadi (yoki bir nechta)', p_fn; end if;
  d := replace(pg_get_functiondef(v_fn), chr(13), '');
  for i in 1 .. array_length(p_juft, 1) loop
    if position(p_juft[i][2] in d) > 0 and position(p_juft[i][1] in d) = 0 then continue; end if; -- allaqachon shu holatda
    if (length(d) - length(replace(d, p_juft[i][1], ''))) <> length(p_juft[i][1]) then
      raise exception 'F2_MUZLATISH_DRIFT: % - langar bitta emas: %', p_fn, left(p_juft[i][1], 120);
    end if;
    d := replace(d, p_juft[i][1], p_juft[i][2]);
  end loop;
  execute d;
end $y$;

-- Tasdiqlash onida muzlatish: reestr yozuvidan OLDIN, shartnoma bor-yo'qligiga qaramay. Muzlatib bo'lmasa tasdiq ham bekor bo'ladi (yarim holat qolmaydi).
select pg_temp.muz_yama('public._t2_akt_reestr_avto_trg_v1()', array[
  array[$eski$  if new.holat = 'tasdiqlangan' then perform public._t2_akt_podval_muzlat_v1(new.id, false); v_r :=$eski$, $yangi$  if new.holat = 'tasdiqlangan' then v_r :=$yangi$]]);

-- Ochiq fayldan podval tiklash himoyadagi F-2 summasiga endi tegmaydi (tuzatish: storno yoki korrektirovka F-2). Istisno: 'toldirildi' (eski aktda bugungi summa vaqtincha muzlagan, qabul qilinmagan) asl fayldan tiklanadi.
select pg_temp.muz_yama('public.t2_akt_podval_yoz_v1', array[
  array[$eski$    if v_akt.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'AKT_BEKOR'); end if;
    if public._t2_f2_himoyada_v1(p_akt_id) and (exists (select 1 from public.t2_tomon_taqdim q where q.manba_jadval = 't2_akt' and q.manba_id = p_akt_id and q.holat = 'qabul')
         or exists (select 1 from public.t2_akt_podval p where p.akt_id = p_akt_id and p.blok = v_blok and not p.tekshiruv ? 'toldirildi')) then
      return jsonb_build_object('ok', false, 'code', 'F2_QABUL_QILINGAN', 'xabar', 'Tasdiqlangan F-2 summasi o''zgarmaydi. Tuzatish uchun storno yoki korrektirovka F-2 tuzing.');
    end if;
$eski$, $yangi$    if v_akt.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'AKT_BEKOR'); end if;
$yangi$]]);

-- Muzlatilgan foiz hujjatdan o'qilgan podval EMAS: tiklash oynasida nomzod bo'lib, solishtirish qutisida «podvali yo'q» bo'lib qolaveradi.
select pg_temp.muz_yama('public.t2_akt_podval_nomzod_v1', array[
  array[$eski$(select p.manba from public.t2_akt_podval p where p.akt_id = a.id and p.blok = '' and not (p.tekshiruv ? 'muzlatildi' and (p.tekshiruv ? 'toldirildi' or not public._t2_f2_himoyada_v1(a.id))))$eski$, $yangi$(select p.manba from public.t2_akt_podval p where p.akt_id = a.id and p.blok = '')$yangi$]]);
select pg_temp.muz_yama('public._t2_moslash_hisob_v1', array[
  array[$eski$from public.t2_akt_podval p where p.kompaniya_id = p_kompaniya_id and p.akt_id in (select id from ak) and not p.tekshiruv ? 'muzlatildi' group by p.akt_id$eski$, $yangi$from public.t2_akt_podval p where p.kompaniya_id = p_kompaniya_id and p.akt_id in (select id from ak) group by p.akt_id$yangi$]]);

-- Eski F-2 larni to'ldirish summani o'zgartirmaydi, shuning uchun chop etilgan va QR li hujjatlar «eskirgan» bo'lib qolmaydi.
select pg_temp.muz_yama('public.t2_akt_podval_hujjat_yangila_trg()', array[
  array[$eski$begin
  if new.tekshiruv ? 'toldirildi' then return null; end if;
  perform$eski$, $yangi$begin
  perform$yangi$]]);
select pg_temp.muz_yama('public._t2_nashr_manba_holat_v2', array[
  array[$eski$from public.t2_akt_podval p join public.t2_akt a on a.id = p.akt_id and not p.tekshiruv ? 'toldirildi' where a.obyekt_id = v_ob and$eski$, $yangi$from public.t2_akt_podval p join public.t2_akt a on a.id = p.akt_id where a.obyekt_id = v_ob and$yangi$]]);
select pg_temp.muz_yama('public._t2_nashr_manba_holat_v1', array[
  array[$eski$into v_podval from public.t2_akt_podval p where p.akt_id = a.id and not p.tekshiruv ? 'toldirildi';$eski$, $yangi$into v_podval from public.t2_akt_podval p where p.akt_id = a.id;$yangi$]]);

-- Moliya va pul tahlili: F-2 ustamasi har aktning O'Z foizidan (F-2, nakopitelniy va F-3 bilan bir xil). Hamma aktda foiz hozirgidek bo'lsa natija aynan avvalgi.
select pg_temp.muz_yama('public.t2_moliya_tahlil_v1', array[
  array[$eski$nf := public._t2_f2_ustama_aktlar_v1(r.oid, r.f2c, c, null, null, null, true);$eski$, $yangi$nf := public.t2_nakrutka_hisobla_v1(r.f2c, c);$yangi$]]);
select pg_temp.muz_yama('public.t2_pul_tahlil_v1', array[
  array[$eski$nf := public._t2_f2_ustama_aktlar_v1(r.o_id, public.t2_pul_cats_v1(r.kkk, r.f2), c, v_dan, v_gacha, r.kkk, false);$eski$, $yangi$nf := public.t2_nakrutka_hisobla_v1(public.t2_pul_cats_v1(r.kkk, r.f2), c);$yangi$],
  array[$eski$nf := public._t2_f2_ustama_aktlar_v1(v_n, v_cf, c, v_dan, v_gacha, null, false);$eski$, $yangi$nf := public.t2_nakrutka_hisobla_v1(v_cf, c);$yangi$]]);

delete from public.t2_akt_podval where tekshiruv ? 'muzlatildi';
drop trigger if exists t2_qator_f2_qabul_trg on public.t2_qator;
drop trigger if exists t2_svod_yaxlit_f2_qabul_trg on public.t2_svod_yaxlit;
drop trigger if exists t2_tomon_taqdim_f2_muzlagan_trg on public.t2_tomon_taqdim;
drop function if exists public._t2_f2_qabul_muzlagan_v1();
drop function if exists public._t2_f2_qabul_himoya_v1();
drop function if exists public._t2_f2_himoyada_v1(bigint);
drop function if exists public._t2_f2_muzlat_toldir_v1(bigint, bigint[]);
drop function if exists public._t2_f2_ustama_aktlar_v1(bigint, jsonb, jsonb, date, date, text, boolean);
drop function if exists public._t2_f2_foiz_farqli_v1(jsonb, jsonb);
drop function if exists public._t2_akt_podval_muzlat_v1(bigint, boolean);
delete from public.t2_platforma_sozlama where kalit = 'f2_himoya_tasdiqlangan';

notify pgrst, 'reload schema';
commit;
