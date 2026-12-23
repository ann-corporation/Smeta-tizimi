-- 20270215120000 - QR HOLATI KENGAYTMASI (20270212017100 ustiga; docs/HUJJAT_ISHONCH.md §5-7). Yangi mexanizm yo'q: xuddi shu t2_nashr_manba va xulosa.
--   * yangi manbalar: M-29, nakopitelniy, spisaniya akti, shartnoma va qo'shimcha kelishuv, naryad, kadr hujjatlari, tabel, ombor harakati (М-4/М-11/М-15);
--   * t2_imzo_nazorat_v1: rahbar nazorati - imzosiz turgan hujjatlar (kimda, necha kun) va eskirgan/bekor qilingan nusxalar;
--   * t2_nashr_qayta_reja_v1: ilgari chop etilgan, manbasiz QR lar uchun qayta chiqarish REJASI (faqat o'qiydi, hech narsa bog'lamaydi).
-- Hujjat jadvallari o'zgarmaydi, backfill yo'q. Summa va xodim ismi hech bir ochiq javobda QAYTMAYDI. Migratsiyani EGASI qo'llaydi. Rollback: .rollback.sql. Qabul: .acceptance.sql.
--
-- manba_id: oddiy turda - yozuv id si; hr_qabul/hr_shartnoma/hr_boshash - kadr_id; davr hisobotida (hisobot_*) obyekt_id * 1000000 + YYYYMM, tabelda kompaniya_id * 1000000 + YYYYMM.
begin;

alter table public.t2_nashr_manba drop constraint if exists t2_nashr_manba_manba_jadval_check;
alter table public.t2_nashr_manba add constraint t2_nashr_manba_manba_jadval_check check (manba_jadval in ('t2_akt', 't2_aosr', 't2_forma3', 't2_sub_akt',
  't2_shartnoma', 't2_shartnoma_ds', 't2_smeta_ozgarish', 't2_naryad', 't2_sklad_harakat', 't2_m29_tasdiq', 't2_hr_tatil', 'hr_qabul', 'hr_shartnoma', 'hr_boshash', 'hr_tabel', 'hisobot_m29', 'hisobot_nakopitelniy'));

-- Manba -> QR turi, ko'rish ruxsati, ichki hujjatmi. turi NULL = nashrdagi tur qoladi. NULL qaytsa - bunday manba yo'q.
create or replace function public._t2_nashr_manba_tur_v1(p_jadval text) returns jsonb language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_object('turi', t, 'ruxsat', r, 'ichki', i) from (values
    ('t2_akt', 'f2', 'f2.read', false), ('t2_aosr', 'aosr', 'document.read', false), ('t2_forma3', 'forma3', 'financial.read', false), ('t2_sub_akt', 'sub_akt', 'document.read', false),
    ('t2_shartnoma', 'shartnoma', 'document.read', false), ('t2_shartnoma_ds', 'shartnoma_ds', 'document.read', false), ('t2_smeta_ozgarish', null, 'smeta.read', false),
    ('t2_naryad', 'naryad', 'smeta.read', true), ('t2_sklad_harakat', null, 'warehouse.read', true), ('t2_m29_tasdiq', 'spisaniya_akti', 'warehouse.read', true),
    ('t2_hr_tatil', 'kadr_hujjati', 'hr.read', true), ('hr_qabul', 'kadr_hujjati', 'hr.read', true), ('hr_shartnoma', 'kadr_hujjati', 'hr.read', true), ('hr_boshash', 'kadr_hujjati', 'hr.read', true),
    ('hr_tabel', 'tabel', 'hr.read', true), ('hisobot_m29', 'm29', 'f2.read', false), ('hisobot_nakopitelniy', 'nakopitelniy', 'f2.read', false)) v(j, t, r, i) where j = p_jadval
$$;

-- Hamma manba uchun hozirgi holat. Eski to'rt tur - o'zgarmagan _t2_nashr_manba_holat_v1. amalda_sabab: «tasdiqlangan» deb bo'lmaydigan turlarda halol matn kaliti.
create or replace function public._t2_nashr_manba_holat_v2(p_jadval text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c record; r record; v_ob bigint; v_oy date; v_k bigint; v_akt text; v_hajm text; v_narx text; v_ustama text; v_smeta text; v_ombor text; v_soni integer; v_ok boolean;
begin
  if p_jadval in ('t2_akt', 't2_aosr', 't2_forma3', 't2_sub_akt') then return public._t2_nashr_manba_holat_v1(p_jadval, p_id); end if;

  if p_jadval in ('hisobot_m29', 'hisobot_nakopitelniy', 'hr_tabel') then
    if p_id % 1000000 not between 200001 and 210012 or p_id % 100 not between 1 and 12 then return null; end if;
    v_ob := p_id / 1000000; v_oy := make_date((p_id % 1000000 / 100)::integer, (p_id % 100)::integer, 1);
    if p_jadval = 'hr_tabel' then
      select count(*), bool_and(t.holat = 'tasdiqlangan'), public._t2_nashr_xesh_v1(coalesce(string_agg(jsonb_build_array(t.kadr_id, t.kunlar)::text, E'\n' order by t.kadr_id), ''))
        into v_soni, v_ok, v_akt from public.t2_hr_tabel t where t.kompaniya_id = v_ob and t.oy = v_oy;
      if not exists (select 1 from public.t2_kompaniya where id = v_ob) then return null; end if;
      return jsonb_build_object('kompaniya_id', v_ob, 'holat', case when v_soni > 0 and v_ok then 'amalda' else 'qoralama' end, 'ichki_holat', case when v_soni > 0 and v_ok then 'tasdiqlangan' else 'qoralama' end,
        'surat', jsonb_build_object('oy', v_oy), 'qismlar', jsonb_build_object('tabel', v_akt));
    end if;
    select o.kompaniya_id into v_k from public.t2_obyekt o where o.id = v_ob;
    if v_k is null then return null; end if;
    -- Hisobot: o'z yozuvi yo'q, mazmuni manba qatorlardan. Bo'sh to'plam ham xeshlanadi - keyin F-2 qo'shilsa «o'zgardi» deyiladi.
    select public._t2_nashr_xesh_v1(coalesce(string_agg(distinct jsonb_build_array(a.id, a.oy, btrim(coalesce(a.raqam, '')))::text, E'\n'), '')),
           public._t2_nashr_xesh_v1(coalesce(string_agg(jsonb_build_array(a.id, q.qator_id, trim_scale(coalesce(q.certified_quantity, q.hajm))::text)::text, E'\n' order by a.id, q.qator_id, q.id), '')),
           public._t2_nashr_xesh_v1(coalesce(string_agg(jsonb_build_array(a.id, q.qator_id, trim_scale(coalesce(q.certified_unit_price, q.narx))::text, trim_scale(round(coalesce(q.certified_amount, q.summa), 2))::text)::text, E'\n' order by a.id, q.qator_id, q.id), ''))
      into v_akt, v_hajm, v_narx
      from public.t2_akt a left join public.t2_akt_qator q on q.akt_id = a.id
     where a.obyekt_id = v_ob and a.kompaniya_id = v_k and a.tur = 'f2' and a.holat = 'tasdiqlangan' and a.oy < v_oy + interval '1 month';
    if p_jadval = 'hisobot_nakopitelniy' then
      select public._t2_nashr_xesh_v1(coalesce(string_agg(jsonb_build_array(p.akt_id, p.blok, trim_scale(p.itogo4)::text, trim_scale(p.nds_foiz)::text)::text, E'\n' order by p.akt_id, p.blok), '')) into v_ustama
        from public.t2_akt_podval p join public.t2_akt a on a.id = p.akt_id where a.obyekt_id = v_ob and a.kompaniya_id = v_k and a.tur = 'f2' and a.holat = 'tasdiqlangan' and a.oy < v_oy + interval '1 month';
      select public._t2_nashr_xesh_v1(coalesce(string_agg(jsonb_build_array(q.id, trim_scale(q.hajm)::text, trim_scale(q.narx)::text)::text, E'\n' order by q.id), '')) into v_smeta
        from public.t2_qator q where q.obyekt_id = v_ob and q.versiya_holat = 'faol';
      return jsonb_build_object('kompaniya_id', v_k, 'obyekt_id', v_ob, 'holat', 'amalda', 'amalda_sabab', 'hisobot_mos', 'surat', jsonb_build_object('oy', v_oy),
        'qismlar', jsonb_build_object('aktlar', v_akt, 'qatorlar', v_hajm, 'narxlar', v_narx, 'ustama', v_ustama, 'smeta', v_smeta));
    end if;
    select public._t2_nashr_xesh_v1(coalesce(string_agg(jsonb_build_array(q.id, trim_scale(q.hajm)::text, trim_scale(q.norma)::text)::text, E'\n' order by q.id), '')) into v_smeta
      from public.t2_qator q where q.obyekt_id = v_ob and q.versiya_holat = 'faol';
    select public._t2_nashr_xesh_v1(coalesce(string_agg(jsonb_build_array(h.id, h.operatsiya, h.sana, h.nomi, h.birligi, trim_scale(h.obyomi)::text)::text, E'\n' order by h.id), '')) into v_ombor
      from public.t2_sklad_harakat h where h.obyekt_id = v_ob and h.kompaniya_id = v_k and h.holat = 'faol' and h.sana < v_oy + interval '1 month';
    return jsonb_build_object('kompaniya_id', v_k, 'obyekt_id', v_ob, 'holat', 'amalda', 'amalda_sabab', 'hisobot_mos', 'surat', jsonb_build_object('oy', v_oy),
      'qismlar', jsonb_build_object('aktlar', v_akt, 'qatorlar', v_hajm, 'smeta', v_smeta, 'ombor', v_ombor));

  elsif p_jadval = 't2_shartnoma' then
    select * into c from public.t2_shartnoma where id = p_id;
    if not found then return null; end if;
    return jsonb_build_object('kompaniya_id', c.kompaniya_id, 'shartnoma_id', c.id, 'holat', case when c.holat = 'bekor' then 'bekor' when c.holat in ('qoralama', 'imzolashda') then 'qoralama' else 'amalda' end,
      'ichki_holat', c.holat, 'amalda_sabab', case when c.imzo_vaqti is null then 'yozuv_mos' end, 'surat', jsonb_build_object('raqam', nullif(btrim(c.raqam), ''), 'sana', c.sana),
      'qismlar', jsonb_build_object('predmet', case when coalesce(c.predmet, c.nom) is not null then public._t2_nashr_xesh_v1(btrim(coalesce(c.predmet, c.nom))) end,
        'tomon', case when nullif(btrim(c.taraf), '') is not null then public._t2_nashr_xesh_v1(btrim(c.taraf)) end,
        'summalar', case when coalesce(c.jami_nds_bilan, c.summa_bez_nds) is not null then public._t2_nashr_xesh_v1(jsonb_build_array(trim_scale(c.summa_bez_nds)::text, trim_scale(c.nds)::text, trim_scale(c.jami_nds_bilan)::text)::text) end));
  elsif p_jadval = 't2_shartnoma_ds' then
    select d.*, s.holat sh_holat into c from public.t2_shartnoma_ds d join public.t2_shartnoma s on s.id = d.shartnoma_id and s.kompaniya_id = d.kompaniya_id where d.id = p_id;
    if not found then return null; end if;
    return jsonb_build_object('kompaniya_id', c.kompaniya_id, 'shartnoma_id', c.shartnoma_id, 'holat', case when 'bekor' in (c.holat, c.sh_holat) then 'bekor' else 'amalda' end, 'ichki_holat', c.holat, 'amalda_sabab', 'yozuv_mos',
      'surat', jsonb_build_object('raqam', btrim(c.raqam), 'sana', c.sana), 'qismlar', jsonb_build_object('summalar', public._t2_nashr_xesh_v1(trim_scale(c.jami_nds_bilan)::text)));
  elsif p_jadval = 't2_smeta_ozgarish' then
    select * into c from public.t2_smeta_ozgarish where id = p_id;
    if not found then return null; end if;
    return jsonb_build_object('kompaniya_id', c.kompaniya_id, 'obyekt_id', c.obyekt_id, 'holat', case c.holat when 'tasdiqlangan' then 'amalda' when 'qoralama' then 'qoralama' else 'bekor' end, 'ichki_holat', c.holat, 'amalda_sabab', 'yozuv_mos',
      'surat', '{}'::jsonb, 'qismlar', jsonb_build_object('ozgarish', public._t2_nashr_xesh_v1(jsonb_build_array(c.tur, c.qator_soni, trim_scale(c.delta_summa)::text)::text)));
  elsif p_jadval = 't2_naryad' then
    select * into c from public.t2_naryad where id = p_id;
    if not found then return null; end if;
    select public._t2_nashr_xesh_v1(coalesce(string_agg(jsonb_build_array(q.id, q.nom, q.birlik, trim_scale(q.hajm)::text)::text, E'\n' order by q.id), '')),
           case when bool_and(q.usta_narx is not null) then public._t2_nashr_xesh_v1(string_agg(jsonb_build_array(q.id, trim_scale(q.usta_narx)::text)::text, E'\n' order by q.id)) end,
           case when bool_and(q.qabul_hajm is not null) then public._t2_nashr_xesh_v1(string_agg(jsonb_build_array(q.id, trim_scale(q.qabul_hajm)::text)::text, E'\n' order by q.id)) end
      into v_hajm, v_narx, v_akt from public.t2_naryad_qator q where q.naryad_id = c.id;
    return jsonb_build_object('kompaniya_id', c.kompaniya_id, 'obyekt_id', c.obyekt_id, 'holat', case when c.holat = 'bekor' then 'bekor' when c.holat in ('qabul', 'hisoblandi') then 'amalda' else 'qoralama' end,
      'ichki_holat', c.holat, 'surat', jsonb_build_object('raqam', c.raqam), 'qismlar', jsonb_build_object('qatorlar', v_hajm, 'narxlar', v_narx, 'qabul', v_akt));
  elsif p_jadval = 't2_sklad_harakat' then
    -- М-4: bir sana va yetkazuvchining kirimlari; М-11/М-15: bir sana va qabul qiluvchining berilganlari (KirimKunlikJurnal bilan bir xil guruh). id - guruhning eng kichik yozuvi (hujjat raqami).
    select * into c from public.t2_sklad_harakat where id = p_id and operatsiya in ('prixod', 'rasxod');
    if not found then return null; end if;
    select public._t2_nashr_xesh_v1(coalesce(string_agg(jsonb_build_array(h.id, h.nomi, h.birligi, trim_scale(h.obyomi)::text)::text, E'\n' order by h.id), '')),
           case when bool_and(h.narx is not null) then public._t2_nashr_xesh_v1(string_agg(jsonb_build_array(h.id, trim_scale(h.narx)::text)::text, E'\n' order by h.id)) end
      into v_hajm, v_narx from public.t2_sklad_harakat h
     where h.kompaniya_id = c.kompaniya_id and h.obyekt_id = c.obyekt_id and h.holat = 'faol' and h.operatsiya = c.operatsiya and h.sana is not distinct from c.sana
       and case when c.operatsiya = 'prixod' then btrim(coalesce(h.postavshik, '')) = btrim(coalesce(c.postavshik, ''))
                else btrim(coalesce(h.qabul_qiluvchi, '')) = btrim(coalesce(c.qabul_qiluvchi, '')) and btrim(coalesce(h.qabul_turi, '')) = btrim(coalesce(c.qabul_turi, '')) end;
    return jsonb_build_object('kompaniya_id', c.kompaniya_id, 'obyekt_id', c.obyekt_id, 'holat', case c.holat when 'faol' then 'amalda' else 'bekor' end, 'ichki_holat', c.holat, 'amalda_sabab', 'yozuv_mos',
      'surat', jsonb_build_object('raqam', case when c.operatsiya = 'prixod' then 'ПР-' when lower(btrim(coalesce(c.qabul_turi, ''))) in ('subpudrat', 'boshqa') then 'ОТ-' else 'Т-' end || c.id, 'sana', c.sana),
      'qismlar', jsonb_build_object('qatorlar', v_hajm, 'narxlar', v_narx));
  elsif p_jadval = 't2_m29_tasdiq' then
    select * into c from public.t2_m29_tasdiq where id = p_id;
    if not found then return null; end if;
    return jsonb_build_object('kompaniya_id', c.kompaniya_id, 'obyekt_id', c.obyekt_id, 'holat', case c.holat when 'qabul_qilindi' then 'amalda' else 'qoralama' end, 'ichki_holat', c.holat,
      'surat', jsonb_build_object('raqam', 'АС-' || c.id, 'oy', c.davr || '-01'), 'qismlar', jsonb_build_object('qatorlar', public._t2_nashr_xesh_v1(c.qatorlar::text)));

  elsif p_jadval = 't2_hr_tatil' then
    select * into c from public.t2_hr_tatil where id = p_id;
    if not found then return null; end if;
    return jsonb_build_object('kompaniya_id', c.kompaniya_id, 'holat', case c.holat when 'tasdiqlangan' then 'amalda' when 'reja' then 'qoralama' else 'bekor' end, 'ichki_holat', c.holat, 'amalda_sabab', 'yozuv_mos',
      'surat', '{}'::jsonb, 'qismlar', jsonb_build_object('sanalar', public._t2_nashr_xesh_v1(jsonb_build_array(c.kadr_id, c.tur, c.dan, c.gacha)::text)));
  elsif p_jadval in ('hr_qabul', 'hr_shartnoma', 'hr_boshash') then
    select x.*, k.ism_sharif, k.lavozim into c from public.t2_hr_xodim x join public.t2_kadr_mustaqil k on k.id = x.kadr_id and k.kompaniya_id = x.kompaniya_id where x.kadr_id = p_id;
    if not found then return null; end if;
    v_oy := case p_jadval when 'hr_boshash' then c.bosh_sana else c.qabul_sana end;
    return jsonb_build_object('kompaniya_id', c.kompaniya_id, 'holat', case when p_jadval = 'hr_shartnoma' and c.bosh_sana <= (now() at time zone 'Asia/Tashkent')::date then 'bekor' when v_oy is null then 'qoralama' else 'amalda' end,
      'amalda_sabab', 'yozuv_mos', 'surat', '{}'::jsonb, 'qismlar', jsonb_build_object('xodim', public._t2_nashr_xesh_v1(btrim(coalesce(c.ism_sharif, ''))),
        'sanalar', case when v_oy is not null then public._t2_nashr_xesh_v1(v_oy::text) end,
        'shartlar', case when p_jadval = 'hr_shartnoma' then public._t2_nashr_xesh_v1(jsonb_build_array(btrim(coalesce(c.lavozim, '')), c.grafik, c.baza_turi, trim_scale(c.baza_summa)::text)::text) end));
  end if;
  return null;
end $$;

-- Quyidagi uch funksiya 20270212017100 dagi matn; farqi faqat: manba holati v2 dan, ruxsat va tur xaritadan, yangi turlar.
create or replace function public.t2_nashr_manba_v1(p_actor_id bigint, p_token text, p_jadval text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare n public.t2_nashr%rowtype; m jsonb; x public.t2_nashr_manba%rowtype;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{22}$' or p_id is null or p_id <= 0
     or public._t2_nashr_manba_tur_v1(p_jadval) is null then
    return jsonb_build_object('ok', false, 'code', 'TALAB_NOTOGRI');
  end if;
  select * into n from public.t2_nashr where token = p_token for update;   -- parallel bog'lash navbatga turadi
  if not found or p_actor_id is null or not exists (select 1 from public.t2_azolik z where z.kompaniya_id = n.kompaniya_id and z.foydalanuvchi_id = p_actor_id and z.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ');
  end if;
  m := public._t2_nashr_manba_holat_v2(p_jadval, p_id);
  if m is null or (m->>'kompaniya_id')::bigint is distinct from n.kompaniya_id then return jsonb_build_object('ok', false, 'code', 'MANBA_TOPILMADI'); end if;
  select * into x from public.t2_nashr_manba where nashr_id = n.id order by id desc limit 1;
  if found and x.manba_jadval is not distinct from p_jadval and x.manba_id is not distinct from p_id and x.surat = m->'surat' and x.qismlar = m->'qismlar'
     and not exists (select 1 from public.t2_nashr_manba y where y.manba_jadval = p_jadval and y.manba_id = p_id and y.id > x.id) then
    return jsonb_build_object('ok', true, 'yangi', false);
  end if;
  insert into public.t2_nashr_manba (nashr_id, manba_jadval, manba_id, surat, qismlar, actor_id) values (n.id, p_jadval, p_id, m->'surat', m->'qismlar', p_actor_id);
  return jsonb_build_object('ok', true, 'yangi', true);
end $$;

create or replace function public._t2_nashr_korish_v1(p_actor bigint, n public.t2_nashr, p_jadval text, p_id bigint, m jsonb, p_bog_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_k bigint; v_perm text; v_ob bigint := coalesce((m->>'obyekt_id')::bigint, n.obyekt_id);
begin
  if p_actor is null or not exists (select 1 from public.t2_foydalanuvchi u where u.id = p_actor and u.holat = 'faol') then return jsonb_build_object('daraja', 'ochiq'); end if;
  v_perm := coalesce(public._t2_nashr_manba_tur_v1(p_jadval)->>'ruxsat', 'document.read');
  if exists (select 1 from public.t2_azolik z where z.kompaniya_id = n.kompaniya_id and z.foydalanuvchi_id = p_actor and z.holat = 'faol') then
    if coalesce(public.t2_permission_allowed_v2(n.kompaniya_id, p_actor, v_perm), false) and coalesce(public._t2_obyekt_doira_ok(p_actor, n.kompaniya_id, v_ob), false) then
      return jsonb_build_object('daraja', 'tomon', 'egasi', true, 'kompaniya_id', n.kompaniya_id);
    end if;
    return jsonb_build_object('daraja', 'cheklangan', 'egasi', true, 'kompaniya_id', n.kompaniya_id);
  end if;
  -- Boshqa tomon: hujjatda ANIQ qatnashgan kompaniya a'zosi (subpudrat aktining ikkinchi tomoni, yo'l qadami, taqdim, shartnoma buyurtmachisi).
  if p_jadval is not null then
    select z.kompaniya_id into v_k from public.t2_azolik z
     where z.foydalanuvchi_id = p_actor and z.holat = 'faol' and (
           z.kompaniya_id = (m->>'boshqa_kompaniya_id')::bigint
        or exists (select 1 from public.t2_hujjat_zanjir h join public.t2_hujjat_zanjir_qadam q on q.zanjir_id = h.id
                    where h.manba_jadval = p_jadval and h.manba_id = p_id and h.holat <> 'bekor' and h.kompaniya_id = n.kompaniya_id and q.kompaniya_id = z.kompaniya_id)
        or exists (select 1 from public.t2_tomon_taqdim t join public.t2_tomon_aloqa l on l.id = t.aloqa_id and l.holat = 'faol'
                    where t.manba_jadval = p_jadval and t.manba_id = p_id and t.holat <> 'qaytarilgan' and t.taqdim_etuvchi_kompaniya_id = n.kompaniya_id
                      and t.qabul_qiluvchi_kompaniya_id = z.kompaniya_id)
        or exists (select 1 from public.t2_shartnoma s where s.id = (m->>'shartnoma_id')::bigint and s.kompaniya_id = n.kompaniya_id and s.holat <> 'bekor'
                      and s.zakazchik_kompaniya_id = z.kompaniya_id))
     order by z.kompaniya_id limit 1;
  end if;
  -- Ichki hujjat (kadr, naryad, ombor, spisaniya) umumiy «hujjat» granti bilan ochilmaydi: faqat aniq qatnashchiga.
  if v_k is null and v_ob is not null and (public._t2_nashr_manba_tur_v1(p_jadval)->>'ichki')::boolean is not true and coalesce(public._t2_imzo_grant_v1(p_actor, n.kompaniya_id, v_ob), false) then
    select z.kompaniya_id into v_k from public.t2_azolik z where z.foydalanuvchi_id = p_actor and z.holat = 'faol' and z.kompaniya_id <> n.kompaniya_id
      and public.t2_tomon_ruxsat_bor(z.kompaniya_id, n.kompaniya_id, 'hujjat', 'korish', v_ob) order by z.kompaniya_id limit 1;
  end if;
  if v_k is not null then
    return jsonb_build_object('daraja', case when coalesce(public.t2_permission_allowed_v2(v_k, p_actor, 'document.read'), false) then 'tomon' else 'cheklangan' end, 'egasi', false, 'kompaniya_id', v_k);
  end if;
  -- PTO bergan bir martalik kod bilan kirgan texnadzor (kompaniyasiz bo'lishi mumkin)
  if p_bog_id is not null and public._t2_f2_tekshiruv_rol_v1(p_actor, p_bog_id) = 'tekshiruvchi' then
    return jsonb_build_object('daraja', 'tomon', 'egasi', false, 'kompaniya_id', null);
  end if;
  return jsonb_build_object('daraja', 'begona');
end $$;

create or replace function public.t2_nashr_holat_v1(p_token text, p_actor_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare n public.t2_nashr%rowtype; b public.t2_f2_tekshiruv_bog%rowtype; x record; m jsonb; v_m jsonb; v_farq jsonb; v_mos boolean; v_topildi boolean := false;
        v_xulosa text; v_sabab text; v_joriy text; v_j jsonb; k jsonb; v_tomon jsonb; v_kt bigint; v_egasi boolean; v_komp text; v_ikki text; v_jadval text; v_id bigint; v_surat jsonb;
        v_rol text; v_amal jsonb := '[]'::jsonb; v_yetmaydi jsonb := '[]'::jsonb; v_zanjir jsonb; v_bogliq jsonb := '[]'::jsonb; v_tek jsonb; z record; r record; v_kim text; v_versiya integer;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{22}$' then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select * into n from public.t2_nashr where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select nom into v_komp from public.t2_kompaniya where id = n.kompaniya_id;

  -- 1) Manba: bir xil mazmunli qog'oz bir necha yozuvdan chiqqan bo'lishi mumkin (bekor qilinib, aynan o'zi qayta yaratilgan) - amaldagisi ustun.
  for x in select * from (select distinct on (y.manba_jadval, y.manba_id) y.* from public.t2_nashr_manba y
             where y.nashr_id = n.id and y.manba_id is not null order by y.manba_jadval, y.manba_id, y.id desc) t order by t.id desc limit 5 loop
    m := public._t2_nashr_manba_holat_v2(x.manba_jadval, x.manba_id);
    if m is not null and (m->>'kompaniya_id')::bigint is distinct from n.kompaniya_id then m := null; end if;
    if not v_topildi or (m->>'holat' = 'amalda' and public._t2_nashr_farq_v1(x.surat, x.qismlar, m) = '[]'::jsonb) then
      v_topildi := true; v_m := m; v_jadval := x.manba_jadval; v_id := x.manba_id; v_surat := x.surat;
      v_farq := case when m is null then '[]'::jsonb else public._t2_nashr_farq_v1(x.surat, x.qismlar, m) end;
    end if;
    exit when v_m->>'holat' = 'amalda' and v_farq = '[]'::jsonb;
  end loop;
  select * into b from public.t2_f2_tekshiruv_bog where nashr_id = n.id;
  if not v_topildi and b.id is not null then          -- eski nashr: mazmun xeshi yo'q, faqat akt versiyasi
    v_topildi := true; v_jadval := 't2_akt'; v_id := b.akt_id; v_m := public._t2_nashr_manba_holat_v2('t2_akt', b.akt_id);
    if v_m is not null and (v_m->>'kompaniya_id')::bigint is distinct from n.kompaniya_id then v_m := null; end if;
    select versiya into v_versiya from public.t2_akt where id = b.akt_id;
    v_farq := case when v_versiya = b.akt_versiya then '[]'::jsonb end; v_surat := v_m->'surat';
  end if;

  -- 2) Xulosa
  if v_topildi then
    select y.token into v_joriy from public.t2_nashr_manba q join public.t2_nashr y on y.id = q.nashr_id
     where q.manba_jadval = v_jadval and q.manba_id = coalesce((v_m->>'yangi_id')::bigint, v_id) and q.nashr_id <> n.id and y.kompaniya_id = n.kompaniya_id
       and (v_m->>'yangi_id' is not null or public._t2_nashr_farq_v1(q.surat, q.qismlar, v_m) = '[]'::jsonb) order by q.id desc limit 1;
    v_mos := case when v_m is null or v_farq is null then null else v_farq = '[]'::jsonb end;
    if v_m is null then v_xulosa := 'bekor'; v_sabab := 'yozuv_ochirilgan';
    elsif v_m->>'holat' = 'almashtirilgan' then v_xulosa := 'yangi_tahrir'; v_sabab := 'almashtirilgan';
    elsif v_m->>'holat' = 'bekor' then v_xulosa := 'bekor'; v_sabab := 'bekor_qilingan';
    elsif v_mos is null then v_xulosa := 'kuzatilmaydi'; v_sabab := 'eski_nashr_yangilangan';
    elsif not v_mos and v_joriy is not null then v_xulosa := 'yangi_tahrir'; v_sabab := 'yangi_nashr';
    elsif not v_mos then v_xulosa := 'ozgargan'; v_sabab := 'mazmun_ozgargan';
    elsif v_m->>'holat' = 'qoralama' then v_xulosa := 'qoralama'; v_sabab := 'tasdiqlanmagan';
    else v_xulosa := 'amalda'; v_sabab := coalesce(v_m->>'amalda_sabab', 'mos'); end if;
    if v_xulosa in ('amalda', 'qoralama', 'kuzatilmaydi') then v_joriy := null; end if;
  else
    v_j := public._t2_nashr_joriy_v1(n);
    if n.atama is null then v_xulosa := 'kuzatilmaydi'; v_sabab := 'eski_nashr';
    elsif (v_j->>'joriy')::boolean is false then v_xulosa := 'yangi_tahrir'; v_sabab := 'yangi_nashr'; v_joriy := v_j->>'joriy_token';
    else v_xulosa := 'kuzatilmaydi'; v_sabab := 'manba_boglanmagan'; end if;
  end if;

  -- 3) Ikkinchi tomon nomi (qog'ozda baribir yozilgan)
  if v_m->>'boshqa_kompaniya_id' is not null then select nom into v_ikki from public.t2_kompaniya where id = (v_m->>'boshqa_kompaniya_id')::bigint;
  elsif v_m->>'shartnoma_id' is not null then
    select coalesce(nullif(btrim(s.taraf), ''), c.nom) into v_ikki from public.t2_shartnoma s left join public.t2_kompaniya c on c.id = s.zakazchik_kompaniya_id
     where s.id = (v_m->>'shartnoma_id')::bigint and s.kompaniya_id = n.kompaniya_id;
  end if;

  k := public._t2_nashr_korish_v1(p_actor_id, n, v_jadval, v_id, v_m, b.id);

  -- 4) Tomon qismi
  if k->>'daraja' = 'tomon' then
    v_egasi := (k->>'egasi')::boolean; v_kt := (k->>'kompaniya_id')::bigint;
    select a.rol into v_rol from public.t2_azolik a where a.kompaniya_id = v_kt and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol';
    select left(coalesce(nullif(btrim(u.ism), ''), u.login), 120) into v_kim from public.t2_foydalanuvchi u where u.id = n.chiqargan_id;

    -- 4a) Tasdiqlash yo'li: eng oxirgi zanjir
    select h.* into z from public.t2_hujjat_zanjir h where h.kompaniya_id = n.kompaniya_id and h.holat <> 'bekor'
       and ((v_jadval is not null and h.manba_jadval = v_jadval and h.manba_id = v_id) or (n.hujjat_id is not null and h.document_id = n.hujjat_id)) order by h.id desc limit 1;
    if z.id is not null and (v_egasi or exists (select 1 from public.t2_hujjat_zanjir_qadam q where q.zanjir_id = z.id and q.kompaniya_id = v_kt)) then
      select jsonb_build_object('holat', z.holat, 'raund', z.raund, 'qadamlar', coalesce(jsonb_agg(jsonb_build_object('tartib', q.tartib, 'rol', q.rol, 'kompaniya', c.nom,
               'holat', q.holat, 'muddat', q.muddat, 'vaqt', q.qaror_vaqti, 'kim', case when q.actor_id is not null then left(coalesce(nullif(btrim(u.ism), ''), u.login), 120) end,
               'sizniki', q.kompaniya_id = v_kt and q.holat = 'navbat') order by q.tartib), '[]'::jsonb)) into v_zanjir
        from public.t2_hujjat_zanjir_qadam q join public.t2_kompaniya c on c.id = q.kompaniya_id left join public.t2_foydalanuvchi u on u.id = q.actor_id where q.zanjir_id = z.id;
    end if;

    -- 4b) Texnadzor tekshiruvi (F-2): egasi hammasini, tekshiruvchi faqat o'zinikini ko'radi
    if v_jadval = 't2_akt' then
      select jsonb_agg(jsonb_build_object('holat', t.holat, 'vaqt', t.yangilandi, 'kim', left(coalesce(nullif(btrim(u.ism), ''), u.login), 120), 'meniki', t.tekshiruvchi_id = p_actor_id,
               'ochiq_taklif', (select count(*) from public.t2_f2_tekshiruv_taklif g where g.tekshiruv_id = t.id and g.qaror = 'kutilmoqda')) order by t.id) into v_tek
        from public.t2_f2_tekshiruv t join public.t2_f2_tekshiruv_bog g on g.id = t.bog_id join public.t2_foydalanuvchi u on u.id = t.tekshiruvchi_id
       where g.akt_id = v_id and (v_egasi or t.tekshiruvchi_id = p_actor_id);
    end if;

    -- 4c) Yetishmayotgani va bog'liq hujjatlar
    if v_egasi and v_xulosa in ('amalda', 'qoralama') then
      if v_surat ? 'raqam' and v_surat->>'raqam' is null then v_yetmaydi := v_yetmaydi || '["raqam"]'::jsonb; end if;
      if v_jadval = 't2_akt' then
        select r1.imzo_sana, r1.skan_ref into r from (select 1) d left join public.t2_akt_rekvizit r1 on r1.akt_id = v_id;
        if r.imzo_sana is null then v_yetmaydi := v_yetmaydi || '["imzo_sana"]'::jsonb; end if;
        if nullif(btrim(coalesce(r.skan_ref, '')), '') is null then v_yetmaydi := v_yetmaydi || '["skan"]'::jsonb; end if;
      elsif v_jadval = 't2_aosr' then
        if v_surat->>'sana' is null then v_yetmaydi := v_yetmaydi || '["sana"]'::jsonb; end if;
        if not exists (select 1 from public.t2_aosr_fayl g where g.aosr_id = v_id and g.imzolangan) then v_yetmaydi := v_yetmaydi || '["skan"]'::jsonb; end if;
      end if;
    end if;
    if v_jadval = 't2_akt' and (v_egasi and public.t2_permission_allowed_v2(n.kompaniya_id, p_actor_id, 'financial.read')
         or exists (select 1 from public.t2_shartnoma s where s.id = (v_m->>'shartnoma_id')::bigint and s.zakazchik_kompaniya_id = v_kt)) then
      select v_bogliq || coalesce(jsonb_agg(jsonb_build_object('tur', 'forma3', 'raqam', g.raqam, 'sana', g.sotuv_sana, 'holat', g.holat) order by g.id), '[]'::jsonb) into v_bogliq
        from public.t2_forma3 g where g.holat <> 'bekor' and g.kompaniya_id = n.kompaniya_id
         and (exists (select 1 from public.t2_forma3_akt c where c.forma3_id = g.id and c.akt_id = v_id) or g.id = (select c.forma3_id from public.t2_akt c where c.id = v_id));
      select v_bogliq || coalesce(jsonb_agg(jsonb_build_object('tur', 'tolov', 'raqam', g.hujjat_raqam, 'sana', g.sana, 'holat', g.holat) order by g.id), '[]'::jsonb) into v_bogliq
        from (select * from public.t2_tolov t where t.akt_id = v_id and t.holat <> 'bekor' order by t.id limit 20) g;
    elsif v_jadval = 't2_forma3' then
      select v_bogliq || coalesce(jsonb_agg(jsonb_build_object('tur', 'f2', 'raqam', g.raqam, 'sana', g.oy, 'holat', g.holat) order by g.id), '[]'::jsonb) into v_bogliq
        from (select c.* from public.t2_akt c join public.t2_forma3_akt q on q.akt_id = c.id where q.forma3_id = v_id order by c.id limit 50) g;
    elsif v_jadval = 't2_sub_akt' then
      select v_bogliq || coalesce(jsonb_agg(jsonb_build_object('tur', 'tolov', 'raqam', g.hujjat_raqam, 'sana', g.sana, 'holat', g.holat) order by g.id), '[]'::jsonb) into v_bogliq
        from (select * from public.t2_tolov t where t.sub_akt_id = v_id and t.holat <> 'bekor' order by t.id limit 20) g;
    elsif v_jadval = 't2_shartnoma' then
      select v_bogliq || coalesce(jsonb_agg(jsonb_build_object('tur', 'shartnoma_ds', 'raqam', g.raqam, 'sana', g.sana, 'holat', g.holat) order by g.id), '[]'::jsonb) into v_bogliq
        from (select * from public.t2_shartnoma_ds t where t.shartnoma_id = v_id and t.kompaniya_id = n.kompaniya_id and t.holat <> 'bekor' order by t.id limit 20) g;
    end if;

    -- 4d) Shu odamdan kutilayotgan amal (birinchisi - asosiy). Eskirgan/o'zgargan/bekor qog'oz bo'yicha QAROR taklif qilinmaydi.
    if v_xulosa in ('amalda', 'qoralama') then
      if z.id is not null and z.holat = 'jarayonda' and v_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto', 'buyurtmachi', 'inspektor')
         and exists (select 1 from public.t2_hujjat_zanjir_qadam q where q.zanjir_id = z.id and q.holat = 'navbat' and q.kompaniya_id = v_kt) then
        v_amal := v_amal || jsonb_build_array(jsonb_build_object('kalit', 'zanjir_qaror', 'id', z.id));
      end if;
      if not v_egasi and v_kt is not null and v_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto', 'buyurtmachi', 'inspektor') then
        select t.id into r from public.t2_tomon_taqdim t where t.manba_jadval = v_jadval and t.manba_id = v_id and t.taqdim_etuvchi_kompaniya_id = n.kompaniya_id
           and t.qabul_qiluvchi_kompaniya_id = v_kt and t.holat in ('yuborilgan', 'ko_rilmoqda') order by t.id desc limit 1;
        if found then v_amal := v_amal || jsonb_build_array(jsonb_build_object('kalit', 'taqdim_qaror', 'id', r.id)); end if;
      end if;
      if v_jadval = 't2_akt' then
        if not v_egasi and b.id is not null and public._t2_f2_tekshiruv_rol_v1(p_actor_id, b.id) = 'tekshiruvchi'
           and not exists (select 1 from public.t2_f2_tekshiruv t where t.bog_id = b.id and t.tekshiruvchi_id = p_actor_id and t.holat <> 'qoralama') then
          v_amal := v_amal || '[{"kalit":"f2_tekshir"}]'::jsonb;
        end if;
        if v_egasi then
          if public.t2_permission_allowed_v2(n.kompaniya_id, p_actor_id, 'f2.prepare') then
            if b.id is not null and exists (select 1 from public.t2_f2_tekshiruv t join public.t2_f2_tekshiruv_taklif g on g.tekshiruv_id = t.id where t.bog_id = b.id and g.qaror = 'kutilmoqda') then
              v_amal := v_amal || '[{"kalit":"taklif_korish"}]'::jsonb;
            end if;
            if v_m->>'ichki_holat' in ('draft', 'rejected') then v_amal := v_amal || '[{"kalit":"f2_yakunla"}]'::jsonb; end if;
          end if;
          if v_m->>'ichki_holat' in ('submitted', 'checked') and public.t2_permission_allowed_v2(n.kompaniya_id, p_actor_id, 'f2.approve') then v_amal := v_amal || '[{"kalit":"f2_tasdiqla"}]'::jsonb; end if;
          if v_xulosa = 'amalda' and public.t2_permission_allowed_v2(n.kompaniya_id, p_actor_id, 'financial.write') then
            if not exists (select 1 from jsonb_array_elements(v_bogliq) g where g->>'tur' = 'forma3') then v_amal := v_amal || '[{"kalit":"f3_yoz"}]'::jsonb;
            elsif not exists (select 1 from jsonb_array_elements(v_bogliq) g where g->>'tur' = 'tolov') then v_amal := v_amal || '[{"kalit":"tolov_yoz"}]'::jsonb; end if;
          end if;
        end if;
      elsif v_jadval = 't2_aosr' and v_egasi and v_xulosa = 'qoralama' and public.t2_permission_allowed_v2(n.kompaniya_id, p_actor_id, 'document.write') then
        v_amal := v_amal || '[{"kalit":"aosr_yakunla"}]'::jsonb;
      elsif v_jadval = 't2_sub_akt' and v_egasi and v_m->>'ichki_holat' in ('qoralama', 'tuzatish') then
        v_amal := v_amal || '[{"kalit":"sub_akt_tuzat"}]'::jsonb;
      elsif v_jadval = 't2_forma3' and v_egasi and v_xulosa = 'amalda' and public.t2_permission_allowed_v2(n.kompaniya_id, p_actor_id, 'financial.write')
         and not exists (select 1 from public.t2_tolov t join public.t2_forma3_akt q on q.akt_id = t.akt_id where q.forma3_id = v_id and t.holat <> 'bekor') then
        v_amal := v_amal || '[{"kalit":"tolov_yoz"}]'::jsonb;
      end if;
      -- Qog'ozda imzolangan + skan: alohida dalil turi. Skan rekvizit yozuvi (t2_akt_rekvizit) moliya ruxsatini, АОСР fayli hujjat ruxsatini talab qiladi.
      if v_egasi and v_xulosa = 'amalda' and v_yetmaydi ? 'skan'
         and public.t2_permission_allowed_v2(n.kompaniya_id, p_actor_id, case v_jadval when 't2_akt' then 'financial.write' else 'document.write' end) then
        v_amal := v_amal || '[{"kalit":"skan_biriktir"}]'::jsonb;
      end if;
    elsif v_xulosa = 'ozgargan' and v_egasi and v_jadval in ('t2_akt', 't2_aosr', 't2_naryad', 'hr_tabel', 'hisobot_m29', 'hisobot_nakopitelniy') then
      v_amal := v_amal || '[{"kalit":"qayta_chiqar"}]'::jsonb;
    end if;
    v_tomon := jsonb_build_object('egasi', v_egasi, 'rol', v_rol, 'chiqargan', v_kim, 'ichki_holat', v_m->>'ichki_holat',
      'holat_vaqti', v_m->'holat_vaqti', 'sabab', case when v_egasi then v_m->>'sabab' end,
      'zanjir', v_zanjir, 'tekshiruvlar', coalesce(v_tek, '[]'::jsonb), 'yetishmaydi', v_yetmaydi, 'bogliq', v_bogliq,
      'nusxa_bor', n.hujjat_id is not null, 'amallar', v_amal,
      'manba', jsonb_build_object('jadval', v_jadval, 'id', v_id, 'obyekt_id', coalesce((v_m->>'obyekt_id')::bigint, n.obyekt_id)));
  end if;

  return jsonb_build_object('ok', true, 'xulosa', v_xulosa, 'sabab', v_sabab, 'joriy_token', v_joriy,
    'hujjat', jsonb_build_object('turi', coalesce(public._t2_nashr_manba_tur_v1(v_jadval)->>'turi', n.turi),
      'raqam', v_surat->>'raqam', 'sana', v_surat->>'sana', 'oy', v_surat->>'oy', 'kompaniya', v_komp, 'ikkinchi_tomon', v_ikki, 'chiqarilgan', public._t2_nashr_oxirgi_v1(n.id, n.vaqt)),
    'dalil', jsonb_build_object('mazmun_xesh', n.mazmun_xesh, 'manba_mos', v_mos, 'ozgargan', case when v_xulosa in ('ozgargan', 'yangi_tahrir') then coalesce(v_farq, '[]'::jsonb) else '[]'::jsonb end, 'tekshirildi', now()),
    'korish', k->>'daraja', 'tomon', v_tomon);
end $$;

-- RAHBAR NAZORATI. Faqat rahbar rollari, faqat o'z kompaniyasi hujjatlari. Summa qaytmaydi.
-- kutmoqda: imzo/tasdiq kutayotgan hujjat - kimda (yo'l qadami, taqdim, F-2 tasdig'i, spisaniya bosqichi, imzolashdagi shartnoma) va qachondan beri.
-- nusxalar: chiqarilgan QR lardan p_limit tasi QR skanerdagi AYNAN O'SHA o'qish (t2_nashr_holat_v1) bilan tekshiriladi; faqat amalda bo'lmaganlari qaytadi.
--   Davr hisobotlari (hisobot_*) tekshirilmaydi: butun obyekt o'qiladi, ro'yxat uchun og'ir - ular skanerda tekshiriladi. Keyingi sahifa: p_dan = keyingi.
create or replace function public.t2_imzo_nazorat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_dan bigint default null, p_limit integer default 30) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 30), 1), 50); v_kut jsonb; v_jami integer; v_nusxa jsonb := '[]'::jsonb; h jsonb; r record; v_soni integer := 0; v_oxir bigint;
begin
  if p_actor_id is null or p_kompaniya_id is null or not exists (select 1 from public.t2_azolik a join public.t2_foydalanuvchi u on u.id = a.foydalanuvchi_id and u.holat = 'faol'
       where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' and a.rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director')) then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ');
  end if;
  if p_dan is null then
    with u as (
      (select 'zanjir' tur, z.id, z.sarlavha nom, q.rol, q.kompaniya_id kk, null::text taraf, q.muddat, coalesce((select max(o.qaror_vaqti) from public.t2_hujjat_zanjir_qadam o where o.zanjir_id = z.id), z.yaratildi) dan
         from public.t2_hujjat_zanjir z join public.t2_hujjat_zanjir_qadam q on q.zanjir_id = z.id and q.holat = 'navbat'
        where z.holat = 'jarayonda' and z.kompaniya_id = p_kompaniya_id order by z.id limit 200)
      union all
      (select 'taqdim', t.id, t.nom, 'qaror', t.qabul_qiluvchi_kompaniya_id, null, null, t.taqdim_vaqti from public.t2_tomon_taqdim t
        where t.taqdim_etuvchi_kompaniya_id = p_kompaniya_id and t.holat in ('yuborilgan', 'ko_rilmoqda') order by t.id limit 200)
      union all
      (select 'f2', a.id, concat_ws(' ', 'F-2 №', nullif(btrim(a.raqam), ''), to_char(a.oy, 'MM.YYYY')), 'boss', a.kompaniya_id, null, null, coalesce((select max(x.created_at) from public.t2_akt_holat_tarix x where x.akt_id = a.id), a.yangilandi)
         from public.t2_akt a where a.kompaniya_id = p_kompaniya_id and a.tur = 'f2' and a.lifecycle_status in ('submitted', 'checked')
          and not exists (select 1 from public.t2_hujjat_zanjir z where z.manba_jadval = 't2_akt' and z.manba_id = a.id and z.holat = 'jarayonda') order by a.id limit 200)
      union all
      (select 'spisaniya', m.id, 'АС-' || m.id || ' ' || right(m.davr, 2) || '.' || left(m.davr, 4), case m.holat when 'pto_kutmoqda' then 'pto' when 'mjsh_kutmoqda' then 'mjsh' else 'bugalter' end, m.kompaniya_id, null, null,
              case m.holat when 'pto_kutmoqda' then m.tuzildi when 'mjsh_kutmoqda' then coalesce(m.pto_vaqt, m.tuzildi) else coalesce(m.mjsh_vaqt, m.pto_vaqt, m.tuzildi) end
         from public.t2_m29_tasdiq m where m.kompaniya_id = p_kompaniya_id and m.holat in ('pto_kutmoqda', 'mjsh_kutmoqda', 'bugalter_kutmoqda') order by m.id limit 200)
      union all
      (select 'shartnoma', s.id, coalesce('№ ' || nullif(btrim(s.raqam), ''), s.nom, '№ ' || s.id), 'imzo', s.zakazchik_kompaniya_id, nullif(btrim(s.taraf), ''), null, s.yangilandi
         from public.t2_shartnoma s where s.kompaniya_id = p_kompaniya_id and s.holat = 'imzolashda' order by s.id limit 200)),
    x as (select u.*, count(*) over () jami, row_number() over (order by u.dan nulls last, u.tur, u.id) rn from u)
    select coalesce(jsonb_agg(jsonb_build_object('tur', x.tur, 'id', x.id, 'nom', left(x.nom, 200), 'rol', x.rol, 'kompaniya', coalesce(k.nom, x.taraf), 'ozimiz', x.kk is not distinct from p_kompaniya_id,
             'kim', case when x.kk = p_kompaniya_id then (select string_agg(i.ism, ', ') from (select left(coalesce(nullif(btrim(f.ism), ''), f.login), 80) ism from public.t2_azolik a join public.t2_foydalanuvchi f on f.id = a.foydalanuvchi_id
               where a.kompaniya_id = p_kompaniya_id and a.holat = 'faol' and f.holat = 'faol' and (a.rol = x.rol or (x.rol in ('boss', 'rahbar', 'director') and a.rol in ('boss', 'rahbar', 'director')))
               order by a.id limit 3) i) end,
             'muddat', x.muddat, 'dan', x.dan, 'kun', case when x.dan is not null then greatest(0, extract(epoch from now() - x.dan)::bigint / 86400) end) order by x.rn), '[]'::jsonb), coalesce(max(x.jami), 0)
      into v_kut, v_jami from x left join public.t2_kompaniya k on k.id = x.kk where x.rn <= 200;
  end if;
  for r in select n.id, n.token, n.chiqargan_id, (select left(coalesce(nullif(btrim(u.ism), ''), u.login), 120) from public.t2_foydalanuvchi u where u.id = n.chiqargan_id) kim
             from public.t2_nashr n where n.kompaniya_id = p_kompaniya_id and (p_dan is null or n.id < p_dan)
              and (select m.manba_jadval from public.t2_nashr_manba m where m.nashr_id = n.id and m.manba_id is not null order by m.id desc limit 1) not like 'hisobot\_%' order by n.id desc limit v_lim loop
    v_soni := v_soni + 1; v_oxir := r.id;
    h := public.t2_nashr_holat_v1(r.token, null);
    if h->>'xulosa' in ('bekor', 'ozgargan', 'yangi_tahrir') then
      v_nusxa := v_nusxa || jsonb_build_array(jsonb_build_object('token', r.token, 'xulosa', h->'xulosa', 'sabab', h->'sabab', 'hujjat', h->'hujjat', 'ozgargan', h->'dalil'->'ozgargan', 'joriy_token', h->'joriy_token', 'kim', r.kim));
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'kutmoqda', v_kut, 'kutmoqda_jami', v_jami, 'nusxalar', v_nusxa, 'tekshirildi', v_soni, 'keyingi', case when v_soni = v_lim then v_oxir end);
end $$;

-- QAYTA CHIQARISH REJASI (dry-run). Manbaga bog'lanmagan QR lar («holati noma'lum») va ularga mos yozuv nomzodi. HECH NARSA YOZMAYDI va bog'lamaydi:
-- fayl nomi dalil emas. Bog'lash faqat hujjat qayta yasalib, mazmun xeshi nashrdagi bilan BIR XIL chiqsa (t2_nashr_tayyor_v1 o'sha tokenni qaytaradi -> t2_nashr_manba_v1).
create or replace function public.t2_nashr_qayta_reja_v1(p_actor_id bigint, p_kompaniya_id bigint, p_dan bigint default null, p_limit integer default 50) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 100); v_q jsonb; v_s jsonb; v_soni integer; v_oxir bigint;
begin
  if p_actor_id is null or p_kompaniya_id is null or not exists (select 1 from public.t2_azolik a join public.t2_foydalanuvchi u on u.id = a.foydalanuvchi_id and u.holat = 'faol'
       where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' and a.rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director')) then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ');
  end if;
  if p_dan is null then
    select coalesce(jsonb_object_agg(s.turi, s.soni), '{}'::jsonb) into v_s from (select n.turi, count(*) soni from public.t2_nashr n where n.kompaniya_id = p_kompaniya_id
      and not exists (select 1 from public.t2_nashr_manba m where m.nashr_id = n.id and m.manba_id is not null) group by n.turi) s;
  end if;
  with n as (select n.*, to_date(substring(n.atama from '(20[0-9]{2}-(?:0[1-9]|1[0-2]))'), 'YYYY-MM') oy from public.t2_nashr n
      where n.kompaniya_id = p_kompaniya_id and (p_dan is null or n.id < p_dan) and not exists (select 1 from public.t2_nashr_manba m where m.nashr_id = n.id and m.manba_id is not null) order by n.id desc limit v_lim),
  c as (
    select n.id, 't2_akt' jadval, b.akt_id mid from n join public.t2_f2_tekshiruv_bog b on b.nashr_id = n.id
    union
    select n.id, 't2_akt', a.id from n join public.t2_akt a on a.kompaniya_id = p_kompaniya_id and a.obyekt_id = n.obyekt_id and a.tur = 'f2' and a.oy = n.oy and a.yaratildi <= n.vaqt
     where n.turi = 'f2' and not exists (select 1 from public.t2_f2_tekshiruv_bog b where b.nashr_id = n.id)
    union
    select n.id, 't2_forma3', f.id from n join public.t2_forma3 f on f.kompaniya_id = p_kompaniya_id and f.davr_boshi <= n.oy and f.davr_oxiri >= n.oy and (n.obyekt_id is null or f.obyekt_id is null or f.obyekt_id = n.obyekt_id) where n.turi = 'forma3'
    union
    select n.id, 't2_aosr', o.id from n join public.t2_aosr o on o.kompaniya_id = p_kompaniya_id and o.obyekt_id = n.obyekt_id and nullif(btrim(o.raqam), '') is not null
      and n.atama ~ ('(^|[^0-9])' || regexp_replace(btrim(o.raqam), '([^0-9A-Za-zА-Яа-я])', '\\\1', 'g') || '([^0-9]|$)') where n.turi = 'aosr'
    union
    select n.id, 'hisobot_' || n.turi, n.obyekt_id * 1000000 + to_char(n.oy, 'YYYYMM')::bigint from n where n.turi in ('m29', 'nakopitelniy') and n.obyekt_id is not null and n.oy is not null),
  g as (select c.id, count(*) soni, min(c.jadval) jadval, min(c.mid) mid from c group by c.id)
  select coalesce(jsonb_agg(jsonb_build_object('token', n.token, 'turi', n.turi, 'nom', n.atama, 'chiqarilgan', n.vaqt, 'nusxa_bor', n.hujjat_id is not null,
           'reja', case when coalesce(g.soni, 0) = 0 then 'topilmadi' when g.soni = 1 then 'aniq' else 'tanlash' end, 'nomzod_soni', coalesce(g.soni, 0),
           'nomzod', case when g.soni = 1 then jsonb_build_object('jadval', g.jadval, 'id', g.mid) end) order by n.id desc), '[]'::jsonb), count(*), min(n.id)
    into v_q, v_soni, v_oxir from n left join g on g.id = n.id;
  return jsonb_build_object('ok', true, 'dry_run', true, 'turlar', v_s, 'qatorlar', v_q, 'keyingi', case when v_soni = v_lim then v_oxir end);
end $$;

do $g$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace
     and (p.proname like 't2\_nashr\_%' or p.proname like '\_t2\_nashr\_%' or p.proname = 't2_imzo_nazorat_v1') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $g$;
commit;
