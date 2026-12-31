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
select pg_temp.muz_yama('snapshot.qaytar(bigint,text,text)', array[
  array[$eski$  delete from public.t2_akt_podval p where p.obyekt_id = v_s.obyekt_id
     and not exists (select 1 from public.t2_akt a where a.id = p.akt_id and not (a.holat = 'qoralama' and p.blok = '' and coalesce(p.tekshiruv->>'muzlatildi', '') = 'true'));
  execute format('set local session_replication_role = %s', v_srr);
  perform public._t2_kesh_belgila_v1($eski$, $yangi$  execute format('set local session_replication_role = %s', v_srr);
  perform public._t2_kesh_belgila_v1($yangi$]]);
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
$yangi$],
  array[$eski$  -- «Smetadan» degan foizni server o'zi yozadi, yuborilgani olinmaydi. Storno bloki foizi faqat o'zi qaytarayotgan tasdiqlangan F-2 dan.
  if p_manba = 'smeta' then return public._t2_akt_podval_smeta_v1(p_akt_id); end if;
  if p_manba <> 'storno' and v_blok <> '' then return jsonb_build_object('ok', false, 'code', 'STORNO_MANBA_NOTOGRI', 'xabar', 'Storno bloki foizi faqat manba F-2 dan olinadi.'); end if;
  if p_manba = 'storno' then
    if p_manba_akt_id is null then return jsonb_build_object('ok', false, 'code', 'MANBA_AKT_YOQ'); end if;
    if v_blok = '' then v_blok := p_manba_akt_id::text; end if;
    if v_blok <> p_manba_akt_id::text or not exists (select 1 from public.t2_akt m where m.id = p_manba_akt_id and m.kompaniya_id = p_kompaniya_id and m.obyekt_id = v_akt.obyekt_id
         and m.id <> p_akt_id and m.tur = 'f2' and m.holat = 'tasdiqlangan') then
      return jsonb_build_object('ok', false, 'code', 'STORNO_MANBA_NOTOGRI', 'xabar', 'Storno faqat shu obyektning tasdiqlangan F-2 sidan qilinadi.');
    end if;
$eski$, $yangi$  if p_manba = 'storno' then
    if p_manba_akt_id is null then return jsonb_build_object('ok', false, 'code', 'MANBA_AKT_YOQ'); end if;
    if v_blok = '' then v_blok := p_manba_akt_id::text; end if;
$yangi$],
  array[$eski$(v_src.tekshiruv - 'toldirildi') || jsonb_build_object('storno_manba', p_manba_akt_id)$eski$, $yangi$v_src.tekshiruv || jsonb_build_object('storno_manba', p_manba_akt_id)$yangi$],
  array[$eski$v_tek := (v_tek - array['imzo', 'toldirildi', 'muzlatildi', 'svod_qoida', 'avto', 'storno_manba', 'hujjat_asl']) || jsonb_build_object('yoq_kodlar', to_jsonb(v_yoq)); -- xizmat belgilari faqat server ichida qo'yiladi$eski$, $yangi$v_tek := v_tek || jsonb_build_object('yoq_kodlar', to_jsonb(v_yoq));$yangi$],
  array[$eski$  if v_akt.holat = 'tasdiqlangan' and not public._t2_f2_reestrga_mos_v1(p_akt_id) then raise exception 'F2_REESTRGA_MOS_EMAS: %', p_akt_id using errcode = 'P0001'; end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'akt_podval_yoz', 'f2', v_akt.obyekt_id,
    jsonb_build_object('akt_id', p_akt_id, 'blok', v_blok, 'manba', p_manba, 'yoq_kodlar',$eski$, $yangi$  perform public.t2_audit_yoz(p_kompaniya_id, 'akt_podval_yoz', 'f2', v_akt.obyekt_id,
    jsonb_build_object('akt_id', p_akt_id, 'blok', v_blok, 'manba', p_manba, 'yoq_kodlar',$yangi$]]);

-- Qatordagi `stornoOf` pulni belgilaydi (qaysi F-2 foizi olinishini), shuning uchun u bor qator doim storno sifatida tekshiriladi.
select pg_temp.muz_yama('public._t2_f2_storno_qatormi(jsonb)', array[
  array[$eski$coalesce(x->'raw_snapshot'->>'source', '') = 'storno' or nullif(x->>'manba_akt_qator_id', '') is not null or nullif(x->'raw_snapshot'->>'stornoOf', '') is not null$eski$, $yangi$coalesce(x->'raw_snapshot'->>'source', '') = 'storno' or nullif(x->>'manba_akt_qator_id', '') is not null$yangi$]]);

-- Storno qatori: manba F-2 ko'rsatilishi shart, summasi manba summasining aynan shu ulushi, oldingi tasdiqlangan stornolar bilan birga manbadan oshmaydi.
select pg_temp.muz_yama('public._t2_f2_storno_qator_xato(jsonb,bigint)', array[
  array[$eski$then (x->>'certified_unit_price')::numeric end as p,
             case when coalesce(x->>'certified_amount', '') ~ '^\s*-?[0-9]+(\.[0-9]+)?([eE][-+]?[0-9]+)?\s*$' then (x->>'certified_amount')::numeric end as s
$eski$, $yangi$then (x->>'certified_unit_price')::numeric end as p
$yangi$],
  array[$eski$        and (s.m is null or aq.id = s.m) and aq.akt_id = s.sof
$eski$, $yangi$        and (s.m is not null or s.sof is not null)
        and (s.m is null or aq.id = s.m)
        and (s.sof is null or aq.akt_id = s.sof)
$yangi$],
  array[$eski$             or abs(s.p - coalesce(aq.certified_unit_price, aq.narx)) <= 0.01)
        and (s.p is null or exists (select 1 from (select coalesce(aq.certified_quantity, aq.hajm) as h, coalesce(aq.certified_amount, aq.summa) as sm
                   union all select sum(coalesce(n.certified_quantity, n.hajm)), sum(coalesce(n.certified_amount, n.summa)) from public.t2_akt_qator n where n.akt_id = aq.akt_id and n.qator_id = aq.qator_id) u
                 where u.h <> 0 and abs(s.s - u.sm * s.h / u.h) <= 0.011))
        and abs(s.h + coalesce((select sum(k.hajm) from public._t2_f2_qaytim_v1(aq.akt_id) k where case when k.manba_qator_id is null then k.qator_id = aq.qator_id else k.manba_qator_id = aq.id end), 0))
              <= abs(coalesce(aq.certified_quantity, aq.hajm)) + 0.000001)$eski$, $yangi$             or abs(s.p - coalesce(aq.certified_unit_price, aq.narx)) <= 0.01))$yangi$]]);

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

delete from public.t2_akt_podval where tekshiruv ? 'muzlatildi' and not tekshiruv ? 'imzo'; -- imzolangan jami yozilgani saqlanadi
drop trigger if exists t2_qator_f2_qabul_trg on public.t2_qator;
drop trigger if exists t2_qator_f2_qabul_ins_trg on public.t2_qator;
drop trigger if exists t2_qator_f2_qabul_del_trg on public.t2_qator;
drop trigger if exists t2_svod_yaxlit_f2_qabul_trg on public.t2_svod_yaxlit;
drop trigger if exists t2_tomon_taqdim_f2_muzlagan_trg on public.t2_tomon_taqdim;
drop function if exists public._t2_f2_qabul_muzlagan_v1();
drop trigger if exists t2_nakrutka_koef_f2_eskirt_trg on public.t2_nakrutka_koef;
drop trigger if exists t2_nakrutka_podval_f2_eskirt_trg on public.t2_nakrutka_podval;
drop function if exists public._t2_f2_qabul_himoya_v1();
drop function if exists public._t2_f2_korilgan_eskirt_v1(bigint);
drop function if exists public._t2_f2_foiz_eskirt_v1();
drop function if exists public._t2_f2_himoya_tosiq_v1(bigint, boolean);
drop function if exists public._t2_f2_reestrga_mos_v1(bigint);
drop function if exists public._t2_f2_qaytim_v1(bigint);
drop function if exists public._t2_f2_himoyada_v1(bigint);
drop function if exists public._t2_f2_muzlat_toldir_v1(bigint, bigint[]);
drop function if exists public._t2_f2_ustama_aktlar_v1(bigint, jsonb, jsonb, date, date, text, boolean);
drop function if exists public._t2_f2_foiz_farqli_v1(jsonb, jsonb);
drop function if exists public._t2_akt_podval_muzlat_v1(bigint, boolean);
delete from public.t2_platforma_sozlama where kalit = 'f2_himoya_tasdiqlangan';

notify pgrst, 'reload schema';
commit;
