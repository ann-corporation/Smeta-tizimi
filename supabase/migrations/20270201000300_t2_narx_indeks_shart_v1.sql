-- NARX-DINAMIKA-F3 (docs/architecture/NARX_DINAMIKASI.md §3.2, §8 F3): narx O'ZGARISH INDEKSLARI + shartnomadagi narx-o'zgarish sharti.
-- Faqat FAYL: prodga QO'LLANMAYDI (egasi qarori; DB 491/500 MB — avval F0 saqlash rejasi). Faqat ADDITIV: 2 jadval + 7 funksiya.
-- F1 (20270201000100) ga tayanadi: `_t2_narx_indeks_koef_v1` tutashuvini (F1 da doim NULL) HAQIQIY hisob bilan `create or replace` qiladi
-- (parametr NOMLARI va turlari F1 dagi bilan bir xil). Mavjud smeta/F2/protokol/ombor jadvallariga TEGILMAYDI.
--
-- OCHIQ SAVOL (egasi): O'zbekistonda RASMIY choraklik/oylik qurilish narxlari indeksi bormi — NOMA'LUM (doc §2, §9 Q1).
-- Shuning uchun indekslar KOMPANIYA tomonidan kiritiladi (qo'lda yoki CSV) va HAR BIRI manbasi bilan belgilanadi:
--   manba_tur = 'rasmiy' (faqat hujjat havolasi bilan) | 'ichki' (kompaniyaning o'z hisobi) | 'boshqa' (yetkazuvchi/maslahatchi/statistika);
--   manba_matn (kim/qaysi nashr) MAJBURIY; hujjat_ref — hujjat raqami/sanasi/havola. Platforma darajasidagi indeks YO'Q (manba noma'lum).
--   Hech qanday son oldindan to'ldirilmaydi; indeks bo'sh bo'lsa joriy narx «taxminiy» bermaydi (NULL).
--
-- Jadvallar:
--   t2_narx_indeks          — (kompaniya, kat, hudud, baza_davr, davr) -> koef. koef = davr darajasining baza_davr darajasiga NISBATI
--                             (1.085 = +8,5%; 100 bazali emas). hudud '' = hudud noma'lum/umumiy. davr oy yoki chorak (davr_tugash — kiritilmaydi).
--   t2_shartnoma_narx_shart — shartnoma bo'yicha narx o'zgarishi sharti (BITTA shartnomaga bitta qator; qator yo'q = 'nomalum', backfill YO'Q).
-- Funksiyalar (service_role; tenant = p_kompaniya_id + aktor a'zoligi + capability):
--   t2_narx_indeks_yoz_v1         — 1..500 qator (qo'lda yoki CSV), ATOMAR (bitta xato = hech narsa yozilmaydi), idempotent (operation_id)
--   t2_narx_indeks_bekor_v1       — holat='bekor' (o'chirish YO'Q), optimistik versiya
--   t2_narx_indeks_royxat_v1      — ro'yxat (stable)
--   t2_narx_indeks_koef_info_v1   — baza_sana -> sana koeffitsienti + sabab/manba/hudud belgisi (jsonb)
--   _t2_narx_indeks_koef_v1       — F1 tutashuvi: info.koef (numeric). NULL: istalgan davr uchun indeks yo'q (HECH QACHON 1.0 emas)
--   t2_shartnoma_narx_shart_saqla_v1 / _royxat_v1 — shart yozish (optimistik versiya, idempotent) va o'qish
--
-- Koeffitsient (baza_sana -> sana):  I(sana) / I(baza_sana), IKKALASI ham bir SERIYADA (kompaniya, kat, hudud, baza_davr) ochiq qator bo'lishi shart.
--   Baza davrining o'zi uchun ham aniq qator kerak (yashirin 1.0 YO'Q). Ikki davr turli seriyada bo'lsa — NULL (sabab BIR_SERIYADA_EMAS).
--   Hudud: so'rovda hudud berilsa — shu hudud seriyasi, topilmasa hududsiz ('') seriya (hudud_mos='nomalum', hudud_fallback=true — BELGILANADI);
--   boshqa hudud HECH QACHON ishlatilmaydi. Hudud berilmasa — faqat hududsiz seriya (hudud_mos='sorovsiz').
--   Bir nechta mos seriya bo'lsa: aniq hudud > yangi baza_davr > aniqroq davr (oy > chorak) > yangi kiritilgan.
--
-- SAQLASH BAHOSI (bayt; heap 24B sarlavha + ustunlar + 4B line pointer; btree ~70% to'lish):
--   t2_narx_indeks: qator ~200 B (matnlar ~100 B) + pk ~32 B + unique(kalit) ~70 B + (kompaniya,kat) ~40 B => ~340 B/qator.
--     Tipik: 10 kat x 2 hudud x 48 oy ~ 1 000 qator ~ 0,33 MB; eng yomon 5 000 qator ~ 1,7 MB.
--   t2_shartnoma_narx_shart: qator ~230 B + pk ~32 B + unique(shartnoma) ~32 B => ~300 B; shartnomalar soni ~ o'nlab => < 0,05 MB.
--   QO'LLASH PAYTIDA (backfill YO'Q): bo'sh jadvallar + indekslar + funksiyalar < 0,2 MB. F1 bilan birga doc §7 byudjeti: F0 saqlash qarori SHART.
-- Migratsiyada o'z begin/commit YO'Q (siblinglar kabi; ijrochi tranzaksiyada qo'llaydi).

create table if not exists public.t2_narx_indeks (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  actor_id bigint not null,                       -- entered_by
  yaratildi timestamptz not null default now(),
  kat text not null,                              -- resurs kategoriyasi (upper; ЧЕЛ/МАШ/МАТ/ОБ/...)
  hudud text not null default '',                 -- '' = hudud noma'lum/umumiy
  davr date not null,                             -- davr boshi (oyning 1-sanasi)
  davr_tugash date not null,                      -- davr oxiri (ENG KEYINGI kun, ya'ni chegaraga kirmaydi): oy +1, chorak +3 oy
  baza_davr date not null,                        -- koef shu oy darajasiga nisbatan
  koef numeric not null,
  manba_tur text not null,
  manba_matn text not null,                       -- manba yorlig'i (kim chiqargan / qaysi nashr)
  hujjat_ref text,                                -- hujjat raqami/sanasi/havola ('rasmiy' uchun majburiy)
  holat text not null default 'faol',
  versiya integer not null default 1,
  constraint t2_narx_indeks_kat_ck check (kat <> '' and length(kat) <= 40),
  constraint t2_narx_indeks_hudud_ck check (length(hudud) <= 80),
  constraint t2_narx_indeks_koef_ck check (koef > 0 and koef <= 100),
  constraint t2_narx_indeks_davr_ck check (davr = date_trunc('month', davr)::date and baza_davr = date_trunc('month', baza_davr)::date
    and (davr_tugash = (davr + interval '1 month')::date or davr_tugash = (davr + interval '3 months')::date)),
  constraint t2_narx_indeks_manba_ck check (manba_tur in ('rasmiy', 'ichki', 'boshqa')),
  constraint t2_narx_indeks_matn_ck check (length(btrim(manba_matn)) between 3 and 300),
  constraint t2_narx_indeks_ref_ck check (hujjat_ref is null or length(hujjat_ref) <= 300),
  constraint t2_narx_indeks_rasmiy_ck check (manba_tur <> 'rasmiy' or length(btrim(coalesce(hujjat_ref, ''))) > 0),
  constraint t2_narx_indeks_holat_ck check (holat in ('faol', 'bekor'))
);
-- Bir seriyada bir davr — bitta FAOL qator (takror kiritish rad etiladi; avval eskisini bekor qiling). Resolver ham shu indeksdan foydalanadi.
create unique index if not exists t2_narx_indeks_kalit_uq
  on public.t2_narx_indeks (kompaniya_id, kat, hudud, baza_davr, davr, davr_tugash) where holat = 'faol';
create index if not exists t2_narx_indeks_royxat_idx
  on public.t2_narx_indeks (kompaniya_id, kat, hudud, davr desc);

create table if not exists public.t2_shartnoma_narx_shart (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  shartnoma_id bigint not null references public.t2_shartnoma(id) on delete cascade,
  rejim text not null default 'nomalum',
  baza_sana date,
  chegara_foiz numeric,
  izoh text,
  hujjat_ref text,
  actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  versiya integer not null default 1,
  constraint t2_shartnoma_narx_shart_uq unique (shartnoma_id),
  constraint t2_shartnoma_narx_shart_rejim_ck check (rejim in ('qatiy', 'indeksli', 'haqiqiy_xarajat', 'nomalum')),
  constraint t2_shartnoma_narx_shart_baza_ck check (rejim <> 'indeksli' or baza_sana is not null),
  constraint t2_shartnoma_narx_shart_chegara_ck check (chegara_foiz is null or (chegara_foiz >= 0 and chegara_foiz <= 1000)),
  constraint t2_shartnoma_narx_shart_izoh_ck check (izoh is null or length(izoh) <= 1000),
  constraint t2_shartnoma_narx_shart_ref_ck check (hujjat_ref is null or length(hujjat_ref) <= 300)
);
create index if not exists t2_shartnoma_narx_shart_k_idx on public.t2_shartnoma_narx_shart (kompaniya_id);

alter table public.t2_narx_indeks enable row level security;
alter table public.t2_shartnoma_narx_shart enable row level security;
revoke all on public.t2_narx_indeks, public.t2_shartnoma_narx_shart from public, anon, authenticated;
-- Yozish FAQAT nomli RPC (security definer) orqali; gateway faqat o'qiydi (F1 jadvallari bilan bir xil).
grant select on public.t2_narx_indeks, public.t2_shartnoma_narx_shart to service_role;

comment on table public.t2_narx_indeks is
  'Narx o''zgarish indeksi (kompaniya kiritadi; manba_tur rasmiy|ichki|boshqa + manba_matn). koef = davr/baza_davr nisbati. Yozish: t2_narx_indeks_yoz_v1.';
comment on table public.t2_shartnoma_narx_shart is
  'Shartnomadagi narx o''zgarishi sharti (rejim qatiy|indeksli|haqiqiy_xarajat|nomalum; qator yo''q = nomalum). Yozish: t2_shartnoma_narx_shart_saqla_v1.';

-- ── Koeffitsient (baza_sana -> sana) + sabab/belgilar ──
create or replace function public.t2_narx_indeks_koef_info_v1(
  p_kompaniya_id bigint, p_kat text, p_hudud text, p_sana date, p_baza_sana date)
returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare
  v_kat text := nullif(upper(btrim(coalesce(p_kat, ''))), '');
  v_h text := coalesce(btrim(p_hudud), '');
  v_s record; v_has_s boolean; v_has_b boolean; v_sabab text;
begin
  if p_kompaniya_id is null or p_kompaniya_id <= 0 then return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_REQUIRED'); end if;
  if p_sana is null or p_baza_sana is null then
    return jsonb_build_object('ok', true, 'koef', null, 'sabab', 'SANA_YOQ');
  end if;
  if v_kat is null then return jsonb_build_object('ok', true, 'koef', null, 'sabab', 'KAT_YOQ'); end if;

  select a.id as sana_id, b.id as baza_id, a.koef as k_sana, b.koef as k_baza, a.hudud, a.baza_davr, a.manba_tur as sana_manba, b.manba_tur as baza_manba
    into v_s
    from public.t2_narx_indeks a
    join public.t2_narx_indeks b
      on b.kompaniya_id = a.kompaniya_id and b.kat = a.kat and b.hudud = a.hudud and b.baza_davr = a.baza_davr
   where a.kompaniya_id = p_kompaniya_id and a.kat = v_kat and a.holat = 'faol' and b.holat = 'faol'
     and a.hudud in (v_h, '')
     and a.davr <= p_sana and p_sana < a.davr_tugash
     and b.davr <= p_baza_sana and p_baza_sana < b.davr_tugash
   order by (a.hudud = v_h) desc, a.baza_davr desc, (a.davr_tugash - a.davr) asc, (b.davr_tugash - b.davr) asc, a.id desc, b.id desc
   limit 1;
  if found then
    return jsonb_build_object('ok', true, 'koef', v_s.k_sana / v_s.k_baza, 'sabab', null,
      'hudud', nullif(v_s.hudud, ''),
      'hudud_mos', case when v_h = '' then 'sorovsiz' when v_s.hudud = v_h then 'aniq' else 'nomalum' end,
      'hudud_fallback', v_h <> '' and v_s.hudud <> v_h,
      'baza_davr', v_s.baza_davr, 'indeks_sana_id', v_s.sana_id, 'indeks_baza_id', v_s.baza_id,
      'manba_sana', v_s.sana_manba, 'manba_baza', v_s.baza_manba);
  end if;

  select exists (select 1 from public.t2_narx_indeks a where a.kompaniya_id = p_kompaniya_id and a.kat = v_kat and a.holat = 'faol'
                    and a.hudud in (v_h, '') and a.davr <= p_sana and p_sana < a.davr_tugash),
         exists (select 1 from public.t2_narx_indeks a where a.kompaniya_id = p_kompaniya_id and a.kat = v_kat and a.holat = 'faol'
                    and a.hudud in (v_h, '') and a.davr <= p_baza_sana and p_baza_sana < a.davr_tugash)
    into v_has_s, v_has_b;
  v_sabab := case when v_has_s and v_has_b then 'BIR_SERIYADA_EMAS' when v_has_s then 'BAZA_INDEKSI_YOQ'
                  when v_has_b then 'SANA_INDEKSI_YOQ' else 'INDEKS_YOQ' end;
  return jsonb_build_object('ok', true, 'koef', null, 'sabab', v_sabab);
end $function$;

-- ── F1 tutashuvi: haqiqiy koeffitsient (F1 dagi imzo bilan AYNAN bir xil). NULL = indeks yo'q; 1.0 HECH QACHON default emas. ──
create or replace function public._t2_narx_indeks_koef_v1(
  p_kompaniya_id bigint, p_kat text, p_hudud text, p_sana date, p_baza_sana date)
returns numeric language sql stable security definer set search_path to ''
as $$ select (public.t2_narx_indeks_koef_info_v1(p_kompaniya_id, p_kat, p_hudud, p_sana, p_baza_sana)->>'koef')::numeric $$;

-- ── Yozish: 1..500 qator, ATOMAR, idempotent ──
-- p_qatorlar elementi: {kat, hudud?, davr (YYYY-MM-DD), davr_tur? ('oy'|'chorak', sukut 'oy'), baza_davr, koef, manba_tur, manba_matn, hujjat_ref?}
create or replace function public.t2_narx_indeks_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_qatorlar jsonb)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_prev jsonb; v_res jsonb; v_el jsonb; v_i int; v_xato jsonb := '[]'::jsonb; v_kod text;
  v_kat text; v_h text; v_davr date; v_tugash date; v_baza date; v_koef numeric; v_tur text; v_matn text; v_ref text; v_dt text;
  v_ids bigint[] := array[]::bigint[]; v_id bigint; v_rows jsonb := '[]'::jsonb; v_n int;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'narx.write');
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) = 0 then
    return jsonb_build_object('ok', false, 'code', 'QATORLAR_REQUIRED');
  end if;
  v_n := jsonb_array_length(p_qatorlar);
  if v_n > 500 then return jsonb_build_object('ok', false, 'code', 'QATORLAR_KO_P', 'limit', 500); end if;

  -- 1) to'liq tekshiruv (hech narsa yozilmasdan); xatolar qator raqami bilan (1 dan)
  for v_i in 1..v_n loop
    v_el := p_qatorlar -> (v_i - 1);
    v_kod := null;
    begin
      if jsonb_typeof(v_el) <> 'object' then raise exception 'x' using errcode = 'P0001', detail = 'QATOR_NOTOGRI'; end if;
      v_kat := nullif(upper(btrim(coalesce(v_el->>'kat', ''))), '');
      v_h := coalesce(btrim(v_el->>'hudud'), '');
      v_tur := v_el->>'manba_tur'; v_matn := btrim(coalesce(v_el->>'manba_matn', '')); v_ref := nullif(btrim(coalesce(v_el->>'hujjat_ref', '')), '');
      v_dt := coalesce(nullif(v_el->>'davr_tur', ''), 'oy');
      if v_kat is null or length(v_kat) > 40 then v_kod := 'KAT_NOTOGRI';
      elsif length(v_h) > 80 then v_kod := 'HUDUD_UZUN';
      elsif v_dt not in ('oy', 'chorak') then v_kod := 'DAVR_TUR_NOTOGRI';
      elsif v_tur is null or v_tur not in ('rasmiy', 'ichki', 'boshqa') then v_kod := 'MANBA_TUR_NOTOGRI';
      elsif length(v_matn) < 3 or length(v_matn) > 300 then v_kod := 'MANBA_MATN_REQUIRED';
      elsif v_ref is not null and length(v_ref) > 300 then v_kod := 'HUJJAT_REF_UZUN';
      elsif v_tur = 'rasmiy' and v_ref is null then v_kod := 'RASMIY_HUJJAT_REQUIRED';
      elsif v_el->>'koef' is null or v_el->>'davr' is null or v_el->>'baza_davr' is null then v_kod := 'MAYDON_YOQ';
      else
        v_koef := (v_el->>'koef')::numeric;
        v_davr := date_trunc('month', (v_el->>'davr')::date)::date;
        v_baza := date_trunc('month', (v_el->>'baza_davr')::date)::date;
        if v_koef <= 0 or v_koef > 100 then v_kod := 'KOEF_NOTOGRI';
        elsif v_dt = 'chorak' and extract(month from v_davr)::int not in (1, 4, 7, 10) then v_kod := 'CHORAK_NOTOGRI';
        end if;
      end if;
    exception when others then
      v_kod := case when sqlstate in ('22007', '22008', '22P02') then 'QIYMAT_NOTOGRI' else 'QATOR_NOTOGRI' end;
    end;
    if v_kod is not null then
      if jsonb_array_length(v_xato) < 50 then v_xato := v_xato || jsonb_build_object('qator', v_i, 'code', v_kod); end if;
    end if;
  end loop;
  if jsonb_array_length(v_xato) > 0 then
    return jsonb_build_object('ok', false, 'code', 'IMPORT_XATO', 'xatolar', v_xato);   -- natija command_log ga yozilmaydi: tuzatib qayta yuborsa bo'ladi
  end if;

  -- 2) yozish (bitta xato = butun paket qaytadi: unique_violation -> pastdagi blok subtranzaksiyasi)
  begin
    for v_i in 1..v_n loop
      v_el := p_qatorlar -> (v_i - 1);
      v_dt := coalesce(nullif(v_el->>'davr_tur', ''), 'oy');
      v_davr := date_trunc('month', (v_el->>'davr')::date)::date;
      v_tugash := (v_davr + case when v_dt = 'chorak' then interval '3 months' else interval '1 month' end)::date;
      insert into public.t2_narx_indeks (kompaniya_id, actor_id, kat, hudud, davr, davr_tugash, baza_davr, koef, manba_tur, manba_matn, hujjat_ref)
      values (p_kompaniya_id, p_actor_id, upper(btrim(v_el->>'kat')), coalesce(btrim(v_el->>'hudud'), ''), v_davr, v_tugash,
              date_trunc('month', (v_el->>'baza_davr')::date)::date, (v_el->>'koef')::numeric, v_el->>'manba_tur', btrim(v_el->>'manba_matn'),
              nullif(btrim(coalesce(v_el->>'hujjat_ref', '')), ''))
      returning id into v_id;
      v_ids := v_ids || v_id;
    end loop;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'INDEKS_TAKROR');   -- shu seriya/davr uchun faol qator bor: avval uni bekor qiling
  end;
  perform public.t2_audit_yoz(p_kompaniya_id, 'narx_indeks_yozildi', 'narx_indeks', null,
    pg_catalog.format('qatorlar=%s', v_n), 'actor:' || p_actor_id::text, null);
  v_res := jsonb_build_object('ok', true, 'soni', v_n, 'idlar', to_jsonb(v_ids));
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija)
  values (p_operation_id, p_actor_id, 't2_narx_indeks_yoz_v1', v_res);
  return v_res;
end $function$;

create or replace function public.t2_narx_indeks_bekor_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_id bigint, p_kutilgan_versiya integer, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_prev jsonb; v_res jsonb; v public.t2_narx_indeks%rowtype;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'narx.write');
  select * into v from public.t2_narx_indeks where id = p_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); end if;
  if v.holat = 'bekor' then
    v_res := jsonb_build_object('ok', true, 'id', p_id, 'takror', true);
  else
    if p_kutilgan_versiya is null or p_kutilgan_versiya <> v.versiya then
      return jsonb_build_object('ok', false, 'code', 'VERSION_CONFLICT', 'bordagi_versiya', v.versiya);
    end if;
    update public.t2_narx_indeks set holat = 'bekor', versiya = versiya + 1 where id = p_id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'narx_indeks_bekor', 'narx_indeks', p_id, null, 'actor:' || p_actor_id::text, null);
    v_res := jsonb_build_object('ok', true, 'id', p_id, 'takror', false);
  end if;
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija)
  values (p_operation_id, p_actor_id, 't2_narx_indeks_bekor_v1', v_res);
  return v_res;
end $function$;

create or replace function public.t2_narx_indeks_royxat_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'narx.read');
  return jsonb_build_object('ok', true, 'generated_at', now(),
    'qatorlar', (select coalesce(jsonb_agg(to_jsonb(x) order by x.holat, x.kat, x.hudud, x.baza_davr desc, x.davr desc, x.id desc), '[]'::jsonb)
      from (select i.id, i.kat, i.hudud, i.davr, i.davr_tugash, i.baza_davr, i.koef, i.manba_tur, i.manba_matn, i.hujjat_ref, i.holat, i.versiya,
                   i.actor_id, i.yaratildi
              from public.t2_narx_indeks i where i.kompaniya_id = p_kompaniya_id
             order by i.holat, i.kat, i.hudud, i.baza_davr desc, i.davr desc, i.id desc limit 2000) x));
end $function$;

-- ── Shartnoma narx-o'zgarish sharti ──
-- p_malumot: {rejim, baza_sana?, chegara_foiz?, izoh?, hujjat_ref?}. Qator yo'q: p_kutilgan_versiya null/0; bor: bordagi versiya.
create or replace function public.t2_shartnoma_narx_shart_saqla_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_shartnoma_id bigint, p_malumot jsonb, p_kutilgan_versiya integer, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_prev jsonb; v_res jsonb; v_rejim text; v_baza date; v_chegara numeric; v_izoh text; v_ref text; v_row public.t2_shartnoma_narx_shart%rowtype;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.write');
  if p_malumot is null or jsonb_typeof(p_malumot) <> 'object' then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  if not exists (select 1 from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_kompaniya_id and s.holat <> 'bekor') then
    return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_NOT_FOUND');
  end if;
  v_rejim := coalesce(nullif(btrim(p_malumot->>'rejim'), ''), 'nomalum');
  if v_rejim not in ('qatiy', 'indeksli', 'haqiqiy_xarajat', 'nomalum') then return jsonb_build_object('ok', false, 'code', 'REJIM_NOTOGRI'); end if;
  begin
    v_baza := nullif(btrim(coalesce(p_malumot->>'baza_sana', '')), '')::date;
    v_chegara := nullif(btrim(coalesce(p_malumot->>'chegara_foiz', '')), '')::numeric;
  exception when others then
    return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI');
  end;
  v_izoh := nullif(btrim(coalesce(p_malumot->>'izoh', '')), ''); v_ref := nullif(btrim(coalesce(p_malumot->>'hujjat_ref', '')), '');
  if v_rejim = 'indeksli' and v_baza is null then return jsonb_build_object('ok', false, 'code', 'BAZA_SANA_REQUIRED'); end if;
  if v_chegara is not null and (v_chegara < 0 or v_chegara > 1000) then return jsonb_build_object('ok', false, 'code', 'CHEGARA_NOTOGRI'); end if;
  if (v_izoh is not null and length(v_izoh) > 1000) or (v_ref is not null and length(v_ref) > 300) then return jsonb_build_object('ok', false, 'code', 'MATN_UZUN'); end if;

  perform pg_advisory_xact_lock(hashtextextended('t2_shartnoma_narx_shart:' || p_shartnoma_id, 0));
  select * into v_row from public.t2_shartnoma_narx_shart where shartnoma_id = p_shartnoma_id and kompaniya_id = p_kompaniya_id for update;
  if not found then
    if coalesce(p_kutilgan_versiya, 0) <> 0 then return jsonb_build_object('ok', false, 'code', 'VERSION_CONFLICT', 'bordagi_versiya', 0); end if;
    insert into public.t2_shartnoma_narx_shart (kompaniya_id, shartnoma_id, rejim, baza_sana, chegara_foiz, izoh, hujjat_ref, actor_id)
    values (p_kompaniya_id, p_shartnoma_id, v_rejim, v_baza, v_chegara, v_izoh, v_ref, p_actor_id)
    returning * into v_row;
  else
    if p_kutilgan_versiya is null or p_kutilgan_versiya <> v_row.versiya then
      return jsonb_build_object('ok', false, 'code', 'VERSION_CONFLICT', 'bordagi_versiya', v_row.versiya);
    end if;
    update public.t2_shartnoma_narx_shart
       set rejim = v_rejim, baza_sana = v_baza, chegara_foiz = v_chegara, izoh = v_izoh, hujjat_ref = v_ref,
           actor_id = p_actor_id, yangilandi = now(), versiya = versiya + 1
     where id = v_row.id returning * into v_row;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'shartnoma_narx_shart_saqla', 'shartnoma', p_shartnoma_id,
    pg_catalog.format('rejim=%s; versiya=%s', v_rejim, v_row.versiya), 'actor:' || p_actor_id::text, null);
  v_res := jsonb_build_object('ok', true, 'id', v_row.id, 'shartnoma_id', p_shartnoma_id, 'rejim', v_row.rejim, 'versiya', v_row.versiya);
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija)
  values (p_operation_id, p_actor_id, 't2_shartnoma_narx_shart_saqla_v1', v_res);
  return v_res;
end $function$;

create or replace function public.t2_shartnoma_narx_shart_royxat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_shartnoma_id bigint)
returns jsonb language plpgsql stable security definer set search_path to ''
as $function$
declare v_sh record; v_s public.t2_shartnoma_narx_shart%rowtype;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  select s.id, s.raqam, s.holat into v_sh from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_NOT_FOUND'); end if;
  select * into v_s from public.t2_shartnoma_narx_shart where shartnoma_id = p_shartnoma_id and kompaniya_id = p_kompaniya_id;
  return jsonb_build_object('ok', true, 'shartnoma', jsonb_build_object('id', v_sh.id, 'raqam', v_sh.raqam, 'holat', v_sh.holat),
    'shart', case when found then jsonb_build_object('saqlangan', true, 'id', v_s.id, 'rejim', v_s.rejim, 'baza_sana', v_s.baza_sana,
        'chegara_foiz', v_s.chegara_foiz, 'izoh', v_s.izoh, 'hujjat_ref', v_s.hujjat_ref, 'versiya', v_s.versiya, 'yangilandi', v_s.yangilandi)
      else jsonb_build_object('saqlangan', false, 'rejim', 'nomalum', 'baza_sana', null, 'chegara_foiz', null, 'izoh', null, 'hujjat_ref', null, 'versiya', 0) end);
end $function$;

revoke all on function public.t2_narx_indeks_koef_info_v1(bigint, text, text, date, date) from public, anon, authenticated;
revoke all on function public._t2_narx_indeks_koef_v1(bigint, text, text, date, date) from public, anon, authenticated;
revoke all on function public.t2_narx_indeks_yoz_v1(bigint, bigint, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.t2_narx_indeks_bekor_v1(bigint, bigint, bigint, integer, uuid) from public, anon, authenticated;
revoke all on function public.t2_narx_indeks_royxat_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_shartnoma_narx_shart_saqla_v1(bigint, bigint, bigint, jsonb, integer, uuid) from public, anon, authenticated;
revoke all on function public.t2_shartnoma_narx_shart_royxat_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_narx_indeks_koef_info_v1(bigint, text, text, date, date) to service_role;
grant execute on function public.t2_narx_indeks_yoz_v1(bigint, bigint, uuid, jsonb) to service_role;
grant execute on function public.t2_narx_indeks_bekor_v1(bigint, bigint, bigint, integer, uuid) to service_role;
grant execute on function public.t2_narx_indeks_royxat_v1(bigint, bigint) to service_role;
grant execute on function public.t2_shartnoma_narx_shart_saqla_v1(bigint, bigint, bigint, jsonb, integer, uuid) to service_role;
grant execute on function public.t2_shartnoma_narx_shart_royxat_v1(bigint, bigint, bigint) to service_role;
