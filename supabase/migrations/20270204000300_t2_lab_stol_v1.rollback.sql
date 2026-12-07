-- Rollback 20270204000300: yangi funksiyalar olinadi; qorovul, АОСР sinov holati, natija/yarat/stol eski ta'riflarga qaytadi.
-- DIQQAT: natija 'nomalum' yoki lab_protokol taqdimlari bo'lsa rollback to'xtaydi (ma'lumot yo'qolmasin) - avval ularni arxivlang/o'zgartiring.
-- t2_lab_sinov_sorov.tashabbus/taqdim_id/namuna ustunlari o'chiriladi (laboratoriya tashabbusi yozuvlarining metadatasi yo'qoladi).
begin;
do $$
begin
  if exists (select 1 from public.t2_lab_sinov_sorov where natija = 'nomalum') or exists (select 1 from public.t2_lab_protokol where natija = 'nomalum') then
    raise exception 'ROLLBACK_TO_XTADI: natija = nomalum yozuvlari bor';
  end if;
  if exists (select 1 from public.t2_tomon_taqdim where manba_jadval = 't2_lab_sinov_sorov' or resurs = 'lab_protokol') then
    raise exception 'ROLLBACK_TO_XTADI: lab_protokol taqdimlari bor';
  end if;
end $$;
create or replace function public.t2_nazorat_aosr_stol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint default null, p_filtr text default 'kutayotgan', p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 300); v_f text := coalesce(nullif(p_filtr, ''), 'kutayotgan'); v jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if v_f not in ('kutayotgan', 'remarkli', 'hammasi') then return jsonb_build_object('ok', false, 'code', 'FILTR', 'error', 'filtr: kutayotgan | remarkli | hammasi'); end if;
  with son as (
    select t.id, t.aloqa_id, t.manba_id as aosr_id, t.nom, t.obyekt_id, t.holat, t.taqdim_vaqti, t.oldingi_taqdim_id,
           (select count(*) from public.t2_tomon_murojaat m where m.aosr_id = t.manba_id and m.holat = 'ochiq' and m.beruvchi_kompaniya_id = p_kompaniya_id) as ochiq_remark,
           (select count(*) from public.t2_tomon_murojaat m where m.aosr_id = t.manba_id and m.holat = 'bajarildi' and m.beruvchi_kompaniya_id = p_kompaniya_id) as tekshirishda,
           (select count(*) from public.t2_tomon_murojaat m where m.aosr_id = t.manba_id and m.holat = 'ochiq' and m.beruvchi_kompaniya_id = p_kompaniya_id and m.muddat is not null and m.muddat < current_date) as kechikkan,
           (select count(*) from public.t2_aosr_bog b where b.aosr_id = t.manba_id) as bog_soni
      from public.t2_tomon_taqdim t
     where t.resurs = 'aosr' and t.manba_jadval = 't2_aosr' and t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id
       and (p_obyekt_id is null or t.obyekt_id = p_obyekt_id)
       and t.id = (select max(t2.id) from public.t2_tomon_taqdim t2 where t2.manba_jadval = 't2_aosr' and t2.manba_id = t.manba_id and t2.qabul_qiluvchi_kompaniya_id = p_kompaniya_id))
  select jsonb_build_object('ok', true, 'filtr', v_f,
           'jami', jsonb_build_object('kutayotgan', count(*) filter (where holat in ('yuborilgan', 'ko_rilmoqda')), 'ochiq_remark', coalesce(sum(ochiq_remark), 0),
                                      'tekshirishda', coalesce(sum(tekshirishda), 0), 'tuzatishda', count(*) filter (where holat = 'tuzatish')),
           'qatorlar', coalesce(jsonb_agg(jsonb_build_object('taqdim_id', s.id, 'aloqa_id', s.aloqa_id, 'aosr_id', s.aosr_id, 'nom', s.nom, 'obyekt_id', s.obyekt_id,
              'obyekt_nom', (select o.nom from public.t2_obyekt o where o.id = s.obyekt_id), 'holat', s.holat, 'taqdim_vaqti', s.taqdim_vaqti, 'qayta', s.oldingi_taqdim_id is not null,
              'ochiq_remark', s.ochiq_remark, 'tekshirishda', s.tekshirishda, 'kechikkan', s.kechikkan, 'bog_soni', s.bog_soni) order by s.taqdim_vaqti desc, s.id desc)
             filter (where (v_f = 'kutayotgan' and s.holat in ('yuborilgan', 'ko_rilmoqda'))
                        or (v_f = 'remarkli' and (s.ochiq_remark + s.tekshirishda) > 0)
                        or (v_f = 'hammasi' and s.holat in ('yuborilgan', 'ko_rilmoqda', 'tuzatish'))), '[]'::jsonb))
    into v from son s;
  return v;
end $$;


create or replace function public._t2_aosr_tasdiq_qorovul() returns trigger
language plpgsql as $$
begin
  if new.holat = 'tasdiqlangan' and (tg_op = 'INSERT' or old.holat is distinct from 'tasdiqlangan') then
    if coalesce(current_setting('t2.aosr_tasdiq', true), '') <> '1' then
      raise exception 'AOSR_TASDIQ_BOSHQA_TOMON: tasdiqlangan holatni faqat qarshi tomon qarori o''rnatadi (qog''ozda imzolangan bo''lsa - qogoz)'
        using errcode = '42501';
    end if;
    if exists (select 1 from public.t2_tomon_murojaat m where m.aosr_id = new.id and m.holat in ('ochiq', 'bajarildi')) then
      raise exception 'AOSR_REMARK_OCHIQ: akt bo''yicha yopilmagan remark bor - avval remarklarni yoping';
    end if;
  end if;
  return new;
end $$;
create or replace function public._t2_lab_aosr_holat(p_aosr_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'nomos', coalesce((select jsonb_agg(jsonb_build_object('murojaat_id', s.murojaat_id, 'nom', t.nom, 'protokol_raqam', s.protokol_raqam) order by s.murojaat_id)
        from public.t2_lab_sinov_sorov s join public.t2_tomon_murojaat m on m.id = s.murojaat_id and m.holat <> 'bekor'
        join public.t2_lab_sinov_turi t on t.kalit = s.sinov_turi
       where s.aosr_id = p_aosr_id and s.majburiy and s.natija = 'mos_emas'
         and not exists (select 1 from public.t2_lab_sinov_sorov r join public.t2_tomon_murojaat rm on rm.id = r.murojaat_id and rm.holat <> 'bekor'
                          where r.asl_sorov_id = s.murojaat_id and r.natija = 'mos')), '[]'::jsonb),
    'kutilmoqda', coalesce((select jsonb_agg(jsonb_build_object('murojaat_id', s.murojaat_id, 'nom', t.nom) order by s.murojaat_id)
        from public.t2_lab_sinov_sorov s join public.t2_tomon_murojaat m on m.id = s.murojaat_id and m.holat = 'ochiq'
        join public.t2_lab_sinov_turi t on t.kalit = s.sinov_turi
       where s.aosr_id = p_aosr_id and s.majburiy and s.natija = 'kutilmoqda'), '[]'::jsonb))
$$;


create or replace function public._t2_lab_aosr_qorovul() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if new.manba_jadval = 't2_aosr' then
    v := public._t2_lab_aosr_holat(new.manba_id);
    if jsonb_array_length(v -> 'nomos') > 0 then
      raise exception 'LAB_MOS_EMAS: majburiy sinov natijasi mos emas (%) - qayta sinovdan mos chiqmaguncha АОСР tasdiqqa yuborilmaydi',
        (v -> 'nomos' -> 0 ->> 'nom') using errcode = '23514';
    end if;
    if jsonb_array_length(v -> 'kutilmoqda') > 0 then
      raise exception 'LAB_SINOV_KUTILMOQDA: sinov natijasi kutilmoqda (%) - protokol kelmaguncha АОСР tasdiqqa yuborilmaydi',
        (v -> 'kutilmoqda' -> 0 ->> 'nom') using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists t2_lab_aosr_qorovul on public.t2_tomon_taqdim;
create trigger t2_lab_aosr_qorovul before insert on public.t2_tomon_taqdim
  for each row execute function public._t2_lab_aosr_qorovul();


create or replace function public.t2_lab_sorov_yarat_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_aloqa_id bigint, p_sinov_turi text, p_obyekt_id bigint, p_aosr_id bigint, p_qator_id bigint,
  p_konstruksiya text, p_joy text, p_namuna_soni integer, p_muddat date, p_izoh text, p_majburiy boolean, p_asl_sorov_id bigint, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  a public.t2_tomon_aloqa; v_lab bigint; v_labrol text; v_old public.t2_tomon_murojaat; v_id bigint; tt public.t2_lab_sinov_turi;
  v_asl public.t2_lab_sinov_sorov; v_aosr bigint := p_aosr_id; v_qator bigint := p_qator_id; v_turi text := p_sinov_turi; v_obyekt bigint := p_obyekt_id;
  v_sarlavha text; v_matn text; v_kons text := nullif(btrim(coalesce(p_konstruksiya, '')), '');
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'sorov');
  if p_operation_id is not null then
    select * into v_old from public.t2_tomon_murojaat where beruvchi_kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'id', v_old.id, 'holat', v_old.holat, 'qayta', true); end if;
  end if;
  select * into a from public.t2_tomon_aloqa where id = p_aloqa_id;
  if not found or (a.taklif_kompaniya_id <> p_kompaniya_id and a.qabul_kompaniya_id is distinct from p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Aloqa topilmadi');
  end if;
  if a.holat <> 'faol' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'So‘rov faqat faol aloqada yuboriladi'); end if;
  v_lab := public._t2_tomon_qarshi(a, p_kompaniya_id);
  v_labrol := case when a.taklif_kompaniya_id = v_lab then a.taklif_rol else a.qabul_rol end;
  if lower(btrim(coalesce(v_labrol, ''))) <> 'laboratoriya' then
    return jsonb_build_object('ok', false, 'code', 'LAB_EMAS', 'error', 'Bu aloqa laboratoriya bilan emas (qarshi tomon roli «laboratoriya» bo‘lishi kerak)');
  end if;
  if p_asl_sorov_id is not null then
    select s.* into v_asl from public.t2_lab_sinov_sorov s where s.murojaat_id = p_asl_sorov_id and s.kompaniya_id = p_kompaniya_id and s.natija = 'mos_emas';
    if not found then return jsonb_build_object('ok', false, 'code', 'ASL_YOQ', 'error', 'Qayta sinov faqat «mos emas» so‘rov uchun'); end if;
    v_turi := v_asl.sinov_turi; v_obyekt := v_asl.obyekt_id; v_aosr := coalesce(v_aosr, v_asl.aosr_id); v_qator := coalesce(v_qator, v_asl.qator_id); v_kons := coalesce(v_kons, v_asl.konstruksiya);
  end if;
  select * into tt from public.t2_lab_sinov_turi where kalit = v_turi and faol;
  if not found then return jsonb_build_object('ok', false, 'code', 'TUR_YOQ', 'error', 'Sinov turi noto‘g‘ri'); end if;
  if v_obyekt is null or not exists (select 1 from public.t2_obyekt where id = v_obyekt and kompaniya_id = p_kompaniya_id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_KERAK', 'error', 'Obyekt tanlang (o‘z obyektingiz)');
  end if;
  if v_aosr is not null and not exists (select 1 from public.t2_aosr where id = v_aosr and kompaniya_id = p_kompaniya_id and obyekt_id = v_obyekt and holat <> 'bekor') then
    return jsonb_build_object('ok', false, 'code', 'AOSR_BEGONA', 'error', 'АОСР shu obyektga tegishli emas');
  end if;
  if v_qator is not null and not exists (select 1 from public.t2_qator where id = v_qator and obyekt_id = v_obyekt) then
    return jsonb_build_object('ok', false, 'code', 'QATOR_BEGONA', 'error', 'Ish qatori shu obyektga tegishli emas');
  end if;
  v_sarlavha := left(tt.nom || coalesce(' — ' || v_kons, ''), 200);
  v_matn := left(concat_ws(E'\n', 'Sinov: ' || tt.nom, case when tt.standart is not null then 'Norma: ' || tt.standart end,
    case when p_namuna_soni is not null then 'Namuna soni: ' || p_namuna_soni end, nullif(btrim(coalesce(p_izoh, '')), '')), 4000);
  insert into public.t2_tomon_murojaat (aloqa_id, turi, beruvchi_kompaniya_id, ijrochi_kompaniya_id, obyekt_id, joy, sarlavha, matn, muhimlik, muddat, beruvchi_actor_id, operation_id)
  values (a.id, 'sinov_sorovi', p_kompaniya_id, v_lab, v_obyekt, nullif(btrim(coalesce(p_joy, '')), ''), v_sarlavha, v_matn, case when p_asl_sorov_id is not null then 'yuqori' else 'oddiy' end, p_muddat, p_actor_id, p_operation_id)
  returning id into v_id;
  insert into public.t2_lab_sinov_sorov (murojaat_id, kompaniya_id, lab_kompaniya_id, obyekt_id, sinov_turi, aosr_id, qator_id, konstruksiya, namuna_soni, majburiy, asl_sorov_id)
  values (v_id, p_kompaniya_id, v_lab, v_obyekt, v_turi, v_aosr, v_qator, v_kons, p_namuna_soni, coalesce(p_majburiy, true), p_asl_sorov_id);
  insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn, meta)
  values (a.id, v_id, p_kompaniya_id, p_actor_id, 'murojaat', v_sarlavha, jsonb_build_object('turi', 'sinov_sorovi', 'sinov', v_turi, 'aosr_id', v_aosr));
  return jsonb_build_object('ok', true, 'id', v_id, 'holat', 'ochiq');
end $$;


create or replace function public.t2_lab_sorov_natija_v1(p_actor_id bigint, p_kompaniya_id bigint, p_murojaat_id bigint, p_kutilgan_versiya integer, p_malumot jsonb, p_document_ids bigint[])
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.t2_lab_sinov_sorov; m public.t2_tomon_murojaat; tt public.t2_lab_sinov_turi; mm jsonb := coalesce(p_malumot, '{}'::jsonb);
  v_natija text := mm->>'natija'; v_raqam text := nullif(btrim(coalesce(mm->>'protokol_raqam', '')), ''); v_sana date; v_inv date; v_summa numeric; v_xul text := nullif(btrim(coalesce(mm->>'xulosa', '')), '');
  v_maydon jsonb := coalesce(mm->'maydon', '{}'::jsonb); v_err text; v_muddat date; v_fayl bigint; v_son integer; v_lab public.t2_kompaniya; v_kontr bigint; v_prot bigint; v_pred bigint; v_qarz bigint;
  v_sh bigint; v_sh_son integer; v_qarz_holat text := 'summa_yoq'; v_javob text; v_asl public.t2_lab_sinov_sorov;
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'natija');
  select * into s from public.t2_lab_sinov_sorov where murojaat_id = p_murojaat_id and lab_kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'So‘rov topilmadi'); end if;
  select * into m from public.t2_tomon_murojaat where id = s.murojaat_id for update;
  if not exists (select 1 from public.t2_tomon_aloqa where id = m.aloqa_id and holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'ALOQA_FAOL_EMAS', 'error', 'Aloqa faol emas'); end if;
  if m.holat not in ('ochiq','bajarildi') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'So‘rov yopilgan yoki bekor qilingan'); end if;
  if p_kutilgan_versiya is distinct from s.versiya then return jsonb_build_object('ok', false, 'code', 'VERSIYA', 'sabab', 'versiya', 'bordagi_versiya', s.versiya, 'error', 'So‘rov boshqa joyda o‘zgargan - qayta yuklang'); end if;
  if v_natija not in ('mos','mos_emas') then return jsonb_build_object('ok', false, 'code', 'NATIJA', 'error', 'Natija: mos yoki mos emas'); end if;
  if v_raqam is null then return jsonb_build_object('ok', false, 'code', 'RAQAM_KERAK', 'error', 'Protokol raqamini kiriting'); end if;
  if v_natija = 'mos_emas' and (v_xul is null or length(v_xul) < 3) then return jsonb_build_object('ok', false, 'code', 'XULOSA_KERAK', 'error', '«Mos emas» uchun xulosa yozing'); end if;
  begin
    v_sana := nullif(mm->>'protokol_sana', '')::date; v_inv := nullif(mm->>'invoys_sana', '')::date; v_muddat := nullif(mm->>'bartaraf_muddati', '')::date;
    v_summa := nullif(replace(coalesce(mm->>'summa', ''), ',', '.'), '')::numeric;
  exception when others then return jsonb_build_object('ok', false, 'code', 'FORMAT', 'error', 'Sana yoki summa formati noto‘g‘ri'); end;
  v_err := public._t2_lab_maydon_tekshir(s.sinov_turi, v_maydon);
  if v_err is not null then return jsonb_build_object('ok', false, 'code', 'MAYDON', 'error', v_err); end if;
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
  if v_natija = 'mos_emas' then
    if v_pred is null then
      insert into public.t2_tomon_murojaat (aloqa_id, turi, beruvchi_kompaniya_id, ijrochi_kompaniya_id, obyekt_id, joy, sarlavha, matn, muhimlik, muddat, beruvchi_actor_id)
      values (m.aloqa_id, 'predpisaniya', p_kompaniya_id, s.kompaniya_id, s.obyekt_id, m.joy, left('Sinov natijasi mos emas: ' || tt.nom || ' № ' || v_raqam, 200),
              left(v_xul || E'\nSinov so‘rovi #' || s.murojaat_id || '. Qayta sinov so‘rang.', 4000), 'yuqori', coalesce(v_muddat, current_date + 7), p_actor_id)
      returning id into v_pred;
      insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn, meta)
      values (m.aloqa_id, v_pred, p_kompaniya_id, p_actor_id, 'murojaat', 'Sinov mos emas: ' || tt.nom, jsonb_build_object('turi', 'predpisaniya', 'sorov_id', s.murojaat_id));
    else
      update public.t2_tomon_murojaat set muddat = coalesce(v_muddat, muddat), matn = left(v_xul || E'\nSinov so‘rovi #' || s.murojaat_id || '. Qayta sinov so‘rang.', 4000), yangilandi = now()
       where id = v_pred and holat = 'ochiq';
    end if;
  elsif v_pred is not null then
    update public.t2_tomon_murojaat set holat = 'bekor', yopildi_actor_id = p_actor_id, yopildi_vaqti = now(), yopish_izoh = 'Natija tuzatildi: mos', versiya = versiya + 1, yangilandi = now()
     where id = v_pred and holat in ('ochiq','bajarildi');
    insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn) values (m.aloqa_id, v_pred, p_kompaniya_id, p_actor_id, 'murojaat_bekor', 'Natija tuzatildi: mos');
  end if;
  if v_natija = 'mos' and s.asl_sorov_id is not null then
    select * into v_asl from public.t2_lab_sinov_sorov where murojaat_id = s.asl_sorov_id;
    if found and v_asl.predpisaniya_id is not null then
      update public.t2_tomon_murojaat set holat = 'yopildi', yopildi_actor_id = p_actor_id, yopildi_vaqti = now(), yopish_izoh = 'Qayta sinov mos (so‘rov #' || s.murojaat_id || ')', versiya = versiya + 1, yangilandi = now()
       where id = v_asl.predpisaniya_id and holat in ('ochiq','bajarildi');
      if found then
        insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn) values (m.aloqa_id, v_asl.predpisaniya_id, p_kompaniya_id, p_actor_id, 'murojaat_yopildi', 'Qayta sinov mos');
      end if;
    end if;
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
  v_javob := 'Protokol № ' || v_raqam || ': ' || case when v_natija = 'mos' then 'mos' else 'MOS EMAS' end || coalesce('. ' || v_xul, '');
  update public.t2_tomon_murojaat set holat = 'bajarildi', javob_actor_id = p_actor_id, javob_vaqti = now(), javob_matn = left(v_javob, 4000), versiya = versiya + 1, yangilandi = now() where id = m.id;
  insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn, meta)
  values (m.aloqa_id, m.id, p_kompaniya_id, p_actor_id, 'murojaat_javob', left(v_javob, 4000), jsonb_build_object('natija', v_natija, 'dalil_soni', v_son));
  return jsonb_build_object('ok', true, 'id', m.id, 'natija', v_natija, 'predpisaniya_id', v_pred, 'qarz', v_qarz_holat, 'versiya', s.versiya + 1);
end $$;


drop function if exists public.t2_aosr_lab_v1(bigint, bigint, bigint);
drop function if exists public.t2_lab_stol_v1(bigint, bigint, text, bigint, integer);
drop function if exists public.t2_lab_obyektlar_v1(bigint, bigint);
drop function if exists public.t2_lab_protokol_qayta_yubor_v1(bigint, bigint, bigint, text, uuid);
drop function if exists public.t2_lab_protokol_yukla_v1(bigint, bigint, bigint, bigint, text, bigint, bigint, text, text, jsonb, bigint[], bigint, text, uuid);
drop function if exists public._t2_lab_taqdim_yoz(bigint, bigint, text, uuid, bigint);
update public.t2_tomon_resurs set faol = false where kalit = 'lab_protokol';
update public.t2_tomon_grant set holat = 'bekor', bekor_vaqti = now() where resurs = 'lab_protokol' and holat = 'faol';
do $$
declare c record;
begin
  for c in select conname from pg_constraint where conrelid = 'public.t2_tomon_taqdim'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%manba_jadval%' loop
    execute format('alter table public.t2_tomon_taqdim drop constraint %I', c.conname);
  end loop;
  alter table public.t2_tomon_taqdim add constraint t2_tomon_taqdim_manba_jadval_check check (manba_jadval in ('t2_akt', 't2_aosr', 't2_chizma_revizya', 't2_document_registry', 't2_sub_akt'));
  for c in select conname from pg_constraint where conrelid = 'public.t2_lab_sinov_sorov'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%natija%' loop
    execute format('alter table public.t2_lab_sinov_sorov drop constraint %I', c.conname);
  end loop;
  alter table public.t2_lab_sinov_sorov add constraint t2_lab_sinov_sorov_natija_check check (natija in ('kutilmoqda', 'mos', 'mos_emas'));
  for c in select conname from pg_constraint where conrelid = 'public.t2_lab_protokol'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%natija%' loop
    execute format('alter table public.t2_lab_protokol drop constraint %I', c.conname);
  end loop;
  alter table public.t2_lab_protokol add constraint t2_lab_protokol_natija_check check (natija in ('mos', 'mos_emas', 'kutilmoqda'));
end $$;
drop index if exists public.t2_lab_sinov_sorov_taqdim_idx;
alter table public.t2_lab_sinov_sorov drop column if exists namuna, drop column if exists taqdim_id, drop column if exists tashabbus;
commit;
