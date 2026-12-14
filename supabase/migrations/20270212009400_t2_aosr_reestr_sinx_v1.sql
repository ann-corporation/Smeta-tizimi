-- 20270212009400 - AOSR: Google «Akt generator» REYESTR bilan sinxron (PTO talabi 9) + reestr ko'rinishida sinov maydonlari.
-- Qo'shiladi (faqat qo'shimcha):
--   t2_aosr.generator_akt_id / generator_holat / generator_sinx - generator ACT_ID, COMM_STATUS va oxirgi sinxron vaqti (nullable, default yo'q -> metadata-only ALTER);
--   noyob indeks (kompaniya_id, generator_akt_id) - bitta generator akti bitta QURAI aktiga bog'lanadi;
--   t2_aosr_reestr_v2: OXIRIGA `sinov` (jsonb, t2_aosr_sinov qatori), `generator_akt_id`, `generator_holat` ustunlari (mavjud ustunlar o'zgarmaydi);
--   _t2_aosr_sana_matn_v1(text) - 'yyyy-mm-dd' / 'dd.mm.yyyy' sana; bo'sh joy («____.____.2026») -> null;
--   t2_aosr_reestr_sinx_v1(...) - REYESTR qatorlari -> QURAI aktlari (dry_run standart true).
-- USTUVORLIK (ziddiyatda QURAI yutadi): generator faqat BO'SH maydonlarni to'ldiradi (boshlanish/tugash sanasi, PDF havola), bog'laydi (ACT_ID)
--   va COMM_STATUS ni saqlaydi. QURAI da qiymat bor va generatordagidan farq qilsa - yozilmaydi, `farqlar` da ko'rsatiladi.
--   Holat: faqat «Подписано обеими сторонами» + QURAI holati 'yangi' -> 'qogoz' (qog'ozda imzolangan); boshqa holatlar (tasdiqlangan, bekor) o'zgarmaydi;
--   mavjud qo'riqchilar (sana, bosqich, sinov natijasi) ishlaydi - rad etilsa ziddiyat sifatida qaytadi. Tasdiqlangan yoki qarshi tomonga yuborilgan
--   aktlarga tegilmaydi. `p_yarat=true` bo'lsa topilmagan qatorlar mavjud t2_aosr_qoralama_v2 orqali QORALAMA ('yangi') bo'lib ochiladi.
-- Pul, F-2, t2_qator, t2_kesh_* ga TEGILMAYDI. Og'irlik: bitta chaqiruv <=2000 qator; har qator 1-2 indeksli o'qish; yozish faqat o'zgarganda
--   (IS DISTINCT FROM). Rollback: ...009400.rollback.sql.
set local statement_timeout = '120s';

alter table public.t2_aosr
  add column if not exists generator_akt_id text,
  add column if not exists generator_holat text,
  add column if not exists generator_sinx timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 't2_aosr_generator_akt_id_check' and conrelid = 'public.t2_aosr'::regclass) then
    alter table public.t2_aosr add constraint t2_aosr_generator_akt_id_check check (generator_akt_id is null or (btrim(generator_akt_id) <> '' and length(generator_akt_id) <= 80));
  end if;
  if not exists (select 1 from pg_constraint where conname = 't2_aosr_generator_holat_check' and conrelid = 'public.t2_aosr'::regclass) then
    alter table public.t2_aosr add constraint t2_aosr_generator_holat_check check (generator_holat is null or generator_holat in
      ('Не отправлено', 'Отправлено подрядчиком', 'Подписано подрядчиком', 'Подписано заказчиком', 'Подписано обеими сторонами', 'Возврат на доработку'));
  end if;
end $$;

create unique index if not exists t2_aosr_generator_akt_uq on public.t2_aosr (kompaniya_id, generator_akt_id) where generator_akt_id is not null;

-- Reestr ko'rinishi: 20270212003000 dagi ta'rif + OXIRIGA 3 ustun (create or replace faqat qo'shishga ruxsat beradi).
create or replace view public.t2_aosr_reestr_v2 as
 select a.id, a.kompaniya_id, a.obyekt_id, o.nom as obyekt, a.tur, a.raqam, a.sana, a.ish_nomi, a.ish_tavsifi,
        a.boshlanish_sana, a.tugash_sana, a.bajarilgan, a.blank_varianti, a.loyiha_tashkiloti, a.loyiha_hujjati,
        a.materiallar, a.chetlanishlar, a.keyingi_ishlar, a.komissiya, a.pdf_url, a.izoh, a.holat, a.versiya,
        a.yaratildi, a.yangilandi,
        (select count(*) from public.t2_aosr_bog b where b.aosr_id = a.id) as boglangan_ish_soni,
        (select count(*) from public.t2_lab_protokol_bog pb join public.t2_lab_protokol p on p.id = pb.protokol_id and p.holat <> 'bekor' where pb.aosr_id = a.id) as protokol_soni,
        a.seriya_id, sr.kod as seriya_kod, sr.nom as seriya_nom, a.subpudratchi_nom, a.asos_aosr_id, a.materiallar_json,
        (select to_jsonb(s) - 'kompaniya_id' - 'aosr_id' from public.t2_aosr_sinov s where s.aosr_id = a.id) as sinov,
        a.generator_akt_id, a.generator_holat
   from public.t2_aosr a
   join public.t2_obyekt o on o.id = a.obyekt_id
   left join public.t2_aosr_seriya sr on sr.id = a.seriya_id;

-- 'yyyy-mm-dd[...]' yoki 'dd.mm.yyyy' -> date; bo'sh/to'ldirish chizig'i/noto'g'ri sana -> null (xato emas).
create or replace function public._t2_aosr_sana_matn_v1(p text)
returns date language plpgsql immutable set search_path = public, pg_temp as $$
declare s text := btrim(coalesce(p, '')); m text[];
begin
  if s ~ '^\d{4}-\d{2}-\d{2}' then
    return make_date(substr(s, 1, 4)::int, substr(s, 6, 2)::int, substr(s, 9, 2)::int);
  end if;
  m := regexp_match(s, '^(\d{1,2})\.(\d{1,2})\.(\d{4})$');
  if m is not null then return make_date(m[3]::int, m[2]::int, m[1]::int); end if;
  return null;
exception when others then
  return null;
end $$;

create or replace function public.t2_aosr_reestr_sinx_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_qatorlar jsonb,
  p_yarat boolean default false, p_dry_run boolean default true, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_dry boolean := coalesce(p_dry_run, true); v_prev jsonb; e jsonb; v_i integer := 0;
  v_gid text; v_raqam text; v_hol text; v_ser text; v_serid bigint; v_nom text; v_bosh date; v_tug date; v_pdf text; v_n integer;
  a public.t2_aosr; v_ids bigint[]; v_oz jsonb; v_fq jsonb; v_kontent boolean; v_yangi_hol text;
  v_bog jsonb := '[]'::jsonb; v_farq jsonb := '[]'::jsonb; v_zid jsonb := '[]'::jsonb; v_top jsonb := '[]'::jsonb; v_yarat jsonb := '[]'::jsonb;
  v_n_bog integer := 0; v_n_yang integer := 0; v_n_farq integer := 0; v_n_zid integer := 0; v_n_top integer := 0; v_n_yar integer := 0; v_n_oz integer := 0;
  v_korilgan text[] := '{}'; v_chunk jsonb; v_cidx integer[]; r jsonb; x jsonb; v_k integer; v_res jsonb;
  c_holatlar constant text[] := array['Не отправлено', 'Отправлено подрядчиком', 'Подписано подрядчиком', 'Подписано заказчиком', 'Подписано обеими сторонами', 'Возврат на доработку'];
  c_lim constant integer := 200;  -- javobdagi har ro'yxat uchun ko'rsatiladigan elementlar (sonlar to'liq)
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, case when v_dry then 'korish' else 'taqdim' end);
  if not v_dry then
    if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_KERAK', 'error', 'operation_id majburiy'); end if;
    v_prev := public._t2_aosr_log_oqi_v1(p_operation_id);
    if v_prev is not null then return v_prev; end if;
  end if;
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) = 0 or jsonb_array_length(p_qatorlar) > 2000 then
    return jsonb_build_object('ok', false, 'code', 'QATOR_KERAK', 'error', '1 dan 2000 tagacha REYESTR qatori bering');
  end if;
  if not v_dry then perform pg_advisory_xact_lock(hashtextextended('t2_aosr_raqam:' || p_obyekt_id::text, 0)); end if;

  for e in select x0 from jsonb_array_elements(p_qatorlar) x0 loop
    v_i := v_i + 1;
    if jsonb_typeof(e) <> 'object' then
      v_n_zid := v_n_zid + 1; if v_n_zid <= c_lim then v_zid := v_zid || jsonb_build_object('idx', v_i, 'sabab', 'QATOR_NOTOGRI'); end if;
      continue;
    end if;
    v_gid := nullif(btrim(coalesce(e->>'act_id', '')), '');
    v_raqam := nullif(btrim(coalesce(e->>'act_number', '')), '');
    v_hol := nullif(btrim(coalesce(e->>'comm_status', '')), '');
    v_ser := nullif(btrim(coalesce(e->>'seriya', '')), '');
    v_nom := nullif(btrim(coalesce(e->>'work_name', '')), '');
    v_bosh := public._t2_aosr_sana_matn_v1(e->>'start_date');
    v_tug := public._t2_aosr_sana_matn_v1(e->>'end_date');
    v_pdf := nullif(btrim(coalesce(e->>'pdf_url', '')), '');
    if v_pdf is not null and (v_pdf !~ '^https://[^\s]+$' or length(v_pdf) > 1000) then v_pdf := null; end if;
    if (v_gid is not null and length(v_gid) > 80) or (v_raqam is not null and length(v_raqam) > 40) or (v_hol is not null and not (v_hol = any (c_holatlar))) then
      v_n_zid := v_n_zid + 1; if v_n_zid <= c_lim then v_zid := v_zid || jsonb_build_object('idx', v_i, 'act_id', v_gid, 'raqam', v_raqam, 'sabab', 'QATOR_NOTOGRI',
        'tafsilot', 'act_id <=80, act_number <=40, comm_status generatorning 6 qiymatidan biri'); end if;
      continue;
    end if;
    if v_gid is null and v_raqam is null then
      v_n_zid := v_n_zid + 1; if v_n_zid <= c_lim then v_zid := v_zid || jsonb_build_object('idx', v_i, 'sabab', 'ID_YOQ', 'tafsilot', 'act_id yoki act_number kerak'); end if;
      continue;
    end if;
    if v_gid is not null then
      if v_gid = any (v_korilgan) then
        v_n_zid := v_n_zid + 1; if v_n_zid <= c_lim then v_zid := v_zid || jsonb_build_object('idx', v_i, 'act_id', v_gid, 'sabab', 'TAKROR_ACT_ID'); end if;
        continue;
      end if;
      v_korilgan := v_korilgan || v_gid;
    end if;
    v_serid := null;
    if v_ser is not null then
      select id into v_serid from public.t2_aosr_seriya where obyekt_id = p_obyekt_id and kod = v_ser;
      if v_serid is null then
        v_n_zid := v_n_zid + 1; if v_n_zid <= c_lim then v_zid := v_zid || jsonb_build_object('idx', v_i, 'act_id', v_gid, 'raqam', v_raqam, 'sabab', 'SERIYA_YOQ', 'tafsilot', v_ser); end if;
        continue;
      end if;
    end if;

    -- 1) ACT_ID bo'yicha (allaqachon bog'langan)
    a := null;
    if v_gid is not null then
      select * into a from public.t2_aosr where kompaniya_id = p_kompaniya_id and generator_akt_id = v_gid;
      if found and a.obyekt_id <> p_obyekt_id then
        v_n_zid := v_n_zid + 1; if v_n_zid <= c_lim then v_zid := v_zid || jsonb_build_object('idx', v_i, 'act_id', v_gid, 'aosr_id', a.id, 'sabab', 'BOSHQA_OBYEKT'); end if;
        continue;
      end if;
    end if;
    -- 2) raqam bo'yicha (shu obyektda, bekor emas; seriya berilsa - shu seriyada)
    if a.id is null and v_raqam is not null then
      select array_agg(t.id order by t.id) into v_ids from public.t2_aosr t
       where t.obyekt_id = p_obyekt_id and t.holat <> 'bekor' and t.raqam = v_raqam and (v_serid is null or t.seriya_id = v_serid);
      v_n := coalesce(array_length(v_ids, 1), 0);
      if v_n > 1 then
        v_n_zid := v_n_zid + 1; if v_n_zid <= c_lim then v_zid := v_zid || jsonb_build_object('idx', v_i, 'act_id', v_gid, 'raqam', v_raqam, 'sabab', 'KOP_MOS',
          'aosr_ids', to_jsonb(v_ids), 'tafsilot', 'bir nechta akt shu raqamda - qatorga seriya bering'); end if;
        continue;
      elsif v_n = 1 then
        select * into a from public.t2_aosr where id = v_ids[1];
        if a.generator_akt_id is not null and v_gid is not null and a.generator_akt_id <> v_gid then
          v_n_zid := v_n_zid + 1; if v_n_zid <= c_lim then v_zid := v_zid || jsonb_build_object('idx', v_i, 'act_id', v_gid, 'raqam', v_raqam, 'aosr_id', a.id,
            'sabab', 'BOSHQA_ACT_ID', 'tafsilot', 'QURAI akti boshqa generator aktiga bog''langan'); end if;
          continue;
        end if;
      end if;
    end if;

    -- 3) topilmadi
    if a.id is null then
      v_n_top := v_n_top + 1;
      if v_n_top <= c_lim or p_yarat then
        v_top := v_top || jsonb_build_object('idx', v_i, 'act_id', v_gid, 'raqam', v_raqam, 'ish_nomi', left(v_nom, 200), 'seriya', v_ser, 'e', e);
      end if;
      continue;
    end if;

    -- 4) topildi: muzlagan / taqdimda aktga tegilmaydi
    if a.holat = 'tasdiqlangan' or exists (select 1 from public.t2_tomon_taqdim q where q.manba_jadval = 't2_aosr' and q.manba_id = a.id and q.holat in ('yuborilgan', 'ko_rilmoqda')) then
      v_n_zid := v_n_zid + 1; if v_n_zid <= c_lim then v_zid := v_zid || jsonb_build_object('idx', v_i, 'act_id', v_gid, 'raqam', a.raqam, 'aosr_id', a.id,
        'sabab', case when a.holat = 'tasdiqlangan' then 'TASDIQLANGAN' else 'TAQDIMDA' end); end if;
      continue;
    end if;
    v_n_bog := v_n_bog + 1;
    v_oz := '{}'::jsonb; v_fq := '[]'::jsonb; v_kontent := false; v_yangi_hol := null;
    if v_gid is not null and a.generator_akt_id is null then v_oz := v_oz || jsonb_build_object('generator_akt_id', v_gid); end if;
    if v_hol is distinct from a.generator_holat and v_hol is not null then v_oz := v_oz || jsonb_build_object('generator_holat', v_hol); end if;
    if v_bosh is not null then
      if a.boshlanish_sana is null then v_oz := v_oz || jsonb_build_object('boshlanish_sana', v_bosh); v_kontent := true;
      elsif a.boshlanish_sana <> v_bosh then v_fq := v_fq || jsonb_build_object('maydon', 'boshlanish_sana', 'qurai', a.boshlanish_sana, 'generator', v_bosh); end if;
    end if;
    if v_tug is not null then
      if a.tugash_sana is null then v_oz := v_oz || jsonb_build_object('tugash_sana', v_tug); v_kontent := true;
      elsif a.tugash_sana <> v_tug then v_fq := v_fq || jsonb_build_object('maydon', 'tugash_sana', 'qurai', a.tugash_sana, 'generator', v_tug); end if;
    end if;
    if coalesce((v_oz->>'boshlanish_sana')::date, a.boshlanish_sana) > coalesce((v_oz->>'tugash_sana')::date, a.tugash_sana) then
      v_oz := v_oz - 'boshlanish_sana' - 'tugash_sana'; v_kontent := false;
      v_fq := v_fq || jsonb_build_object('maydon', 'sana', 'qurai', jsonb_build_array(a.boshlanish_sana, a.tugash_sana), 'generator', jsonb_build_array(v_bosh, v_tug), 'sabab', 'SANA_TESKARI');
    end if;
    if v_pdf is not null then
      if a.pdf_url is null then v_oz := v_oz || jsonb_build_object('pdf_url', v_pdf); v_kontent := true;
      elsif a.pdf_url <> v_pdf then v_fq := v_fq || jsonb_build_object('maydon', 'pdf_url', 'qurai', a.pdf_url, 'generator', v_pdf); end if;
    end if;
    if v_nom is not null and a.ish_nomi is not null and lower(regexp_replace(btrim(a.ish_nomi), '\s+', ' ', 'g')) <> lower(regexp_replace(v_nom, '\s+', ' ', 'g')) then
      v_fq := v_fq || jsonb_build_object('maydon', 'ish_nomi', 'qurai', left(a.ish_nomi, 200), 'generator', left(v_nom, 200));
    end if;
    if v_hol = 'Подписано обеими сторонами' and a.holat = 'yangi' then v_yangi_hol := 'qogoz'; v_oz := v_oz || jsonb_build_object('holat', 'qogoz'); end if;

    if v_oz <> '{}'::jsonb and not v_dry then
      begin
        update public.t2_aosr set
            generator_akt_id = coalesce(v_oz->>'generator_akt_id', generator_akt_id),
            generator_holat = coalesce(v_oz->>'generator_holat', generator_holat),
            generator_sinx = now(),
            boshlanish_sana = coalesce((v_oz->>'boshlanish_sana')::date, boshlanish_sana),
            tugash_sana = coalesce((v_oz->>'tugash_sana')::date, tugash_sana),
            pdf_url = coalesce(v_oz->>'pdf_url', pdf_url),
            holat = coalesce(v_yangi_hol, holat),
            versiya = versiya + case when v_kontent or v_yangi_hol is not null then 1 else 0 end,
            yangilandi = case when v_kontent or v_yangi_hol is not null then now() else yangilandi end
          where id = a.id;
      exception when others then
        -- qo'riqchi rad etdi (masalan bosqich ketma-ketligi yoki sinov natijasi): holatsiz qayta urinib ko'riladi
        if v_yangi_hol is null then raise; end if;
        v_fq := v_fq || jsonb_build_object('maydon', 'holat', 'qurai', a.holat, 'generator', v_hol, 'sabab',
          coalesce(substring(sqlerrm from '^([A-Z][A-Z_]{2,40}):'), 'XATO_' || sqlstate), 'tafsilot', left(sqlerrm, 300));
        v_oz := v_oz - 'holat'; v_yangi_hol := null;
        if v_oz <> '{}'::jsonb then
          update public.t2_aosr set
              generator_akt_id = coalesce(v_oz->>'generator_akt_id', generator_akt_id), generator_holat = coalesce(v_oz->>'generator_holat', generator_holat), generator_sinx = now(),
              boshlanish_sana = coalesce((v_oz->>'boshlanish_sana')::date, boshlanish_sana), tugash_sana = coalesce((v_oz->>'tugash_sana')::date, tugash_sana),
              pdf_url = coalesce(v_oz->>'pdf_url', pdf_url),
              versiya = versiya + case when v_kontent then 1 else 0 end, yangilandi = case when v_kontent then now() else yangilandi end
            where id = a.id;
        end if;
      end;
    elsif v_oz <> '{}'::jsonb and v_dry and v_yangi_hol is not null then
      -- dry_run: holat qo'riqchilarini oldindan ko'rsatish (bosqich / sinov) - yozmasdan
      if exists (select 1 from public.t2_aosr_sinov s where s.aosr_id = a.id and (s.natija is distinct from 'ushladi' or a.asos_aosr_id is null)) then
        v_fq := v_fq || jsonb_build_object('maydon', 'holat', 'qurai', a.holat, 'generator', v_hol, 'sabab', 'SINOV_QORIQCHI', 'tafsilot', 'sinov natijasi yoki asos akt yetishmaydi - qogoz qo''yilmaydi');
        v_oz := v_oz - 'holat';
      end if;
    end if;
    if v_oz <> '{}'::jsonb then
      v_n_yang := v_n_yang + 1;
      if v_n_yang <= c_lim then v_bog := v_bog || jsonb_build_object('idx', v_i, 'aosr_id', a.id, 'raqam', a.raqam, 'act_id', v_gid, 'ozgarish', v_oz); end if;
      v_n_oz := v_n_oz + (select count(*) from jsonb_object_keys(v_oz))::integer;
    end if;
    if jsonb_array_length(v_fq) > 0 then
      v_n_farq := v_n_farq + 1;
      if v_n_farq <= c_lim then v_farq := v_farq || jsonb_build_object('idx', v_i, 'aosr_id', a.id, 'raqam', a.raqam, 'act_id', v_gid, 'farq', v_fq); end if;
    end if;
  end loop;

  -- 5) topilmaganlar -> qoralama (mavjud t2_aosr_qoralama_v2 qoidalari bilan: seriya, shablon/komissiya, raqam noyobligi)
  if p_yarat and v_n_top > 0 then
    if v_dry then
      v_n_yar := v_n_top;
      v_yarat := coalesce((select jsonb_agg(t - 'e') from (select t from jsonb_array_elements(v_top) t limit c_lim) z), '[]'::jsonb);
    else
      v_k := 0;
      while v_k < jsonb_array_length(v_top) loop
        select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
                 'raqam', t->>'raqam', 'seriya', t->>'seriya',
                 'tur', case when t->'e'->>'tur' in ('aosr', 'oraliq_qabul', 'ustanovka') then t->'e'->>'tur' end,
                 'ish_nomi', left(nullif(btrim(coalesce(t->'e'->>'work_name', '')), ''), 300),
                 'ish_tavsifi', nullif(btrim(coalesce(t->'e'->>'progress', '')), ''),
                 'loyiha_hujjati', nullif(btrim(coalesce(t->'e'->>'project_doc', '')), ''),
                 'materiallar', nullif(btrim(coalesce(t->'e'->>'material', '')), ''),
                 'chetlanishlar', nullif(btrim(coalesce(t->'e'->>'deviation', '')), ''),
                 'keyingi_ishlar', nullif(btrim(coalesce(t->'e'->>'next_work', '')), ''),
                 'boshlanish_sana', public._t2_aosr_sana_matn_v1(t->'e'->>'start_date'),
                 'tugash_sana', public._t2_aosr_sana_matn_v1(t->'e'->>'end_date'))) order by o),
               array_agg((t->>'idx')::integer order by o)
          into v_chunk, v_cidx
          from jsonb_array_elements(v_top) with ordinality u(t, o) where o > v_k and o <= v_k + 100;
        r := public.t2_aosr_qoralama_v2(p_actor_id, p_kompaniya_id, p_obyekt_id, v_chunk, md5(p_operation_id::text || ':generator:' || v_k::text)::uuid, 'generator_sinx');
        if (r->>'ok')::boolean is not true then return r; end if;
        for x in select y from jsonb_array_elements(r->'yaratildi') y loop
          select t into e from jsonb_array_elements(v_top) with ordinality u(t, o) where o = v_k + (x->>'idx')::integer;
          update public.t2_aosr set generator_akt_id = nullif(e->>'act_id', ''), generator_holat = e->'e'->>'comm_status', generator_sinx = now(),
                 pdf_url = case when e->'e'->>'pdf_url' ~ '^https://[^\s]+$' and length(e->'e'->>'pdf_url') <= 1000 then e->'e'->>'pdf_url' else pdf_url end
           where id = (x->>'aosr_id')::bigint;
          v_n_yar := v_n_yar + 1;
          if v_n_yar <= c_lim then v_yarat := v_yarat || jsonb_build_object('idx', v_cidx[(x->>'idx')::integer], 'aosr_id', (x->>'aosr_id')::bigint, 'raqam', x->>'raqam', 'act_id', e->>'act_id'); end if;
        end loop;
        for x in select y from jsonb_array_elements(r->'otkazildi') y loop
          v_n_zid := v_n_zid + 1;
          if v_n_zid <= c_lim then v_zid := v_zid || jsonb_build_object('idx', v_cidx[(x->>'idx')::integer], 'sabab', x->>'sabab', 'tafsilot', x->>'tafsilot'); end if;
        end loop;
        v_k := v_k + 100;
      end loop;
    end if;
  end if;

  v_res := jsonb_build_object('ok', true, 'dry_run', v_dry, 'jami', v_i, 'obyekt_id', p_obyekt_id,
    'soni', jsonb_build_object('boglandi', v_n_bog, 'yangilanadi', v_n_yang, 'maydonlar', v_n_oz, 'farq', v_n_farq, 'ziddiyat', v_n_zid, 'topilmadi', v_n_top,
      'yaratildi', v_n_yar),
    'yangilanadi', v_bog, 'farqlar', v_farq, 'ziddiyatlar', v_zid,
    'topilmadi', coalesce((select jsonb_agg(t - 'e') from (select t from jsonb_array_elements(v_top) t limit c_lim) z), '[]'::jsonb),
    'yaratildi', v_yarat,
    'ustuvorlik', 'QURAI qiymati bor maydon yozilmaydi (farqlar da); generator faqat bo''sh sana/PDF ni to''ldiradi, ACT_ID va COMM_STATUS ni saqlaydi');
  if not v_dry then
    perform public.t2_audit_yoz(p_kompaniya_id, 'aosr_reestr_sinx', 'smeta', p_obyekt_id,
      format('generator REYESTR: jami=%s yangilandi=%s yaratildi=%s ziddiyat=%s operation_id=%s', v_i, v_n_yang, v_n_yar, v_n_zid, p_operation_id), 'actor:' || p_actor_id::text, null);
    insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'aosr_reestr_sinx_v1', v_res);
  end if;
  return v_res;
end $$;

revoke all on function public._t2_aosr_sana_matn_v1(text) from public, anon, authenticated;
grant execute on function public._t2_aosr_sana_matn_v1(text) to service_role;
revoke all on function public.t2_aosr_reestr_sinx_v1(bigint,bigint,bigint,jsonb,boolean,boolean,uuid) from public, anon, authenticated;
grant execute on function public.t2_aosr_reestr_sinx_v1(bigint,bigint,bigint,jsonb,boolean,boolean,uuid) to service_role;
