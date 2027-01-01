-- ROLLBACK 20270303150200_t2_f2_imzolangan_jami_v1: hisob avvalgi ta'rifga qaytadi. Tiklangan aktdagi 'imzo' belgisi va hujjat_* summalari ma'lumot sifatida qoladi (hisobga ta'sir qilmaydi).
-- DIQQAT: tiklangan F-2 lar yana qatorlardan hisoblangan (imzolanganidan farq qiladigan) summani ko'rsatadi. 20270303150100 rollbackidan OLDIN yuritiladi.
begin;
set local lock_timeout = '5s';

create or replace function pg_temp.imzo_yama(p_fn text, p_juft text[]) returns void language plpgsql as $y$
declare v_fn oid; d text; i integer;
begin
  if position('(' in p_fn) > 0 then v_fn := to_regprocedure(p_fn); else v_fn := to_regproc(p_fn); end if;
  if v_fn is null then raise exception 'F2_IMZO_DRIFT: % topilmadi (yoki bir nechta)', p_fn; end if;
  d := replace(pg_get_functiondef(v_fn), chr(13), '');
  for i in 1 .. array_length(p_juft, 1) loop
    if position(p_juft[i][2] in d) > 0 and position(p_juft[i][1] in d) = 0 then continue; end if; -- allaqachon shu holatda
    if (length(d) - length(replace(d, p_juft[i][1], ''))) <> length(p_juft[i][1]) then
      raise exception 'F2_IMZO_DRIFT: % - langar bitta emas: %', p_fn, left(p_juft[i][1], 120);
    end if;
    d := replace(d, p_juft[i][1], p_juft[i][2]);
  end loop;
  execute d;
end $y$;

-- Yagona hisob: o'z podvali bor (akt, blok) da imzolangan jami bo'lsa shu olinadi. Bitta joy: panel, reestr, F-3, qarz, buyurtmachi va kesh shu paketdan o'qiydi.
select pg_temp.imzo_yama('public._t2_summa_paket_v1(bigint[],text,bigint[],date,date,jsonb)', array[
  array[$eski$select ap.obyekt_id, ap.akt_id, ap.blok, public._t2_f2_imzo_v1(public._t2_summa_paket_hisob_v1(g.agg, ap.nk), ap.tekshiruv, ap.ishora, ap.hujjat_itogo4, ap.hujjat_nds, ap.hujjat_vsego) as paket$eski$, $yangi$select ap.obyekt_id, ap.akt_id, ap.blok, public._t2_summa_paket_hisob_v1(g.agg, ap.nk) as paket$yangi$],
  array[$eski$from (select p.akt_id, p.blok, p.nk, p.tekshiruv, p.ishora, p.hujjat_itogo4, p.hujjat_nds, p.hujjat_vsego, a.obyekt_id$eski$, $yangi$from (select p.akt_id, p.blok, p.nk, a.obyekt_id$yangi$]]);

-- Moliya va pul tahlili jamisi ham imzolangan summadan. Kategoriya kesimi (p_kk) o'zgarmaydi: imzolangan hujjat farqi biror kategoriyaga tegishli emas.
select pg_temp.imzo_yama('public._t2_f2_ustama_aktlar_v1(bigint,jsonb,jsonb,date,date,text,boolean)', array[
  array[$eski$if v_a is null then return public._t2_f2_imzo_farq_v1(p_obyekt_id, public.t2_nakrutka_hisobla_v1(p_cats, p_nk), p_dan, p_gacha, p_kk, p_faqat_resurs); end if;$eski$, $yangi$if v_a is null then return public.t2_nakrutka_hisobla_v1(p_cats, p_nk); end if;$yangi$],
  array[$eski$if v_jam is null then return public._t2_f2_imzo_farq_v1(p_obyekt_id, v_h, p_dan, p_gacha, p_kk, p_faqat_resurs); end if;
  return public._t2_f2_imzo_farq_v1(p_obyekt_id, (select jsonb_object_agg(e.key, e.value::numeric + coalesce((v_h->>e.key)::numeric, 0)) from jsonb_each_text(v_jam) e), p_dan, p_gacha, p_kk, p_faqat_resurs);$eski$, $yangi$if v_jam is null then return v_h; end if;
  return (select jsonb_object_agg(e.key, e.value::numeric + coalesce((v_h->>e.key)::numeric, 0)) from jsonb_each_text(v_jam) e);$yangi$]]);

-- Storno tasdiqlanganda: manba F-2 da imzolangan jami bo'lsa, to'liq storno uning teskarisini, hammasini tugatadigan oxirgi qisman storno esa aynan qolganini oladi.
select pg_temp.imzo_yama('public._t2_akt_podval_muzlat_v1(bigint,boolean)', array[
  array[$eski$    if r.blok <> '' and not p_toldirish then perform public._t2_f2_storno_muhr_v1(v_src, p_akt_id, r.blok); end if;
    v_n := v_n + 1;$eski$, $yangi$    v_n := v_n + 1;$yangi$]]);

-- «Raqam qayerdan» izohi: imzolangan jami ishlatilganini aytadi.
select pg_temp.imzo_yama('public.t2_raqam_hisob_izoh_v1', array[
  array[$eski$      'izoh', case when v_pv.tekshiruv ? 'imzo' then 'Jami imzolangan hujjatdan olingan: qatorlardan qo''lda yig''indi undan farq qilishi mumkin.'
                   when (v_pk->>'ustamali') is not null and abs(v_kutilgan - (v_pk->>'ustamali')::numeric) > 0.05
$eski$, $yangi$      'izoh', case when (v_pk->>'ustamali') is not null and abs(v_kutilgan - (v_pk->>'ustamali')::numeric) > 0.05
$yangi$]]);

-- Himoyadagi F-2 larda shu qator (yoki uning avlodi) puli bormi: bo'lsa «nom (F-2 № raqam)», yo'q bo'lsa null. p_ochilsin: 20270303150200 da to'liq qaytarilgan F-2 uchun ishlatiladi.
create or replace function public._t2_f2_himoya_tosiq_v1(p_qator_id bigint, p_ochilsin boolean) returns text language plpgsql security definer set search_path = public, pg_temp as $f$
begin
  return (with recursive t as (select p_qator_id as id union select q.id from public.t2_qator q join t on q.ota_id = t.id)
    select left(coalesce(nullif(btrim(x.nom), ''), '#' || x.id), 120) || ' (F-2 № ' || coalesce(nullif(a.raqam, ''), '#' || a.id) || ')'
      from t join public.t2_qator x on x.id = t.id join public.t2_akt_qator aq on aq.qator_id = t.id and coalesce(aq.certified_amount, aq.summa, 0) <> 0
      join public.t2_akt a on a.id = aq.akt_id and a.tur = 'f2' and a.holat = 'tasdiqlangan' where public._t2_f2_himoyada_v1(a.id) limit 1);
end $f$;
revoke all on function public._t2_f2_himoya_tosiq_v1(bigint, boolean) from public, anon, authenticated;
comment on function public._t2_f2_himoya_tosiq_v1(bigint, boolean) is 'versiya: tarix (F-2 dagi qator qaysi versiyada bo''lsa ham himoyalanadi).';

drop function if exists public._t2_f2_imzo_tikla_v1(bigint[],boolean,jsonb);
drop function if exists public._t2_f2_storno_muhr_v1(bigint,bigint,text);
drop function if exists public._t2_f2_muhr_yoz_v1(bigint,text,numeric,numeric,numeric,text);
drop function if exists public._t2_f2_qaytim_toliq_v1(bigint,bigint,text);
drop function if exists public._t2_f2_blok_paket_v1(bigint,text);
drop function if exists public._t2_f2_imzo_farq_v1(bigint,jsonb,date,date,text,boolean);
drop function if exists public._t2_f2_imzo_v1(jsonb,jsonb,smallint,numeric,numeric,numeric);

notify pgrst, 'reload schema';
commit;
