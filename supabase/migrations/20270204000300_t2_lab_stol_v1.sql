-- 20270204000300 - LABORATORIYA STOLI: laboratoriya kompaniyasi protokolni o'zi yuklaydi va taqdim sifatida yuboradi (extend, parallel jadval YO'Q).
-- Mavjud mexanizmlar qayta ishlatiladi:
--   * Protokol = t2_lab_sinov_sorov (1:1 t2_tomon_murojaat 'sinov_sorovi'); ko'zgu t2_lab_protokol + t2_lab_protokol_bog, dalil fayli = R2 reyestri
--     (t2_tomon_murojaat_hujjat), «mos emas» -> predpisaniya: hammasi t2_lab_sorov_natija_v1 orqali (20261214500000) - u shu yerda kengaytiriladi.
--   * Taklif (qaysi obyektga kirish mumkin) = mavjud grant mexanizmi: yangi resurs `lab_protokol` [taqdim], obyekt doirasida (t2_tomon_grant). Grantsiz obyektga yuklab bo'lmaydi.
--   * Taqdim = t2_tomon_taqdim (resurs lab_protokol, manba t2_lab_sinov_sorov): qabul/rad/tuzatish - mavjud t2_tomon_qaror_v1; tuzatishdan keyin zanjir bilan qayta yuborish.
--   * Qorovul: #834 qorovuli (t2_aosr_tasdiq_qorovul) kengaytiriladi - «mos emas» / «noma'lum» / kutilayotgan majburiy sinov bilan АОСР «tasdiqlangan» bo'lmaydi.
-- Yangi: natija 'nomalum' (HECH QACHON «mos» hisoblanmaydi: АОСР ni xuddi «mos emas» kabi to'sadi), t2_lab_sinov_sorov.tashabbus/taqdim_id/namuna,
-- laboratoriya stoli (t2_lab_stol_v1, t2_lab_obyektlar_v1), АОСР bo'yicha sinov ko'rinishi (t2_aosr_lab_v1), texnadzor stoliga «lab» filtri va hisoblagichlar.
-- Pul qiymati YO'Q: taqdim summasi null, snapshotda summa/invoys yo'q (qabul qiluvchi pulni ko'rmaydi) - pul raqami o'zgarmaydi.
-- Izolyatsiya: laboratoriya faqat o'ziga grant berilgan obyektni ko'radi va faqat o'z yozuvlarini; qabul qiluvchi faqat o'ziga yuborilgan/o'zining АОСР sini.
-- versiya: tarix (t2_qator o'qilmaydi; faqat id bo'yicha tegishlilik tekshiruvi)
begin;

-- 1. Natija: 'nomalum' qo'shiladi (sinov va ko'zgu protokol)
do $$
declare c record;
begin
  for c in select conname from pg_constraint where conrelid = 'public.t2_lab_sinov_sorov'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%natija%' loop
    execute format('alter table public.t2_lab_sinov_sorov drop constraint %I', c.conname);
  end loop;
  alter table public.t2_lab_sinov_sorov add constraint t2_lab_sinov_sorov_natija_check check (natija in ('kutilmoqda', 'mos', 'mos_emas', 'nomalum'));
  for c in select conname from pg_constraint where conrelid = 'public.t2_lab_protokol'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%natija%' loop
    execute format('alter table public.t2_lab_protokol drop constraint %I', c.conname);
  end loop;
  alter table public.t2_lab_protokol add constraint t2_lab_protokol_natija_check check (natija in ('mos', 'mos_emas', 'kutilmoqda', 'nomalum'));
end $$;

alter table public.t2_lab_sinov_sorov
  add column if not exists tashabbus boolean not null default false,
  add column if not exists taqdim_id bigint references public.t2_tomon_taqdim(id),
  add column if not exists namuna text check (namuna is null or length(namuna) <= 300);
create index if not exists t2_lab_sinov_sorov_taqdim_idx on public.t2_lab_sinov_sorov (taqdim_id) where taqdim_id is not null;

-- 2. Resurs: lab_protokol (taklif = grant [taqdim], obyekt doirasida). taqdim_mumkin = false: umumiy t2_tomon_taqdim_yarat_v1 bu resursni QABUL QILMAYDI,
-- faqat t2_lab_protokol_yukla_v1 / t2_lab_protokol_qayta_yubor_v1 yaratadi.
insert into public.t2_tomon_resurs (kalit, nom, nom_ru, guruh, amallar, taqdim_mumkin, faol, tartib, izoh)
values ('lab_protokol', 'Laboratoriya protokolini yuklash', U&'\0417\0430\0433\0440\0443\0437\043A\0430 \043F\0440\043E\0442\043E\043A\043E\043B\0430 \043B\0430\0431\043E\0440\0430\0442\043E\0440\0438\0438', 'nazorat', array['taqdim'], false, true, 56,
        'Pudratchi laboratoriyani shu obyektga taklif qiladi: laboratoriya protokolni o''zi yuklaydi va taqdim qiladi. Faqat shu obyekt doirasida.')
on conflict (kalit) do update set faol = true, amallar = excluded.amallar, taqdim_mumkin = false;   -- rollbackdan keyin qayta qo'llash

do $$
declare c record;
begin
  for c in select conname from pg_constraint where conrelid = 'public.t2_tomon_taqdim'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%manba_jadval%' loop
    execute format('alter table public.t2_tomon_taqdim drop constraint %I', c.conname);
  end loop;
  alter table public.t2_tomon_taqdim add constraint t2_tomon_taqdim_manba_jadval_check
    -- PROD-REBASE: prodning joriy ro'yxati (t2_akt, t2_aosr, t2_chizma_revizya, t2_document_registry, t2_sub_akt) + t2_lab_sinov_sorov.
    check (manba_jadval in ('t2_akt', 't2_aosr', 't2_chizma_revizya', 't2_document_registry', 't2_sub_akt', 't2_lab_sinov_sorov'));
end $$;

-- 3. АОСР sinov holati: «mos emas» VA «noma'lum» (hech qachon mos emas), qayta sinov zanjiri bo'ylab (keyingi qayta sinov «mos» bo'lsa asl yopiladi).
create or replace function public._t2_lab_aosr_holat(p_aosr_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with recursive zanjir(kok, id, natija) as (
    select s.murojaat_id, s.murojaat_id, s.natija from public.t2_lab_sinov_sorov s where s.aosr_id = p_aosr_id
    union all
    select z.kok, r.murojaat_id, r.natija from zanjir z
      join public.t2_lab_sinov_sorov r on r.asl_sorov_id = z.id
      join public.t2_tomon_murojaat rm on rm.id = r.murojaat_id and rm.holat <> 'bekor')
  select jsonb_build_object(
    'nomos', coalesce((select jsonb_agg(jsonb_build_object('murojaat_id', s.murojaat_id, 'nom', t.nom, 'protokol_raqam', s.protokol_raqam, 'natija', s.natija) order by s.murojaat_id)
        from public.t2_lab_sinov_sorov s join public.t2_tomon_murojaat m on m.id = s.murojaat_id and m.holat <> 'bekor'
        join public.t2_lab_sinov_turi t on t.kalit = s.sinov_turi
       where s.aosr_id = p_aosr_id and s.majburiy and s.natija in ('mos_emas', 'nomalum')
         and not exists (select 1 from zanjir z where z.kok = s.murojaat_id and z.id <> z.kok and z.natija = 'mos')), '[]'::jsonb),
    'kutilmoqda', coalesce((select jsonb_agg(jsonb_build_object('murojaat_id', s.murojaat_id, 'nom', t.nom) order by s.murojaat_id)
        from public.t2_lab_sinov_sorov s join public.t2_tomon_murojaat m on m.id = s.murojaat_id and m.holat = 'ochiq'
        join public.t2_lab_sinov_turi t on t.kalit = s.sinov_turi
       where s.aosr_id = p_aosr_id and s.majburiy and s.natija = 'kutilmoqda'), '[]'::jsonb))
$$;

-- Taqdim qorovuli matni: «mos emas» ham «noma'lum» ham shu xabar bilan to'xtatadi (kod LAB_MOS_EMAS saqlanadi).
create or replace function public._t2_lab_aosr_qorovul() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if new.manba_jadval = 't2_aosr' then
    v := public._t2_lab_aosr_holat(new.manba_id);
    if jsonb_array_length(v -> 'nomos') > 0 then
      raise exception 'LAB_MOS_EMAS: majburiy sinov natijasi mos emas yoki noma''lum (%) - qayta sinovdan mos chiqmaguncha АОСР tasdiqqa yuborilmaydi',
        (v -> 'nomos' -> 0 ->> 'nom') using errcode = '23514';
    end if;
    if jsonb_array_length(v -> 'kutilmoqda') > 0 then
      raise exception 'LAB_SINOV_KUTILMOQDA: sinov natijasi kutilmoqda (%) - protokol kelmaguncha АОСР tasdiqqa yuborilmaydi',
        (v -> 'kutilmoqda' -> 0 ->> 'nom') using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

-- 4. Tasdiq qorovuli (#834 ustiga): ochiq remark YOKI «mos emas»/«noma'lum»/kutilayotgan majburiy sinov bo'lsa АОСР «tasdiqlangan» bo'lmaydi.
create or replace function public._t2_aosr_tasdiq_qorovul() returns trigger
language plpgsql as $$
declare v jsonb;
begin
  if new.holat = 'tasdiqlangan' and (tg_op = 'INSERT' or old.holat is distinct from 'tasdiqlangan') then
    if coalesce(current_setting('t2.aosr_tasdiq', true), '') <> '1' then
      raise exception 'AOSR_TASDIQ_BOSHQA_TOMON: tasdiqlangan holatni faqat qarshi tomon qarori o''rnatadi (qog''ozda imzolangan bo''lsa - qogoz)'
        using errcode = '42501';
    end if;
    if exists (select 1 from public.t2_tomon_murojaat m where m.aosr_id = new.id and m.holat in ('ochiq', 'bajarildi')) then
      raise exception 'AOSR_REMARK_OCHIQ: akt bo''yicha yopilmagan remark bor - avval remarklarni yoping';
    end if;
    v := public._t2_lab_aosr_holat(new.id);
    if jsonb_array_length(v -> 'nomos') > 0 then
      raise exception 'AOSR_LAB_MOS_EMAS: majburiy sinov natijasi mos emas yoki noma''lum (%) - qayta sinovdan mos chiqmaguncha akt tasdiqlanmaydi',
        (v -> 'nomos' -> 0 ->> 'nom') using errcode = '23514';
    end if;
    if jsonb_array_length(v -> 'kutilmoqda') > 0 then
      raise exception 'AOSR_LAB_KUTILMOQDA: sinov natijasi kutilmoqda (%) - protokol kelmaguncha akt tasdiqlanmaydi',
        (v -> 'kutilmoqda' -> 0 ->> 'nom') using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

-- 5. Mavjud RPC lar kengaytiriladi (tana 20261214500000 dan; o'zgarishlar: 'nomalum' natija, predpisaniya АОСР ga bog'lanadi)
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
    select s.* into v_asl from public.t2_lab_sinov_sorov s where s.murojaat_id = p_asl_sorov_id and s.kompaniya_id = p_kompaniya_id and s.natija in ('mos_emas','nomalum');
    if not found then return jsonb_build_object('ok', false, 'code', 'ASL_YOQ', 'error', 'Qayta sinov faqat «mos emas» yoki «noma‘lum» so‘rov uchun'); end if;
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
              left(v_xul || E'\nSinov so‘rovi #' || s.murojaat_id || '. Qayta sinov so‘rang.', 4000), 'yuqori', coalesce(v_muddat, current_date + 7), p_actor_id, s.aosr_id)
      returning id into v_pred;
      insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn, meta)
      values (m.aloqa_id, v_pred, p_kompaniya_id, p_actor_id, 'murojaat', 'Sinov ' || case when v_natija = 'mos_emas' then 'mos emas' else 'noma‘lum' end || ': ' || tt.nom, jsonb_build_object('turi', 'predpisaniya', 'sorov_id', s.murojaat_id));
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


-- 6. Taqdim yozish (ichki): protokolning joriy holatidan snapshot (PUL YO'Q), xesh, zanjir.
create or replace function public._t2_lab_taqdim_yoz(p_murojaat_id bigint, p_actor_id bigint, p_izoh text, p_operation_id uuid, p_oldingi bigint) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.t2_lab_sinov_sorov; m public.t2_tomon_murojaat; tt public.t2_lab_sinov_turi; v_snap jsonb; v_id bigint;
begin
  select * into s from public.t2_lab_sinov_sorov where murojaat_id = p_murojaat_id;
  select * into m from public.t2_tomon_murojaat where id = p_murojaat_id;
  select * into tt from public.t2_lab_sinov_turi where kalit = s.sinov_turi;
  v_snap := jsonb_build_object('tur', 'lab_protokol', 'murojaat_id', s.murojaat_id, 'sinov_turi', s.sinov_turi, 'sinov_nom', tt.nom, 'natija', s.natija,
    'protokol_raqam', s.protokol_raqam, 'protokol_sana', s.protokol_sana, 'namuna', s.namuna, 'namuna_soni', s.namuna_soni, 'aosr_id', s.aosr_id, 'qator_id', s.qator_id,
    'konstruksiya', s.konstruksiya, 'xulosa', s.xulosa, 'maydon', s.maydon, 'qayta_sinov', s.asl_sorov_id is not null, 'majburiy', s.majburiy,
    'hujjatlar', coalesce((select jsonb_agg(jsonb_build_object('document_id', h.document_id, 'fayl', d.original_filename, 'mime', d.mime_type) order by h.id)
        from public.t2_tomon_murojaat_hujjat h join public.t2_document_registry d on d.id = h.document_id where h.murojaat_id = s.murojaat_id), '[]'::jsonb));
  insert into public.t2_tomon_taqdim (aloqa_id, taqdim_etuvchi_kompaniya_id, qabul_qiluvchi_kompaniya_id, resurs, manba_jadval, manba_id, obyekt_id, nom, oy, summa,
                                      snapshot, snapshot_xesh, oldingi_taqdim_id, taqdim_actor_id, taqdim_izoh, operation_id)
  values (m.aloqa_id, s.lab_kompaniya_id, s.kompaniya_id, 'lab_protokol', 't2_lab_sinov_sorov', s.murojaat_id, s.obyekt_id,
          left('Protokol № ' || coalesce(s.protokol_raqam, '?') || ' — ' || tt.nom, 300), date_trunc('month', coalesce(s.protokol_sana, current_date))::date, null,
          v_snap, md5(v_snap::text), p_oldingi, p_actor_id, nullif(btrim(coalesce(p_izoh, '')), ''), p_operation_id)
  returning id into v_id;
  update public.t2_lab_sinov_sorov set taqdim_id = v_id where murojaat_id = s.murojaat_id;
  perform public._t2_tomon_hodisa_yoz(m.aloqa_id, v_id, s.lab_kompaniya_id, p_actor_id, 'taqdim', p_izoh,
    jsonb_build_object('resurs', 'lab_protokol', 'manba_id', s.murojaat_id, 'natija', s.natija, 'xesh', md5(v_snap::text)));
  return v_id;
end $$;

-- 7. Laboratoriya protokolni O'ZI yuklaydi (so'rovsiz): taklif (grant) -> metadata + PDF (R2) -> pudratchiga taqdim.
create or replace function public.t2_lab_protokol_yukla_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_aloqa_id bigint, p_obyekt_id bigint, p_sinov_turi text, p_aosr_id bigint, p_qator_id bigint,
  p_namuna text, p_natija text, p_malumot jsonb, p_document_ids bigint[], p_asl_sorov_id bigint, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  a public.t2_tomon_aloqa; v_komp bigint; v_labrol text; v_old public.t2_lab_sinov_sorov; v_asl public.t2_lab_sinov_sorov; tt public.t2_lab_sinov_turi; v_turi text := p_sinov_turi;
  v_obyekt bigint := p_obyekt_id; v_aosr bigint := p_aosr_id; v_qator bigint := p_qator_id; v_kons text; v_id bigint; v_taqdim bigint; r jsonb; v_sarlavha text;
  mm jsonb := coalesce(p_malumot, '{}'::jsonb);
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'natija');
  if p_operation_id is not null then
    select s.* into v_old from public.t2_lab_sinov_sorov s join public.t2_tomon_murojaat m on m.id = s.murojaat_id
     where s.lab_kompaniya_id = p_kompaniya_id and s.tashabbus and m.operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'id', v_old.murojaat_id, 'taqdim_id', v_old.taqdim_id, 'natija', v_old.natija, 'qayta', true); end if;
  end if;
  if p_natija not in ('mos', 'mos_emas', 'nomalum') then
    return jsonb_build_object('ok', false, 'code', 'NATIJA', 'error', 'Natija: mos | mos emas | noma‘lum');
  end if;
  select * into a from public.t2_tomon_aloqa where id = p_aloqa_id;
  if not found or (a.taklif_kompaniya_id <> p_kompaniya_id and a.qabul_kompaniya_id is distinct from p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Aloqa topilmadi');
  end if;
  if a.holat <> 'faol' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Protokol faqat faol aloqada yuboriladi'); end if;
  v_labrol := case when a.taklif_kompaniya_id = p_kompaniya_id then a.taklif_rol else a.qabul_rol end;
  if lower(btrim(coalesce(v_labrol, ''))) <> 'laboratoriya' then
    return jsonb_build_object('ok', false, 'code', 'LAB_EMAS', 'error', 'Bu aloqada sizning rolingiz «laboratoriya» emas');
  end if;
  v_komp := public._t2_tomon_qarshi(a, p_kompaniya_id);
  if p_asl_sorov_id is not null then
    select * into v_asl from public.t2_lab_sinov_sorov where murojaat_id = p_asl_sorov_id and lab_kompaniya_id = p_kompaniya_id and kompaniya_id = v_komp and natija in ('mos_emas', 'nomalum');
    if not found then return jsonb_build_object('ok', false, 'code', 'ASL_YOQ', 'error', 'Qayta sinov faqat sizning «mos emas» yoki «noma‘lum» protokolingiz uchun'); end if;
    v_turi := v_asl.sinov_turi; v_obyekt := v_asl.obyekt_id; v_aosr := coalesce(v_aosr, v_asl.aosr_id); v_qator := coalesce(v_qator, v_asl.qator_id); v_kons := v_asl.konstruksiya;
  end if;
  select * into tt from public.t2_lab_sinov_turi where kalit = v_turi and faol;
  if not found then return jsonb_build_object('ok', false, 'code', 'TUR_YOQ', 'error', 'Sinov turi noto‘g‘ri'); end if;
  -- Taklif: obyekt shu aloqadagi pudratchiniki va unga shu aloqa bo'yicha lab_protokol [taqdim] grant berilgan bo'lishi shart.
  if v_obyekt is null or not exists (select 1 from public.t2_obyekt where id = v_obyekt and kompaniya_id = v_komp and holat = 'faol')
     or not public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_komp, 'lab_protokol', 'taqdim', v_obyekt)
     or not exists (select 1 from public.t2_tomon_grant g where g.aloqa_id = a.id and g.oluvchi_kompaniya_id = p_kompaniya_id and g.beruvchi_kompaniya_id = v_komp
                     and g.resurs = 'lab_protokol' and g.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_TAKLIF_YOQ', 'error', 'Bu obyektga taklif qilinmagansiz (pudratchi sizga «lab_protokol» ruxsatini bermagan)');
  end if;
  if v_aosr is not null and not exists (select 1 from public.t2_aosr where id = v_aosr and kompaniya_id = v_komp and obyekt_id = v_obyekt and holat <> 'bekor') then
    return jsonb_build_object('ok', false, 'code', 'AOSR_BEGONA', 'error', 'АОСР shu obyektga tegishli emas');
  end if;
  if v_qator is not null and not exists (select 1 from public.t2_qator where id = v_qator and obyekt_id = v_obyekt) then
    return jsonb_build_object('ok', false, 'code', 'QATOR_BEGONA', 'error', 'Ish qatori shu obyektga tegishli emas');
  end if;
  if coalesce(array_length(p_document_ids, 1), 0) < 1 then
    return jsonb_build_object('ok', false, 'code', 'FAYL_KERAK', 'error', 'Protokol faylini (PDF/skan) biriktiring');
  end if;
  v_sarlavha := left('Protokol (laboratoriya): ' || tt.nom || coalesce(' — ' || nullif(btrim(coalesce(p_namuna, '')), ''), ''), 200);
  begin
    insert into public.t2_tomon_murojaat (aloqa_id, turi, beruvchi_kompaniya_id, ijrochi_kompaniya_id, obyekt_id, sarlavha, matn, muhimlik, beruvchi_actor_id, operation_id)
    values (a.id, 'sinov_sorovi', v_komp, p_kompaniya_id, v_obyekt, v_sarlavha, left(concat_ws(E'\n', 'Laboratoriya o‘z tashabbusi bilan yukladi', nullif(btrim(coalesce(p_izoh, '')), '')), 4000),
            case when p_asl_sorov_id is not null then 'yuqori' else 'oddiy' end, p_actor_id, p_operation_id)
    returning id into v_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'TAKROR', 'error', 'operation_id band');
  end;
  insert into public.t2_lab_sinov_sorov (murojaat_id, kompaniya_id, lab_kompaniya_id, obyekt_id, sinov_turi, aosr_id, qator_id, konstruksiya, namuna_soni, majburiy, asl_sorov_id, tashabbus, namuna)
  values (v_id, v_komp, p_kompaniya_id, v_obyekt, v_turi, v_aosr, v_qator, v_kons, nullif(mm->>'namuna_soni', '')::integer, true, p_asl_sorov_id, true, nullif(btrim(coalesce(p_namuna, '')), ''));
  r := public.t2_lab_sorov_natija_v1(p_actor_id, p_kompaniya_id, v_id, 1, mm || jsonb_build_object('natija', p_natija), p_document_ids);
  if coalesce((r ->> 'ok')::boolean, false) is not true then
    raise exception 'LAB_YUKLA_RAD' using errcode = 'P0001';
  end if;
  v_taqdim := public._t2_lab_taqdim_yoz(v_id, p_actor_id, p_izoh, p_operation_id, null);
  return jsonb_build_object('ok', true, 'id', v_id, 'taqdim_id', v_taqdim, 'natija', p_natija, 'predpisaniya_id', r -> 'predpisaniya_id', 'holat', 'yuborilgan');
exception when sqlstate 'P0001' then
  if sqlerrm = 'LAB_YUKLA_RAD' then return r; end if;
  raise;
end $$;

-- 8. Tuzatish so'ralgan taqdimni (qaror 'tuzatish') qayta yuborish (zanjir). Protokolni oldin mavjud natija RPC si bilan tuzatadi.
create or replace function public.t2_lab_protokol_qayta_yubor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_murojaat_id bigint, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.t2_lab_sinov_sorov; q public.t2_tomon_taqdim; v_id bigint;
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'natija');
  select * into s from public.t2_lab_sinov_sorov where murojaat_id = p_murojaat_id and lab_kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Protokol topilmadi'); end if;
  select * into q from public.t2_tomon_taqdim where manba_jadval = 't2_lab_sinov_sorov' and manba_id = s.murojaat_id and taqdim_etuvchi_kompaniya_id = p_kompaniya_id order by id desc limit 1;
  if not found or q.holat <> 'tuzatish' then return jsonb_build_object('ok', false, 'code', 'TUZATISH_YOQ', 'error', 'Protokol tuzatishga qaytarilmagan'); end if;
  if s.natija = 'kutilmoqda' then return jsonb_build_object('ok', false, 'code', 'NATIJA_YOQ', 'error', 'Avval protokol natijasini kiriting'); end if;
  if not exists (select 1 from public.t2_tomon_aloqa where id = q.aloqa_id and holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Aloqa faol emas'); end if;
  v_id := public._t2_lab_taqdim_yoz(s.murojaat_id, p_actor_id, p_izoh, p_operation_id, q.id);
  return jsonb_build_object('ok', true, 'taqdim_id', v_id, 'oldingi_taqdim_id', q.id, 'holat', 'yuborilgan');
end $$;

-- 9. Laboratoriya uchun: u taklif qilingan obyektlar (+ ularning АОСР raqamlari; pul va smeta qatorlari YO'Q).
create or replace function public.t2_lab_obyektlar_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'korish');
  return jsonb_build_object('ok', true, 'obyektlar', coalesce((
    select jsonb_agg(jsonb_build_object('aloqa_id', z.aloqa_id, 'obyekt_id', z.obyekt_id, 'obyekt_nom', z.obyekt_nom, 'pudratchi_id', z.beruvchi, 'pudratchi_nom', z.beruvchi_nom,
      'aosrlar', z.aosrlar) order by z.obyekt_nom, z.obyekt_id)
      from (select distinct on (g.aloqa_id, o.id) g.aloqa_id, o.id as obyekt_id, o.nom as obyekt_nom, g.beruvchi_kompaniya_id as beruvchi, k.nom as beruvchi_nom,
                   coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'raqam', x.raqam, 'ish_nomi', left(x.ish_nomi, 120)) order by x.id desc)
                               from (select ao.id, ao.raqam, ao.ish_nomi from public.t2_aosr ao where ao.kompaniya_id = g.beruvchi_kompaniya_id and ao.obyekt_id = o.id and ao.holat <> 'bekor'
                                      order by ao.id desc limit 100) x), '[]'::jsonb) as aosrlar
              from public.t2_tomon_grant g
              join public.t2_tomon_aloqa a on a.id = g.aloqa_id and a.holat = 'faol'
              join public.t2_obyekt o on o.kompaniya_id = g.beruvchi_kompaniya_id and o.holat = 'faol'
              join public.t2_kompaniya k on k.id = g.beruvchi_kompaniya_id
             where g.oluvchi_kompaniya_id = p_kompaniya_id and g.resurs = 'lab_protokol' and g.holat = 'faol'
               and lower(btrim(case when a.taklif_kompaniya_id = p_kompaniya_id then a.taklif_rol else a.qabul_rol end)) = 'laboratoriya'
               and public.t2_tomon_ruxsat_bor(p_kompaniya_id, g.beruvchi_kompaniya_id, 'lab_protokol', 'taqdim', o.id)
             order by g.aloqa_id, o.id limit 300) z), '[]'::jsonb));
end $$;

-- 10. Laboratoriya stoli (faqat o'z protokollari): filtr hammasi | kutayotgan (qaror kutilmoqda) | tuzatish | nomos (mos emas/noma'lum) | kutilmoqda (so'rov, natija yo'q).
create or replace function public.t2_lab_stol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_filtr text default 'hammasi', p_obyekt_id bigint default null, p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 300); v_f text := coalesce(nullif(p_filtr, ''), 'hammasi'); v jsonb;
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'korish');
  if v_f not in ('hammasi', 'kutayotgan', 'tuzatish', 'nomos', 'kutilmoqda') then return jsonb_build_object('ok', false, 'code', 'FILTR', 'error', 'filtr: hammasi | kutayotgan | tuzatish | nomos | kutilmoqda'); end if;
  with son as (
    select s.murojaat_id as id, t.nom as sinov_nom, s.natija, s.protokol_raqam, s.protokol_sana, s.namuna, s.tashabbus, s.majburiy, s.obyekt_id, o.nom as obyekt_nom, s.aosr_id, ao.raqam as aosr_raqam,
           m.holat as holat, s.asl_sorov_id is not null as qayta, s.taqdim_id, q.holat as taqdim_holat, q.qaror_izoh, q.taqdim_vaqti, s.versiya,
           (select k.nom from public.t2_kompaniya k where k.id = s.kompaniya_id) as pudratchi_nom
      from public.t2_lab_sinov_sorov s
      join public.t2_tomon_murojaat m on m.id = s.murojaat_id and m.holat <> 'bekor'
      join public.t2_lab_sinov_turi t on t.kalit = s.sinov_turi
      join public.t2_obyekt o on o.id = s.obyekt_id
      left join public.t2_aosr ao on ao.id = s.aosr_id
      left join public.t2_tomon_taqdim q on q.id = (select max(q2.id) from public.t2_tomon_taqdim q2 where q2.manba_jadval = 't2_lab_sinov_sorov' and q2.manba_id = s.murojaat_id and q2.taqdim_etuvchi_kompaniya_id = p_kompaniya_id)
     where s.lab_kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or s.obyekt_id = p_obyekt_id))
  select jsonb_build_object('ok', true, 'filtr', v_f,
    'jami', jsonb_build_object('hammasi', count(*), 'kutayotgan', count(*) filter (where taqdim_holat in ('yuborilgan', 'ko_rilmoqda')), 'tuzatish', count(*) filter (where taqdim_holat in ('tuzatish', 'rad')),
                               'nomos', count(*) filter (where natija in ('mos_emas', 'nomalum')), 'kutilmoqda', count(*) filter (where natija = 'kutilmoqda')),
    'qatorlar', coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'sinov_nom', z.sinov_nom, 'natija', z.natija, 'protokol_raqam', z.protokol_raqam, 'protokol_sana', z.protokol_sana, 'namuna', z.namuna,
         'tashabbus', z.tashabbus, 'majburiy', z.majburiy, 'obyekt_id', z.obyekt_id, 'obyekt_nom', z.obyekt_nom, 'aosr_id', z.aosr_id, 'aosr_raqam', z.aosr_raqam, 'holat', z.holat, 'qayta_sinov', z.qayta,
         'taqdim_id', z.taqdim_id, 'taqdim_holat', z.taqdim_holat, 'qaror_izoh', z.qaror_izoh, 'pudratchi_nom', z.pudratchi_nom, 'versiya', z.versiya) order by z.id desc)
       from (select * from son x where (v_f = 'hammasi') or (v_f = 'kutayotgan' and x.taqdim_holat in ('yuborilgan', 'ko_rilmoqda')) or (v_f = 'tuzatish' and x.taqdim_holat in ('tuzatish', 'rad'))
                 or (v_f = 'nomos' and x.natija in ('mos_emas', 'nomalum')) or (v_f = 'kutilmoqda' and x.natija = 'kutilmoqda') order by x.id desc limit v_lim) z), '[]'::jsonb))
    into v from son;
  return v;
end $$;

-- 11. АОСР bo'yicha sinov natijalari (pul YO'Q): egasi, АОСР taqdimini qabul qiluvchi yoki lab_natija granti bor tomon ko'radi.
create or replace function public.t2_aosr_lab_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aosr_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a public.t2_aosr; v_h jsonb; v_ok boolean;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into a from public.t2_aosr where id = p_aosr_id and holat <> 'bekor';
  v_ok := found and (a.kompaniya_id = p_kompaniya_id
    or exists (select 1 from public.t2_tomon_taqdim t where t.manba_jadval = 't2_aosr' and t.manba_id = a.id and t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id)
    or public.t2_tomon_ruxsat_bor(p_kompaniya_id, a.kompaniya_id, 'lab_natija', 'korish', a.obyekt_id));
  if not v_ok then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi'); end if;
  v_h := public._t2_lab_aosr_holat(a.id);
  return jsonb_build_object('ok', true, 'aosr_id', a.id,
    'bloklangan', jsonb_array_length(v_h -> 'nomos') > 0 or jsonb_array_length(v_h -> 'kutilmoqda') > 0,
    'protokollar', coalesce((select jsonb_agg(jsonb_build_object('id', s.murojaat_id, 'sinov_nom', t.nom, 'natija', s.natija, 'protokol_raqam', s.protokol_raqam, 'protokol_sana', s.protokol_sana,
        'namuna', s.namuna, 'majburiy', s.majburiy, 'qayta_sinov', s.asl_sorov_id is not null, 'tashabbus', s.tashabbus, 'xulosa', s.xulosa,
        'lab_nom', (select k.nom from public.t2_kompaniya k where k.id = s.lab_kompaniya_id), 'taqdim_id', s.taqdim_id,
        'taqdim_holat', (select q.holat from public.t2_tomon_taqdim q where q.id = s.taqdim_id),
        'bloklaydi', exists (select 1 from jsonb_array_elements(v_h -> 'nomos') e where (e ->> 'murojaat_id')::bigint = s.murojaat_id)
                     or exists (select 1 from jsonb_array_elements(v_h -> 'kutilmoqda') e where (e ->> 'murojaat_id')::bigint = s.murojaat_id)) order by s.murojaat_id)
        from public.t2_lab_sinov_sorov s join public.t2_tomon_murojaat m on m.id = s.murojaat_id and m.holat <> 'bekor' join public.t2_lab_sinov_turi t on t.kalit = s.sinov_turi
       where s.aosr_id = a.id and s.kompaniya_id = a.kompaniya_id), '[]'::jsonb));
end $$;

-- 12. Texnadzor stoli (#834 ustiga): har akt uchun sinov hisoblagichlari va «lab» filtri (bloklovchi sinovli aktlar).
create or replace function public.t2_nazorat_aosr_stol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint default null, p_filtr text default 'kutayotgan', p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 300); v_f text := coalesce(nullif(p_filtr, ''), 'kutayotgan'); v jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if v_f not in ('kutayotgan', 'remarkli', 'hammasi', 'lab') then return jsonb_build_object('ok', false, 'code', 'FILTR', 'error', 'filtr: kutayotgan | remarkli | hammasi | lab'); end if;
  with son as (
    select t.id, t.aloqa_id, t.manba_id as aosr_id, t.nom, t.obyekt_id, t.holat, t.taqdim_vaqti, t.oldingi_taqdim_id,
           (select count(*) from public.t2_tomon_murojaat m where m.aosr_id = t.manba_id and m.holat = 'ochiq' and m.beruvchi_kompaniya_id = p_kompaniya_id) as ochiq_remark,
           (select count(*) from public.t2_tomon_murojaat m where m.aosr_id = t.manba_id and m.holat = 'bajarildi' and m.beruvchi_kompaniya_id = p_kompaniya_id) as tekshirishda,
           (select count(*) from public.t2_tomon_murojaat m where m.aosr_id = t.manba_id and m.holat = 'ochiq' and m.beruvchi_kompaniya_id = p_kompaniya_id and m.muddat is not null and m.muddat < current_date) as kechikkan,
           (select count(*) from public.t2_aosr_bog b where b.aosr_id = t.manba_id) as bog_soni,
           jsonb_array_length(public._t2_lab_aosr_holat(t.manba_id) -> 'nomos') as lab_nomos,
           jsonb_array_length(public._t2_lab_aosr_holat(t.manba_id) -> 'kutilmoqda') as lab_kutilmoqda,
           (select count(*) from public.t2_lab_sinov_sorov ls join public.t2_tomon_murojaat lm on lm.id = ls.murojaat_id and lm.holat <> 'bekor' where ls.aosr_id = t.manba_id and ls.natija <> 'kutilmoqda') as lab_soni
      from public.t2_tomon_taqdim t
     where t.resurs = 'aosr' and t.manba_jadval = 't2_aosr' and t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id
       and (p_obyekt_id is null or t.obyekt_id = p_obyekt_id)
       and t.id = (select max(t2.id) from public.t2_tomon_taqdim t2 where t2.manba_jadval = 't2_aosr' and t2.manba_id = t.manba_id and t2.qabul_qiluvchi_kompaniya_id = p_kompaniya_id))
  select jsonb_build_object('ok', true, 'filtr', v_f,
           'jami', jsonb_build_object('kutayotgan', count(*) filter (where holat in ('yuborilgan', 'ko_rilmoqda')), 'ochiq_remark', coalesce(sum(ochiq_remark), 0),
                                      'tekshirishda', coalesce(sum(tekshirishda), 0), 'tuzatishda', count(*) filter (where holat = 'tuzatish'),
                                      'lab_muammo', count(*) filter (where lab_nomos + lab_kutilmoqda > 0 and holat in ('yuborilgan', 'ko_rilmoqda', 'tuzatish'))),
           'qatorlar', coalesce(jsonb_agg(jsonb_build_object('taqdim_id', s.id, 'aloqa_id', s.aloqa_id, 'aosr_id', s.aosr_id, 'nom', s.nom, 'obyekt_id', s.obyekt_id,
              'obyekt_nom', (select o.nom from public.t2_obyekt o where o.id = s.obyekt_id), 'holat', s.holat, 'taqdim_vaqti', s.taqdim_vaqti, 'qayta', s.oldingi_taqdim_id is not null,
              'ochiq_remark', s.ochiq_remark, 'tekshirishda', s.tekshirishda, 'kechikkan', s.kechikkan, 'bog_soni', s.bog_soni, 'lab_nomos', s.lab_nomos, 'lab_kutilmoqda', s.lab_kutilmoqda, 'lab_soni', s.lab_soni) order by s.taqdim_vaqti desc, s.id desc)
             filter (where (v_f = 'kutayotgan' and s.holat in ('yuborilgan', 'ko_rilmoqda'))
                        or (v_f = 'remarkli' and (s.ochiq_remark + s.tekshirishda) > 0)
                        or (v_f = 'hammasi' and s.holat in ('yuborilgan', 'ko_rilmoqda', 'tuzatish'))
                        or (v_f = 'lab' and s.lab_nomos + s.lab_kutilmoqda > 0 and s.holat in ('yuborilgan', 'ko_rilmoqda', 'tuzatish'))), '[]'::jsonb))
    into v from son s;
  return v;
end $$;


-- 13. Ruxsatlar
do $$
declare f text;
begin
  foreach f in array array[
    '_t2_lab_aosr_holat(bigint)', '_t2_lab_aosr_qorovul()', '_t2_lab_taqdim_yoz(bigint,bigint,text,uuid,bigint)',
    't2_lab_sorov_yarat_v1(bigint,bigint,bigint,text,bigint,bigint,bigint,text,text,integer,date,text,boolean,bigint,uuid)',
    't2_lab_sorov_natija_v1(bigint,bigint,bigint,integer,jsonb,bigint[])',
    't2_lab_protokol_yukla_v1(bigint,bigint,bigint,bigint,text,bigint,bigint,text,text,jsonb,bigint[],bigint,text,uuid)',
    't2_lab_protokol_qayta_yubor_v1(bigint,bigint,bigint,text,uuid)', 't2_lab_obyektlar_v1(bigint,bigint)', 't2_lab_stol_v1(bigint,bigint,text,bigint,integer)',
    't2_aosr_lab_v1(bigint,bigint,bigint)', 't2_nazorat_aosr_stol_v1(bigint,bigint,bigint,text,integer)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

comment on function public.t2_lab_sorov_yarat_v1(bigint, bigint, bigint, text, bigint, bigint, bigint, text, text, integer, date, text, boolean, bigint, uuid) is 'Laboratoriya sinov so''rovi. versiya: tarix (t2_qator o''qilmaydi; faqat id va obyekt tegishliligi tekshiriladi).';
comment on function public.t2_lab_protokol_yukla_v1(bigint, bigint, bigint, bigint, text, bigint, bigint, text, text, jsonb, bigint[], bigint, text, uuid) is 'Laboratoriya protokolni o''zi yuklaydi. versiya: tarix (t2_qator o''qilmaydi; faqat id va obyekt tegishliligi tekshiriladi).';
comment on function public.t2_nazorat_aosr_stol_v1(bigint, bigint, bigint, text, integer) is 'Nazoratchi АОСР stoli. versiya: texnik (t2_qator o''qilmaydi; qo''riqchining blok skaneri keyingi izohlardagi t2_qator nomini ham ushlaydi).';

commit;
