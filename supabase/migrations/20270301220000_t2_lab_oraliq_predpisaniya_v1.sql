-- 20270301220000 - LABORATORIYA (jonli sinov r4): yosh bo'yicha talab (B25@7), oraliq natija, yuborilgan protokolda namuna, predpisaniya matni va
-- protokol qaytarilganda predpisaniyani yopish. Hech qanday normativ son yozilmaydi. 20270301100000 dan keyin qo'llanadi.
begin;

alter table public.t2_lab_namuna add column if not exists oraliq jsonb not null default '{}'::jsonb;

-- 1. Talab jadvali kaliti: «B25» (28 kunlik, loyiha) yoki «B25@7» (7 kunlik oraliq talab, ixtiyoriy).
create or replace function public.t2_lab_sozlama_saqla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_klass_talab jsonb, p_standart text, p_kutilgan_versiya integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_k text; v_v text; v_ver integer;
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'natija');
  if p_klass_talab is null or jsonb_typeof(p_klass_talab) <> 'object' then return jsonb_build_object('ok', false, 'code', 'FORMAT', 'error', 'Talab jadvali noto‘g‘ri'); end if;
  for v_k, v_v in select key, value from jsonb_each_text(p_klass_talab) loop
    if v_k !~ '^B[0-9]{1,2}(,5)?(@([1-9]|1[0-9]|2[0-7]))?$' then return jsonb_build_object('ok', false, 'code', 'FORMAT', 'error', 'Klass noto‘g‘ri: ' || left(v_k, 20)); end if;
    if v_v is null or v_v !~ '^[0-9]{1,3}(\.[0-9]+)?$' or v_v::numeric <= 0 or v_v::numeric >= 200 then
      return jsonb_build_object('ok', false, 'code', 'QIYMAT', 'error', 'Talab 0 dan katta va 200 MPa dan kichik bo‘lsin: ' || v_k);
    end if;
  end loop;
  select versiya into v_ver from public.t2_lab_sozlama where kompaniya_id = p_kompaniya_id for update;
  if coalesce(v_ver, 0) <> coalesce(p_kutilgan_versiya, 0) then
    return jsonb_build_object('ok', false, 'code', 'VERSIYA', 'error', 'Sozlama boshqa joyda o‘zgargan - qayta yuklang');
  end if;
  insert into public.t2_lab_sozlama (kompaniya_id, klass_talab, standart, yangilagan_actor_id)
  values (p_kompaniya_id, p_klass_talab, nullif(btrim(left(coalesce(p_standart, ''), 200)), ''), p_actor_id)
  on conflict (kompaniya_id) do update set klass_talab = excluded.klass_talab, standart = excluded.standart, versiya = public.t2_lab_sozlama.versiya + 1,
    yangilagan_actor_id = excluded.yangilagan_actor_id, yangilandi = now()
  returning versiya into v_ver;
  return jsonb_build_object('ok', true, 'versiya', v_ver);
end $$;

-- 2. Namunalar jurnali: oraliq natija ham qaytadi.
create or replace function public.t2_lab_ish_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'korish');
  return jsonb_build_object('ok', true,
    'sozlama', coalesce((select jsonb_build_object('klass_talab', s.klass_talab, 'standart', s.standart, 'versiya', s.versiya)
                           from public.t2_lab_sozlama s where s.kompaniya_id = p_kompaniya_id),
                        jsonb_build_object('klass_talab', '{}'::jsonb, 'standart', null, 'versiya', 0)),
    'namunalar', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'aloqa_id', n.aloqa_id, 'obyekt_id', n.obyekt_id, 'obyekt_nom', n.obyekt_nom,
                              'konstruksiya', n.konstruksiya, 'klass', n.klass, 'quyish_sana', n.quyish_sana, 'kub_soni', n.kub_soni, 'izoh', n.izoh, 'oraliq', n.oraliq,
                              'sinov7_id', n.sinov7_id, 'sinov7_natija', a.natija, 'sinov28_id', n.sinov28_id, 'sinov28_natija', b.natija) order by n.quyish_sana desc, n.id desc)
                             from (select * from public.t2_lab_namuna x where x.kompaniya_id = p_kompaniya_id and x.holat = 'faol' order by x.quyish_sana desc, x.id desc limit 300) n
                             left join public.t2_lab_sinov_sorov a on a.murojaat_id = n.sinov7_id and a.lab_kompaniya_id = p_kompaniya_id
                             left join public.t2_lab_sinov_sorov b on b.murojaat_id = n.sinov28_id and b.lab_kompaniya_id = p_kompaniya_id), '[]'::jsonb));
end $$;

-- 3. Oraliq natijani namunaga yozish (protokol, xulosa va predpisaniya YO'Q).
create or replace function public.t2_lab_namuna_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_malumot jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare mm jsonb := coalesce(p_malumot, '{}'::jsonb); v_id bigint; v_sana date; v_son integer; v_kons text := nullif(btrim(coalesce(mm->>'konstruksiya', '')), '');
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'natija');
  if p_operation_id is not null then
    select id into v_id from public.t2_lab_namuna where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'id', v_id, 'qayta', true); end if;
  end if;
  if mm ? 'oraliq_namuna_id' then
    if jsonb_typeof(mm->'oraliq') is distinct from 'object' or coalesce(mm->>'oraliq_kun', '') !~ '^([1-9]|1[0-9]|2[0-7])$' or length((mm->'oraliq')::text) > 1024 then
      return jsonb_build_object('ok', false, 'code', 'FORMAT', 'error', 'Oraliq natija noto‘g‘ri');
    end if;
    update public.t2_lab_namuna set oraliq = oraliq || jsonb_build_object(mm->>'oraliq_kun', mm->'oraliq'), yangilandi = now()
     where id = (mm->>'oraliq_namuna_id')::bigint and kompaniya_id = p_kompaniya_id and holat = 'faol' returning id into v_id;
    if v_id is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Namuna topilmadi'); end if;
    return jsonb_build_object('ok', true, 'id', v_id);
  end if;
  if v_kons is null then return jsonb_build_object('ok', false, 'code', 'KONSTRUKSIYA', 'error', 'Konstruksiya nomini yozing'); end if;
  begin
    v_sana := (mm->>'quyish_sana')::date; v_son := coalesce(nullif(mm->>'kub_soni', '')::integer, 3);
  exception when others then return jsonb_build_object('ok', false, 'code', 'FORMAT', 'error', 'Sana yoki kub soni noto‘g‘ri'); end;
  if v_sana is null or v_sana > current_date + 1 then return jsonb_build_object('ok', false, 'code', 'SANA', 'error', 'Quyish sanasi bo‘sh yoki kelajakda'); end if;
  if v_son not between 1 and 100 then return jsonb_build_object('ok', false, 'code', 'KUB_SONI', 'error', 'Kub soni 1–100'); end if;
  insert into public.t2_lab_namuna (kompaniya_id, aloqa_id, obyekt_id, obyekt_nom, konstruksiya, klass, quyish_sana, kub_soni, izoh, operation_id, yaratdi_actor_id)
  values (p_kompaniya_id, nullif(mm->>'aloqa_id', '')::bigint, nullif(mm->>'obyekt_id', '')::bigint, left(nullif(btrim(coalesce(mm->>'obyekt_nom', '')), ''), 300),
          left(v_kons, 300), left(nullif(btrim(coalesce(mm->>'klass', '')), ''), 20), v_sana, v_son, left(nullif(btrim(coalesce(mm->>'izoh', '')), ''), 500), p_operation_id, p_actor_id)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- 4. Yuborilgan protokol oldindan ko'rilgani bilan bir xil bo'lishi uchun namuna belgisi qaytadi.
create or replace function public.t2_lab_sorov_tafsilot_v1(p_actor_id bigint, p_kompaniya_id bigint, p_murojaat_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s public.t2_lab_sinov_sorov; m public.t2_tomon_murojaat; t public.t2_lab_sinov_turi;
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into s from public.t2_lab_sinov_sorov where murojaat_id = p_murojaat_id and (kompaniya_id = p_kompaniya_id or lab_kompaniya_id = p_kompaniya_id);
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'So‘rov topilmadi'); end if;
  select * into m from public.t2_tomon_murojaat where id = s.murojaat_id;
  select * into t from public.t2_lab_sinov_turi where kalit = s.sinov_turi;
  return jsonb_build_object('ok', true,
    'sorov', jsonb_build_object('id', m.id, 'sinov_turi', s.sinov_turi, 'sinov_nom', t.nom, 'standart', t.standart, 'maydonlar', t.maydonlar, 'holat', m.holat,
      'natija', s.natija, 'matn', m.matn, 'joy', m.joy, 'muddat', m.muddat, 'konstruksiya', s.konstruksiya, 'namuna', s.namuna, 'namuna_soni', s.namuna_soni, 'majburiy', s.majburiy,
      'asl_sorov_id', s.asl_sorov_id, 'obyekt_nom', (select o.nom from public.t2_obyekt o where o.id = s.obyekt_id),
      'aosr_id', s.aosr_id, 'aosr_raqam', (select a.raqam from public.t2_aosr a where a.id = s.aosr_id), 'qator_id', s.qator_id,
      'protokol_raqam', s.protokol_raqam, 'protokol_sana', s.protokol_sana, 'natija_maydon', s.maydon,
      'yosh_kun_hisob', s.protokol_sana - public._t2_lab_sana(s.maydon->>'quyma_sana'), 'xulosa', s.xulosa,
      'summa', s.summa, 'invoys_raqam', s.invoys_raqam, 'invoys_sana', s.invoys_sana, 'fayl_document_id', s.fayl_document_id,
      'predpisaniya_id', s.predpisaniya_id, 'qarz_yozildi', s.qarz_asos_id is not null, 'versiya', s.versiya,
      'men_laboratoriyaman', s.lab_kompaniya_id = p_kompaniya_id,
      'beruvchi_nom', (select nom from public.t2_kompaniya where id = s.kompaniya_id), 'lab_nom', (select nom from public.t2_kompaniya where id = s.lab_kompaniya_id)),
    'hujjatlar', coalesce((select jsonb_agg(jsonb_build_object('document_id', h.document_id, 'fayl', d.original_filename, 'mime', d.mime_type, 'olcham', d.size_bytes) order by h.id)
        from public.t2_tomon_murojaat_hujjat h join public.t2_document_registry d on d.id = h.document_id where h.murojaat_id = m.id), '[]'::jsonb));
end $$;

-- 5. Predpisaniya matni konstruksiya va sonlar bilan (20270226100000 funksiyasi; faqat matn ifodasi o'zgargan).
create or replace function public.t2_lab_sorov_natija_v1(p_actor_id bigint, p_kompaniya_id bigint, p_murojaat_id bigint, p_kutilgan_versiya integer, p_malumot jsonb, p_document_ids bigint[])
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.t2_lab_sinov_sorov; m public.t2_tomon_murojaat; tt public.t2_lab_sinov_turi; mm jsonb := coalesce(p_malumot, '{}'::jsonb);
  v_natija text := mm->>'natija'; v_raqam text := nullif(btrim(coalesce(mm->>'protokol_raqam', '')), ''); v_sana date; v_inv date; v_summa numeric; v_xul text := nullif(btrim(coalesce(mm->>'xulosa', '')), '');
  v_maydon jsonb := coalesce(mm->'maydon', '{}'::jsonb); v_err text; v_muddat date; v_fayl bigint; v_son integer; v_lab public.t2_kompaniya; v_kontr bigint; v_prot bigint; v_pred bigint; v_qarz bigint;
  v_sh bigint; v_sh_son integer; v_qarz_holat text := 'summa_yoq'; v_javob text; v_asl public.t2_lab_sinov_sorov;
  v_tekshiruv jsonb;
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'natija');
  select * into s from public.t2_lab_sinov_sorov where murojaat_id = p_murojaat_id and lab_kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'So‘rov topilmadi'); end if;
  select * into m from public.t2_tomon_murojaat where id = s.murojaat_id for update;
  if not exists (select 1 from public.t2_tomon_aloqa where id = m.aloqa_id and holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'ALOQA_FAOL_EMAS', 'error', 'Aloqa faol emas'); end if;
  if m.holat not in ('ochiq','bajarildi') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'So‘rov yopilgan yoki bekor qilingan'); end if;
  if p_kutilgan_versiya is distinct from s.versiya then return jsonb_build_object('ok', false, 'code', 'VERSIYA', 'sabab', 'versiya', 'bordagi_versiya', s.versiya, 'error', 'So‘rov boshqa joyda o‘zgargan - qayta yuklang'); end if;
  if v_natija not in ('mos','mos_emas','nomalum') then return jsonb_build_object('ok', false, 'code', 'NATIJA', 'error', 'Natija: mos | mos emas | noma‘lum'); end if;
  if v_raqam is null then return jsonb_build_object('ok', false, 'code', 'RAQAM_KERAK', 'error', 'Protokol raqamini kiriting'); end if;
  if v_natija in ('mos_emas','nomalum') and (v_xul is null or length(v_xul) < 3) then return jsonb_build_object('ok', false, 'code', 'XULOSA_KERAK', 'error', '«Mos emas» yoki «noma‘lum» uchun xulosa yozing'); end if;
  begin
    v_sana := nullif(mm->>'protokol_sana', '')::date; v_inv := nullif(mm->>'invoys_sana', '')::date; v_muddat := nullif(mm->>'bartaraf_muddati', '')::date;
    v_summa := nullif(replace(coalesce(mm->>'summa', ''), ',', '.'), '')::numeric;
  exception when others then return jsonb_build_object('ok', false, 'code', 'FORMAT', 'error', 'Sana yoki summa formati noto‘g‘ri'); end;
  if v_natija = 'nomalum' then v_maydon := '{}'::jsonb; v_err := null;   -- noma'lum natijada o'lchov maydonlari saqlanmaydi (hech qachon «mos» hisoblanmaydi)
  else v_err := public._t2_lab_maydon_tekshir(s.sinov_turi, v_maydon); end if;
  if v_err is not null then return jsonb_build_object('ok', false, 'code', 'MAYDON', 'error', v_err); end if;
  if v_summa is not null and v_summa not between 0 and 1000000000000 then
    return jsonb_build_object('ok', false, 'code', 'NARX_NOTOGRI', 'maydon', 'summa', 'error', 'Summa manfiy yoki juda katta bo''lmasligi kerak');
  end if;
  if v_natija <> 'nomalum' then
    v_tekshiruv := public._t2_lab_olchov_tekshir(s.sinov_turi, v_natija, v_maydon, v_sana);
    if v_tekshiruv is not null then return v_tekshiruv; end if;
  end if;
  if length(v_maydon::text) > 8192 then return jsonb_build_object('ok', false, 'code', 'MAYDON', 'error', 'Maydonlar juda katta'); end if;
  v_son := public._t2_tomon_dalil_biriktir(m, p_kompaniya_id, p_actor_id, p_document_ids);
  v_fayl := coalesce(p_document_ids[1], s.fayl_document_id);
  if v_fayl is null then return jsonb_build_object('ok', false, 'code', 'FAYL_KERAK', 'error', 'Protokol faylini (PDF/skan) biriktiring'); end if;
  select * into tt from public.t2_lab_sinov_turi where kalit = s.sinov_turi;
  select * into v_lab from public.t2_kompaniya where id = p_kompaniya_id;

  -- Pudratchi kompaniyasidagi laboratoriya kontragenti (aloqadagi kompaniya bo'yicha; yo'q bo'lsa yaratiladi)
  select id into v_kontr from public.t2_kontragent where kompaniya_id = s.kompaniya_id and mavqe = 'laboratoriya' and holat = 'faol'
     and (tomon_kompaniya_id = p_kompaniya_id or (v_lab.inn is not null and inn = v_lab.inn)) order by (tomon_kompaniya_id = p_kompaniya_id) desc nulls last, id limit 1;
  if v_kontr is null then
    insert into public.t2_kontragent (kompaniya_id, nom, inn, mavqe, tomon_kompaniya_id) values (s.kompaniya_id, v_lab.nom, v_lab.inn, 'laboratoriya', p_kompaniya_id) returning id into v_kontr;
  end if;

  -- Ko'zgu protokol (pudratchi tenanti): АОСР va reestr shundan o'qiydi
  begin
    if s.mirror_protokol_id is null then
      insert into public.t2_lab_protokol (kompaniya_id, obyekt_id, laboratoriya_id, raqam, sana, sinov_turi, konstruksiya, marka, natija, invoys_raqam, invoys_sana, summa, fayl_document_id, izoh, kim)
      values (s.kompaniya_id, s.obyekt_id, v_kontr, v_raqam, v_sana, tt.mirror_turi, s.konstruksiya, left(coalesce(v_maydon->>'marka_sinf', ''), 100), v_natija,
              nullif(mm->>'invoys_raqam', ''), v_inv, v_summa, v_fayl::text, left('Sinov so‘rovi #' || s.murojaat_id || ': ' || tt.nom || coalesce('. ' || v_xul, ''), 1000), 'laboratoriya:' || p_actor_id)
      returning id into v_prot;
    else
      v_prot := s.mirror_protokol_id;
      update public.t2_lab_protokol set laboratoriya_id = v_kontr, raqam = v_raqam, sana = v_sana, natija = v_natija, marka = left(coalesce(v_maydon->>'marka_sinf', ''), 100),
        invoys_raqam = nullif(mm->>'invoys_raqam', ''), invoys_sana = v_inv, summa = v_summa, fayl_document_id = v_fayl::text,
        izoh = left('Sinov so‘rovi #' || s.murojaat_id || ': ' || tt.nom || coalesce('. ' || v_xul, ''), 1000), versiya = versiya + 1, yangilandi = now()
       where id = v_prot;
    end if;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'RAQAM_BAND', 'error', 'Bu raqamli protokol shu obyektda allaqachon bor');
  end;
  delete from public.t2_lab_protokol_bog where protokol_id = v_prot;
  if s.aosr_id is not null then insert into public.t2_lab_protokol_bog (kompaniya_id, protokol_id, aosr_id) values (s.kompaniya_id, v_prot, s.aosr_id); end if;
  if s.qator_id is not null then insert into public.t2_lab_protokol_bog (kompaniya_id, protokol_id, qator_id) values (s.kompaniya_id, v_prot, s.qator_id); end if;

  -- Predpisaniya (mos emas) / avtomat yopish (mos)
  v_pred := s.predpisaniya_id;
  if v_natija in ('mos_emas','nomalum') then
    if v_pred is null then
      insert into public.t2_tomon_murojaat (aloqa_id, turi, beruvchi_kompaniya_id, ijrochi_kompaniya_id, obyekt_id, joy, sarlavha, matn, muhimlik, muddat, beruvchi_actor_id, aosr_id)
      values (m.aloqa_id, 'predpisaniya', p_kompaniya_id, s.kompaniya_id, s.obyekt_id, m.joy, left('Sinov natijasi ' || case when v_natija = 'mos_emas' then 'mos emas' else 'noma‘lum' end || ': ' || tt.nom || ' № ' || v_raqam, 200),
              left(concat_ws(E'\n', 'Konstruksiya: ' || coalesce(nullif(btrim(coalesce(s.konstruksiya, '')), ''), nullif(btrim(coalesce(s.namuna, '')), '')),
                  case when coalesce(v_maydon->>'olchangan_mpa', '') <> '' then 'O‘lchangan: ' || (v_maydon->>'olchangan_mpa') || ' MPa, talab: ' || coalesce(v_maydon->>'talab_mpa', '—') || ' MPa' end,
                  v_xul, 'Sinov so‘rovi #' || s.murojaat_id || ', protokol № ' || v_raqam || '. Qayta sinov so‘rang.'), 4000), 'yuqori', coalesce(v_muddat, current_date + 7), p_actor_id, s.aosr_id)
      returning id into v_pred;
      insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn, meta)
      values (m.aloqa_id, v_pred, p_kompaniya_id, p_actor_id, 'murojaat', 'Sinov ' || case when v_natija = 'mos_emas' then 'mos emas' else 'noma‘lum' end || ': ' || tt.nom, jsonb_build_object('turi', 'predpisaniya', 'sorov_id', s.murojaat_id));
    else
      update public.t2_tomon_murojaat set muddat = coalesce(v_muddat, muddat), matn = left(concat_ws(E'\n', 'Konstruksiya: ' || coalesce(nullif(btrim(coalesce(s.konstruksiya, '')), ''), nullif(btrim(coalesce(s.namuna, '')), '')),
                  case when coalesce(v_maydon->>'olchangan_mpa', '') <> '' then 'O‘lchangan: ' || (v_maydon->>'olchangan_mpa') || ' MPa, talab: ' || coalesce(v_maydon->>'talab_mpa', '—') || ' MPa' end,
                  v_xul, 'Sinov so‘rovi #' || s.murojaat_id || ', protokol № ' || v_raqam || '. Qayta sinov so‘rang.'), 4000), yangilandi = now()
       where id = v_pred and holat = 'ochiq';
    end if;
  elsif v_pred is not null then
    update public.t2_tomon_murojaat set holat = 'bekor', yopildi_actor_id = p_actor_id, yopildi_vaqti = now(), yopish_izoh = 'Natija tuzatildi: mos', versiya = versiya + 1, yangilandi = now()
     where id = v_pred and holat in ('ochiq','bajarildi');
    insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn) values (m.aloqa_id, v_pred, p_kompaniya_id, p_actor_id, 'murojaat_bekor', 'Natija tuzatildi: mos');
  end if;
  if v_natija = 'mos' and s.asl_sorov_id is not null then
    -- Qayta sinov «mos»: butun qayta sinov zanjiridagi (asl, uning asli, ...) ochiq predpisaniyalar yopiladi.
    with recursive yuqori(id) as (
      select s.asl_sorov_id
      union all
      select x.asl_sorov_id from public.t2_lab_sinov_sorov x join yuqori y on x.murojaat_id = y.id where x.asl_sorov_id is not null),
    yopilgan as (
      update public.t2_tomon_murojaat set holat = 'yopildi', yopildi_actor_id = p_actor_id, yopildi_vaqti = now(),
             yopish_izoh = 'Qayta sinov mos (so‘rov #' || s.murojaat_id || ')', versiya = versiya + 1, yangilandi = now()
       where id in (select ls.predpisaniya_id from yuqori y join public.t2_lab_sinov_sorov ls on ls.murojaat_id = y.id where ls.predpisaniya_id is not null)
         and holat in ('ochiq','bajarildi')
      returning id)
    insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn)
    select m.aloqa_id, c.id, p_kompaniya_id, p_actor_id, 'murojaat_yopildi', 'Qayta sinov mos' from yopilgan c;
  end if;

  -- Laboratoriya hisobi -> pudratchi qarzdorligi (faqat shartnoma aniq bitta bo'lsa)
  if v_summa is not null then
    select count(*), min(sh.id) into v_sh_son, v_sh from public.t2_shartnoma sh
     where sh.kompaniya_id = s.kompaniya_id and sh.asosiy = false and sh.holat = 'faol'
       and exists (select 1 from public.t2_shartnoma_tomon st where st.shartnoma_id = sh.id and (st.tomon_kompaniya_id = p_kompaniya_id or st.kontragent_id = v_kontr));
    if v_sh_son = 1 then
      if s.qarz_asos_id is null then
        insert into public.t2_qarz_asos (kompaniya_id, shartnoma_id, tur, hujjat_raqam, sana, nomi, summa, izoh, kim)
        values (s.kompaniya_id, v_sh, 'bajarilgan_ish', coalesce(nullif(mm->>'invoys_raqam', ''), v_raqam), coalesce(v_inv, v_sana), left('Laboratoriya sinovi: ' || tt.nom || ' № ' || v_raqam, 300), v_summa,
                'Sinov so‘rovi #' || s.murojaat_id || ' (summa QQS bilan)', 'laboratoriya:' || p_actor_id) returning id into v_qarz;
      else
        v_qarz := s.qarz_asos_id;
        update public.t2_qarz_asos set summa = v_summa, hujjat_raqam = coalesce(nullif(mm->>'invoys_raqam', ''), v_raqam), sana = coalesce(v_inv, v_sana), versiya = versiya + 1, yangilandi = now() where id = v_qarz;
      end if;
      v_qarz_holat := 'yozildi';
    else
      v_qarz := s.qarz_asos_id;
      v_qarz_holat := case when v_sh_son = 0 then 'shartnoma_yoq' else 'shartnoma_noaniq' end;
    end if;
  else v_qarz := s.qarz_asos_id; end if;

  update public.t2_lab_sinov_sorov set natija = v_natija, protokol_raqam = v_raqam, protokol_sana = v_sana, maydon = v_maydon, xulosa = v_xul, summa = v_summa,
    invoys_raqam = nullif(mm->>'invoys_raqam', ''), invoys_sana = v_inv, fayl_document_id = v_fayl, mirror_protokol_id = v_prot, predpisaniya_id = v_pred, qarz_asos_id = v_qarz,
    versiya = versiya + 1, yangilandi = now()
   where murojaat_id = s.murojaat_id;
  v_javob := 'Protokol № ' || v_raqam || ': ' || case v_natija when 'mos' then 'mos' when 'nomalum' then 'NOMA‘LUM (mos hisoblanmaydi)' else 'MOS EMAS' end || coalesce('. ' || v_xul, '');
  update public.t2_tomon_murojaat set holat = 'bajarildi', javob_actor_id = p_actor_id, javob_vaqti = now(), javob_matn = left(v_javob, 4000), versiya = versiya + 1, yangilandi = now() where id = m.id;
  insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn, meta)
  values (m.aloqa_id, m.id, p_kompaniya_id, p_actor_id, 'murojaat_javob', left(v_javob, 4000), jsonb_build_object('natija', v_natija, 'dalil_soni', v_son));
  return jsonb_build_object('ok', true, 'id', m.id, 'natija', v_natija, 'predpisaniya_id', v_pred, 'qarz', v_qarz_holat, 'versiya', s.versiya + 1);
end $$;

-- 6. Protokol qaytarib olinsa u ochgan ochiq predpisaniya egasi domenning funksiyasi bilan bekor qilinadi;
--    aks holda (ijrochi javob bergan, buyurtmachi qaytargan yoki rad etgan) faqat tarixga belgi yoziladi.
create or replace function public._t2_lab_taqdim_holat_v1() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.t2_lab_sinov_sorov; m public.t2_tomon_murojaat; r jsonb;
begin
  select * into s from public.t2_lab_sinov_sorov where murojaat_id = new.manba_id;
  if not found or s.predpisaniya_id is null then return new; end if;
  select * into m from public.t2_tomon_murojaat where id = s.predpisaniya_id;
  if not found or m.holat not in ('qoralama', 'ochiq', 'bajarildi') then return new; end if;
  if new.holat = 'qaytarilgan' and m.holat in ('qoralama', 'ochiq') then
    begin
      r := public.t2_tomon_murojaat_bekor_v1(m.beruvchi_actor_id, s.lab_kompaniya_id, m.id, 'Laboratoriya protokoli qaytarib olindi');
    exception when others then r := null;   -- muallifda endi huquq yo'q: qaytarib olish to'xtamaydi, belgi qoladi
    end;
    if (r->>'ok')::boolean then
      update public.t2_lab_sinov_sorov set predpisaniya_id = null where murojaat_id = s.murojaat_id;   -- qayta saqlansa yangisi ochiladi
      return new;
    end if;
  end if;
  perform public._t2_tomon_hodisa_yoz(m.aloqa_id, new.id, s.lab_kompaniya_id, new.taqdim_actor_id, 'izoh',
    'Diqqat: asos bo‘lgan laboratoriya protokoli qaytarildi - predpisaniyani tekshiring (#' || m.id || ')');
  return new;
end $$;
drop trigger if exists t2_lab_taqdim_holat on public.t2_tomon_taqdim;
create trigger t2_lab_taqdim_holat after update of holat on public.t2_tomon_taqdim
  for each row when (new.resurs = 'lab_protokol' and new.manba_jadval = 't2_lab_sinov_sorov' and old.holat is distinct from new.holat and new.holat in ('qaytarilgan', 'tuzatish', 'rad'))
  execute function public._t2_lab_taqdim_holat_v1();

do $$
declare f text;
begin
  foreach f in array array['t2_lab_ish_v1(bigint,bigint)', 't2_lab_sozlama_saqla_v1(bigint,bigint,jsonb,text,integer)', 't2_lab_namuna_yoz_v1(bigint,bigint,jsonb,uuid)', 't2_lab_sorov_tafsilot_v1(bigint,bigint,bigint)', 't2_lab_sorov_natija_v1(bigint,bigint,bigint,integer,jsonb,bigint[])'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
revoke all on function public._t2_lab_taqdim_holat_v1() from public, anon, authenticated;

commit;
