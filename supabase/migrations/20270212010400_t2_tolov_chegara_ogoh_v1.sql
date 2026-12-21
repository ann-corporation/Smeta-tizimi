-- 20270212010400_t2_tolov_chegara_ogoh_v1
--
-- MUAMMO (aniqlik, buzish hisoboti): buyurtmachi/subpudratchi to'lovi F-3 / akt / shartnoma qoldig'idan KATTA bo'lsa ham server jim qabul qiladi:
-- yozuvdagi ortiqcha nol (125 mln o'rniga 12,5 mln) qoldiqni jimgina buzadi.
--
-- QAROR: RAD ETILMAYDI (qurilishda avans va ortiqcha to'lov qonuniy). To'lov AYNAN avvalgidek saqlanadi; javobga ixtiyoriy
-- 'ogohlantirish' obyekti qo'shiladi. Mavjud javob kalitlari o'zgarmaydi. Ogohlantirish yo'q bo'lsa kalit umuman yo'q.
--
-- OGOHLANTIRISH OBYEKTI (kalitlar faqat kerak bo'lganda):
--   oshiq   : {asos, jami_qqs_bilan, oldingi_tolangan, yangi, qoldiq_oldin, ortiqcha, xabar}   - oldingi + yangi > jami
--   dublikat: {id, xabar}                                                                      - boshqa operation_id, bir xil tomon/summa/sana
--   solishtirib_bolmadi: true + sabab                                                          - jami NOMALUM (NULL): taqqoslanmaydi, 0 deb olinmaydi
--
-- NIMA NIMA BILAN SOLISHTIRILADI (hammasi QQS BILAN - QQS siz summa QQS bilan to'lovga hech qachon solishtirilmaydi):
--   * to'lov t2_tolov.akt_id bilan F-2 aktga bog'langan:  jami = aktning yagona F-3 si summasi (t2_forma3.sotuv_summa, QQS bilan) -
--     MAVJUD _t2_tolov_zanjir_aktlar_v1 dan ('f3_qqs'; F-3 yo'q / bir nechta bo'lsa NULL + sabab). oldingi = shu aktga bog'langan boshqa to'lovlar.
--   * to'lov t2_tolov.sub_akt_id bilan sub aktga bog'langan: sub akt jami QQS SIZ (jami_qqs_siz) - to'lov QQS bilan, SOLISHTIRIB BO'LMAYDI (NULL).
--   * hujjatga bog'lanmagan to'lov: jami = shartnoma summasi QQS bilan (t2_shartnoma_ds faol DS jami_nds_bilan, yo'q bo'lsa t2_shartnoma.jami_nds_bilan -
--     t2_qarz_svod_v1 'shartnoma_summa' dagi aynan shu qoida); oldingi = shartnomadagi barcha bekor qilinmagan to'lovlar (qaytarim minus).
--   * buyurtmachi to'lov xabari (t2_tomon_tolov) F-3 ga bog'langan: jami = t2_forma3.sotuv_summa; oldingi = shu F-3 ga bekor/rad qilinmagan boshqa xabarlar.
--     F-3 siz xabar: jami = shartnoma summasi; oldingi = shartnomadagi t2_tolov + hali tasdiqlanmagan xabarlar (tasdiqlangani t2_tolov da bor - ikki marta sanalmaydi).
--   Bekor qilingan to'lov ('bekor') hech qayerda sanalmaydi. Yangi pul formulasi YO'Q: yig'indi va ayirma faqat mavjud t2_tolov/F-3/shartnoma maydonlari.
--
-- QAYSI YO'LLAR QOPLANADI:
--   1) t2_zakazchik_tolov_yoz_v1 (buyurtmachi to'lov xabari) - shu migratsiyada almashtiriladi (javobga 'ogohlantirish').
--   2) t2_tolov_yoz (qo'lda to'lov: buyurtmachi to'lovi VA subpudratchiga to'lov) - prod tanasi (md5 yuqorida) shu migratsiyada almashtiriladi:
--      javobga ixtiyoriy 'ogohlantirish' (takror operation_id da qaytmaydi). Shlyuzda alohida chaqiruv YO'Q.
--   QOPLANMAGAN: t2_tomon_tolov_qaror_v1 (tasdiq), t2_sverka_import_v1 (to'plam), t2_bux_bank_qabul_v1, t2_sotuv_tolov_yoz_v1 (uy sotish bitimi).
--   Token/obuna to'lovlari (t2_token_*, t2_tolov_sorov) umuman tegilmaydi.
-- Qo'llashdan oldin t2_zakazchik_tolov_yoz_v1 tanasi (md5) tekshiriladi; mos kelmasa to'xtaydi. BEGIN/COMMIT: faylning o'zida.
-- Hajm: jadval/indeks/ustun yo'q. t2_qator o'quvchisi YO'Q (versiya: tarix/texnik). Faqat service_role.

begin;

do $pre$
declare v_h text;
begin
  select md5(regexp_replace(substring(pg_get_functiondef(p.oid) from '\$[a-z_]*\$(.*)\$[a-z_]*\$'), '\s+', '', 'g')) into v_h
    from pg_proc p where p.oid = to_regprocedure('public.t2_zakazchik_tolov_yoz_v1(bigint,bigint,bigint,bigint,numeric,date,text,text,uuid)');
  -- Egasi: prod md5 ni shu yerga yozing. Hozir: repodagi eng oxirgi ta'rif (20270212001100) md5 si.
  if v_h is distinct from '9b9ac82fa02a58ae8f6bb1cb25b9eb9e' then
    raise exception 'TOLOV_CHEGARA: t2_zakazchik_tolov_yoz_v1 kutilgan ta''rifda emas (%) - rollback ni yangilamasdan qo''llanmaydi', v_h;
  end if;
  select md5(regexp_replace(substring(pg_get_functiondef(p.oid) from '\$[a-z_]*\$(.*)\$[a-z_]*\$'), '\s+', '', 'g')) into v_h
    from pg_proc p where p.oid = to_regprocedure('public.t2_tolov_yoz(bigint,numeric,text,date,bigint,text,uuid,bigint,text,text)');
  if v_h is distinct from '2f11be9e7e7b8b5f839fd025970290d5' then
    raise exception 'TOLOV_CHEGARA: t2_tolov_yoz kutilgan ta''rifda emas (%) - rollback ni yangilamasdan qo''llanmaydi', v_h;
  end if;
end $pre$;

-- 0. Xabar matni uchun son formati: bo'shliq bilan guruhlangan, kasr faqat bo'lsa (2 raqam). Faqat zaxira xabar (MCP) uchun - klient matnni raqamli maydonlardan o'zi yig'adi.
create or replace function public._t2_pul_matn_v1(a numeric) returns text language sql immutable set search_path = public, pg_temp as $$
  select case when a is null then null else
    case when a < 0 and round(a, 2) <> 0 then '-' else '' end
    || regexp_replace(trunc(abs(round(a, 2)))::text, '(\d)(?=(\d{3})+$)', '\1 ', 'g')
    || case when abs(round(a, 2)) <> trunc(abs(round(a, 2))) then ',' || lpad(((abs(round(a, 2)) - trunc(abs(round(a, 2)))) * 100)::integer::text, 2, '0') else '' end end
$$;
-- 1. Umumiy quruvchi: ogohlantirish obyekti (NULL = jim). Pul arifmetikasi faqat qo'shish/ayirish/solishtirish.
create or replace function public._t2_tolov_ogoh_qur_v1(p_asos text, p_jami numeric, p_oldingi numeric, p_yangi numeric, p_dublikat_id bigint, p_sabab text)
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare v_o jsonb := '{}'::jsonb; v_ort numeric; v_qoldiq numeric;
begin
  if p_yangi is null or p_yangi <= 0 then return null; end if;
  if p_jami is null then
    v_o := jsonb_build_object('solishtirib_bolmadi', true, 'sabab', coalesce(p_sabab, 'JAMI_NOMALUM'), 'asos', p_asos,
                              'xabar', 'Solishtirib bo''lmadi: qarz/jami summa noma''lum.');
  else
    v_qoldiq := p_jami - coalesce(p_oldingi, 0);
    v_ort := coalesce(p_oldingi, 0) + p_yangi - p_jami;
    if v_ort > 0 then
      v_o := jsonb_build_object('oshiq', jsonb_build_object('asos', p_asos, 'jami_qqs_bilan', p_jami, 'oldingi_tolangan', coalesce(p_oldingi, 0),
               'yangi', p_yangi, 'qoldiq_oldin', v_qoldiq, 'ortiqcha', v_ort,
               'xabar', format('Qoldiq %s, siz %s kiritdingiz (%s ortiqcha)', public._t2_pul_matn_v1(v_qoldiq), public._t2_pul_matn_v1(p_yangi), public._t2_pul_matn_v1(v_ort))));
    end if;
  end if;
  if p_dublikat_id is not null then
    v_o := v_o || jsonb_build_object('dublikat', jsonb_build_object('id', p_dublikat_id,
             'xabar', 'Xuddi shunday to''lov (bir xil tomon, summa va sana) allaqachon yozilgan.'));
  end if;
  if v_o = '{}'::jsonb then return null; end if;
  return v_o;
end $$;

-- 2. Shartnoma summasi QQS bilan (t2_qarz_svod_v1 'shartnoma_summa' bilan bir xil qoida; NULL = noma'lum).
create or replace function public._t2_shartnoma_jami_qqs_v1(p_shartnoma_id bigint) returns numeric
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select d.jami_nds_bilan from public.t2_shartnoma_ds d where d.shartnoma_id = s.id and d.holat = 'faol'
                    order by d.sana desc, d.id desc limit 1), s.jami_nds_bilan)
    from public.t2_shartnoma s where s.id = p_shartnoma_id
$$;

-- 3. t2_tolov qatori uchun ogohlantirish (saqlangandan KEYIN; qatorning o'zi oldingidan chiqariladi).
create or replace function public._t2_tolov_ogoh_v1(p_tolov_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r public.t2_tolov%rowtype; v_jami numeric; v_old numeric; v_sabab text; v_asos text; v_dub bigint; v_a jsonb;
begin
  select * into r from public.t2_tolov where id = p_tolov_id;
  if not found or r.holat = 'bekor' or r.tur = 'qaytarim' or r.summa is null or r.summa <= 0 then return null; end if;
  select x.id into v_dub from public.t2_tolov x
   where x.kompaniya_id = r.kompaniya_id and x.shartnoma_id = r.shartnoma_id and x.id <> r.id and x.holat <> 'bekor'
     and x.tur = r.tur and x.summa = r.summa and x.sana = r.sana and x.operation_id is distinct from r.operation_id
   order by x.id limit 1;
  if r.akt_id is not null then
    v_asos := 'akt';
    select a into v_a
      from jsonb_array_elements(public._t2_tolov_zanjir_aktlar_v1(r.kompaniya_id,
             jsonb_build_array(jsonb_build_object('shartnoma_id', r.shartnoma_id, 'yonalish', 'debitor')), null)) q
      cross join lateral jsonb_array_elements(coalesce(q->'aktlar', '[]'::jsonb)) a
     where (a->>'akt_id')::bigint = r.akt_id limit 1;
    v_jami := nullif(v_a->>'f3_qqs', '')::numeric;
    v_sabab := coalesce(nullif(v_a->>'f3_sabab', ''), case when v_a is null then 'AKT_F3_YOQ' end);
    select coalesce(sum(case when x.tur = 'qaytarim' then -x.summa else x.summa end), 0) into v_old
      from public.t2_tolov x where x.akt_id = r.akt_id and x.kompaniya_id = r.kompaniya_id and x.id <> r.id and x.holat <> 'bekor';
  elsif r.sub_akt_id is not null then
    v_asos := 'sub_akt'; v_jami := null; v_sabab := 'SUB_AKT_QQS_SIZ'; v_old := 0;
  else
    v_asos := 'shartnoma';
    v_jami := public._t2_shartnoma_jami_qqs_v1(r.shartnoma_id);
    v_sabab := case when v_jami is null then 'SHARTNOMA_SUMMA_YOQ' end;
    select coalesce(sum(case when x.tur = 'qaytarim' then -x.summa else x.summa end), 0) into v_old
      from public.t2_tolov x where x.shartnoma_id = r.shartnoma_id and x.kompaniya_id = r.kompaniya_id and x.id <> r.id and x.holat <> 'bekor';
  end if;
  return public._t2_tolov_ogoh_qur_v1(v_asos, v_jami, v_old, r.summa, v_dub, v_sabab);
end $$;

-- 4. Shlyuz uchun: saqlangan to'lov bo'yicha ogohlantirish (faqat o'qish).
create or replace function public.t2_tolov_ogoh_v1(p_actor_id bigint, p_kompaniya_id bigint, p_tolov_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_o jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  if not exists (select 1 from public.t2_tolov where id = p_tolov_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOLOV_SCOPE_MISMATCH');
  end if;
  v_o := public._t2_tolov_ogoh_v1(p_tolov_id);
  return jsonb_build_object('ok', true) || case when v_o is null then '{}'::jsonb else jsonb_build_object('ogohlantirish', v_o) end;
end $$;

-- 5. Buyurtmachi to'lov xabari (t2_tomon_tolov) uchun ogohlantirish.
create or replace function public._t2_tomon_tolov_ogoh_v1(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r public.t2_tomon_tolov%rowtype; v_jami numeric; v_old numeric; v_sabab text; v_asos text; v_dub bigint;
begin
  select * into r from public.t2_tomon_tolov where id = p_id;
  if not found or r.summa is null or r.summa <= 0 then return null; end if;
  select x.id into v_dub from public.t2_tomon_tolov x
   where x.tolovchi_kompaniya_id = r.tolovchi_kompaniya_id and x.oluvchi_kompaniya_id = r.oluvchi_kompaniya_id and x.id <> r.id
     and x.holat in ('xabar', 'tasdiqlangan') and x.summa = r.summa and x.sana = r.sana and x.operation_id is distinct from r.operation_id
   order by x.id limit 1;
  if r.forma3_id is not null then
    v_asos := 'forma3';
    select f.sotuv_summa into v_jami from public.t2_forma3 f where f.id = r.forma3_id;
    v_sabab := case when v_jami is null then 'F3_SUMMA_YOQ' end;
    select coalesce(sum(x.summa), 0) into v_old from public.t2_tomon_tolov x
     where x.forma3_id = r.forma3_id and x.id <> r.id and x.holat in ('xabar', 'tasdiqlangan');
  else
    v_asos := 'shartnoma';
    v_jami := case when r.shartnoma_id is null then null else public._t2_shartnoma_jami_qqs_v1(r.shartnoma_id) end;
    v_sabab := case when v_jami is null then 'SHARTNOMA_SUMMA_YOQ' end;
    select coalesce((select sum(case when t.tur = 'qaytarim' then -t.summa else t.summa end) from public.t2_tolov t
                      where t.shartnoma_id = r.shartnoma_id and t.kompaniya_id = r.oluvchi_kompaniya_id and t.holat <> 'bekor'), 0)
         + coalesce((select sum(x.summa) from public.t2_tomon_tolov x
                      where x.shartnoma_id = r.shartnoma_id and x.id <> r.id and x.holat = 'xabar'), 0) into v_old;
  end if;
  return public._t2_tolov_ogoh_qur_v1(v_asos, v_jami, v_old, r.summa, v_dub, v_sabab);
end $$;

-- 6. t2_zakazchik_tolov_yoz_v1: tana 20270212001100 dagidek; faqat javobga 'ogohlantirish' (saqlash o'zgarmadi).
create or replace function public.t2_zakazchik_tolov_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_forma3_id bigint, p_summa numeric, p_sana date,
  p_hujjat_raqam text, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.t2_obyekt; v_a public.t2_tomon_aloqa; v_old public.t2_tomon_tolov; v_sh bigint; v_f3sh bigint; f public.t2_forma3; v_id bigint; v_g jsonb; v_o jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'qaror');
  if p_operation_id is not null then
    select * into v_old from public.t2_tomon_tolov where tolovchi_kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'id', v_old.id, 'holat', v_old.holat, 'qayta', true); end if;
  end if;
  if p_summa is null or p_summa <= 0 then return jsonb_build_object('ok', false, 'code', 'SUMMA', 'error', 'Summa noldan katta bo‘lishi kerak'); end if;
  v_g := public._t2_stir_tekshir_v1(p_kompaniya_id, 'katta_tolov', p_summa);
  if v_g is not null then return v_g; end if;
  if p_sana is null or p_sana > current_date + 1 then return jsonb_build_object('ok', false, 'code', 'SANA', 'error', 'To‘lov sanasi noto‘g‘ri'); end if;
  select * into o from public.t2_obyekt where id = p_obyekt_id and holat = 'faol';
  if not found or o.kompaniya_id = p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi'); end if;
  select * into v_a from public.t2_tomon_aloqa a
   where a.holat = 'faol' and ((a.taklif_kompaniya_id = p_kompaniya_id and a.qabul_kompaniya_id = o.kompaniya_id) or (a.qabul_kompaniya_id = p_kompaniya_id and a.taklif_kompaniya_id = o.kompaniya_id))
   order by a.id limit 1;
  if not found then return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Pudratchi bilan faol aloqa yo‘q'); end if;
  if not public.t2_tomon_ruxsat_bor(p_kompaniya_id, o.kompaniya_id, 'tolov_holati', 'korish', o.id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOPIQ', 'error', 'Pudratchi bu obyekt uchun to‘lov holatini sizga ochmagan');
  end if;
  if p_forma3_id is not null then
    select * into f from public.t2_forma3 where id = p_forma3_id and kompaniya_id = o.kompaniya_id and holat <> 'bekor' and (obyekt_id = o.id or obyekt_id is null);
    if not found then return jsonb_build_object('ok', false, 'code', 'F3_YOQ', 'error', 'Forma-3 topilmadi'); end if;
    v_f3sh := f.shartnoma_id;
  end if;
  select b.shartnoma_id into v_sh from public.t2_shartnoma_bog b join public.t2_shartnoma s on s.id = b.shartnoma_id and s.holat = 'faol'
   where b.obyekt_id = o.id and b.holat = 'faol' order by s.asosiy desc nulls last, s.id limit 1;
  insert into public.t2_tomon_tolov (aloqa_id, tolovchi_kompaniya_id, oluvchi_kompaniya_id, obyekt_id, shartnoma_id, forma3_id, summa, sana, hujjat_raqam, izoh, actor_id, operation_id)
  values (v_a.id, p_kompaniya_id, o.kompaniya_id, o.id, coalesce(v_sh, v_f3sh), p_forma3_id, round(p_summa, 2), p_sana,
          nullif(btrim(coalesce(p_hujjat_raqam, '')), ''), nullif(btrim(coalesce(p_izoh, '')), ''), p_actor_id, p_operation_id)
  returning id into v_id;
  v_o := public._t2_tomon_tolov_ogoh_v1(v_id);
  return jsonb_build_object('ok', true, 'id', v_id, 'holat', 'xabar') || case when v_o is null then '{}'::jsonb else jsonb_build_object('ogohlantirish', v_o) end;
end $$;

-- 6b. t2_tolov_yoz (prod ta'rifi, md5 yuqorida): tana, imzo, search_path (SECURITY INVOKER), grantlar o'zgarmaydi; faqat javobga 'ogohlantirish'.
CREATE OR REPLACE FUNCTION public.t2_tolov_yoz(p_shartnoma_id bigint, p_summa numeric, p_tur text DEFAULT 'tolov'::text, p_sana date DEFAULT NULL::date, p_obyekt_id bigint DEFAULT NULL::bigint, p_izoh text DEFAULT NULL::text, p_operation_id uuid DEFAULT NULL::uuid, p_kompaniya_id bigint DEFAULT NULL::bigint, p_manba text DEFAULT 'frontend'::text, p_kim text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_komp bigint; v_id bigint; v_bor bigint; v_o jsonb;
begin
  if p_operation_id is not null then
    select id into v_bor from t2_tolov where operation_id = p_operation_id;
    if found then
      return jsonb_build_object('ok', true, 'takror', true, 'tolov_id', v_bor);
    end if;
  end if;

  if p_summa is null or p_summa = 0 then
    return jsonb_build_object('ok', false, 'sabab', 'summa', 'xabar', 'Summa 0 yoki bo''sh bo''lishi mumkin emas');
  end if;
  if p_tur not in ('avans','tolov','qaytarim') then
    return jsonb_build_object('ok', false, 'sabab', 'tur', 'xabar', 'tur: avans|tolov|qaytarim');
  end if;
  if not exists (select 1 from t2_shartnoma where id = p_shartnoma_id) then
    return jsonb_build_object('ok', false, 'sabab', 'shartnoma', 'xabar', 'Shartnoma topilmadi');
  end if;

  v_komp := p_kompaniya_id;
  if v_komp is null then select id into v_komp from t2_kompaniya order by id limit 1; end if;

  perform t2_manba_belgila(case when p_manba in
    ('frontend','sheets','baza','import','markirovka','narxlash','rollup','ai','kopruk')
    then p_manba else 'frontend' end);

  insert into t2_tolov (kompaniya_id, shartnoma_id, obyekt_id, sana, summa, tur, izoh,
                        operation_id, kim)
  values (v_komp, p_shartnoma_id, p_obyekt_id, coalesce(p_sana, current_date),
          p_summa, p_tur, p_izoh, p_operation_id, p_kim)
  returning id into v_id;

  -- 20270212010400: saqlash yuqorida o'zgarishsiz; faqat YANGI saqlangan to'lov uchun ixtiyoriy ogohlantirish (takror operation_id yuqorida qaytadi - ogohlantirishsiz).
  v_o := public._t2_tolov_ogoh_v1(v_id);
  return jsonb_build_object('ok', true, 'takror', false, 'tolov_id', v_id)
         || case when v_o is null then '{}'::jsonb else jsonb_build_object('ogohlantirish', v_o) end;
end $function$;;

-- 7. Ruxsatlar: faqat service_role.
revoke all on function public._t2_tolov_ogoh_qur_v1(text, numeric, numeric, numeric, bigint, text) from public, anon, authenticated;
revoke all on function public._t2_pul_matn_v1(numeric) from public, anon, authenticated;
grant execute on function public._t2_pul_matn_v1(numeric) to service_role;
revoke all on function public._t2_shartnoma_jami_qqs_v1(bigint) from public, anon, authenticated;
revoke all on function public._t2_tolov_ogoh_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_tolov_ogoh_v1(bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public._t2_tomon_tolov_ogoh_v1(bigint) from public, anon, authenticated;
grant execute on function public._t2_tolov_ogoh_qur_v1(text, numeric, numeric, numeric, bigint, text) to service_role;
grant execute on function public._t2_shartnoma_jami_qqs_v1(bigint) to service_role;
grant execute on function public._t2_tolov_ogoh_v1(bigint) to service_role;
grant execute on function public.t2_tolov_ogoh_v1(bigint, bigint, bigint) to service_role;
grant execute on function public._t2_tomon_tolov_ogoh_v1(bigint) to service_role;
comment on function public.t2_tolov_ogoh_v1(bigint, bigint, bigint) is 'versiya: tarix - smeta qatorlari o''qilmaydi. To''lov chegarasi ogohlantirishi (rad etmaydi), faqat o''qish.';
comment on function public._t2_tolov_ogoh_v1(bigint) is 'versiya: tarix - smeta qatorlari o''qilmaydi.';
comment on function public._t2_tomon_tolov_ogoh_v1(bigint) is 'versiya: tarix - smeta qatorlari o''qilmaydi.';
comment on function public._t2_shartnoma_jami_qqs_v1(bigint) is 'versiya: tarix - smeta qatorlari o''qilmaydi.';

commit;
