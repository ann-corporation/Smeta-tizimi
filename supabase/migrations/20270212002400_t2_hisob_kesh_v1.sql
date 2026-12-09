-- HISOB KESH (2026-12-09, egasi qoidasi: og'ir natija BIR MARTA hisoblanadi, saqlanadi, manba o'zgarmaguncha SAQLANGANIDAN o'qiladi).
-- Bitta umumiy qatlam: t2_hisob_kesh (tur, obyekt_id, kalit) + versiya. Pul mantig'i O'ZGARMAYDI: 6 ASL funksiya
-- (nakopitelniy, ostatka, financials, reestr, akt summa, rahbar paneli) AYNAN O'ZGARMAYDI (nomi, tanasi, imzosi tegilmaydi). Yangi t2_kesh_*_v1 funksiyalari: ruxsat tekshiruvi HAR DOIM keshdan oldin, keyin
-- versiya mos kelsa keshdan, aks holda ASL funksiyani chaqirib yozadi. Chaqiruvchilar yangi nomlarga o'tkazildi. Natija jsonb-teng (generated_at keshlangan paytniki).
--
-- VERSIYA = md5( obyekt jurnali (F0: t2_obyekt_jurnal sanog'i+max id, kompaniya darajasi, tozalash chegarasi)
--              + t2_hisob_oqim (F0 jurnali QAMRAMAGAN manbalar: sanog'i+max id, obyekt va kompaniya darajasi)
--              + obyekt satri (nom, holat, versiya, loyiha, yangilandi) + HISOB KODI (funksiya tanalari + view ta'riflari xeshi)
--              + vaqt kaliti (nakopitelniy: oy; rahbar paneli: kun) ).
-- Sanoq (count) ham kiradi: ketma-ket id lar commit tartibida emas (parallel tranzaksiya max(id) ni oshirmay commit qilishi mumkin).
--
-- MANBA -> VERSIYA (har funksiya, tekshiruv: .acceptance.sql 4-bo'lim "X o'zgardi -> versiya o'zgardi"):
--   t2_nakopitelniy_v2        t2_qator, t2_akt, t2_akt_qator, t2_akt_podval, t2_nakrutka_podval, t2_nakrutka_koef, t2_svod_yaxlit, t2_smeta_versiya,
--                             t2_shartnoma_bog (F0 jurnali) + t2_smeta_ozgarish, t2_smeta_revision, t2_qator_bajarilmadi, t2_shartnoma, t2_nakrutka (oqim)
--                             + t2_obyekt (satr) + kod + oy (davr bo'sh bo'lsa joriy oy)
--   t2_object_ostatka_paket_v1 / t2_object_financials_v1: shu manbalar + t2_tolov, t2_xarajat (oqim), obyekt satri, kod
--   t2_akt_reestr_obyekt_v1   t2_akt, t2_akt_qator (+ boshqalari ortiqcha, zarar yo'q), kod
--   t2_akt_summa_paket_v1     akt o'z podvali + svod/yaxlit + nakrutka + qator (obyekt versiyasi), kod. TASDIQLANGAN F-2 ham obyekt versiyasi bilan:
--                             paket t2_qator/koef/svod ni ham o'qiydi, ular tasdiqdan keyin o'zgarishi mumkin -> "abadiy" kesh pul xavfi bo'lardi.
--                             Obyekt o'zgarmasa (arxiv obyektlar) amalda abadiy turadi.
--   t2_rahbar_panel_v1        kompaniyaning HAMMA obyekt jurnali + oqim (shartnoma, shartnoma_ds, loyiha, f2_reestr_jami, signal, tolov, xarajat,
--                             erp_taminot, forma3, sklad_qoldiq, nakrutka ...) + obyekt satrlari + t2_obyekt_kesh/iflos holati + kod + KUN (current_date).
-- t2_qator_holat — VIEW (funksiya emas): o'ralmaydi. Uni o'qiydigan funksiyalar (nakopitelniy) keshlanadi.
--
-- Hajm: natija > 1 MB (saqlangan, siqilgan; 512 KB da eng og`ir nakopitelniy 20 s kesh bo`lmasdi) bo'lsa yozilmaydi; jami > 16 MB bo'lsa yangi yozuv yo'q; kunlik tozalash: 14 kundan eski + 12 MB dan oshgani.
-- Parallellik: yozish pg_try_advisory_xact_lock + INSERT .. ON CONFLICT DO UPDATE (satr qulfini kutmaydi, hisoblash vaqtida qulf yo'q).
-- O'qish-faqat tranzaksiyada (GET / read-only) yozish jimgina o'tkazib yuboriladi (xato bermaydi). Funksiyalar VOLATILE: PostgREST POST bilan
-- chaqiradi (hamma chaqiruvchi POST yoki to'g'ridan-to'g'ri SQL); GET kerak bo'lsa asl (keshsiz) funksiyani chaqiring yoki POST ga o'ting.
-- Qo'llashdan oldin: egasi ruxsati (trigger + 2 jadval + cron).

-- ---------- 1) jadvallar ----------
create table if not exists public.t2_hisob_oqim (
  id           bigint generated always as identity primary key,
  kompaniya_id bigint,
  obyekt_id    bigint,
  vaqt         timestamptz not null default now(),
  constraint t2_hisob_oqim_nuqta check (kompaniya_id is not null or obyekt_id is not null)
);
create index if not exists t2_hisob_oqim_obyekt_ix on public.t2_hisob_oqim (obyekt_id, id desc) where obyekt_id is not null;
create index if not exists t2_hisob_oqim_komp_ix on public.t2_hisob_oqim (kompaniya_id, id desc);
alter table public.t2_hisob_oqim enable row level security;
revoke all on table public.t2_hisob_oqim from public, anon, authenticated;
comment on table public.t2_hisob_oqim is 'Hisob keshi versiyasi: F0 jurnali qamramagan manbalar o''zgarishi (faqat-qo''shiladi, statement-level trigger). obyekt_id NULL = kompaniya darajasi.';

create table if not exists public.t2_hisob_kesh (
  kompaniya_id bigint not null,
  obyekt_id    bigint not null,            -- 0 = kompaniya darajasi
  tur          text   not null,
  kalit        text   not null default '',
  versiya      text   not null,
  natija       jsonb  not null,
  hisoblandi   timestamptz not null default now(),
  ms           integer,
  bayt         integer,
  primary key (tur, obyekt_id, kalit)
);
alter table public.t2_hisob_kesh alter column natija set compression lz4;
create index if not exists t2_hisob_kesh_hisoblandi_ix on public.t2_hisob_kesh (hisoblandi);
alter table public.t2_hisob_kesh enable row level security;
revoke all on table public.t2_hisob_kesh from public, anon, authenticated;
comment on table public.t2_hisob_kesh is 'Og''ir hisob natijasi bir marta hisoblanadi va saqlanadi; versiya mos kelsa o''qiladi (egasi qoidasi 2026-12). Hajm cheklangan, kunlik tozalanadi.';

create index if not exists t2_obyekt_jurnal_obyekt_id_ix on public.t2_obyekt_jurnal (obyekt_id, id desc) where obyekt_id is not null;
create index if not exists t2_obyekt_jurnal_komp_id_ix on public.t2_obyekt_jurnal (kompaniya_id, id desc) where obyekt_id is null;

-- ---------- 2) oqim triggerlari (F0 jurnali qamramagan manbalar) ----------
create or replace function public._t2_hisob_oqim_obyekt_tr() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if tg_op = 'DELETE' then
    insert into public.t2_hisob_oqim (kompaniya_id, obyekt_id)
    select distinct coalesce(s.kompaniya_id, (select o.kompaniya_id from public.t2_obyekt o where o.id = s.obyekt_id)), s.obyekt_id from old_t s;
  elsif tg_op = 'INSERT' then
    insert into public.t2_hisob_oqim (kompaniya_id, obyekt_id)
    select distinct coalesce(s.kompaniya_id, (select o.kompaniya_id from public.t2_obyekt o where o.id = s.obyekt_id)), s.obyekt_id from new_t s;
  else
    insert into public.t2_hisob_oqim (kompaniya_id, obyekt_id)
    select distinct coalesce(s.kompaniya_id, (select o.kompaniya_id from public.t2_obyekt o where o.id = s.obyekt_id)), s.obyekt_id
      from (select kompaniya_id, obyekt_id from new_t union select kompaniya_id, obyekt_id from old_t) s;
  end if;
  return null;
end $$;
create or replace function public._t2_hisob_oqim_komp_tr() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if tg_op = 'DELETE' then
    insert into public.t2_hisob_oqim (kompaniya_id) select distinct kompaniya_id from old_t where kompaniya_id is not null;
  elsif tg_op = 'INSERT' then
    insert into public.t2_hisob_oqim (kompaniya_id) select distinct kompaniya_id from new_t where kompaniya_id is not null;
  else
    insert into public.t2_hisob_oqim (kompaniya_id)
    select distinct kompaniya_id from (select kompaniya_id from new_t union select kompaniya_id from old_t) s where kompaniya_id is not null;
  end if;
  return null;
end $$;
revoke all on function public._t2_hisob_oqim_obyekt_tr(), public._t2_hisob_oqim_komp_tr() from public, anon, authenticated;

do $$
declare r record; v_op text; v_ref text;
begin
  for r in select * from (values
      ('public.t2_qator_bajarilmadi', '_t2_hisob_oqim_obyekt_tr'),
      ('public.t2_smeta_ozgarish',    '_t2_hisob_oqim_obyekt_tr'),
      ('public.t2_smeta_revision',    '_t2_hisob_oqim_obyekt_tr'),
      ('public.t2_erp_taminot',       '_t2_hisob_oqim_obyekt_tr'),
      ('public.t2_forma3',            '_t2_hisob_oqim_obyekt_tr'),
      ('public.t2_tolov',             '_t2_hisob_oqim_obyekt_tr'),
      ('public.t2_xarajat',           '_t2_hisob_oqim_obyekt_tr'),
      ('public.t2_sklad_qoldiq',      '_t2_hisob_oqim_obyekt_tr'),
      ('public.t2_shartnoma',         '_t2_hisob_oqim_komp_tr'),
      ('public.t2_shartnoma_ds',      '_t2_hisob_oqim_komp_tr'),
      ('public.t2_loyiha',            '_t2_hisob_oqim_komp_tr'),
      ('public.t2_f2_reestr_jami',    '_t2_hisob_oqim_komp_tr'),
      ('public.t2_signal',            '_t2_hisob_oqim_komp_tr'),
      ('public.t2_nakrutka',          '_t2_hisob_oqim_komp_tr')) v(tbl, fn)
  loop
    if to_regclass(r.tbl) is null then raise exception 'hisob oqim: jadval yo''q %', r.tbl; end if;
    foreach v_op in array array['INSERT','UPDATE','DELETE'] loop
      v_ref := case v_op when 'INSERT' then 'NEW TABLE AS new_t' when 'DELETE' then 'OLD TABLE AS old_t' else 'OLD TABLE AS old_t NEW TABLE AS new_t' end;
      execute format('drop trigger if exists %I on %s', 't2_hisob_oqim_' || lower(v_op), r.tbl);
      execute format('create trigger %I after %s on %s referencing %s for each statement execute function public.%I()',
                     't2_hisob_oqim_' || lower(v_op), v_op, r.tbl, v_ref, r.fn);
    end loop;
  end loop;
end $$;

-- ---------- 3) kod xeshi va versiya ----------
create or replace function public._t2_hisob_kod_v1() returns text
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select md5(
    coalesce((select string_agg(p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' || md5(p.prosrc) || md5(coalesce(p.proconfig::text, '')), ',' order by p.proname, pg_get_function_identity_arguments(p.oid))
                from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = any (array['_t2_akt_qator_yaxlit_summami_v1', '_t2_akt_reestr_hisob_v1', '_t2_f2_manfiy_v1', '_t2_f2_mumkin_v1', '_t2_f2_narxda_v1', '_t2_f2_qoralama_qator_v1', '_t2_kaskad_yakun_v1', '_t2_nakrutka_kaskad_v1', '_t2_obyekt_nk_v1', '_t2_ostatka_agg_v1', '_t2_qator_holat_v2', '_t2_r2_v1', '_t2_smeta_qatlam_qator_v1', '_t2_summa_agg_v1', '_t2_summa_paket_hisob_v1', '_t2_summa_paket_jam_v1', '_t2_summa_paket_kesh_v1', '_t2_summa_paket_tashqari_v1', '_t2_summa_paket_v1', '_t2_transport_chiqar_v1', 't2_akt_reestr_obyekt_v1', 't2_akt_summa_paket_v1', 't2_almashtirilgan_hajm', 't2_almashtirilgan_oz_hajm', 't2_almashtirilgan_summa_hisob', 't2_nakopitelniy_v2', 't2_nakrutka_default_v1', 't2_nakrutka_hisob', 't2_nakrutka_hisobla_v1', 't2_nakrutka_koef', 't2_nakrutka_koef_jadval_v1', 't2_nakrutka_podval_smeta_nk_v1', 't2_nakrutka_yaxlit_qosh_v2', 't2_object_financials_v1', 't2_object_ostatka_paket_v1', 't2_obyekt_nakrutka', 't2_pul_bilan_yopiladi_v1', 't2_qator_asl_v1', 't2_rahbar_panel_v1', 't2_svod_yaxlit_obyekt_v1', 't2_zamena_reja_hajm', 't2_zamena_reja_qoplash_v1'])), '')
    || '|' ||
    coalesce((select string_agg(c.relname || md5(pg_get_viewdef(c.oid)), ',' order by c.relname)
                from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'v' and c.relname = any (array['t2_akt_reestr', 't2_obyekt_nakrutka', 't2_qator_holat', 't2_rs_hosila_v1', 't2_zamena_qoplash'])), ''))
$$;

-- p_obyekt > 0: obyekt darajasi; 0/NULL: kompaniya darajasi (butun kompaniya). p_zona: 'oy' | 'kun' (vaqtga bog'liq hisoblar). p_qosh: qo'shimcha xesh.
create or replace function public._t2_hisob_versiya_v1(p_komp bigint, p_obyekt bigint, p_kod text, p_zona text default null, p_qosh text default null)
returns text language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
declare v jsonb; v_ch text; v_z text;
begin
  select pastki::text into v_ch from public.t2_obyekt_jurnal_chegara where id = 1;
  v_z := case p_zona when 'oy' then to_char(current_date, 'YYYY-MM') when 'kun' then current_date::text else '' end;
  if coalesce(p_obyekt, 0) > 0 then
    v := jsonb_build_array(
      (select jsonb_build_array(count(*), max(id)) from public.t2_obyekt_jurnal where obyekt_id = p_obyekt),
      (select jsonb_build_array(count(*), max(id)) from public.t2_obyekt_jurnal where kompaniya_id = p_komp and obyekt_id is null),
      (select jsonb_build_array(count(*), max(id)) from public.t2_hisob_oqim where obyekt_id = p_obyekt),
      (select jsonb_build_array(count(*), max(id)) from public.t2_hisob_oqim where kompaniya_id = p_komp and obyekt_id is null),
      (select jsonb_build_array(o.nom, o.holat, o.versiya, o.loyiha_id, o.kompaniya_id, o.yangilandi) from public.t2_obyekt o where o.id = p_obyekt));
  else
    v := jsonb_build_array(
      (select jsonb_build_array(count(*), max(j.id)) from public.t2_obyekt_jurnal j where j.obyekt_id in (select o.id from public.t2_obyekt o where o.kompaniya_id = p_komp)),
      (select jsonb_build_array(count(*), max(id)) from public.t2_obyekt_jurnal where kompaniya_id = p_komp and obyekt_id is null),
      (select jsonb_build_array(count(*), max(id)) from public.t2_hisob_oqim where kompaniya_id = p_komp),
      (select md5(string_agg(jsonb_build_array(o.id, o.nom, o.holat, o.versiya, o.loyiha_id, o.yangilandi)::text, ',' order by o.id)) from public.t2_obyekt o where o.kompaniya_id = p_komp));
  end if;
  return md5(jsonb_build_array('hisob-kesh/1', v, v_ch, p_kod, v_z, p_qosh)::text);
end $$;

-- ---------- 4) o'qish / yozish ----------
create or replace function public._t2_kesh_ol(p_tur text, p_obyekt bigint, p_kalit text, p_versiya text)
returns jsonb language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select k.natija from public.t2_hisob_kesh k
   where k.tur = p_tur and k.obyekt_id = coalesce(p_obyekt, 0) and k.kalit = coalesce(p_kalit, '') and k.versiya = p_versiya
$$;

create or replace function public._t2_kesh_yoz(p_tur text, p_komp bigint, p_obyekt bigint, p_kalit text, p_versiya text, p_natija jsonb, p_ms integer default null)
returns boolean language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $$
declare v_b integer; v_jami bigint; v_o bigint := coalesce(p_obyekt, 0); v_k text := coalesce(p_kalit, '');
begin
  if p_natija is null or p_versiya is null or p_komp is null then return false; end if;
  if current_setting('transaction_read_only') = 'on' then return false; end if;                       -- GET / read-only: yozilmaydi, xato ham yo'q
  if pg_column_size(p_natija) > 16 * 1024 * 1024 then return false; end if;                            -- siqilmagan xom chegara
  if not pg_try_advisory_xact_lock(hashtextextended('t2_hisob_kesh|' || p_tur || '|' || v_o || '|' || v_k, 0)) then return false; end if;  -- boshqasi yozyapti: kutmaymiz
  select coalesce(sum(bayt), 0) into v_jami from public.t2_hisob_kesh;
  if v_jami > 16 * 1024 * 1024 then return false; end if;                                              -- umumiy chegara (baza 500 MB ga yaqin)
  insert into public.t2_hisob_kesh as t (kompaniya_id, obyekt_id, tur, kalit, versiya, natija, hisoblandi, ms)
  values (p_komp, v_o, p_tur, v_k, p_versiya, p_natija, now(), p_ms)
  on conflict (tur, obyekt_id, kalit) do update
    set kompaniya_id = excluded.kompaniya_id, versiya = excluded.versiya, natija = excluded.natija, hisoblandi = excluded.hisoblandi, ms = excluded.ms;
  select pg_column_size(k.natija) into v_b from public.t2_hisob_kesh k where k.tur = p_tur and k.obyekt_id = v_o and k.kalit = v_k;
  if v_b > 1024 * 1024 then                                                                            -- saqlangan (siqilgan) hajm > 1 MB (o`lchandi: eng og`ir 2 obyekt 625-822 KB)
    delete from public.t2_hisob_kesh where tur = p_tur and obyekt_id = v_o and kalit = v_k;
    return false;
  end if;
  update public.t2_hisob_kesh set bayt = v_b where tur = p_tur and obyekt_id = v_o and kalit = v_k;
  return true;
end $$;

create or replace function public.t2_hisob_kesh_tozala_v1(p_kun integer default 14, p_max_bayt bigint default 12582912, p_oqim_kun integer default 30)
returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $$
declare a integer; b integer; c integer; d integer;
begin
  delete from public.t2_hisob_kesh where hisoblandi < now() - make_interval(days => p_kun);
  get diagnostics a = row_count;
  with s as (select tur, obyekt_id, kalit, sum(coalesce(bayt, 0)) over (order by hisoblandi desc, tur, obyekt_id, kalit) as c from public.t2_hisob_kesh)
  delete from public.t2_hisob_kesh k using s where s.tur = k.tur and s.obyekt_id = k.obyekt_id and s.kalit = k.kalit and s.c > p_max_bayt;
  get diagnostics b = row_count;
  delete from public.t2_hisob_oqim q
   where q.vaqt < now() - make_interval(days => p_oqim_kun)
     and q.id not in (select max(x.id) from public.t2_hisob_oqim x group by x.obyekt_id, x.kompaniya_id);
  get diagnostics c = row_count;
  select count(*) into d from public.t2_hisob_kesh;
  return jsonb_build_object('eski', a, 'hajm_oshgan', b, 'oqim', c, 'qolgan', d);
end $$;
revoke all on function public._t2_hisob_kod_v1(), public._t2_hisob_versiya_v1(bigint, bigint, text, text, text), public._t2_kesh_ol(text, bigint, text, text),
  public._t2_kesh_yoz(text, bigint, bigint, text, text, jsonb, integer), public.t2_hisob_kesh_tozala_v1(integer, bigint, integer) from public, anon, authenticated;
grant execute on function public.t2_hisob_kesh_tozala_v1(integer, bigint, integer) to service_role;

do $c$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 't2_hisob_kesh_tozala') then perform cron.unschedule('t2_hisob_kesh_tozala'); end if;
    perform cron.schedule('t2_hisob_kesh_tozala', '40 21 * * *', $$select public.t2_hisob_kesh_tozala_v1(14, 12582912, 30)$$);
  end if;
end $c$;

-- ---------- 5) keshli yangi funksiyalar (ASL 6 funksiya O'ZGARMAYDI: nomi, tanasi, imzosi, ruxsati bir xil) ----------
-- Har biri: ASL imzo bilan bir xil argumentlar -> AVVAL ruxsat tekshiruvi (keshdan oldin) -> versiya mos kelsa keshdan -> aks holda ASL funksiyani
-- chaqirib natijani yozadi. VOLATILE (yozadi) + faqat service_role (asl ruxsat bilan bir xil).

-- 5.1 nakopitelniy (eng og'ir: katta obyektda 60 s gacha)
create or replace function public.t2_kesh_nakopitelniy_v1(p_obyekt_id bigint, p_actor_id bigint, p_davr date default null::date, p_limit integer default 500, p_faqat_faol boolean default true, p_offset integer default 0)
 returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_komp bigint; v_kalit text; v_ver text; v_r jsonb; v_t0 timestamptz;
begin
  select kompaniya_id into v_komp from public.t2_obyekt where id = p_obyekt_id;
  if v_komp is null then return public.t2_nakopitelniy_v2(p_obyekt_id, p_actor_id, p_davr, p_limit, p_faqat_faol, p_offset); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);      -- ruxsat HAR DOIM keshdan oldin
  v_kalit := format('d=%s|l=%s|f=%s|o=%s', coalesce(p_davr::text, ''), coalesce(p_limit::text, ''), coalesce(p_faqat_faol::text, ''), coalesce(p_offset::text, ''));
  v_ver := public._t2_hisob_versiya_v1(v_komp, p_obyekt_id, public._t2_hisob_kod_v1(), 'oy');
  v_r := public._t2_kesh_ol('nakopitelniy', p_obyekt_id, v_kalit, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public.t2_nakopitelniy_v2(p_obyekt_id, p_actor_id, p_davr, p_limit, p_faqat_faol, p_offset);
  if v_r->>'ok' = 'true' then
    perform public._t2_kesh_yoz('nakopitelniy', v_komp, p_obyekt_id, v_kalit, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  end if;
  return v_r;
end $function$;

-- 5.2 ostatka paketi: HAR OBYEKT alohida keshlanadi, keyin yig'iladi
create or replace function public.t2_kesh_ostatka_paket_v1(p_kompaniya_id bigint, p_actor_id bigint, p_object_ids bigint[])
 returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_ids bigint[]; v_kod text; v_o bigint; v_ver text; v_e jsonb; v_hit jsonb := '[]'::jsonb; v_miss bigint[] := '{}'; v_vers jsonb := '{}'::jsonb; v_new jsonb; v_t0 timestamptz; v_ms integer;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'object.read');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.read');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.read');
  if p_object_ids is null or coalesce(array_ndims(p_object_ids), 1) <> 1 or exists (select 1 from unnest(p_object_ids) x(id) where id is null or id <= 0) then
    return public.t2_object_ostatka_paket_v1(p_kompaniya_id, p_actor_id, p_object_ids);   -- xatoni asl funksiya ko'taradi
  end if;
  select coalesce(array_agg(distinct id order by id), '{}'::bigint[]) into v_ids from unnest(p_object_ids) x(id);
  if cardinality(v_ids) > 50 or exists (select 1 from unnest(v_ids) x(id) left join public.t2_obyekt o on o.id = x.id and o.kompaniya_id = p_kompaniya_id where o.id is null) then
    return public.t2_object_ostatka_paket_v1(p_kompaniya_id, p_actor_id, p_object_ids);
  end if;
  v_kod := public._t2_hisob_kod_v1();
  foreach v_o in array v_ids loop
    v_ver := public._t2_hisob_versiya_v1(p_kompaniya_id, v_o, v_kod);
    v_e := public._t2_kesh_ol('ostatka', v_o, '', v_ver);
    if v_e is null then v_miss := v_miss || v_o; v_vers := v_vers || jsonb_build_object(v_o::text, v_ver);
    else v_hit := v_hit || jsonb_build_array(v_e); end if;
  end loop;
  if cardinality(v_miss) > 0 then
    v_t0 := clock_timestamp();
    v_new := public.t2_object_ostatka_paket_v1(p_kompaniya_id, p_actor_id, v_miss)->'objects';
    v_ms := (extract(epoch from clock_timestamp() - v_t0) * 1000 / cardinality(v_miss))::integer;
    for v_e in select e from jsonb_array_elements(v_new) e order by (e->>'obyekt_id')::bigint loop
      perform public._t2_kesh_yoz('ostatka', p_kompaniya_id, (v_e->>'obyekt_id')::bigint, '', v_vers->>(v_e->>'obyekt_id'), v_e, v_ms);
    end loop;
    v_hit := v_hit || v_new;
  end if;
  return jsonb_build_object('ok', true, 'kompaniya_id', p_kompaniya_id,
    'objects', (select coalesce(jsonb_agg(e order by (e->>'obyekt_id')::bigint), '[]'::jsonb) from jsonb_array_elements(v_hit) e));
end $function$;

-- 5.3 moliya paketi: shu usul; t2.fin_ichki=1 (kesh to'ldiruvchi, jonli hisob) — to'g'ridan-to'g'ri asl funksiya
create or replace function public.t2_kesh_financials_v1(p_kompaniya_id bigint, p_actor_id bigint, p_object_ids bigint[])
 returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_ids bigint[]; v_kod text; v_o bigint; v_ver text; v_e jsonb; v_hit jsonb := '[]'::jsonb; v_miss bigint[] := '{}'; v_vers jsonb := '{}'::jsonb; v_new jsonb; v_t0 timestamptz; v_ms integer;
begin
  if coalesce(current_setting('t2.fin_ichki', true), '') = '1' then
    return public.t2_object_financials_v1(p_kompaniya_id, p_actor_id, p_object_ids);
  end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'object.read');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.read');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.read');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'f2.read');
  if p_object_ids is null or coalesce(array_ndims(p_object_ids), 1) <> 1 or exists (select 1 from unnest(p_object_ids) x(id) where id is null or id <= 0) then
    return public.t2_object_financials_v1(p_kompaniya_id, p_actor_id, p_object_ids);
  end if;
  select coalesce(array_agg(distinct id order by id), '{}'::bigint[]) into v_ids from unnest(p_object_ids) x(id);
  if cardinality(v_ids) > 200 or exists (select 1 from unnest(v_ids) x(id) left join public.t2_obyekt o on o.id = x.id and o.kompaniya_id = p_kompaniya_id where o.id is null) then
    return public.t2_object_financials_v1(p_kompaniya_id, p_actor_id, p_object_ids);
  end if;
  v_kod := public._t2_hisob_kod_v1();
  foreach v_o in array v_ids loop
    v_ver := public._t2_hisob_versiya_v1(p_kompaniya_id, v_o, v_kod);
    v_e := public._t2_kesh_ol('financials', v_o, '', v_ver);
    if v_e is null then v_miss := v_miss || v_o; v_vers := v_vers || jsonb_build_object(v_o::text, v_ver);
    else v_hit := v_hit || jsonb_build_array(v_e); end if;
  end loop;
  if cardinality(v_miss) > 0 then
    v_t0 := clock_timestamp();
    v_new := public.t2_object_financials_v1(p_kompaniya_id, p_actor_id, v_miss)->'objects';
    v_ms := (extract(epoch from clock_timestamp() - v_t0) * 1000 / cardinality(v_miss))::integer;
    for v_e in select e from jsonb_array_elements(v_new) e order by (e->>'obyekt_id')::bigint loop
      perform public._t2_kesh_yoz('financials', p_kompaniya_id, (v_e->>'obyekt_id')::bigint, '', v_vers->>(v_e->>'obyekt_id'), v_e, v_ms);
    end loop;
    v_hit := v_hit || v_new;
  end if;
  return jsonb_build_object('ok', true, 'kompaniya_id', p_kompaniya_id, 'basis', 'direct',
    'objects', (select coalesce(jsonb_agg(e order by (e->>'obyekt_id')::bigint), '[]'::jsonb) from jsonb_array_elements(v_hit) e));
end $function$;

-- 5.4 F-2 reestri: butun natija (p_tur=null) keshlanadi, p_tur filtri keshdan keyin asl funksiya bilan bir xil
create or replace function public.t2_kesh_akt_reestr_v1(p_obyekt_id bigint, p_actor_id bigint, p_tur text default null::text)
 returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_k bigint; v_n jsonb; v_ver text; v_t0 timestamptz;
begin
  select o.kompaniya_id into v_k from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_k is null then return public.t2_akt_reestr_obyekt_v1(p_obyekt_id, p_actor_id, p_tur); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_k, p_actor_id);
  perform public.t2_require_permission_v2(v_k, p_actor_id, 'f2.read');
  v_ver := public._t2_hisob_versiya_v1(v_k, p_obyekt_id, public._t2_hisob_kod_v1());
  v_n := public._t2_kesh_ol('akt_reestr', p_obyekt_id, '', v_ver);
  if v_n is null then
    v_t0 := clock_timestamp();
    v_n := public.t2_akt_reestr_obyekt_v1(p_obyekt_id, p_actor_id, null);
    if v_n is not null and v_n->>'ok' is distinct from 'false' then
      perform public._t2_kesh_yoz('akt_reestr', v_k, p_obyekt_id, '', v_ver, v_n, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
    end if;
  end if;
  if p_tur is null then return v_n; end if;
  return jsonb_build_object('ok', true, 'qatorlar', coalesce((select jsonb_agg(t.e order by t.n) from jsonb_array_elements(v_n->'qatorlar') with ordinality t(e, n) where t.e->>'tur' = p_tur), '[]'::jsonb));
end $function$;

-- 5.5 F-2 summa paketi (MCP/jami/ish-oqimi): obyekt versiyasi bilan (tasdiqlangan F-2 ham: paket t2_qator/koef/svod ni o'qiydi)
create or replace function public.t2_kesh_akt_summa_v1(p_akt_id bigint, p_actor_id bigint)
 returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_obyekt bigint; v_komp bigint; v_ver text; v_r jsonb; v_t0 timestamptz;
begin
  select a.obyekt_id, a.kompaniya_id into v_obyekt, v_komp from public.t2_akt a where a.id = p_akt_id and a.tur in ('f2', 'fakt');
  if v_komp is null then return public.t2_akt_summa_paket_v1(p_akt_id, p_actor_id); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);
  perform public.t2_require_permission_v2(v_komp, p_actor_id, 'f2.read');
  v_ver := public._t2_hisob_versiya_v1(v_komp, v_obyekt, public._t2_hisob_kod_v1());
  v_r := public._t2_kesh_ol('akt_summa', v_obyekt, p_akt_id::text, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public.t2_akt_summa_paket_v1(p_akt_id, p_actor_id);
  if v_r->>'ok' = 'true' then
    perform public._t2_kesh_yoz('akt_summa', v_komp, v_obyekt, p_akt_id::text, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  end if;
  return v_r;
end $function$;

-- 5.6 rahbar paneli (kompaniya darajasi: obyekt_id=0; vaqt kaliti = kun; t2_obyekt_kesh holati versiyaga kiradi)
create or replace function public.t2_kesh_rahbar_panel_v1(p_kompaniya_id bigint, p_actor_id bigint, p_davr_dan date default null::date, p_davr_gacha date default null::date, p_obyekt_id bigint default null::bigint)
 returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_ob bigint[]; v_ver text; v_r jsonb; v_kalit text; v_qosh text; v_t0 timestamptz;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  if (p_davr_dan is not null and p_davr_gacha is not null and p_davr_dan > p_davr_gacha)
     or (p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id))
     or coalesce(current_setting('t2.kesh_eskirgan', true), '') <> '' then
    return public.t2_rahbar_panel_v1(p_kompaniya_id, p_actor_id, p_davr_dan, p_davr_gacha, p_obyekt_id);   -- xato yo'li / sessiya sozlamasiga bog'liq
  end if;
  if p_obyekt_id is not null then v_ob := array[p_obyekt_id];
  else select coalesce(array_agg(id order by id), '{}') into v_ob from public.t2_obyekt where kompaniya_id = p_kompaniya_id; end if;
  v_qosh := md5(public._t2_kesh_panel_holat_v1(v_ob)::text
    || coalesce((select jsonb_agg(jsonb_build_array(k.obyekt_id, k.hisoblandi) order by k.obyekt_id)::text from public.t2_obyekt_kesh k where k.obyekt_id = any (v_ob)), '')
    || coalesce((select string_agg(i.obyekt_id::text, ',' order by i.obyekt_id) from public.t2_obyekt_kesh_iflos i where i.obyekt_id = any (v_ob)), ''));
  v_kalit := format('dan=%s|gacha=%s|ob=%s|k=%s', coalesce(p_davr_dan::text, ''), coalesce(p_davr_gacha::text, ''), coalesce(p_obyekt_id::text, ''), p_kompaniya_id);
  v_ver := public._t2_hisob_versiya_v1(p_kompaniya_id, 0, public._t2_hisob_kod_v1(), 'kun', v_qosh);
  v_r := public._t2_kesh_ol('rahbar_panel', 0, v_kalit, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public.t2_rahbar_panel_v1(p_kompaniya_id, p_actor_id, p_davr_dan, p_davr_gacha, p_obyekt_id);
  if v_r->>'ok' = 'true' then
    perform public._t2_kesh_yoz('rahbar_panel', p_kompaniya_id, 0, v_kalit, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  end if;
  return v_r;
end $function$;

revoke all on function public.t2_kesh_nakopitelniy_v1(bigint, bigint, date, integer, boolean, integer), public.t2_kesh_ostatka_paket_v1(bigint, bigint, bigint[]),
  public.t2_kesh_financials_v1(bigint, bigint, bigint[]), public.t2_kesh_akt_reestr_v1(bigint, bigint, text), public.t2_kesh_akt_summa_v1(bigint, bigint),
  public.t2_kesh_rahbar_panel_v1(bigint, bigint, date, date, bigint) from public, anon, authenticated;
grant execute on function public.t2_kesh_nakopitelniy_v1(bigint, bigint, date, integer, boolean, integer), public.t2_kesh_ostatka_paket_v1(bigint, bigint, bigint[]),
  public.t2_kesh_financials_v1(bigint, bigint, bigint[]), public.t2_kesh_akt_reestr_v1(bigint, bigint, text), public.t2_kesh_akt_summa_v1(bigint, bigint),
  public.t2_kesh_rahbar_panel_v1(bigint, bigint, date, date, bigint) to service_role;

comment on function public.t2_kesh_akt_reestr_v1(bigint, bigint, text) is 'F-2 reestri keshli o''rami: ASL t2_akt_reestr_obyekt_v1 natijasini versiya (jurnal) bo''yicha saqlaydi, hisob mantig''i yo''q. versiya: texnik (hisob asl funksiyada).';
comment on function public.t2_kesh_nakopitelniy_v1(bigint, bigint, date, integer, boolean, integer) is 'Nakopitelniy keshli o''rami: ASL t2_nakopitelniy_v2. versiya: texnik (hisob asl funksiyada).';
comment on function public.t2_kesh_ostatka_paket_v1(bigint, bigint, bigint[]) is 'Ostatka paketi keshli o''rami: ASL t2_object_ostatka_paket_v1. versiya: texnik (hisob asl funksiyada).';
comment on function public.t2_kesh_financials_v1(bigint, bigint, bigint[]) is 'Moliya paketi keshli o''rami: ASL t2_object_financials_v1. versiya: texnik (hisob asl funksiyada).';
comment on function public.t2_kesh_akt_summa_v1(bigint, bigint) is 'Akt summa paketi keshli o''rami: ASL t2_akt_summa_paket_v1. versiya: texnik (hisob asl funksiyada).';
comment on function public.t2_kesh_rahbar_panel_v1(bigint, bigint, date, date, bigint) is 'Rahbar paneli keshli o''rami: ASL t2_rahbar_panel_v1. versiya: texnik (hisob asl funksiyada).';
