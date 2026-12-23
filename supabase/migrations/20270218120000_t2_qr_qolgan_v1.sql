-- 20270218120000 - QR QOLGAN HUJJATLAR (20270215120000 ustiga; docs/HUJJAT_ISHONCH.md §5). Yangi mexanizm yo'q: xuddi shu t2_nashr_manba va xulosa.
-- Yangi manbalar: ostatka, slichitelniy, akt-sverka (ikki ko'rinishi), instruktaj jurnallari, shaxsiy karta, material zayavkasi.
-- Hujjat jadvallari o'zgarmaydi, backfill yo'q, summa va xodim ismi hech bir ochiq javobda QAYTMAYDI. Migratsiyani EGASI qo'llaydi.
-- Rollback: .rollback.sql. Qabul: .acceptance.sql. Test: supabase/tests/qr-qolgan-pglite.mjs.
-- versiya: texnik (xesh faqat faol smeta qatorlarini o'qiydi)
begin;

alter table public.t2_nashr_manba drop constraint if exists t2_nashr_manba_manba_jadval_check;
alter table public.t2_nashr_manba add constraint t2_nashr_manba_manba_jadval_check check (manba_jadval in ('t2_akt', 't2_aosr', 't2_forma3', 't2_sub_akt',
  't2_shartnoma', 't2_shartnoma_ds', 't2_smeta_ozgarish', 't2_naryad', 't2_sklad_harakat', 't2_m29_tasdiq', 't2_hr_tatil', 'hr_qabul', 'hr_shartnoma', 'hr_boshash', 'hr_tabel', 'hisobot_m29', 'hisobot_nakopitelniy', 'hisobot_ostatka', 'hisobot_slichitelniy', 'bux_sverka', 'bux_sverka_tomon', 'hse_kirish', 'hse_ish_joyi', 'hr_karta', 't2_erp_taminot'));

create or replace function public._t2_nashr_manba_tur_v1(p_jadval text) returns jsonb language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_object('turi', t, 'ruxsat', r, 'ichki', i) from (values
    ('t2_akt', 'f2', 'f2.read', false), ('t2_aosr', 'aosr', 'document.read', false), ('t2_forma3', 'forma3', 'financial.read', false), ('t2_sub_akt', 'sub_akt', 'document.read', false),
    ('t2_shartnoma', 'shartnoma', 'document.read', false), ('t2_shartnoma_ds', 'shartnoma_ds', 'document.read', false), ('t2_smeta_ozgarish', null, 'smeta.read', false),
    ('t2_naryad', 'naryad', 'smeta.read', true), ('t2_sklad_harakat', null, 'warehouse.read', true), ('t2_m29_tasdiq', 'spisaniya_akti', 'warehouse.read', true),
    ('t2_hr_tatil', 'kadr_hujjati', 'hr.read', true), ('hr_qabul', 'kadr_hujjati', 'hr.read', true), ('hr_shartnoma', 'kadr_hujjati', 'hr.read', true), ('hr_boshash', 'kadr_hujjati', 'hr.read', true),
    ('hr_tabel', 'tabel', 'hr.read', true), ('hisobot_m29', 'm29', 'f2.read', false), ('hisobot_nakopitelniy', 'nakopitelniy', 'f2.read', false),
    ('hisobot_ostatka', 'ostatka', 'smeta.read', false), ('hisobot_slichitelniy', 'slichitelniy', 'smeta.read', false),
    ('bux_sverka', 'akt_sverki', 'accounting.read', true), ('bux_sverka_tomon', 'akt_sverki', 'accounting.read', true),
    ('hse_kirish', 'hse_jurnal', 'document.read', true), ('hse_ish_joyi', 'hse_jurnal', 'document.read', true),
    ('hr_karta', 'kadr_hujjati', 'hr.read', true), ('t2_erp_taminot', 'zayavka', 'procurement.read', true)) v(j, t, r, i) where j = p_jadval
$$;

-- Yangi manbalar. manba_id:
--   hisobot_ostatka / hisobot_slichitelniy / hse_kirish / hse_ish_joyi : obyekt_id * 1000000 + YYYYMM
--   bux_sverka        : kontragent_id * 100000000 + YYYYMMDD (davr oxiri)
--   bux_sverka_tomon  : (kompaniya_id * 100000 + ikkinchi kompaniya_id) * 1000000 + YYMMDD (davr oxiri)
--   hr_karta          : kadr_id;  t2_erp_taminot : zayavka id
create or replace function public._t2_nashr_manba_holat_qolgan_v1(p_jadval text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c record; v_ob bigint; v_oy date; v_k bigint; v_k2 bigint; v_kn bigint; v_kn2 bigint; v_gacha date; v_t text; v_d integer;
        v_a text; v_b text; v_c text; v_d2 text;
begin
  if p_id is null or p_id <= 0 then return null; end if;

  if p_jadval in ('hisobot_ostatka', 'hisobot_slichitelniy', 'hse_kirish', 'hse_ish_joyi') then
    if p_id % 1000000 not between 200001 and 210012 or p_id % 100 not between 1 and 12 then return null; end if;
    v_ob := p_id / 1000000; v_oy := make_date((p_id % 1000000 / 100)::integer, (p_id % 100)::integer, 1);
    select o.kompaniya_id into v_k from public.t2_obyekt o where o.id = v_ob;
    if v_k is null then return null; end if;

    if p_jadval in ('hse_kirish', 'hse_ish_joyi') then
      -- Jurnal: obyektga biriktirilgan xodimlarning shu oydagi (bekor qilinmagan) instruktaj yozuvlari (t2_hr_hse_royxat_v1 bilan bir xil to'plam).
      select public._t2_nashr_xesh_v1(coalesce(string_agg(jsonb_build_array(h.id, h.kadr_id, h.tur, h.sana, h.instruktor, h.mavzu)::text, E'\n' order by h.id), ''))
        into v_a from public.t2_hr_hse_instruktaj h
       where h.kompaniya_id = v_k and h.bekor is null and h.sana >= v_oy and h.sana < v_oy + interval '1 month'
         and h.tur in (select unnest(case when p_jadval = 'hse_kirish' then array['kirish'] else array['birlamchi', 'takroriy', 'rejadan_tashqari', 'maqsadli'] end))
         and h.kadr_id in (select b.kadr_id from public.t2_kadr_bog b where b.obyekt_id = v_ob and b.holat = 'faol');
      return jsonb_build_object('kompaniya_id', v_k, 'obyekt_id', v_ob, 'holat', 'amalda', 'amalda_sabab', 'hisobot_mos', 'surat', jsonb_build_object('oy', v_oy),
        'qismlar', jsonb_build_object('instruktaj', v_a));
    end if;

    -- Ostatka = smeta - fakt; slichitelniy = smeta, fakt va tasdiqlangan F-2. Hujjat «hozirgi holat» bo'yicha tuziladi: oy chegarasi yo'q.
    select public._t2_nashr_xesh_v1(coalesce(string_agg(jsonb_build_array(q.id, trim_scale(q.hajm)::text, trim_scale(q.narx)::text, trim_scale(q.norma)::text)::text, E'\n' order by q.id), '')) into v_a
      from public.t2_qator q where q.obyekt_id = v_ob and q.versiya_holat = 'faol';
    select public._t2_nashr_xesh_v1(coalesce(string_agg(jsonb_build_array(a.id, q.qator_id, trim_scale(q.hajm)::text)::text, E'\n' order by a.id, q.qator_id, q.id), '')) into v_b
      from public.t2_akt a join public.t2_akt_qator q on q.akt_id = a.id
     where a.obyekt_id = v_ob and a.kompaniya_id = v_k and a.tur = 'fakt' and a.holat <> 'bekor';
    select public._t2_nashr_xesh_v1(coalesce(string_agg(x.s, E'\n' order by x.s), '')) into v_c from (
      select jsonb_build_array('bajarilmadi', b.qator_id, trim_scale(b.hajm)::text)::text s from public.t2_qator_bajarilmadi b where b.obyekt_id = v_ob and b.kompaniya_id = v_k and b.holat = 'faol'
      union all
      select jsonb_build_array('ozgarish', o.id)::text from public.t2_smeta_ozgarish o where o.obyekt_id = v_ob and o.kompaniya_id = v_k and o.holat = 'tasdiqlangan') x;
    if p_jadval = 'hisobot_slichitelniy' then
      select public._t2_nashr_xesh_v1(coalesce(string_agg(jsonb_build_array(a.id, q.qator_id, trim_scale(coalesce(q.certified_quantity, q.hajm))::text, trim_scale(coalesce(q.certified_amount, q.summa))::text)::text, E'\n' order by a.id, q.qator_id, q.id), '')) into v_d2
        from public.t2_akt a join public.t2_akt_qator q on q.akt_id = a.id
       where a.obyekt_id = v_ob and a.kompaniya_id = v_k and a.tur = 'f2' and a.holat = 'tasdiqlangan';
    end if;
    return jsonb_build_object('kompaniya_id', v_k, 'obyekt_id', v_ob, 'holat', 'amalda', 'amalda_sabab', 'hisobot_mos', 'surat', jsonb_build_object('oy', v_oy),
      'qismlar', jsonb_strip_nulls(jsonb_build_object('smeta', v_a, 'hajmlar', v_b, 'istisno', v_c, 'aktlar', v_d2)));

  elsif p_jadval = 'bux_sverka' then
    v_t := (p_id % 100000000)::text; v_kn := p_id / 100000000;
    if v_t !~ '^20[0-9]{2}(0[1-9]|1[0-2])(0[1-9]|[12][0-9]|3[01])$' then return null; end if;
    v_oy := make_date(substr(v_t, 1, 4)::integer, substr(v_t, 5, 2)::integer, 1);
    if substr(v_t, 7, 2)::integer > extract(day from v_oy + interval '1 month' - interval '1 day') then return null; end if;
    v_gacha := v_oy + (substr(v_t, 7, 2)::integer - 1);
    select k.kompaniya_id into v_k from public.t2_kontragent k where k.id = v_kn;
    if v_k is null then return null; end if;
    select public._t2_nashr_xesh_v1(coalesce(string_agg(jsonb_build_array(p.id, p.sana, p.dt_kod, p.kt_kod, trim_scale(p.summa)::text)::text, E'\n' order by p.id), '')) into v_a
      from public.t2_bux_provodka p where p.kompaniya_id = v_k and p.kontragent_id = v_kn and p.sana <= v_gacha;
    return jsonb_build_object('kompaniya_id', v_k, 'holat', 'amalda', 'amalda_sabab', 'hisobot_mos', 'surat', jsonb_build_object('sana', v_gacha), 'qismlar', jsonb_build_object('hisob', v_a));

  elsif p_jadval = 'bux_sverka_tomon' then
    v_t := lpad((p_id % 1000000)::text, 6, '0'); v_k := p_id / 1000000 / 100000; v_k2 := p_id / 1000000 % 100000;
    if v_t !~ '^[0-9]{2}(0[1-9]|1[0-2])(0[1-9]|[12][0-9]|3[01])$' or v_k <= 0 or v_k2 <= 0 or v_k = v_k2 then return null; end if;
    v_oy := make_date(2000 + substr(v_t, 1, 2)::integer, substr(v_t, 3, 2)::integer, 1);
    if substr(v_t, 5, 2)::integer > extract(day from v_oy + interval '1 month' - interval '1 day') then return null; end if;
    v_gacha := v_oy + (substr(v_t, 5, 2)::integer - 1);
    if not exists (select 1 from public.t2_tomon_aloqa a where a.holat = 'faol'
         and ((a.taklif_kompaniya_id = v_k and a.qabul_kompaniya_id = v_k2) or (a.taklif_kompaniya_id = v_k2 and a.qabul_kompaniya_id = v_k))) then return null; end if;
    select k.id into v_kn from public.t2_kontragent k, public.t2_kompaniya kk where kk.id = v_k2 and k.kompaniya_id = v_k and k.inn = nullif(btrim(kk.inn), '') order by k.id limit 1;
    select k.id into v_kn2 from public.t2_kontragent k, public.t2_kompaniya kk where kk.id = v_k and k.kompaniya_id = v_k2 and k.inn = nullif(btrim(kk.inn), '') order by k.id limit 1;
    select public._t2_nashr_xesh_v1(coalesce(string_agg(jsonb_build_array(p.id, p.sana, p.dt_kod, p.kt_kod, trim_scale(p.summa)::text)::text, E'\n' order by p.id), '')) into v_a
      from public.t2_bux_provodka p where p.kompaniya_id = v_k and p.kontragent_id = v_kn and p.sana <= v_gacha;
    select public._t2_nashr_xesh_v1(coalesce(string_agg(jsonb_build_array(p.id, p.sana, p.dt_kod, p.kt_kod, trim_scale(p.summa)::text)::text, E'\n' order by p.id), '')) into v_b
      from public.t2_bux_provodka p where p.kompaniya_id = v_k2 and p.kontragent_id = v_kn2 and p.sana <= v_gacha;
    return jsonb_build_object('kompaniya_id', v_k, 'boshqa_kompaniya_id', v_k2, 'holat', 'amalda', 'amalda_sabab', 'hisobot_mos', 'surat', jsonb_build_object('sana', v_gacha),
      'qismlar', jsonb_build_object('hisob', v_a, 'ikkinchi_hisob', v_b));

  elsif p_jadval = 'hr_karta' then
    select k.kompaniya_id, k.ism_sharif, k.lavozim, x.qabul_sana, x.bosh_sana into c
      from public.t2_hr_xodim x join public.t2_kadr_mustaqil k on k.id = x.kadr_id and k.kompaniya_id = x.kompaniya_id where x.kadr_id = p_id;
    if not found then return null; end if;
    return jsonb_build_object('kompaniya_id', c.kompaniya_id, 'holat', 'amalda', 'amalda_sabab', 'yozuv_mos', 'surat', '{}'::jsonb,
      'qismlar', jsonb_build_object('xodim', public._t2_nashr_xesh_v1(btrim(coalesce(c.ism_sharif, ''))),
        'shartlar', public._t2_nashr_xesh_v1(jsonb_build_array(btrim(coalesce(c.lavozim, '')), c.qabul_sana, c.bosh_sana)::text)));

  elsif p_jadval = 't2_erp_taminot' then
    select * into c from public.t2_erp_taminot where id = p_id;
    if not found then return null; end if;
    return jsonb_build_object('kompaniya_id', c.kompaniya_id, 'obyekt_id', c.obyekt_id,
      'holat', case when c.status in ('rejected', 'cancelled') then 'bekor' when c.status in ('draft', 'submitted') then 'qoralama' else 'amalda' end,
      'ichki_holat', c.status, 'amalda_sabab', 'yozuv_mos', 'surat', '{}'::jsonb,
      'qismlar', jsonb_build_object('qatorlar', public._t2_nashr_xesh_v1(jsonb_build_array(c.item_text, trim_scale(c.requested_qty)::text, c.unit, c.required_date)::text)));
  end if;
  return null;
end $$;

-- Matn 20270215120000 dagidek; farqi faqat yangi manbalar uchun bitta yo'naltirish qatori.
create or replace function public._t2_nashr_manba_holat_v2(p_jadval text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c record; r record; v_ob bigint; v_oy date; v_k bigint; v_akt text; v_hajm text; v_narx text; v_ustama text; v_smeta text; v_ombor text; v_soni integer; v_ok boolean;
begin
  if p_jadval in ('hisobot_ostatka', 'hisobot_slichitelniy', 'bux_sverka', 'bux_sverka_tomon', 'hse_kirish', 'hse_ish_joyi', 'hr_karta', 't2_erp_taminot') then return public._t2_nashr_manba_holat_qolgan_v1(p_jadval, p_id); end if;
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

do $g$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace
     and (p.proname like 't2\_nashr\_%' or p.proname like '\_t2\_nashr\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $g$;
commit;
