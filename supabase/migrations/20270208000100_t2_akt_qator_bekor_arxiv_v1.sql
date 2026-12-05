-- 20270208000100 - Q1 S0: BEKOR qilingan F-2 akt qatorlari R2 sovuq arxiviga (t2_akt_qator). QO'LLANMAYDI (egasi tasdiqlaydi, tungi poezd).
-- 05.12: funksiya tanalari 20270204000400 (#848, prod) ustiga qurilgan - onboarding xulosalash shoxi saqlanadi.
-- Asos (prod o'lchovi 05.12, faqat o'qish): t2_akt_qator 75 MB (heap 58 + indeks 18), 77 078 qator. Shundan F-2 BEKOR aktlar (55 ta)
-- 25 877 qator (33,6 %) - deyarli hammasida og'ir raw_snapshot (o'rtacha 557 B). Ular hech qaysi hisobga kirmaydi (bekor), faqat tarix.
-- Yangi platforma EMAS: 20261224300000 + 20270202000500 (#821) qator-arxiv ramkasi (batch -> R2 -> qayta o'qish -> manifest -> o'chirish,
-- tiklash t2_arxiv_tikla_v1) ishlatiladi. Bu migratsiya faqat:
--  1) siyosat: t2_akt_qator qator-arxiv, 21 kun (TS reyestri frontend/functions/_shared/arxiv-siyosat.ts bilan mos);
--  2) _t2_arxiv_shart_v1('t2_akt_qator'): FAQAT shunday qator sovuq -
--       a) akti tur='f2' VA holat='bekor' VA bekor qilinganiga >= 21 kun (lifecycle_cancelled_at, bo'lmasa yangilandi);
--       b) boshqa hech bir qator unga replaces_line_id / manba_akt_qator_id bilan havola qilmaydi (FK va storno/zamena zanjiri buzilmaydi);
--       c) akt t2_akt_correction_link da qatnashmaydi (tuzatish zanjiri issiq qoladi).
--     Tasdiqlangan / qoralama / fakt akt qatori HECH QACHON nomzod emas. Shart o'chirishda QAYTA tekshiriladi (ochir_v1).
--  3) t2_arxiv_ochir_v1 / t2_arxiv_tikla_v1: t2_akt_qator uchun shu tranzaksiya ichida foydalanuvchi triggerlari o'chiriladi
--     (ALTER TABLE ... DISABLE TRIGGER USER, oxirida ENABLE; xato bo'lsa tranzaksiya bilan birga qaytadi). Sabab: bekor aktning qatorlari
--     arxivga ketganda hosila ishlar (hujjat qayta yaratish navbati, oylik to'plam, ko'zgu, kesh belgisi) ishga tushmasligi kerak - bekor akt
--     hech qaysi hisobga kirmaydi; tiklashda versiya_guard almashtirilgan smeta qatoriga tarixiy qatorni qaytarishni rad etardi.
--     FK (ichki RI triggerlari) O'CHIRILMAYDI. Tiklash faqat BEKOR F-2 akt qatorlarini qabul qiladi (boshqasi -> TIKLASH_FAQAT_BEKOR_F2).
-- Boshqa jadvallar uchun ochir/tikla aynan avvalgi matn (rollback faylida asl nusxa).
-- ESLATMA: DELETE diskni qaytarmaydi - hajm faqat VACUUM FULL public.t2_akt_qator dan keyin kamayadi (~25-28 MB kutiladi; vaqtincha ~50 MB joy kerak).
begin;
set local lock_timeout = '3s';

-- ───────── 1. Jadvalga xos qo'shimcha shart (alias doim q) ─────────
create or replace function public._t2_arxiv_shart_v1(p_jadval text)
returns text language sql immutable set search_path to 'public', 'pg_temp' as $$
  select case p_jadval
    when 't2_ozgarish' then
      ' and (q.jadval is distinct from ''t2_qator'' or (q.qator_id is not null'
      || ' and exists (select 1 from public.t2_qator_muhr m where m.qator_id = q.qator_id and m.yopildi is null)'
      || ' and q.vaqt < (select min(m2.asos_vaqt) from public.t2_qator_muhr m2 where m2.qator_id = q.qator_id and m2.yopildi is null)))'
    when 't2_signal' then
      ' and q.state in (''resolved'', ''dismissed'') and coalesce(q.resolved_at, q.updated_at) < now() - interval ''14 days'''
    when 't2_onboarding_command_log' then ' and q.arxivlangan_at is null and public._t2_onboarding_xulosa_ruxsat_v1(q.command)'
    when 't2_akt_qator' then
      ' and exists (select 1 from public.t2_akt a where a.id = q.akt_id and a.tur = ''f2'' and a.holat = ''bekor'''
      || ' and coalesce(a.lifecycle_cancelled_at, a.yangilandi) < now() - interval ''21 days'')'
      || ' and not exists (select 1 from public.t2_akt_qator r where r.replaces_line_id = q.id and r.id <> q.id)'
      || ' and not exists (select 1 from public.t2_akt_qator r where r.manba_akt_qator_id = q.id and r.id <> q.id)'
      || ' and not exists (select 1 from public.t2_akt_correction_link l where l.original_akt_id = q.akt_id or l.replacement_akt_id = q.akt_id)'
    else ''
  end
$$;

-- ───────── 2. O'chirish: t2_akt_qator uchun hosila triggerlarsiz ─────────
create or replace function public.t2_arxiv_ochir_v1(p_jadval text, p_r2_key text, p_idlar text[])
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
set statement_timeout to '30s' set lock_timeout to '3s' as $$
declare s public.t2_arxiv_siyosat; m public.t2_arxiv_bolak; v_n bigint;
begin
  select * into s from public.t2_arxiv_siyosat where jadval = p_jadval and rejim = 'qator-arxiv';
  if not found then return jsonb_build_object('ok', false, 'code', 'JADVAL_NOMALUM'); end if;
  select * into m from public.t2_arxiv_bolak where jadval = p_jadval and r2_key = p_r2_key;
  if not found then return jsonb_build_object('ok', false, 'code', 'MANIFEST_YOQ'); end if;
  if p_idlar is null or cardinality(p_idlar) = 0 or cardinality(p_idlar) > 2000 or cardinality(p_idlar) <> m.qator_soni then
    return jsonb_build_object('ok', false, 'code', 'SON_MOS_EMAS');
  end if;
  -- Onboarding jurnali: DELETE o'rniga xulosalash (20270204000400 dan aynan).
  if s.jadval = 't2_onboarding_command_log' then
    update public.t2_onboarding_command_log q
       set xulosa = public._t2_onboarding_xulosa_v1(q.natija),
           natija = public._t2_onboarding_xulosa_v1(q.natija) || jsonb_build_object('arxivlangan', true),
           arxivlangan_at = now()
     where q.operation_id = any (p_idlar::uuid[]) and q.arxivlangan_at is null
       and public._t2_onboarding_xulosa_ruxsat_v1(q.command)
       and q.created_at < now() - make_interval(days => s.saqlash_kun);
    get diagnostics v_n = row_count;
    update public.t2_arxiv_bolak set ochirildi = now() where id = m.id;
    return jsonb_build_object('ok', true, 'ochirildi', 0, 'xulosalandi', v_n, 'rejim', 'xulosa');
  end if;
  -- Bekor F-2 qatorlari: hosila triggerlari (hujjat navbati, oylik to'plam, ko'zgu, kesh, qulf) shu tranzaksiyada ishlamaydi. FK qoladi.
  if s.jadval = 't2_akt_qator' then execute 'alter table public.t2_akt_qator disable trigger user'; end if;
  -- Muddat, siyosat sharti VA jadvalga xos shart QAYTA tekshiriladi: o'zgargan/yangilangan/jonli bo'lib qolgan qator o'chirilmaydi.
  execute format('delete from public.%1$I q where q.%2$I = any($1::%3$s[]) and q.%4$I < now() - make_interval(days => %5$s)%6$s%7$s',
    s.jadval, s.kalit, s.kalit_tur, s.vaqt, s.saqlash_kun,
    case when s.shart_ustun is not null then format(' and q.%I is distinct from %L', s.shart_ustun, s.shart_emas) else '' end,
    public._t2_arxiv_shart_v1(s.jadval))
    using p_idlar;
  get diagnostics v_n = row_count;
  if s.jadval = 't2_akt_qator' then execute 'alter table public.t2_akt_qator enable trigger user'; end if;
  update public.t2_arxiv_bolak set ochirildi = now() where id = m.id;
  return jsonb_build_object('ok', true, 'ochirildi', v_n);
end $$;

-- ───────── 3. Tiklash: t2_akt_qator faqat BEKOR F-2 akt qatorlari, hosila triggerlarsiz ─────────
create or replace function public.t2_arxiv_tikla_v1(p_jadval text, p_r2_key text, p_qatorlar jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
set statement_timeout to '30s' set lock_timeout to '3s' as $$
declare s public.t2_arxiv_siyosat; v_n bigint;
begin
  select * into s from public.t2_arxiv_siyosat where jadval = p_jadval and rejim = 'qator-arxiv';
  if not found then return jsonb_build_object('ok', false, 'code', 'JADVAL_NOMALUM'); end if;
  if not exists (select 1 from public.t2_arxiv_bolak where jadval = p_jadval and r2_key = p_r2_key) then return jsonb_build_object('ok', false, 'code', 'MANIFEST_YOQ'); end if;
  if jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) > 2000 then return jsonb_build_object('ok', false, 'code', 'QATORLAR_NOTOGRI'); end if;
  if s.jadval = 't2_akt_qator' then
    if exists (select 1 from jsonb_array_elements(p_qatorlar) e
                where not exists (select 1 from public.t2_akt a
                                   where a.id = (e->>'akt_id')::bigint and a.tur = 'f2' and a.holat = 'bekor')) then
      return jsonb_build_object('ok', false, 'code', 'TIKLASH_FAQAT_BEKOR_F2');
    end if;
    execute 'alter table public.t2_akt_qator disable trigger user';
  end if;
  execute format('insert into public.%1$I overriding system value select * from jsonb_populate_recordset(null::public.%1$I, $1) on conflict do nothing', s.jadval) using p_qatorlar;
  get diagnostics v_n = row_count;
  if s.jadval = 't2_akt_qator' then execute 'alter table public.t2_akt_qator enable trigger user'; end if;
  update public.t2_arxiv_bolak set tiklandi = now() where jadval = p_jadval and r2_key = p_r2_key;
  return jsonb_build_object('ok', true, 'kiritildi', v_n);
end $$;

-- ───────── 4. Siyosat (TS reyestri arxiv-siyosat.ts bilan mos) ─────────
insert into public.t2_arxiv_siyosat (jadval, rejim, saqlash_kun, kalit, kalit_tur, vaqt, shart_ustun, shart_emas, format, tiklash, izoh) values
  ('t2_akt_qator', 'qator-arxiv', 21, 'id', 'bigint', 'yangilandi', null, null, 'ndjson.gz', 't2_arxiv_tikla_v1',
   'faqat BEKOR F-2 akt qatorlari (bekor qilinganiga >= 21 kun, havolasiz, tuzatish zanjirida emas); tasdiqlangan/qoralama/fakt HECH QACHON')
on conflict (jadval) do update set rejim = excluded.rejim, saqlash_kun = excluded.saqlash_kun, kalit = excluded.kalit, kalit_tur = excluded.kalit_tur,
  vaqt = excluded.vaqt, shart_ustun = excluded.shart_ustun, shart_emas = excluded.shart_emas, format = excluded.format, tiklash = excluded.tiklash, izoh = excluded.izoh;

-- ───────── 5. Ruxsatlar (faqat service_role) ─────────
do $g$
declare f text;
begin
  foreach f in array array['public._t2_arxiv_shart_v1(text)', 'public.t2_arxiv_ochir_v1(text, text, text[])', 'public.t2_arxiv_tikla_v1(text, text, jsonb)'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f || ' to service_role';
  end loop;
end $g$;

comment on function public._t2_arxiv_shart_v1(text) is 'Arxiv sovuq-sharti: muhr oynasidan oldingi o''zgarish yozuvlari (muhr jadvali orqali); bekor F-2 akt qatorlari (t2_akt_qator). versiya: tarix (qator o''zgarish tarixi va bekor F-2 tarixi, faol/almashtirilgan farqsiz).';

commit;
