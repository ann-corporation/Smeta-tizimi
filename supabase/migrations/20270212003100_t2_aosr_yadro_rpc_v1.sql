-- 20270212003100 - AOSR yadrosi: FUNKSIYALAR (003000 sxemasiga tayanadi). PTO talablari 1-6, 8.
-- Yangi RPC (hammasi SECURITY DEFINER, _t2_tomon_azo tekshiruvi ichida, faqat service_role):
--   t2_aosr_qoralama_v2        - ommaviy akt yaratish: AOSR / АУ (ustanovka) / sinov; seriya + qo'lda raqam; qator YOKI ИС varag'iga natural hajm bilan; bosqich
--   t2_aosr_tahrir_v1          - akt maydonlarini tahrirlash (dry_run), tuzilgan materiallar, komissiya
--   t2_aosr_seriya_yoz_v1 / t2_aosr_seriya_royxat_v1 - seriyalar (Фонтан №1-10, тех. пом. №1-16, MagicFun №1-4) va raqam bo'shliqlari
--   t2_aosr_shablon_yoz_v1     - obyekt/subpudratchi bo'yicha blank varianti + komissiya shabloni
--   t2_aosr_sinov_yoz_v1       - sinov akti maydonlari (Rраб, Rисп, ushlab turish, bosim tushishi, manometr, qiyoslash, natija) + asos AOSR/АУ
--   t2_aosr_ijro_bogla_v1 / t2_aosr_ijro_holat_v1 - akt <-> ИС varag'i havolasi va «qaysi ИС pozitsiyani qaysi aktlar yopgan» o'qish ko'rinishi
-- O'zgargan MAVJUD funksiyalar: t2_aosr_asos_qoralama_v1 (2-akt endi RAD ETILMAYDI: bosqich beriladi, imzolash tartibi trigger bilan);
--   t2_aosr_yoz_v2 (+tur 'ustanovka'; boshqa hech narsa). Pul/F-2/t2_qator/t2_kesh_* ga TEGILMAYDI. Rollback: ...003100.rollback.sql.
set local statement_timeout = '300s';

-- ───────────── Yordamchilar ─────────────
create or replace function public._t2_aosr_komissiya_norm_v1(p jsonb)
returns jsonb language plpgsql immutable set search_path = public, pg_temp as $$
declare e jsonb; v_out jsonb := '[]'::jsonb; k text;
begin
  if p is null or jsonb_typeof(p) <> 'array' then
    return jsonb_build_object('ok', false, 'code', 'KOMISSIYA_NOTOGRI', 'error', 'komissiya ro''yxat bo''lishi shart');
  end if;
  if jsonb_array_length(p) > 12 then
    return jsonb_build_object('ok', false, 'code', 'KOMISSIYA_KO_P', 'error', 'komissiya 12 a''zodan oshmasin');
  end if;
  for e in select x from jsonb_array_elements(p) x loop
    if jsonb_typeof(e) <> 'object' or coalesce(btrim(e->>'rol'), '') = '' or length(e->>'rol') > 40 then
      return jsonb_build_object('ok', false, 'code', 'KOMISSIYA_NOTOGRI', 'error', 'har a''zoda rol (<=40 belgi) majburiy');
    end if;
    for k in select jsonb_object_keys(e) loop
      if k not in ('rol', 'tashkilot', 'lavozim', 'fio') then
        return jsonb_build_object('ok', false, 'code', 'KOMISSIYA_NOTOGRI', 'error', 'komissiya a''zosida noma''lum maydon: ' || k);
      end if;
      if jsonb_typeof(e->k) not in ('string', 'null') or length(coalesce(e->>k, '')) > 200 then
        return jsonb_build_object('ok', false, 'code', 'KOMISSIYA_NOTOGRI', 'error', 'komissiya maydoni matn (<=200 belgi) bo''lsin: ' || k);
      end if;
    end loop;
    v_out := v_out || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('rol', btrim(e->>'rol'), 'tashkilot', nullif(btrim(coalesce(e->>'tashkilot', '')), ''),
      'lavozim', nullif(btrim(coalesce(e->>'lavozim', '')), ''), 'fio', nullif(btrim(coalesce(e->>'fio', '')), ''))));
  end loop;
  return jsonb_build_object('ok', true, 'v', v_out);
end $$;

-- Tuzilgan materiallar: [{nomi, marka, xarakteristika, soni, birlik}] -> jsonb + chop uchun matn (eski `materiallar` matn ustuni bilan mos)
create or replace function public._t2_aosr_materiallar_norm_v1(p jsonb)
returns jsonb language plpgsql immutable set search_path = public, pg_temp as $$
declare e jsonb; k text; v_out jsonb := '[]'::jsonb; v_txt text[] := '{}'; v_n text; v_m text; v_x text; v_s numeric; v_b text;
begin
  if p is null or jsonb_typeof(p) <> 'array' then
    return jsonb_build_object('ok', false, 'code', 'MATERIAL_NOTOGRI', 'error', 'materiallar ro''yxat (massiv) bo''lishi shart');
  end if;
  if jsonb_array_length(p) > 100 then
    return jsonb_build_object('ok', false, 'code', 'MATERIAL_KO_P', 'error', 'materiallar 100 tadan oshmasin');
  end if;
  for e in select x from jsonb_array_elements(p) x loop
    if jsonb_typeof(e) <> 'object' then
      return jsonb_build_object('ok', false, 'code', 'MATERIAL_NOTOGRI', 'error', 'material obyekt bo''lishi shart {nomi, marka, xarakteristika, soni, birlik}');
    end if;
    for k in select jsonb_object_keys(e) loop
      if k not in ('nomi', 'marka', 'xarakteristika', 'soni', 'birlik') then
        return jsonb_build_object('ok', false, 'code', 'MATERIAL_NOTOGRI', 'error', 'materialda noma''lum maydon: ' || k);
      end if;
    end loop;
    v_n := nullif(btrim(coalesce(e->>'nomi', '')), '');
    if v_n is null or length(v_n) > 300 then
      return jsonb_build_object('ok', false, 'code', 'MATERIAL_NOTOGRI', 'error', 'material nomi majburiy (<=300 belgi)');
    end if;
    v_m := nullif(btrim(coalesce(e->>'marka', '')), '');
    v_x := nullif(btrim(coalesce(e->>'xarakteristika', '')), '');
    v_b := nullif(btrim(coalesce(e->>'birlik', '')), '');
    if length(coalesce(v_m, '')) > 200 or length(coalesce(v_x, '')) > 500 or length(coalesce(v_b, '')) > 30 then
      return jsonb_build_object('ok', false, 'code', 'MATERIAL_NOTOGRI', 'error', 'marka <=200, xarakteristika <=500, birlik <=30 belgi: ' || v_n);
    end if;
    v_s := null;
    if e ? 'soni' and jsonb_typeof(e->'soni') <> 'null' then
      if jsonb_typeof(e->'soni') <> 'number' or (e->>'soni')::numeric < 0 then
        return jsonb_build_object('ok', false, 'code', 'MATERIAL_NOTOGRI', 'error', 'soni manfiy bo''lmagan raqam bo''lishi shart: ' || v_n);
      end if;
      v_s := (e->>'soni')::numeric;
    end if;
    v_out := v_out || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('nomi', v_n, 'marka', v_m, 'xarakteristika', v_x, 'soni', v_s, 'birlik', v_b)));
    v_txt := v_txt || (v_n || coalesce(', ' || v_m, '') || coalesce(', ' || v_x, '')
      || case when v_s is not null then ' - ' || trim_scale(v_s)::text || coalesce(' ' || v_b, '') else '' end);
  end loop;
  return jsonb_build_object('ok', true, 'v', v_out, 'matn', nullif(array_to_string(v_txt, '; '), ''));
end $$;

-- Seriyadagi keyingi raqam (faqat sof raqamli raqamlar hisobga olinadi: 1, 2, ... 4/1 kabilar o'tkazib yuboriladi)
create or replace function public._t2_aosr_keyingi_raqam_v1(p_seriya_id bigint)
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select (coalesce(max(a.raqam::integer), 0) + 1)::text
    from public.t2_aosr a where a.seriya_id = p_seriya_id and a.holat <> 'bekor' and a.raqam ~ '^\d{1,9}$'
$$;

create or replace function public._t2_aosr_log_oqi_v1(p_op uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select natija from public.t2_kompaniya_command_log where operation_id = p_op
$$;

-- ───────────── Seriyalar ─────────────
create or replace function public.t2_aosr_seriya_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_kod text, p_nom text,
  p_subpudratchi_nom text default null, p_tur text default null, p_izoh text default null, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; s public.t2_aosr_seriya; v_kod text := btrim(coalesce(p_kod, '')); v_nom text := btrim(coalesce(p_nom, '')); v_sub text := nullif(btrim(coalesce(p_subpudratchi_nom, '')), ''); v_r jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_KERAK', 'error', 'operation_id majburiy'); end if;
  v_prev := public._t2_aosr_log_oqi_v1(p_operation_id);
  if v_prev is not null then return v_prev; end if;
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  if v_kod = '' or length(v_kod) > 40 or v_nom = '' or length(v_nom) > 200 then
    return jsonb_build_object('ok', false, 'code', 'SERIYA_NOTOGRI', 'error', 'kod (<=40) va nom (<=200) majburiy');
  end if;
  if p_tur is not null and p_tur not in ('aosr', 'oraliq_qabul', 'sinov', 'ustanovka') then
    return jsonb_build_object('ok', false, 'code', 'TUR_NOTOGRI', 'error', 'tur: aosr|oraliq_qabul|sinov|ustanovka');
  end if;
  select * into s from public.t2_aosr_seriya where obyekt_id = p_obyekt_id and kod = v_kod for update;
  if found then
    if p_tur is distinct from s.tur and exists (select 1 from public.t2_aosr a where a.seriya_id = s.id and a.holat <> 'bekor' and p_tur is not null and a.tur <> p_tur) then
      return jsonb_build_object('ok', false, 'code', 'SERIYA_TUR', 'error', 'Seriyada boshqa turdagi aktlar bor - turni o''zgartirib bo''lmaydi');
    end if;
    update public.t2_aosr_seriya set nom = v_nom, subpudratchi_nom = coalesce(v_sub, subpudratchi_nom), tur = coalesce(p_tur, tur), izoh = coalesce(p_izoh, izoh), yangilandi = now() where id = s.id returning * into s;
  else
    insert into public.t2_aosr_seriya (kompaniya_id, obyekt_id, kod, nom, tur, subpudratchi_nom, izoh) values (p_kompaniya_id, p_obyekt_id, v_kod, v_nom, p_tur, v_sub, p_izoh) returning * into s;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'aosr_seriya_yoz', 'smeta', p_obyekt_id, format('seriya=%s nom=%s operation_id=%s', v_kod, v_nom, p_operation_id), 'actor:' || p_actor_id::text, null);
  v_r := jsonb_build_object('ok', true, 'seriya_id', s.id, 'kod', s.kod, 'nom', s.nom, 'tur', s.tur, 'subpudratchi_nom', s.subpudratchi_nom, 'keyingi_raqam', public._t2_aosr_keyingi_raqam_v1(s.id));
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'aosr_seriya_yoz_v1', v_r);
  return v_r;
end $$;

create or replace function public.t2_aosr_seriya_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  select coalesce(jsonb_agg(x order by x->>'kod'), '[]'::jsonb) into v from (
    select jsonb_build_object('seriya_id', s.id, 'kod', s.kod, 'nom', s.nom, 'tur', s.tur, 'subpudratchi_nom', s.subpudratchi_nom,
      'akt_soni', (select count(*) from public.t2_aosr a where a.seriya_id = s.id and a.holat <> 'bekor'),
      'ochiq_soni', (select count(*) from public.t2_aosr a where a.seriya_id = s.id and a.holat = 'yangi'),
      'eng_katta_raqam', (select max(a.raqam::integer) from public.t2_aosr a where a.seriya_id = s.id and a.holat <> 'bekor' and a.raqam ~ '^\d{1,9}$'),
      'keyingi_raqam', public._t2_aosr_keyingi_raqam_v1(s.id),
      'boshliqlar', (select coalesce(jsonb_agg(g order by g), '[]'::jsonb) from (
          select g from generate_series(1, least(coalesce((select max(a.raqam::integer) from public.t2_aosr a where a.seriya_id = s.id and a.holat <> 'bekor' and a.raqam ~ '^\d{1,9}$'), 0), 5000)) g
           where not exists (select 1 from public.t2_aosr a where a.seriya_id = s.id and a.holat <> 'bekor' and a.raqam = g::text) limit 100) q)) x
      from public.t2_aosr_seriya s where s.obyekt_id = p_obyekt_id and s.kompaniya_id = p_kompaniya_id) y;
  return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'seriyalar', v);
end $$;

-- ───────────── Blank + komissiya shabloni ─────────────
create or replace function public.t2_aosr_shablon_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_subpudratchi_nom text default null, p_blank_varianti text default null,
  p_komissiya jsonb default null, p_ochir boolean default false, p_qollash boolean default false, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_sub text := nullif(btrim(coalesce(p_subpudratchi_nom, '')), ''); sh public.t2_aosr_shablon; nm jsonb; v_kom jsonb; v_son integer := 0; v_ogoh jsonb := '[]'::jsonb; v_r jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_KERAK', 'error', 'operation_id majburiy'); end if;
  v_prev := public._t2_aosr_log_oqi_v1(p_operation_id);
  if v_prev is not null then return v_prev; end if;
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  if coalesce(p_ochir, false) then
    delete from public.t2_aosr_shablon where obyekt_id = p_obyekt_id and coalesce(subpudratchi_nom, '') = coalesce(v_sub, '');
    v_r := jsonb_build_object('ok', true, 'ochirildi', found, 'obyekt_id', p_obyekt_id, 'subpudratchi_nom', v_sub);
  else
    if p_blank_varianti is null or p_blank_varianti not in ('subpudratchili', 'subpudratchisiz') then
      return jsonb_build_object('ok', false, 'code', 'BLANK_NOTOGRI', 'error', 'blank_varianti: subpudratchili|subpudratchisiz');
    end if;
    nm := public._t2_aosr_komissiya_norm_v1(coalesce(p_komissiya, '[]'::jsonb));
    if (nm->>'ok')::boolean is not true then return nm; end if;
    v_kom := nm->'v';
    if p_blank_varianti = 'subpudratchili' and jsonb_array_length(v_kom) > 0 and not exists (select 1 from jsonb_array_elements(v_kom) x where x->>'rol' = 'subpudratchi') then
      v_ogoh := v_ogoh || jsonb_build_array('subpudratchili blankda komissiyada rol=subpudratchi a''zosi yo''q');
    end if;
    insert into public.t2_aosr_shablon (kompaniya_id, obyekt_id, subpudratchi_nom, blank_varianti, komissiya, kim)
      values (p_kompaniya_id, p_obyekt_id, v_sub, p_blank_varianti, v_kom, 'actor:' || p_actor_id::text)
      on conflict (obyekt_id, (coalesce(subpudratchi_nom, ''))) do update set blank_varianti = excluded.blank_varianti, komissiya = excluded.komissiya, kim = excluded.kim, yangilandi = now()
      returning * into sh;
    if coalesce(p_qollash, false) then
      -- faqat BO'SH komissiyali, hali ochiq ('yangi') aktlarga; mavjud tarkib bosilmaydi
      update public.t2_aosr a set komissiya = sh.komissiya, blank_varianti = sh.blank_varianti, versiya = a.versiya + 1, yangilandi = now(), kim = 'shablon:actor:' || p_actor_id::text
       where a.obyekt_id = p_obyekt_id and a.kompaniya_id = p_kompaniya_id and a.holat = 'yangi' and jsonb_array_length(a.komissiya) = 0
         and coalesce(a.subpudratchi_nom, '') = coalesce(v_sub, '');
      get diagnostics v_son = row_count;
    end if;
    v_r := jsonb_build_object('ok', true, 'shablon_id', sh.id, 'obyekt_id', p_obyekt_id, 'subpudratchi_nom', sh.subpudratchi_nom, 'blank_varianti', sh.blank_varianti,
      'komissiya', sh.komissiya, 'qollandi_aktlar', v_son, 'ogohlantirish', v_ogoh);
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'aosr_shablon_yoz', 'smeta', p_obyekt_id, format('sub=%s operation_id=%s', coalesce(v_sub, '-'), p_operation_id), 'actor:' || p_actor_id::text, null);
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'aosr_shablon_yoz_v1', v_r);
  return v_r;
end $$;

-- ───────────── Sinov aktlari ─────────────
-- Ichki: tur='sinov' akt uchun maydonlarni qo'shib saqlash (berilgan kalitlar yoziladi, qolganlari saqlanadi).
create or replace function public._t2_aosr_sinov_yoz_v1(p_kompaniya_id bigint, p_aosr_id bigint, p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.t2_aosr_sinov; k text; v_turi text; v_r1 numeric; v_r2 numeric; v_dq numeric; v_bt numeric; v_man text; v_qm date; v_nat text; v_bb text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    return jsonb_build_object('ok', false, 'code', 'SINOV_NOTOGRI', 'error', 'sinov obyekt bo''lishi shart');
  end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('sinov_turi', 'r_ishchi', 'r_sinov', 'bosim_birlik', 'ushlab_turish_daq', 'bosim_tushishi', 'manometr_no', 'qiyoslash_muddati', 'natija') then
      return jsonb_build_object('ok', false, 'code', 'SINOV_NOTOGRI', 'error', 'sinov maydoni noma''lum: ' || k);
    end if;
  end loop;
  select * into s from public.t2_aosr_sinov where aosr_id = p_aosr_id;
  v_turi := coalesce(case when p ? 'sinov_turi' then nullif(p->>'sinov_turi', '') else s.sinov_turi end, s.sinov_turi);
  if v_turi is null or v_turi not in ('gidravlik', 'pnevmatik', 'quvur_yuvish', 'kosa_suv_otkazmaslik', 'uskuna_alohida', 'kompleks', 'izolyatsiya_yerga_ulash') then
    return jsonb_build_object('ok', false, 'code', 'SINOV_TURI', 'error', 'sinov_turi: gidravlik|pnevmatik|quvur_yuvish|kosa_suv_otkazmaslik|uskuna_alohida|kompleks|izolyatsiya_yerga_ulash');
  end if;
  v_nat := case when p ? 'natija' then nullif(p->>'natija', '') else s.natija end;
  if v_nat is not null and v_nat not in ('ushladi', 'turmadi') then
    return jsonb_build_object('ok', false, 'code', 'SINOV_NATIJA', 'error', 'natija: ushladi|turmadi');
  end if;
  v_r1 := case when p ? 'r_ishchi' then nullif(p->>'r_ishchi', '')::numeric else s.r_ishchi end;
  v_r2 := case when p ? 'r_sinov' then nullif(p->>'r_sinov', '')::numeric else s.r_sinov end;
  v_dq := case when p ? 'ushlab_turish_daq' then nullif(p->>'ushlab_turish_daq', '')::numeric else s.ushlab_turish_daq end;
  v_bt := case when p ? 'bosim_tushishi' then nullif(p->>'bosim_tushishi', '')::numeric else s.bosim_tushishi end;
  v_man := case when p ? 'manometr_no' then nullif(btrim(p->>'manometr_no'), '') else s.manometr_no end;
  v_qm := case when p ? 'qiyoslash_muddati' then nullif(p->>'qiyoslash_muddati', '')::date else s.qiyoslash_muddati end;
  v_bb := coalesce(case when p ? 'bosim_birlik' then nullif(btrim(p->>'bosim_birlik'), '') else s.bosim_birlik end, 'MPa');
  if v_r1 is not null and v_r2 is not null and v_r2 < v_r1 then
    return jsonb_build_object('ok', false, 'code', 'SINOV_BOSIM', 'error', 'Rисп (sinov bosimi) Rраб (ishchi bosim) dan kichik bo''lmasin');
  end if;
  insert into public.t2_aosr_sinov (aosr_id, kompaniya_id, sinov_turi, r_ishchi, r_sinov, bosim_birlik, ushlab_turish_daq, bosim_tushishi, manometr_no, qiyoslash_muddati, natija)
    values (p_aosr_id, p_kompaniya_id, v_turi, v_r1, v_r2, v_bb, v_dq, v_bt, v_man, v_qm, v_nat)
    on conflict (aosr_id) do update set sinov_turi = excluded.sinov_turi, r_ishchi = excluded.r_ishchi, r_sinov = excluded.r_sinov, bosim_birlik = excluded.bosim_birlik,
      ushlab_turish_daq = excluded.ushlab_turish_daq, bosim_tushishi = excluded.bosim_tushishi, manometr_no = excluded.manometr_no,
      qiyoslash_muddati = excluded.qiyoslash_muddati, natija = excluded.natija, yangilandi = now();
  return jsonb_build_object('ok', true, 'aosr_id', p_aosr_id, 'sinov_turi', v_turi, 'natija', v_nat);
end $$;

create or replace function public.t2_aosr_sinov_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_aosr_id bigint, p_sinov jsonb, p_asos_aosr_id bigint default null, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_aosr; v_prev jsonb; r jsonb; v_asos public.t2_aosr; v_res jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_KERAK', 'error', 'operation_id majburiy'); end if;
  v_prev := public._t2_aosr_log_oqi_v1(p_operation_id);
  if v_prev is not null then return v_prev; end if;
  select * into a from public.t2_aosr where id = p_aosr_id and kompaniya_id = p_kompaniya_id for update;
  if not found or a.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi'); end if;
  if a.tur <> 'sinov' then return jsonb_build_object('ok', false, 'code', 'TUR_SINOV_EMAS', 'error', 'Faqat tur=sinov aktlarga sinov maydonlari yoziladi'); end if;
  if a.holat = 'tasdiqlangan' then return jsonb_build_object('ok', false, 'code', 'TASDIQLANGAN', 'error', 'Tasdiqlangan aktning sinov maydonlari o''zgarmaydi'); end if;
  if exists (select 1 from public.t2_tomon_taqdim q where q.manba_jadval = 't2_aosr' and q.manba_id = p_aosr_id and q.holat in ('yuborilgan', 'ko_rilmoqda')) then
    return jsonb_build_object('ok', false, 'code', 'TAQDIMDA', 'error', 'Akt qarshi tomonga yuborilgan, qaror kutilmoqda - avval qaytarib oling');
  end if;
  if p_asos_aosr_id is not null then
    select * into v_asos from public.t2_aosr where id = p_asos_aosr_id and obyekt_id = a.obyekt_id and kompaniya_id = p_kompaniya_id and holat <> 'bekor' and tur in ('aosr', 'ustanovka');
    if not found then return jsonb_build_object('ok', false, 'code', 'ASOS_YOQ', 'error', 'Asos akt (АОСР/АУ) shu obyektda topilmadi: ' || p_asos_aosr_id); end if;
    update public.t2_aosr set asos_aosr_id = p_asos_aosr_id, versiya = versiya + 1, yangilandi = now() where id = p_aosr_id;
  end if;
  if p_sinov is not null then
    r := public._t2_aosr_sinov_yoz_v1(p_kompaniya_id, p_aosr_id, p_sinov);
    if (r->>'ok')::boolean is not true then return r; end if;
  end if;
  v_res := jsonb_build_object('ok', true, 'aosr_id', p_aosr_id, 'asos_aosr_id', coalesce(p_asos_aosr_id, a.asos_aosr_id), 'sinov', (select to_jsonb(s) - 'kompaniya_id' from public.t2_aosr_sinov s where s.aosr_id = p_aosr_id));
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'aosr_sinov_yoz_v1', v_res);
  return v_res;
end $$;

-- ───────────── Ijro sxemasi (ИС) bog'i ─────────────
create or replace function public._t2_aosr_ijro_bogla_v1(p_kompaniya_id bigint, p_obyekt_id bigint, p_aosr_id bigint, p_bog jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare e jsonb; v_kod text; v_nom text; v_poz text; v_hn numeric; v_b text; v_vid bigint; v_son integer := 0; v_chiq integer := 0;
begin
  if p_bog is null or jsonb_typeof(p_bog) <> 'array' or jsonb_array_length(p_bog) = 0 or jsonb_array_length(p_bog) > 200 then
    return jsonb_build_object('ok', false, 'code', 'BOG_KERAK', 'error', '1 dan 200 tagacha ИС bog''i bering');
  end if;
  for e in select x from jsonb_array_elements(p_bog) x loop
    v_kod := nullif(btrim(coalesce(e->>'varaq_kod', '')), '');
    if jsonb_typeof(e) <> 'object' or v_kod is null or length(v_kod) > 40 then
      return jsonb_build_object('ok', false, 'code', 'BOG_NOTOGRI', 'error', 'varaq_kod majburiy (masalan ИС-ТХ-1)');
    end if;
    v_nom := nullif(btrim(coalesce(e->>'varaq_nom', '')), '');
    v_poz := nullif(btrim(coalesce(e->>'pozitsiya', '')), '');
    if length(coalesce(v_poz, '')) > 100 then return jsonb_build_object('ok', false, 'code', 'BOG_NOTOGRI', 'error', 'pozitsiya <=100 belgi'); end if;
    v_hn := null;
    if e ? 'hajm_natural' and jsonb_typeof(e->'hajm_natural') <> 'null' then
      if jsonb_typeof(e->'hajm_natural') <> 'number' or (e->>'hajm_natural')::numeric < 0 then
        return jsonb_build_object('ok', false, 'code', 'HAJM_NOTOGRI', 'error', 'hajm_natural manfiy bo''lmagan raqam bo''lishi shart: ' || v_kod);
      end if;
      v_hn := (e->>'hajm_natural')::numeric;
    end if;
    v_b := nullif(btrim(coalesce(e->>'birlik', '')), '');
    if length(coalesce(v_b, '')) > 30 then return jsonb_build_object('ok', false, 'code', 'BOG_NOTOGRI', 'error', 'birlik <=30 belgi'); end if;
    if coalesce((e->>'ochir')::boolean, false) then
      delete from public.t2_aosr_ijro_bog b using public.t2_aosr_ijro_varaq v
       where b.aosr_id = p_aosr_id and v.id = b.varaq_id and v.obyekt_id = p_obyekt_id and v.kod = v_kod and coalesce(b.pozitsiya, '') = coalesce(v_poz, '');
      if found then v_chiq := v_chiq + 1; end if;
      continue;
    end if;
    insert into public.t2_aosr_ijro_varaq (kompaniya_id, obyekt_id, kod, nom) values (p_kompaniya_id, p_obyekt_id, v_kod, v_nom)
      on conflict (obyekt_id, kod) do update set nom = coalesce(excluded.nom, public.t2_aosr_ijro_varaq.nom)
      returning id into v_vid;
    insert into public.t2_aosr_ijro_bog (aosr_id, varaq_id, kompaniya_id, pozitsiya, hajm_natural, birlik) values (p_aosr_id, v_vid, p_kompaniya_id, v_poz, v_hn, v_b)
      on conflict (aosr_id, varaq_id, (coalesce(pozitsiya, ''))) do update set hajm_natural = excluded.hajm_natural, birlik = excluded.birlik;
    v_son := v_son + 1;
  end loop;
  return jsonb_build_object('ok', true, 'aosr_id', p_aosr_id, 'saqlandi', v_son, 'olib_tashlandi', v_chiq);
end $$;

create or replace function public.t2_aosr_ijro_bogla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aosr_id bigint, p_bog jsonb, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_aosr; v_prev jsonb; r jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_KERAK', 'error', 'operation_id majburiy'); end if;
  v_prev := public._t2_aosr_log_oqi_v1(p_operation_id);
  if v_prev is not null then return v_prev; end if;
  select * into a from public.t2_aosr where id = p_aosr_id and kompaniya_id = p_kompaniya_id and holat <> 'bekor' for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi'); end if;
  if a.holat = 'tasdiqlangan' then return jsonb_build_object('ok', false, 'code', 'TASDIQLANGAN', 'error', 'Tasdiqlangan aktning ИС bog''i o''zgarmaydi'); end if;
  r := public._t2_aosr_ijro_bogla_v1(p_kompaniya_id, a.obyekt_id, p_aosr_id, p_bog);
  if (r->>'ok')::boolean is true then
    insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'aosr_ijro_bogla_v1', r);
  end if;
  return r;
end $$;

-- O'qish: har ИС varag'i/pozitsiyasini qaysi aktlar yopgan (yopilgan = 'qogoz'|'tasdiqlangan')
create or replace function public.t2_aosr_ijro_holat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_varaq_kod text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  select coalesce(jsonb_agg(x order by x->>'kod'), '[]'::jsonb) into v from (
    select jsonb_build_object('varaq_id', w.id, 'kod', w.kod, 'nom', w.nom,
      'akt_soni', count(distinct a.id) filter (where a.id is not null),
      'yopilgan_soni', count(distinct a.id) filter (where a.holat in ('qogoz', 'tasdiqlangan')),
      'ochiq_soni', count(distinct a.id) filter (where a.holat = 'yangi'),
      'pozitsiyalar', (select coalesce(jsonb_agg(pz order by pz->>'pozitsiya'), '[]'::jsonb) from (
          select jsonb_build_object('pozitsiya', b2.pozitsiya, 'hajm_natural', sum(b2.hajm_natural), 'birlik', max(b2.birlik),
            'yopilgan_hajm_natural', sum(b2.hajm_natural) filter (where a2.holat in ('qogoz', 'tasdiqlangan')),
            'aktlar', jsonb_agg(jsonb_build_object('aosr_id', a2.id, 'raqam', a2.raqam, 'tur', a2.tur, 'holat', a2.holat, 'hajm_natural', b2.hajm_natural) order by a2.id)) pz
            from public.t2_aosr_ijro_bog b2 join public.t2_aosr a2 on a2.id = b2.aosr_id and a2.holat <> 'bekor'
           where b2.varaq_id = w.id group by b2.pozitsiya) pq)) x
      from public.t2_aosr_ijro_varaq w
      left join public.t2_aosr_ijro_bog b on b.varaq_id = w.id
      left join public.t2_aosr a on a.id = b.aosr_id and a.holat <> 'bekor'
     where w.obyekt_id = p_obyekt_id and w.kompaniya_id = p_kompaniya_id and (p_varaq_kod is null or w.kod = p_varaq_kod)
     group by w.id) y;
  return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'varaqlar', v);
end $$;

-- ───────────── Tahrir (dry_run) ─────────────
create or replace function public.t2_aosr_tahrir_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_aosr_id bigint, p_maydon jsonb, p_kutilgan_versiya integer default null,
  p_dry_run boolean default true, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  a public.t2_aosr; v_dry boolean := coalesce(p_dry_run, true); v_prev jsonb; m jsonb := '{}'::jsonb; k text; nm jsonb; v_ser public.t2_aosr_seriya; v_serid bigint;
  v_old jsonb; v_new jsonb; v_diff jsonb := '{}'::jsonb; v_mat_txt text; v_kom jsonb; v_asos public.t2_aosr; v_res jsonb; v_hasser boolean := false;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, case when v_dry then 'korish' else 'taqdim' end);
  if not v_dry then
    if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_KERAK', 'error', 'operation_id majburiy'); end if;
    v_prev := public._t2_aosr_log_oqi_v1(p_operation_id);
    if v_prev is not null then return v_prev; end if;
  end if;
  if p_maydon is null or jsonb_typeof(p_maydon) <> 'object' or p_maydon = '{}'::jsonb then
    return jsonb_build_object('ok', false, 'code', 'MAYDON_KERAK', 'error', 'p_maydon: o''zgartiriladigan maydonlar obyekti');
  end if;
  select * into a from public.t2_aosr where id = p_aosr_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi'); end if;
  if a.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'BEKOR', 'error', 'Bekor qilingan akt tahrirlanmaydi'); end if;
  if a.holat = 'tasdiqlangan' then return jsonb_build_object('ok', false, 'code', 'TASDIQLANGAN', 'error', 'Tasdiqlangan akt muzlagan - tahrirlanmaydi'); end if;
  if exists (select 1 from public.t2_tomon_taqdim q where q.manba_jadval = 't2_aosr' and q.manba_id = p_aosr_id and q.holat in ('yuborilgan', 'ko_rilmoqda')) then
    return jsonb_build_object('ok', false, 'code', 'TAQDIMDA', 'error', 'Akt qarshi tomonga yuborilgan, qaror kutilmoqda - avval qaytarib oling');
  end if;
  if p_kutilgan_versiya is not null and p_kutilgan_versiya <> a.versiya then
    return jsonb_build_object('ok', false, 'code', 'VERSIYA', 'sabab', 'versiya', 'bordagi_versiya', a.versiya, 'siz_yuborgan', p_kutilgan_versiya, 'error', 'Akt boshqa joyda o''zgargan - qayta o''qing');
  end if;
  for k in select jsonb_object_keys(p_maydon) loop
    if k not in ('ish_nomi', 'ish_tavsifi', 'materiallar', 'loyiha_hujjati', 'loyiha_tashkiloti', 'keyingi_ishlar', 'chetlanishlar', 'boshlanish_sana', 'tugash_sana',
                 'sana', 'komissiya', 'blank_varianti', 'raqam', 'seriya', 'subpudratchi_nom', 'asos_aosr_id', 'izoh', 'bajarilgan') then
      return jsonb_build_object('ok', false, 'code', 'MAYDON_NOMA_LUM', 'error', 'Tahrir qilinmaydigan/noma''lum maydon: ' || k);
    end if;
    if k in ('ish_nomi', 'ish_tavsifi', 'loyiha_hujjati', 'loyiha_tashkiloti', 'keyingi_ishlar', 'chetlanishlar', 'izoh', 'bajarilgan', 'raqam', 'subpudratchi_nom', 'seriya', 'blank_varianti', 'boshlanish_sana', 'tugash_sana', 'sana') then
      if jsonb_typeof(p_maydon->k) not in ('string', 'null') or length(coalesce(p_maydon->>k, '')) > 8000 then
        return jsonb_build_object('ok', false, 'code', 'MAYDON_NOTOGRI', 'error', 'Maydon matn (<=8000 belgi) bo''lishi shart: ' || k);
      end if;
    end if;
  end loop;
  m := p_maydon;
  if m ? 'blank_varianti' and (m->>'blank_varianti' is null or m->>'blank_varianti' not in ('subpudratchili', 'subpudratchisiz')) then
    return jsonb_build_object('ok', false, 'code', 'BLANK_NOTOGRI', 'error', 'blank_varianti: subpudratchili|subpudratchisiz');
  end if;
  if m ? 'ish_nomi' and nullif(btrim(coalesce(m->>'ish_nomi', '')), '') is null then
    return jsonb_build_object('ok', false, 'code', 'ISH_NOMI_KERAK', 'error', 'ish_nomi bo''sh bo''lmasin');
  end if;
  if m ? 'komissiya' then
    nm := public._t2_aosr_komissiya_norm_v1(m->'komissiya');
    if (nm->>'ok')::boolean is not true then return nm; end if;
    m := jsonb_set(m, '{komissiya}', nm->'v');
  end if;
  v_mat_txt := null;
  if m ? 'materiallar' then
    if jsonb_typeof(m->'materiallar') = 'array' then
      nm := public._t2_aosr_materiallar_norm_v1(m->'materiallar');
      if (nm->>'ok')::boolean is not true then return nm; end if;
      m := jsonb_set(m, '{materiallar}', nm->'v');
      v_mat_txt := nm->>'matn';
    elsif jsonb_typeof(m->'materiallar') not in ('string', 'null') then
      return jsonb_build_object('ok', false, 'code', 'MATERIAL_NOTOGRI', 'error', 'materiallar massiv yoki matn bo''lsin');
    end if;
  end if;
  if m ? 'asos_aosr_id' and jsonb_typeof(m->'asos_aosr_id') <> 'null' then
    if jsonb_typeof(m->'asos_aosr_id') <> 'number' then return jsonb_build_object('ok', false, 'code', 'ASOS_YOQ', 'error', 'asos_aosr_id raqam bo''lsin'); end if;
    select * into v_asos from public.t2_aosr where id = (m->>'asos_aosr_id')::bigint and obyekt_id = a.obyekt_id and kompaniya_id = p_kompaniya_id and holat <> 'bekor' and tur in ('aosr', 'ustanovka') and id <> a.id;
    if not found or a.tur <> 'sinov' then
      return jsonb_build_object('ok', false, 'code', 'ASOS_YOQ', 'error', 'asos faqat sinov akti uchun va shu obyektdagi АОСР/АУ bo''lishi shart');
    end if;
  end if;
  v_serid := a.seriya_id;
  if m ? 'seriya' then
    v_hasser := true;
    if m->>'seriya' is null then v_serid := null;
    else
      select * into v_ser from public.t2_aosr_seriya where obyekt_id = a.obyekt_id and kod = btrim(m->>'seriya');
      if not found then return jsonb_build_object('ok', false, 'code', 'SERIYA_YOQ', 'error', 'Seriya topilmadi: ' || (m->>'seriya')); end if;
      if v_ser.tur is not null and v_ser.tur <> a.tur then
        return jsonb_build_object('ok', false, 'code', 'SERIYA_TUR', 'error', format('Seriya %s turi %s, akt turi %s', v_ser.kod, v_ser.tur, a.tur));
      end if;
      v_serid := v_ser.id;
    end if;
  end if;
  -- farq (eski -> yangi): faqat haqiqatan o'zgargan maydonlar
  v_old := to_jsonb(a);
  for k in select jsonb_object_keys(m) loop
    if k = 'seriya' then
      v_new := to_jsonb((select kod from public.t2_aosr_seriya where id = v_serid));
      v_old := to_jsonb((select kod from public.t2_aosr_seriya where id = a.seriya_id));
    elsif k = 'materiallar' then
      v_new := m->'materiallar'; v_old := case when a.materiallar_json is not null then a.materiallar_json else to_jsonb(a.materiallar) end;
    else
      v_new := m->k; v_old := to_jsonb(a) -> k;
    end if;
    if coalesce(v_new, 'null'::jsonb) is distinct from coalesce(v_old, 'null'::jsonb) then
      v_diff := v_diff || jsonb_build_object(k, jsonb_build_object('eski', v_old, 'yangi', v_new));
    end if;
  end loop;
  if v_dry then
    return jsonb_build_object('ok', true, 'dry_run', true, 'aosr_id', a.id, 'versiya', a.versiya, 'ozgaradi', v_diff, 'ozgargan_soni', (select count(*) from jsonb_object_keys(v_diff)));
  end if;
  select * into a from public.t2_aosr where id = p_aosr_id for update;
  if a.versiya is distinct from coalesce(p_kutilgan_versiya, a.versiya) then
    return jsonb_build_object('ok', false, 'code', 'VERSIYA', 'sabab', 'versiya', 'bordagi_versiya', a.versiya, 'error', 'Akt boshqa joyda o''zgargan - qayta o''qing');
  end if;
  if v_diff = '{}'::jsonb then
    v_res := jsonb_build_object('ok', true, 'dry_run', false, 'aosr_id', a.id, 'versiya', a.versiya, 'ozgaradi', v_diff, 'ozgargan_soni', 0);
  else
    begin
      update public.t2_aosr set
        ish_nomi          = case when m ? 'ish_nomi' then btrim(m->>'ish_nomi') else ish_nomi end,
        ish_tavsifi       = case when m ? 'ish_tavsifi' then m->>'ish_tavsifi' else ish_tavsifi end,
        loyiha_hujjati    = case when m ? 'loyiha_hujjati' then m->>'loyiha_hujjati' else loyiha_hujjati end,
        loyiha_tashkiloti = case when m ? 'loyiha_tashkiloti' then m->>'loyiha_tashkiloti' else loyiha_tashkiloti end,
        keyingi_ishlar    = case when m ? 'keyingi_ishlar' then m->>'keyingi_ishlar' else keyingi_ishlar end,
        chetlanishlar     = case when m ? 'chetlanishlar' then m->>'chetlanishlar' else chetlanishlar end,
        izoh              = case when m ? 'izoh' then m->>'izoh' else izoh end,
        bajarilgan        = case when m ? 'bajarilgan' then m->>'bajarilgan' else bajarilgan end,
        boshlanish_sana   = case when m ? 'boshlanish_sana' then (m->>'boshlanish_sana')::date else boshlanish_sana end,
        tugash_sana       = case when m ? 'tugash_sana' then (m->>'tugash_sana')::date else tugash_sana end,
        sana              = case when m ? 'sana' then (m->>'sana')::date else sana end,
        komissiya         = case when m ? 'komissiya' then m->'komissiya' else komissiya end,
        blank_varianti    = case when m ? 'blank_varianti' then m->>'blank_varianti' else blank_varianti end,
        raqam             = case when m ? 'raqam' then nullif(btrim(m->>'raqam'), '') else raqam end,
        subpudratchi_nom  = case when m ? 'subpudratchi_nom' then nullif(btrim(coalesce(m->>'subpudratchi_nom', '')), '') else subpudratchi_nom end,
        asos_aosr_id      = case when m ? 'asos_aosr_id' then nullif(m->>'asos_aosr_id', '')::bigint else asos_aosr_id end,
        seriya_id         = case when v_hasser then v_serid else seriya_id end,
        materiallar       = case when m ? 'materiallar' then case when jsonb_typeof(m->'materiallar') = 'array' then v_mat_txt else m->>'materiallar' end else materiallar end,
        materiallar_json  = case when m ? 'materiallar' then case when jsonb_typeof(m->'materiallar') = 'array' then m->'materiallar' else null end else materiallar_json end,
        versiya = versiya + 1, yangilandi = now(), kim = 'tahrir:actor:' || p_actor_id::text
       where id = p_aosr_id;
    exception
      when unique_violation then
        return jsonb_build_object('ok', false, 'code', 'RAQAM_BAND', 'error', 'Bu raqam shu seriyada/obyektda allaqachon bor: ' || coalesce(m->>'raqam', a.raqam, ''));
    end;
    perform public.t2_audit_yoz(p_kompaniya_id, 'aosr_tahrir', 'smeta', a.obyekt_id, format('aosr=%s maydonlar=%s operation_id=%s', a.id, (select string_agg(x, ',') from jsonb_object_keys(v_diff) x), p_operation_id), 'actor:' || p_actor_id::text, null);
    v_res := jsonb_build_object('ok', true, 'dry_run', false, 'aosr_id', a.id, 'versiya', a.versiya + 1, 'ozgaradi', v_diff, 'ozgargan_soni', (select count(*) from jsonb_object_keys(v_diff)));
  end if;
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'aosr_tahrir_v1', v_res);
  return v_res;
exception
  when invalid_datetime_format or datetime_field_overflow then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI', 'error', 'Sana noto''g''ri (YYYY-MM-DD)');
  when check_violation then
    if sqlerrm like 'AOSR_SANA%' then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI', 'error', sqlerrm); end if;
    raise;
end $$;

-- ───────────── Ommaviy qoralama v2 (AOSR / АУ / sinov) ─────────────
create or replace function public.t2_aosr_qoralama_v2(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_aktlar jsonb, p_operation_id uuid, p_kim text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  e jsonb; v_i integer := 0; v_op uuid; v_tur text; v_ser public.t2_aosr_seriya; v_sh public.t2_aosr_shablon; v_raqam text; v_pref text; v_n integer; v_id bigint; r jsonb;
  v_q bigint; v_bos integer; v_blank text; v_sub text; v_kom jsonb; v_matj jsonb; v_matt text; v_asos bigint; v_nom text; v_bogel jsonb; h record; nm jsonb; v_akt jsonb;
  v_yar jsonb := '[]'::jsonb; v_otk jsonb := '[]'::jsonb; v_ogoh jsonb := '[]'::jsonb; v_kod text;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_KERAK', 'error', 'operation_id majburiy'); end if;
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  if p_aktlar is null or jsonb_typeof(p_aktlar) <> 'array' or jsonb_array_length(p_aktlar) = 0 or jsonb_array_length(p_aktlar) > 100 then
    return jsonb_build_object('ok', false, 'code', 'AKT_KERAK', 'error', '1 dan 100 tagacha akt bering');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_aosr_raqam:' || p_obyekt_id::text, 0));
  for e in select x from jsonb_array_elements(p_aktlar) x loop
    v_i := v_i + 1;
    v_op := md5(p_operation_id::text || ':' || v_i::text)::uuid;
    if exists (select 1 from public.t2_aosr where operation_id = v_op) then
      v_otk := v_otk || jsonb_build_object('idx', v_i, 'sabab', 'allaqachon');
      continue;
    end if;
    begin
      if jsonb_typeof(e) <> 'object' then raise exception 'ELEMENT_NOTOGRI: akt obyekt bo''lishi shart'; end if;
      v_ser := null; v_sh := null; v_q := null; v_asos := null; v_matj := null; v_matt := null; v_bos := null;
      select null::bigint as qator_id, null::text as tur, null::text as kod, null::text as nom, null::numeric as fakt_hajm, null::text as ota_tur into h;
      -- seriya
      v_kod := nullif(btrim(coalesce(e->>'seriya', '')), '');
      if v_kod is not null then
        select * into v_ser from public.t2_aosr_seriya where obyekt_id = p_obyekt_id and kod = v_kod;
        if not found then raise exception 'SERIYA_YOQ: seriya topilmadi: %', v_kod; end if;
      end if;
      v_tur := coalesce(nullif(e->>'tur', ''), v_ser.tur, 'aosr');
      if v_tur not in ('aosr', 'oraliq_qabul', 'sinov', 'ustanovka') then raise exception 'TUR_NOTOGRI: tur noto''g''ri: %', v_tur; end if;
      if v_ser.tur is not null and v_ser.tur <> v_tur then raise exception 'SERIYA_TUR: seriya % turi %, akt turi %', v_ser.kod, v_ser.tur, v_tur; end if;
      v_sub := coalesce(nullif(btrim(coalesce(e->>'subpudratchi_nom', '')), ''), v_ser.subpudratchi_nom);
      -- shablon: (obyekt, subpudratchi) -> (obyekt)
      select * into v_sh from public.t2_aosr_shablon where obyekt_id = p_obyekt_id and coalesce(subpudratchi_nom, '') = coalesce(v_sub, '');
      if not found and v_sub is not null then
        select * into v_sh from public.t2_aosr_shablon where obyekt_id = p_obyekt_id and subpudratchi_nom is null;
      end if;
      v_blank := coalesce(nullif(e->>'blank_varianti', ''), v_sh.blank_varianti, case when v_sub is not null then 'subpudratchili' else 'subpudratchisiz' end);
      if v_blank not in ('subpudratchili', 'subpudratchisiz') then raise exception 'BLANK_NOTOGRI: blank_varianti noto''g''ri'; end if;
      if e ? 'komissiya' then
        nm := public._t2_aosr_komissiya_norm_v1(e->'komissiya');
        if (nm->>'ok')::boolean is not true then raise exception '%: %', nm->>'code', nm->>'error'; end if;
        v_kom := nm->'v';
      else v_kom := coalesce(v_sh.komissiya, '[]'::jsonb); end if;
      if e ? 'materiallar' then
        if jsonb_typeof(e->'materiallar') = 'array' then
          nm := public._t2_aosr_materiallar_norm_v1(e->'materiallar');
          if (nm->>'ok')::boolean is not true then raise exception '%: %', nm->>'code', nm->>'error'; end if;
          v_matj := nm->'v'; v_matt := nm->>'matn';
        else v_matt := e->>'materiallar'; end if;
      end if;
      -- qator (svodka pozitsiyasi / ish)
      if e ? 'qator_id' and jsonb_typeof(e->'qator_id') <> 'null' then
        if jsonb_typeof(e->'qator_id') <> 'number' then raise exception 'QATOR_NOTOGRI: qator_id raqam bo''lsin'; end if;
        v_q := (e->>'qator_id')::bigint;
        select hh.qator_id, hh.tur, hh.kod, hh.nom, hh.fakt_hajm, p.tur as ota_tur into h
          from public.t2_qator_holat hh left join public.t2_qator p on p.id = hh.ota_id
         where hh.qator_id = v_q and hh.obyekt_id = p_obyekt_id and hh.versiya_holat = 'faol';
        if not found or h.tur = 'rz' then raise exception 'QATOR_YOQ: qator shu obyektning joriy smetasida topilmadi: %', v_q; end if;
        if h.tur in ('rs', 'mat', 'ob') and h.ota_tur = 'bl' then raise exception 'RESURS_QATORI: АОSR ishga bog''lanadi, resursga emas: %', v_q; end if;
      end if;
      v_nom := left(coalesce(nullif(btrim(coalesce(e->>'ish_nomi', '')), ''), nullif(btrim(coalesce(h.nom, '')), ''), nullif(btrim(coalesce(h.kod, '')), '')), 300);
      if v_nom is null then raise exception 'ISH_NOMI_KERAK: ish_nomi (yoki qator_id) majburiy'; end if;
      -- sinov -> asos akt
      if e ? 'asos_aosr_id' and jsonb_typeof(e->'asos_aosr_id') = 'number' then
        v_asos := (e->>'asos_aosr_id')::bigint;
      elsif jsonb_typeof(e->'asos') = 'object' then
        select a.id into v_asos from public.t2_aosr a left join public.t2_aosr_seriya s2 on s2.id = a.seriya_id
         where a.obyekt_id = p_obyekt_id and a.holat <> 'bekor' and a.raqam = btrim(e->'asos'->>'raqam')
           and (nullif(btrim(coalesce(e->'asos'->>'seriya', '')), '') is null or s2.kod = btrim(e->'asos'->>'seriya'))
         order by a.id desc limit 1;
        if v_asos is null then raise exception 'ASOS_YOQ: asos akt topilmadi: %', e->'asos'; end if;
      end if;
      if v_asos is not null then
        if v_tur <> 'sinov' then raise exception 'ASOS_FAQAT_SINOV: asos faqat sinov akti uchun'; end if;
        if not exists (select 1 from public.t2_aosr a where a.id = v_asos and a.obyekt_id = p_obyekt_id and a.holat <> 'bekor' and a.tur in ('aosr', 'ustanovka')) then
          raise exception 'ASOS_YOQ: asos АОСР/АУ shu obyektda topilmadi: %', v_asos;
        end if;
      end if;
      if v_tur = 'sinov' and coalesce(jsonb_typeof(e->'sinov'), '') <> 'object' then raise exception 'SINOV_KERAK: sinov aktiga sinov {sinov_turi, ...} maydonlari majburiy'; end if;
      -- raqam
      v_raqam := nullif(btrim(coalesce(e->>'raqam', '')), '');
      if v_raqam is null then
        if v_ser.id is not null then v_raqam := public._t2_aosr_keyingi_raqam_v1(v_ser.id);
        else
          v_pref := case v_tur when 'aosr' then 'A' when 'ustanovka' then 'AU' when 'sinov' then 'S' else 'OQ' end;
          select coalesce(max((substring(a.raqam from '^' || v_pref || '-(\d+)$'))::integer), 0) + 1 into v_n from public.t2_aosr a where a.obyekt_id = p_obyekt_id and a.tur = v_tur and a.seriya_id is null;
          v_raqam := v_pref || '-' || lpad(v_n::text, 4, '0');
        end if;
      end if;
      if length(v_raqam) > 40 then raise exception 'RAQAM_NOTOGRI: raqam <=40 belgi'; end if;
      if exists (select 1 from public.t2_aosr a where a.holat <> 'bekor' and a.raqam = v_raqam and ((v_ser.id is not null and a.seriya_id = v_ser.id) or (v_ser.id is null and a.seriya_id is null and a.obyekt_id = p_obyekt_id and a.tur = v_tur))) then
        raise exception 'RAQAM_BAND: raqam % %da allaqachon bor', v_raqam, case when v_ser.id is not null then 'seriyada ' || v_ser.kod else 'obyektda' end;
      end if;
      insert into public.t2_aosr (kompaniya_id, obyekt_id, tur, raqam, sana, ish_nomi, ish_tavsifi, boshlanish_sana, tugash_sana, blank_varianti, loyiha_tashkiloti, loyiha_hujjati,
          materiallar, materiallar_json, chetlanishlar, keyingi_ishlar, komissiya, izoh, holat, operation_id, manba, kim, seriya_id, subpudratchi_nom, asos_aosr_id)
        values (p_kompaniya_id, p_obyekt_id, v_tur, v_raqam, nullif(e->>'sana', '')::date, v_nom, e->>'ish_tavsifi', nullif(e->>'boshlanish_sana', '')::date, nullif(e->>'tugash_sana', '')::date,
          v_blank, e->>'loyiha_tashkiloti', e->>'loyiha_hujjati', v_matt, v_matj, e->>'chetlanishlar', e->>'keyingi_ishlar', v_kom, e->>'izoh', 'yangi', v_op, 'mcp',
          coalesce(p_kim, 'qoralama_v2'), v_ser.id, v_sub, v_asos)
        returning id into v_id;
      v_bos := null;
      if v_q is not null then
        select greatest(coalesce(max(b.bosqich), 0), count(*)::integer) + 1 into v_bos from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat <> 'bekor'
         where b.qator_id = v_q and b.aosr_id <> v_id;
        if e ? 'bosqich' and jsonb_typeof(e->'bosqich') = 'number' then v_bos := (e->>'bosqich')::integer; end if;
        v_bogel := jsonb_strip_nulls(jsonb_build_object('qator_id', v_q, 'hajm', e->'hajm', 'hajm_natural', e->'hajm_natural', 'birlik', e->'birlik', 'jami_natural', e->'jami_natural'));
        r := public.t2_aosr_bog_hajm_v1(p_actor_id, p_kompaniya_id, v_id, jsonb_build_array(v_bogel), null);
        if (r->>'ok')::boolean is not true then raise exception '%: %', coalesce(r->>'code', 'BOG_XATO'), coalesce(r->>'error', r::text); end if;
        update public.t2_aosr_bog set bosqich = v_bos where aosr_id = v_id and qator_id = v_q;
        if exists (select 1 from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat = 'yangi' where b.qator_id = v_q and b.aosr_id <> v_id and (b.bosqich < v_bos or b.bosqich is null)) then
          v_ogoh := v_ogoh || jsonb_build_object('idx', v_i, 'qator_id', v_q, 'ogohlantirish', 'avvalgi bosqich akti hali yopilmagan: bu aktni imzolash/tasdiqlash avvalgisi yopilgach mumkin');
        end if;
      end if;
      if jsonb_typeof(e->'sxema') = 'array' then
        r := public._t2_aosr_ijro_bogla_v1(p_kompaniya_id, p_obyekt_id, v_id, e->'sxema');
        if (r->>'ok')::boolean is not true then raise exception '%: %', coalesce(r->>'code', 'SXEMA_XATO'), coalesce(r->>'error', r::text); end if;
      end if;
      if v_tur = 'sinov' then
        r := public._t2_aosr_sinov_yoz_v1(p_kompaniya_id, v_id, e->'sinov');
        if (r->>'ok')::boolean is not true then raise exception '%: %', coalesce(r->>'code', 'SINOV_XATO'), coalesce(r->>'error', r::text); end if;
        if v_asos is null then v_ogoh := v_ogoh || jsonb_build_object('idx', v_i, 'ogohlantirish', 'sinov akti АОСР/АУ ga bog''lanmagan (asos yo''q) - yopishdan oldin asos kerak'); end if;
      end if;
      v_akt := jsonb_strip_nulls(jsonb_build_object('idx', v_i, 'aosr_id', v_id, 'tur', v_tur, 'raqam', v_raqam, 'seriya', v_ser.kod, 'qator_id', v_q, 'bosqich', v_bos,
        'blank_varianti', v_blank, 'asos_aosr_id', v_asos, 'komissiya_soni', jsonb_array_length(v_kom)));
      v_yar := v_yar || jsonb_build_array(v_akt);
    exception when others then
      v_otk := v_otk || jsonb_build_array(jsonb_build_object('idx', v_i, 'sabab',
        case when sqlerrm ~ '^[A-Z][A-Z_]{2,40}: ' then substring(sqlerrm from '^([A-Z][A-Z_]{2,40}): ') when sqlstate = '23505' then 'RAQAM_BAND' else 'XATO_' || sqlstate end,
        'tafsilot', left(sqlerrm, 400)));
    end;
  end loop;
  return jsonb_build_object('ok', true, 'yaratildi', v_yar, 'otkazildi', v_otk, 'ogohlantirish', v_ogoh);
end $$;

-- ───────────── Bosqich (ketma-ketlik) va sinov qo'riqchisi ─────────────
-- Keyingi bosqich akti avvalgisi yopilmaguncha imzolanmaydi/tasdiqlanmaydi (qoralamani ochish mumkin).
create or replace function public._t2_aosr_bosqich_qorovul_v1() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare v_prev record; s public.t2_aosr_sinov;
begin
  if new.holat in ('tasdiqlangan', 'qogoz') and old.holat is distinct from new.holat then
    select a2.id, a2.raqam, b.qator_id into v_prev
      from public.t2_aosr_bog b
      join public.t2_aosr_bog b2 on b2.qator_id = b.qator_id and b2.aosr_id <> b.aosr_id
      join public.t2_aosr a2 on a2.id = b2.aosr_id and a2.holat = 'yangi'
     where b.aosr_id = new.id and b.bosqich is not null and (b2.bosqich < b.bosqich or (b2.bosqich is null and b2.aosr_id < b.aosr_id))
     order by coalesce(b2.bosqich, 0), b2.aosr_id limit 1;
    if found then
      raise exception 'AOSR_BOSQICH_KETMA: avvalgi bosqich akti (%, id %) hali yopilmagan - qator % bo''yicha keyingi aktni undan oldin yopib bo''lmaydi', v_prev.raqam, v_prev.id, v_prev.qator_id using errcode = '23514';
    end if;
    select * into s from public.t2_aosr_sinov where aosr_id = new.id;
    if found then
      if s.natija is distinct from 'ushladi' then
        raise exception 'SINOV_NATIJA_USHLAMADI: sinov natijasi "ushladi" emas (%) - akt yopilmaydi', coalesce(s.natija, 'kiritilmagan') using errcode = '23514';
      end if;
      if new.asos_aosr_id is null then
        raise exception 'SINOV_ASOS_YOQ: sinov akti АОСР/АУ ga bog''lanmagan - yopishdan oldin asos akt kerak' using errcode = '23514';
      end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists t2_aosr_bosqich_qorovul on public.t2_aosr;
create trigger t2_aosr_bosqich_qorovul before update of holat on public.t2_aosr for each row execute function public._t2_aosr_bosqich_qorovul_v1();

-- ───────────── Mavjud funksiyalar: t2_aosr_yoz_v2 (+ustanovka) ─────────────
create or replace function public.t2_aosr_yoz_v2(p_kompaniya_id bigint, p_obyekt_id bigint, p_malumot jsonb, p_id bigint default null, p_kutilgan_versiya integer default null, p_operation_id uuid default null, p_kim text default null)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare
  v_komp bigint; v_bordagi integer; v_holat text; v_id bigint; m jsonb := coalesce(p_malumot, '{}'::jsonb);
  v_komissiya jsonb;
begin
  select kompaniya_id into v_komp from t2_obyekt where id = p_obyekt_id;
  if v_komp is null or v_komp <> p_kompaniya_id then
    return jsonb_build_object('ok', false, 'error', 'Obyekt bu kompaniyaga tegishli emas');
  end if;
  if m ? 'tur' and (m->>'tur') not in ('aosr', 'oraliq_qabul', 'sinov', 'ustanovka') then
    return jsonb_build_object('ok', false, 'error', 'tur noto''g''ri');
  end if;
  if m ? 'blank_varianti' and (m->>'blank_varianti') not in ('subpudratchili', 'subpudratchisiz') then
    return jsonb_build_object('ok', false, 'error', 'blank_varianti noto''g''ri');
  end if;
  if m ? 'holat' and (m->>'holat') not in ('yangi', 'tasdiqlangan', 'qogoz') then
    return jsonb_build_object('ok', false, 'error', 'holat noto''g''ri (bekor — alohida amal)');
  end if;
  -- «tasdiqlangan» yozuvchining o'zi bilan QO'YILMAYDI: faqat qarshi tomon qarori (t2_tomon_qaror_v1) o'rnatadi.
  -- Qog'ozda imzolangan bo'lsa — holat = 'qogoz'. (Mavjud tasdiqlangan aktni o'zgarishsiz saqlash mumkin — pastda.)
  if p_id is null and m ? 'holat' and (m->>'holat') = 'tasdiqlangan' then
    return jsonb_build_object('ok', false, 'code', 'TASDIQ_BOSHQA_TOMON',
      'error', 'Tasdiqlangan holatni faqat qarshi tomon qarori o''rnatadi (qog''ozda imzolangan bo''lsa — "qogoz")');
  end if;
  v_komissiya := case when m ? 'komissiya' then m->'komissiya' else null end;
  if v_komissiya is not null and jsonb_typeof(v_komissiya) <> 'array' then
    return jsonb_build_object('ok', false, 'error', 'komissiya ro''yxat bo''lishi shart');
  end if;

  if p_id is not null then
    select versiya, holat into v_bordagi, v_holat from t2_aosr where id = p_id and obyekt_id = p_obyekt_id for update;
    if v_bordagi is null then
      return jsonb_build_object('ok', false, 'error', 'Akt topilmadi');
    end if;
    if p_kutilgan_versiya is null or p_kutilgan_versiya <> v_bordagi then
      return jsonb_build_object('ok', false, 'sabab', 'versiya',
        'bordagi_versiya', v_bordagi, 'siz_yuborgan', p_kutilgan_versiya);
    end if;
    if m ? 'holat' and (m->>'holat') = 'tasdiqlangan' and v_holat is distinct from 'tasdiqlangan' then
      return jsonb_build_object('ok', false, 'code', 'TASDIQ_BOSHQA_TOMON',
        'error', 'Tasdiqlangan holatni faqat qarshi tomon qarori o''rnatadi (qog''ozda imzolangan bo''lsa — "qogoz")');
    end if;
    -- Qarshi tomonga yuborilgan va qaror kutilayotgan akt tahrirlanmaydi (butunlik xeshi buzilmasin): avval qaytarib oling.
    if exists (select 1 from t2_tomon_taqdim q where q.manba_jadval = 't2_aosr' and q.manba_id = p_id and q.holat in ('yuborilgan','ko_rilmoqda')) then
      return jsonb_build_object('ok', false, 'code', 'TAQDIMDA',
        'error', 'Akt qarshi tomonga yuborilgan, qaror kutilmoqda — tahrirlashdan oldin yuborishni qaytarib oling');
    end if;
    update t2_aosr set
      tur               = case when m ? 'tur' then m->>'tur' else tur end,
      raqam             = case when m ? 'raqam' then nullif(m->>'raqam', '') else raqam end,
      sana              = case when m ? 'sana' then (m->>'sana')::date else sana end,
      ish_nomi          = case when m ? 'ish_nomi' then m->>'ish_nomi' else ish_nomi end,
      ish_tavsifi       = case when m ? 'ish_tavsifi' then m->>'ish_tavsifi' else ish_tavsifi end,
      boshlanish_sana   = case when m ? 'boshlanish_sana' then (m->>'boshlanish_sana')::date else boshlanish_sana end,
      tugash_sana       = case when m ? 'tugash_sana' then (m->>'tugash_sana')::date else tugash_sana end,
      bajarilgan        = case when m ? 'bajarilgan' then m->>'bajarilgan' else bajarilgan end,
      blank_varianti    = case when m ? 'blank_varianti' then m->>'blank_varianti' else blank_varianti end,
      loyiha_tashkiloti = case when m ? 'loyiha_tashkiloti' then m->>'loyiha_tashkiloti' else loyiha_tashkiloti end,
      loyiha_hujjati    = case when m ? 'loyiha_hujjati' then m->>'loyiha_hujjati' else loyiha_hujjati end,
      materiallar       = case when m ? 'materiallar' then m->>'materiallar' else materiallar end,
      chetlanishlar     = case when m ? 'chetlanishlar' then m->>'chetlanishlar' else chetlanishlar end,
      keyingi_ishlar    = case when m ? 'keyingi_ishlar' then m->>'keyingi_ishlar' else keyingi_ishlar end,
      komissiya         = coalesce(v_komissiya, komissiya),
      izoh              = case when m ? 'izoh' then m->>'izoh' else izoh end,
      holat             = case when m ? 'holat' then m->>'holat' else holat end,
      versiya = versiya + 1, yangilandi = now()
    where id = p_id;
    return jsonb_build_object('ok', true, 'id', p_id, 'versiya', v_bordagi + 1, 'takror', false);
  end if;

  if p_operation_id is null then
    return jsonb_build_object('ok', false, 'error', 'operation_id majburiy');
  end if;
  select id into v_id from t2_aosr where operation_id = p_operation_id;
  if v_id is not null then
    return jsonb_build_object('ok', true, 'id', v_id, 'takror', true);
  end if;

  insert into t2_aosr (kompaniya_id, obyekt_id, tur, raqam, sana, ish_nomi, ish_tavsifi,
    boshlanish_sana, tugash_sana, bajarilgan, blank_varianti, loyiha_tashkiloti, loyiha_hujjati,
    materiallar, chetlanishlar, keyingi_ishlar, komissiya, izoh, holat, operation_id, manba, kim)
  values (v_komp, p_obyekt_id, coalesce(m->>'tur', 'aosr'), nullif(m->>'raqam', ''), (m->>'sana')::date,
    m->>'ish_nomi', m->>'ish_tavsifi', (m->>'boshlanish_sana')::date, (m->>'tugash_sana')::date,
    m->>'bajarilgan', coalesce(m->>'blank_varianti', 'subpudratchisiz'), m->>'loyiha_tashkiloti',
    m->>'loyiha_hujjati', m->>'materiallar', m->>'chetlanishlar', m->>'keyingi_ishlar',
    coalesce(v_komissiya, '[]'::jsonb), m->>'izoh', coalesce(m->>'holat', 'yangi'),
    p_operation_id, 'frontend', p_kim)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'versiya', 1, 'takror', false);
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'Bu obyektda shu raqamli akt allaqachon bor');
  when invalid_datetime_format or datetime_field_overflow then
    return jsonb_build_object('ok', false, 'error', 'Sana noto''g''ri');
end;
$function$;

-- ───────────── Mavjud: t2_aosr_asos_qoralama_v1 - 2-akt endi rad etilmaydi (bosqich) ─────────────
drop function if exists public.t2_aosr_asos_qoralama_v1(bigint, bigint, bigint, bigint[], uuid, text, jsonb, boolean);
create or replace function public.t2_aosr_asos_qoralama_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_qator_ids bigint[], p_operation_id uuid, p_kim text default null,
  p_hajm jsonb default null, p_parallel boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_q bigint; h record; v_op uuid; v_id bigint; r jsonb; v_taklif numeric; v_n integer; v_raqam text; v_nom text; en jsonb;
  poz public.t2_aosr_pozitsiya; v_hn numeric; v_rem numeric; v_rs numeric; v_ochiq record; v_b text; v_used numeric; v_bos integer;
  v_yar jsonb := '[]'::jsonb; v_otk jsonb := '[]'::jsonb; v_ogoh jsonb := '[]'::jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');
  if p_operation_id is null then
    return jsonb_build_object('ok', false, 'code', 'OPERATION_KERAK', 'error', 'operation_id majburiy');
  end if;
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  if coalesce(array_length(p_qator_ids, 1), 0) = 0 or array_length(p_qator_ids, 1) > 200 then
    return jsonb_build_object('ok', false, 'code', 'QATOR_KERAK', 'error', '1 dan 200 tagacha qator tanlang');
  end if;
  if p_hajm is not null and jsonb_typeof(p_hajm) <> 'object' then
    return jsonb_build_object('ok', false, 'code', 'HAJM_NOTOGRI', 'error', 'p_hajm {"<qator_id>": {hajm_natural, birlik, jami_natural, hajm}} ko''rinishida bo''lsin');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_aosr_raqam:' || p_obyekt_id::text, 0));
  for v_q in select distinct x from unnest(p_qator_ids) x order by x loop
    v_op := md5(p_operation_id::text || ':' || v_q::text)::uuid;
    if exists (select 1 from public.t2_aosr where operation_id = v_op) then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'allaqachon');
      continue;
    end if;
    select hh.qator_id, hh.tur, hh.kod, hh.nom, hh.fakt_hajm, p.tur as ota_tur into h
      from public.t2_qator_holat hh
      left join public.t2_qator p on p.id = hh.ota_id
     where hh.qator_id = v_q and hh.obyekt_id = p_obyekt_id and hh.versiya_holat = 'faol';
    if not found or h.tur = 'rz' then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'qator_yoq'); continue;
    end if;
    if h.tur in ('rs', 'mat', 'ob') and h.ota_tur = 'bl' then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'resurs_qatori'); continue;   -- АОСР ishga bog'lanadi, resursga emas
    end if;
    if coalesce(h.fakt_hajm, 0) <= 0 then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'fakt_yoq'); continue;
    end if;
    en := coalesce(p_hajm -> v_q::text, '{}'::jsonb);
    if jsonb_typeof(en) <> 'object' then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'hajm_notogri'); continue;
    end if;
    v_b := nullif(btrim(coalesce(en->>'birlik', '')), '');
    if en ? 'jami_natural' and jsonb_typeof(en->'jami_natural') = 'number' then
      r := public._t2_aosr_pozitsiya_belgila_v1(p_kompaniya_id, v_q, (en->>'jami_natural')::numeric, v_b);
      if (r->>'ok')::boolean is not true then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'jami_notogri', 'tafsilot', r->>'error'); continue;
      end if;
    end if;
    -- bosqich: ikkinchi va keyingi aktlar RAD ETILMAYDI. Avvalgi akt yopilmagan bo'lsa - ogohlantirish; imzolash tartibi trigger bilan (AOSR_BOSQICH_KETMA).
    select a.id, a.raqam into v_ochiq from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat = 'yangi'
     where b.qator_id = v_q order by a.id limit 1;
    if found then
      v_ogoh := v_ogoh || jsonb_build_object('qator_id', v_q, 'ogohlantirish', 'keyingi bosqich: avvalgi akt yopilmaguncha bu aktni imzolab/tasdiqlab bo''lmaydi', 'aosr_id', v_ochiq.id, 'raqam', v_ochiq.raqam);
    end if;
    select greatest(coalesce(max(b.bosqich), 0), count(*)::integer) + 1 into v_bos from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat <> 'bekor' where b.qator_id = v_q;
    v_hn := null; v_b := null;
    select * into poz from public.t2_aosr_pozitsiya where qator_id = v_q;
    if found then
      if nullif(btrim(coalesce(en->>'birlik', '')), '') is not null and lower(btrim(en->>'birlik')) <> lower(poz.birlik) then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'birlik_nomos', 'birlik', poz.birlik); continue;
      end if;
      v_used := public._t2_aosr_natural_ishlatilgan_v1(v_q);
      v_rem := poz.jami_natural - v_used;
      if v_rem <= 0 then v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'qoplangan'); continue; end if;
      if jsonb_typeof(en->'hajm_natural') = 'number' then v_hn := (en->>'hajm_natural')::numeric; else v_hn := v_rem; end if;
      if v_hn <= 0 then v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'hajm_notogri'); continue; end if;
      if v_hn > v_rem then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'natural_ortiqcha', 'qoldiq_natural', v_rem, 'birlik', poz.birlik, 'sorandi', v_hn); continue;
      end if;
      v_rs := h.fakt_hajm - public._t2_aosr_ulush_ishlatilgan_v1(v_q);
      v_taklif := least(round(v_hn / poz.jami_natural * h.fakt_hajm, 6), greatest(v_rs, 0));
      v_b := poz.birlik;
    else
      if jsonb_typeof(en->'hajm_natural') = 'number' then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'pozitsiya_jami_yoq', 'tafsilot', 'jami_natural (+birlik) bering'); continue;
      end if;
      v_taklif := h.fakt_hajm - public._t2_aosr_ulush_ishlatilgan_v1(v_q);
      if v_taklif <= 0.000001 then
        v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'qoplangan'); continue;
      end if;
      if jsonb_typeof(en->'hajm') = 'number' then
        if (en->>'hajm')::numeric <= 0 or (en->>'hajm')::numeric > v_taklif then
          v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'hajm_ortiqcha', 'qoldiq', v_taklif); continue;
        end if;
        v_taklif := (en->>'hajm')::numeric;
      end if;
    end if;
    select coalesce(max((substring(a.raqam from '^A-(\d+)$'))::integer), 0) + 1 into v_n from public.t2_aosr a where a.obyekt_id = p_obyekt_id and a.tur = 'aosr';
    v_raqam := 'A-' || lpad(v_n::text, 4, '0');
    v_nom := left(coalesce(nullif(btrim(h.nom), ''), nullif(btrim(h.kod), ''), 'qator ' || v_q::text), 300);
    r := public.t2_aosr_yoz_v2(p_kompaniya_id, p_obyekt_id,
           jsonb_build_object('tur', 'aosr', 'raqam', v_raqam, 'ish_nomi', v_nom, 'sana', current_date,
                              'izoh', 'avto: slichitelniy asosi (hajm fakt jurnalidan taklif qilingan)'),
           null, null, v_op, coalesce(p_kim, 'slichitelniy'));
    if r is null or coalesce((r->>'ok')::boolean, false) is not true then
      v_otk := v_otk || jsonb_build_object('qator_id', v_q, 'sabab', 'yozilmadi', 'tafsilot', left(coalesce(r::text, ''), 300)); continue;
    end if;
    v_id := (r->>'id')::bigint;
    insert into public.t2_aosr_bog (aosr_id, qator_id, kompaniya_id, hajm, hajm_natural, birlik, bosqich) values (v_id, v_q, p_kompaniya_id, v_taklif, v_hn, v_b, v_bos)
      on conflict (aosr_id, qator_id) do update set hajm = excluded.hajm, hajm_natural = excluded.hajm_natural, birlik = excluded.birlik, bosqich = excluded.bosqich;
    v_yar := v_yar || jsonb_strip_nulls(jsonb_build_object('qator_id', v_q, 'aosr_id', v_id, 'raqam', v_raqam, 'hajm', v_taklif, 'bosqich', v_bos,
                'hajm_natural', v_hn, 'birlik', v_b, 'qoldiq_natural', case when v_hn is null then null else v_rem - v_hn end));
  end loop;
  return jsonb_build_object('ok', true, 'yaratildi', v_yar, 'otkazildi', v_otk, 'ogohlantirish', v_ogoh);
end $$;

-- ───────────── Ruxsatlar: faqat service_role (shlyuz) ─────────────
do $$
declare f text;
begin
  foreach f in array array[
    '_t2_aosr_komissiya_norm_v1(jsonb)', '_t2_aosr_materiallar_norm_v1(jsonb)', '_t2_aosr_keyingi_raqam_v1(bigint)', '_t2_aosr_log_oqi_v1(uuid)',
    '_t2_aosr_sinov_yoz_v1(bigint,bigint,jsonb)', '_t2_aosr_ijro_bogla_v1(bigint,bigint,bigint,jsonb)', '_t2_aosr_bosqich_qorovul_v1()',
    't2_aosr_seriya_yoz_v1(bigint,bigint,bigint,text,text,text,text,text,uuid)', 't2_aosr_seriya_royxat_v1(bigint,bigint,bigint)',
    't2_aosr_shablon_yoz_v1(bigint,bigint,bigint,text,text,jsonb,boolean,boolean,uuid)',
    't2_aosr_sinov_yoz_v1(bigint,bigint,bigint,jsonb,bigint,uuid)', 't2_aosr_ijro_bogla_v1(bigint,bigint,bigint,jsonb,uuid)',
    't2_aosr_ijro_holat_v1(bigint,bigint,bigint,text)', 't2_aosr_tahrir_v1(bigint,bigint,bigint,jsonb,integer,boolean,uuid)',
    't2_aosr_qoralama_v2(bigint,bigint,bigint,jsonb,uuid,text)', 't2_aosr_yoz_v2(bigint,bigint,jsonb,bigint,integer,uuid,text)',
    't2_aosr_asos_qoralama_v1(bigint,bigint,bigint,bigint[],uuid,text,jsonb,boolean)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
