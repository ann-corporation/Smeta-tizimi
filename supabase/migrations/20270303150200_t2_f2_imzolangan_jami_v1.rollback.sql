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

-- Storno: manba aktda imzolangan jami bo'lsa stornoga uning teskarisi ham ko'chadi (faqat to'liq stornoda ishlaydi, `_t2_f2_imzo_v1` ga qarang).
select pg_temp.imzo_yama('public._t2_akt_podval_muzlat_v1(bigint,boolean)', array[
  array[$eski$    on conflict (akt_id, blok) do nothing;
    if v_src is not null and not p_toldirish then
      update public.t2_akt_podval t set hujjat_pryamye = -s.hujjat_pryamye, hujjat_itogo4 = -s.hujjat_itogo4, hujjat_nds = -s.hujjat_nds, hujjat_vsego = -s.hujjat_vsego,
             tekshiruv = t.tekshiruv || jsonb_build_object('imzo', s.tekshiruv->'imzo')
        from public.t2_akt_podval s where s.akt_id = v_src and s.blok = '' and s.tekshiruv ? 'imzo' and t.akt_id = p_akt_id and t.blok = r.blok;
    end if;
    v_n := v_n + 1;$eski$, $yangi$    on conflict (akt_id, blok) do nothing;
    v_n := v_n + 1;$yangi$]]);

-- Xizmat belgilari (imzo, toldirildi, svod_qoida, avto, muzlatildi) faqat server ichida qo'yiladi: ekrandan yoki API dan kelgan podval bilan F-2 jamisini «imzolangan» qilib bo'lmaydi.
select pg_temp.imzo_yama('public.t2_akt_podval_yoz_v1(bigint,bigint,bigint,text,text,jsonb,bigint)', array[
  array[$eski$v_tek := (v_tek - array['imzo', 'toldirildi', 'svod_qoida', 'avto', 'muzlatildi']) || jsonb_build_object('yoq_kodlar', to_jsonb(v_yoq));$eski$, $yangi$v_tek := v_tek || jsonb_build_object('yoq_kodlar', to_jsonb(v_yoq));$yangi$]]);

-- «Raqam qayerdan» izohi: imzolangan jami ishlatilganini aytadi.
select pg_temp.imzo_yama('public.t2_raqam_hisob_izoh_v1', array[
  array[$eski$      'izoh', case when v_pv.tekshiruv ? 'imzo' then 'Jami imzolangan hujjatdan olingan: qatorlardan qo''lda yig''indi undan farq qilishi mumkin.'
                   when (v_pk->>'ustamali') is not null and abs(v_kutilgan - (v_pk->>'ustamali')::numeric) > 0.05
$eski$, $yangi$      'izoh', case when (v_pk->>'ustamali') is not null and abs(v_kutilgan - (v_pk->>'ustamali')::numeric) > 0.05
$yangi$]]);

drop function if exists public._t2_f2_imzo_tikla_v1(bigint[],boolean);
drop function if exists public._t2_f2_imzo_farq_v1(bigint,jsonb,date,date,text,boolean);
drop function if exists public._t2_f2_imzo_v1(jsonb,jsonb,smallint,numeric,numeric,numeric);

notify pgrst, 'reload schema';
commit;
