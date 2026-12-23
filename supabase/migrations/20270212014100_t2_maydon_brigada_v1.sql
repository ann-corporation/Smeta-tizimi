-- 20270212014100 - QURILISH MAYDONI: brigada tarkibi va obyekt tabeli (P1), to'xtalish (P6), master material talabnomasi va naryad
-- qabul imzosi (P8), buyurtmachiga kunlik hisobot hujjati (P5). Hujjat: docs/QURUVCHI_QAMROV.md §5. ADDITIVE; pul YO'Q (faqat soat, hajm, birlik).
--
--   t2_maydon_brigada / t2_maydon_brigada_azo  - kim qaysi brigadada, qaysi sanadan (davr bilan; bir odam bir vaqtda bitta brigadada).
--   t2_maydon_davomat                           - obyekt x kun x odam: soat va kelmaslik sababi. Brigada SANADAGI a'zolikdan server o'zi oladi.
--                                                  HR tabeli (t2_hr_tabel) bu yerdan YOZILMAYDI - u HR domenining o'z funksiyasida qoladi.
--   t2_maydon_prostoy                           - to'xtalish: obyekt, sana, soat, sabab, javobgar, bog'langan ish (smeta qatori), brigada.
--   t2_maydon_material_sorov                    - master talabnomasi: ish -> ishning material resursi -> miqdor. Zayavkaning O'ZI mavjud
--                                                  t2_usta_zayavka_v1 orqali (t2_erp_taminot, 'submitted') yaratiladi - parallel zanjir yo'q;
--                                                  bu jadval faqat ish/resurs bog'ini saqlaydi.
--   t2_maydon_naryad_imzo                       - naryad qabuliga master / brigadir imzosi. Naryad holati O'ZGARTIRILMAYDI (naryad domeni).
--   t2_maydon_kunlik_hisobot                    - buyurtmachiga kunlik hisobot: raqam va sana yozuvdan, mazmun muzlatilgan (yangi mazmun =
--                                                  yangi versiya, eski versiya o'zgarmaydi). Odamlar, to'xtalish, talabnomalar - server o'zi
--                                                  yig'adi; fakt, texnika, foto bo'limlari mavjud o'quvchilardan mijoz yig'ib beradi (manba belgisi bilan).
--
-- Hamma funksiya: faqat service_role, security definer, qat'iy search_path; ichida actor a'zoligi (t2_actor_kompaniya_azo_tekshir),
-- ruxsat (t2_require_permission_v2 - shlyuz siyosatidagi bilan bir xil) va obyekt doirasi (_t2_topshiriq_doira); yozish operation_id
-- bilan idempotent (t2_maydon_operation), t2_audit_yoz ga iz. Frontend bu migratsiyasiz ham ishlaydi (FUNKSIYA_YOQ -> sabab ekranda).
-- BEGIN/COMMIT yo'q (qo'llovchi o'raydi). Qo'llash - egasi ruxsatidan keyin.
set local statement_timeout = '120s';

-- ───────────── 0. Idempotentlik jurnali (shu domen ichida) ─────────────
create table if not exists public.t2_maydon_operation (
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  operation_id uuid not null,
  amal text not null check (amal ~ '^[a-z_0-9]{3,60}$'),
  actor_id bigint not null references public.t2_foydalanuvchi(id),
  natija jsonb not null,
  yaratildi timestamptz not null default now(),
  primary key (kompaniya_id, operation_id)
);

-- ───────────── 1. P1: brigada va a'zolik ─────────────
create table if not exists public.t2_maydon_brigada (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  nom text not null check (length(btrim(nom)) between 1 and 120),
  brigadir_kadr_id bigint references public.t2_kadr_mustaqil(id),
  holat text not null default 'faol' check (holat in ('faol', 'yopilgan')),
  versiya integer not null default 1 check (versiya > 0),
  yaratdi_actor_id bigint not null references public.t2_foydalanuvchi(id),
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now()
);
create unique index if not exists t2_maydon_brigada_nom_uq on public.t2_maydon_brigada (kompaniya_id, lower(btrim(nom))) where holat = 'faol';

create table if not exists public.t2_maydon_brigada_azo (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  brigada_id bigint not null references public.t2_maydon_brigada(id),
  kadr_id bigint not null references public.t2_kadr_mustaqil(id),
  dan date not null,
  gacha date,
  kim bigint not null references public.t2_foydalanuvchi(id),
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  check (gacha is null or gacha >= dan)
);
create index if not exists t2_maydon_brigada_azo_kadr_idx on public.t2_maydon_brigada_azo (kompaniya_id, kadr_id, dan);
create index if not exists t2_maydon_brigada_azo_brigada_idx on public.t2_maydon_brigada_azo (brigada_id, dan);

-- ───────────── 2. P1: obyekt tabeli (davomat) ─────────────
create table if not exists public.t2_maydon_davomat (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  sana date not null,
  kadr_id bigint not null references public.t2_kadr_mustaqil(id),
  brigada_id bigint references public.t2_maydon_brigada(id),
  soat numeric(4, 2) not null check (soat >= 0 and soat <= 24),
  sabab text check (sabab is null or sabab in ('kasal', 'tatil', 'otgul', 'sababsiz', 'boshqa_obyekt', 'ob_havo', 'boshqa')),
  izoh text check (izoh is null or length(izoh) <= 300),
  versiya integer not null default 1 check (versiya > 0),
  kim bigint not null references public.t2_foydalanuvchi(id),
  yangilandi timestamptz not null default now(),
  unique (kompaniya_id, obyekt_id, sana, kadr_id),
  check (soat > 0 or sabab is not null)
);
create index if not exists t2_maydon_davomat_obyekt_idx on public.t2_maydon_davomat (kompaniya_id, obyekt_id, sana);

-- ───────────── 3. P6: to'xtalish ─────────────
create table if not exists public.t2_maydon_prostoy (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  sana date not null,
  soat numeric(5, 2) not null check (soat > 0 and soat <= 24),
  sabab text not null check (sabab in ('ob_havo', 'material_yoq', 'front_yoq', 'texnika', 'buyurtmachi', 'boshqa')),
  javobgar text not null check (javobgar in ('pudratchi', 'buyurtmachi', 'yetkazuvchi', 'subpudratchi', 'tabiat', 'nomalum')),
  qator_id bigint references public.t2_qator(id),
  brigada_id bigint references public.t2_maydon_brigada(id),
  odam_soni integer check (odam_soni is null or odam_soni between 1 and 500),
  izoh text check (izoh is null or length(izoh) <= 1000),
  holat text not null default 'faol' check (holat in ('faol', 'bekor')),
  bekor_sabab text check (bekor_sabab is null or length(bekor_sabab) <= 500),
  bekor_kim bigint references public.t2_foydalanuvchi(id),
  bekor_vaqt timestamptz,
  kim bigint not null references public.t2_foydalanuvchi(id),
  yaratildi timestamptz not null default now(),
  check (sabab <> 'boshqa' or izoh is not null),
  check (holat <> 'bekor' or bekor_sabab is not null)
);
create index if not exists t2_maydon_prostoy_obyekt_idx on public.t2_maydon_prostoy (kompaniya_id, obyekt_id, sana);

-- ───────────── 4. P8: master material talabnomasi (bog') va naryad qabul imzosi ─────────────
create table if not exists public.t2_maydon_material_sorov (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  ish_qator_id bigint not null references public.t2_qator(id),
  resurs_qator_id bigint not null references public.t2_qator(id),
  zayavka_id bigint not null references public.t2_erp_taminot(id),
  nomi text not null check (length(btrim(nomi)) between 1 and 300),
  birlik text check (birlik is null or length(birlik) <= 30),
  miqdor numeric not null check (miqdor > 0),
  kerak_sana date,
  kim bigint not null references public.t2_foydalanuvchi(id),
  yaratildi timestamptz not null default now()
);
create index if not exists t2_maydon_material_sorov_obyekt_idx on public.t2_maydon_material_sorov (kompaniya_id, obyekt_id, yaratildi desc);

create table if not exists public.t2_maydon_naryad_imzo (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  naryad_id bigint not null references public.t2_naryad(id),
  rol text not null check (rol in ('master', 'brigadir')),
  naryad_holat text not null,
  naryad_versiya integer not null,
  izoh text check (izoh is null or length(izoh) <= 500),
  imzoladi_actor_id bigint not null references public.t2_foydalanuvchi(id),
  imzolandi timestamptz not null default now()
);
create unique index if not exists t2_maydon_naryad_imzo_uq on public.t2_maydon_naryad_imzo (naryad_id, rol);

-- ───────────── 5. P5: kunlik hisobot hujjati ─────────────
create table if not exists public.t2_maydon_kunlik_hisobot (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  sana date not null,
  yil integer not null,
  tartib integer not null check (tartib > 0),
  raqam text not null check (length(raqam) between 3 and 40),
  versiya integer not null default 1 check (versiya > 0),
  tarkib jsonb not null check (jsonb_typeof(tarkib) = 'object' and length(tarkib::text) <= 200000),
  iz text not null,
  kim bigint not null references public.t2_foydalanuvchi(id),
  yaratildi timestamptz not null default now(),
  unique (kompaniya_id, obyekt_id, sana, versiya),
  unique (kompaniya_id, yil, tartib, versiya)
);
create index if not exists t2_maydon_kunlik_hisobot_obyekt_idx on public.t2_maydon_kunlik_hisobot (kompaniya_id, obyekt_id, sana desc);

do $rls$ declare t text; begin
  foreach t in array array['t2_maydon_operation', 't2_maydon_brigada', 't2_maydon_brigada_azo', 't2_maydon_davomat', 't2_maydon_prostoy',
                           't2_maydon_material_sorov', 't2_maydon_naryad_imzo', 't2_maydon_kunlik_hisobot'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $rls$;

-- ───────────── 6. Yordamchilar ─────────────
create or replace function public._t2_maydon_bugun() returns date
language sql stable security definer set search_path = public, pg_temp as $$
  select (now() at time zone 'Asia/Tashkent')::date
$$;

-- Takror: shu operation_id oldin shu amal bilan bajarilgan bo'lsa natija qaytadi; boshqa amal bo'lsa - ziddiyat.
create or replace function public._t2_maydon_takror(p_kompaniya_id bigint, p_operation_id uuid, p_amal text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v public.t2_maydon_operation;
begin
  select * into v from public.t2_maydon_operation where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if not found then return null; end if;
  if v.amal <> p_amal then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_ZIDDIYAT'); end if;
  return v.natija || jsonb_build_object('takror', true);
end $$;

create or replace function public._t2_maydon_jurnal(p_kompaniya_id bigint, p_operation_id uuid, p_amal text, p_actor_id bigint, p_natija jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.t2_maydon_operation (kompaniya_id, operation_id, amal, actor_id, natija) values (p_kompaniya_id, p_operation_id, p_amal, p_actor_id, p_natija);
  return p_natija;
end $$;

-- Ikki ruxsatdan biri: birinchisi bo'lmasa ikkinchisi t2_require_permission_v2 bilan tekshiriladi (yo'q bo'lsa o'sha 42501 xatosi).
create or replace function public._t2_maydon_ruxsat(p_kompaniya_id bigint, p_actor_id bigint, p_birinchi text, p_ikkinchi text)
returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, p_birinchi), false) then return; end if;
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, p_ikkinchi);
end $$;

-- Sukut javobgar (mijozdagi PROSTOY_JAVOBGAR bilan bir xil): foydalanuvchi o'zgartira oladi.
create or replace function public._t2_maydon_javobgar(p_sabab text) returns text
language sql immutable security definer set search_path = public, pg_temp as $$
  select case p_sabab when 'ob_havo' then 'tabiat' when 'buyurtmachi' then 'buyurtmachi' when 'front_yoq' then 'buyurtmachi'
                      when 'material_yoq' then 'pudratchi' when 'texnika' then 'pudratchi' else 'nomalum' end
$$;

-- Sanadagi brigada (a'zolik davri ichida). Bir odam bir vaqtda bitta brigadada bo'lgani uchun ko'pi bilan bitta.
create or replace function public._t2_maydon_brigadasi(p_kompaniya_id bigint, p_kadr_id bigint, p_sana date) returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select a.brigada_id from public.t2_maydon_brigada_azo a
   where a.kompaniya_id = p_kompaniya_id and a.kadr_id = p_kadr_id and a.dan <= p_sana and (a.gacha is null or a.gacha >= p_sana)
   order by a.dan desc limit 1
$$;

-- ───────────── 7. Yozish: brigada ─────────────
-- Yaratish (p_brigada_id NULL) yoki nom / brigadir / holatni o'zgartirish (versiya mos bo'lishi shart). Ruxsat: hr.tabel.write.
create or replace function public.t2_maydon_brigada_saqla_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_brigada_id bigint, p_kutilgan_versiya integer,
  p_nom text, p_brigadir_kadr_id bigint, p_holat text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; b public.t2_maydon_brigada; v_nom text := nullif(btrim(coalesce(p_nom, '')), ''); v_holat text := coalesce(p_holat, 'faol'); v_id bigint; v_ver integer;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'hr.tabel.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  v_prev := public._t2_maydon_takror(p_kompaniya_id, p_operation_id, 'brigada_saqla'); if v_prev is not null then return v_prev; end if;
  if v_nom is null or length(v_nom) > 120 then return jsonb_build_object('ok', false, 'code', 'NOM_KERAK'); end if;
  if v_holat not in ('faol', 'yopilgan') then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
  if p_brigadir_kadr_id is not null and not exists (select 1 from public.t2_kadr_mustaqil k where k.id = p_brigadir_kadr_id and k.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'KADR_BEGONA');
  end if;
  if v_holat = 'faol' and exists (select 1 from public.t2_maydon_brigada x where x.kompaniya_id = p_kompaniya_id and x.holat = 'faol'
       and lower(btrim(x.nom)) = lower(v_nom) and x.id is distinct from p_brigada_id) then
    return jsonb_build_object('ok', false, 'code', 'NOM_BAND');
  end if;
  if p_brigada_id is null then
    insert into public.t2_maydon_brigada (kompaniya_id, nom, brigadir_kadr_id, holat, yaratdi_actor_id)
    values (p_kompaniya_id, v_nom, p_brigadir_kadr_id, v_holat, p_actor_id) returning id, versiya into v_id, v_ver;
  else
    select * into b from public.t2_maydon_brigada where id = p_brigada_id and kompaniya_id = p_kompaniya_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
    if p_kutilgan_versiya is null or b.versiya <> p_kutilgan_versiya then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKI', 'versiya', b.versiya); end if;
    v_id := b.id; v_ver := b.versiya;
    if b.nom is distinct from v_nom or b.brigadir_kadr_id is distinct from p_brigadir_kadr_id or b.holat is distinct from v_holat then
      update public.t2_maydon_brigada set nom = v_nom, brigadir_kadr_id = p_brigadir_kadr_id, holat = v_holat, versiya = versiya + 1, yangilandi = now()
       where id = b.id returning versiya into v_ver;
      -- Yopilgan brigadaning ochiq a'zoliklari bugun bilan yopiladi (tarix saqlanadi).
      if v_holat = 'yopilgan' then
        update public.t2_maydon_brigada_azo set gacha = greatest(dan, public._t2_maydon_bugun()), yangilandi = now()
         where brigada_id = b.id and (gacha is null or gacha > public._t2_maydon_bugun());
      end if;
    end if;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'maydon_brigada_saqla', 'maydon', null, format('brigada=%s; holat=%s; actor_id=%s', v_id, v_holat, p_actor_id), 'actor:' || p_actor_id, null);
  return public._t2_maydon_jurnal(p_kompaniya_id, p_operation_id, 'brigada_saqla', p_actor_id, jsonb_build_object('ok', true, 'id', v_id, 'versiya', v_ver));
end $$;

-- A'zolik: 'qosh' - p_sana dan boshlab (boshqa brigadadagi ochiq a'zolik p_sana-1 bilan yopiladi: ko'chirish); 'chiqar' - p_sana gacha.
-- Ruxsat: hr.tabel.write (prorab, brigadir, kadr).
create or replace function public.t2_maydon_brigada_azo_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_brigada_id bigint, p_kadr_id bigint, p_amal text, p_sana date)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; b public.t2_maydon_brigada; a public.t2_maydon_brigada_azo; v_id bigint; v_kochdi bigint;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'hr.tabel.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  v_prev := public._t2_maydon_takror(p_kompaniya_id, p_operation_id, 'brigada_azo'); if v_prev is not null then return v_prev; end if;
  if p_amal is null or p_amal not in ('qosh', 'chiqar') then return jsonb_build_object('ok', false, 'code', 'AMAL_NOTOGRI'); end if;
  if p_sana is null or p_sana > public._t2_maydon_bugun() + 31 or p_sana < public._t2_maydon_bugun() - 62 then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;
  select * into b from public.t2_maydon_brigada where id = p_brigada_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if not exists (select 1 from public.t2_kadr_mustaqil k where k.id = p_kadr_id and k.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'KADR_BEGONA');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('maydon_azo:' || p_kompaniya_id::text || ':' || p_kadr_id::text, 0));
  if p_amal = 'qosh' then
    if b.holat <> 'faol' then return jsonb_build_object('ok', false, 'code', 'BRIGADA_YOPILGAN'); end if;
    -- Keyingi sanadan boshlangan a'zolik bor bo'lsa - noaniq tarix, rad.
    if exists (select 1 from public.t2_maydon_brigada_azo x where x.kompaniya_id = p_kompaniya_id and x.kadr_id = p_kadr_id and x.dan > p_sana) then
      return jsonb_build_object('ok', false, 'code', 'KEYINGI_AZOLIK_BOR');
    end if;
    select * into a from public.t2_maydon_brigada_azo x where x.kompaniya_id = p_kompaniya_id and x.kadr_id = p_kadr_id
       and x.dan <= p_sana and (x.gacha is null or x.gacha >= p_sana) order by x.dan desc limit 1 for update;
    if found and a.brigada_id = b.id then
      return public._t2_maydon_jurnal(p_kompaniya_id, p_operation_id, 'brigada_azo', p_actor_id, jsonb_build_object('ok', true, 'id', a.id, 'ozgarmadi', true));
    end if;
    if found then
      if a.dan = p_sana then
        -- O'sha kuni boshlangan a'zolik - shu kunning o'zida boshqa brigadaga o'tdi: eski yozuv yangi brigadaga ko'chiriladi.
        update public.t2_maydon_brigada_azo set brigada_id = b.id, kim = p_actor_id, yangilandi = now() where id = a.id;
        v_id := a.id; v_kochdi := a.brigada_id;
      else
        update public.t2_maydon_brigada_azo set gacha = p_sana - 1, yangilandi = now() where id = a.id;
        v_kochdi := a.brigada_id;
      end if;
    end if;
    if v_id is null then
      insert into public.t2_maydon_brigada_azo (kompaniya_id, brigada_id, kadr_id, dan, kim) values (p_kompaniya_id, b.id, p_kadr_id, p_sana, p_actor_id) returning id into v_id;
    end if;
  else
    select * into a from public.t2_maydon_brigada_azo x where x.kompaniya_id = p_kompaniya_id and x.kadr_id = p_kadr_id and x.brigada_id = b.id
       and x.dan <= p_sana and (x.gacha is null or x.gacha >= p_sana) order by x.dan desc limit 1 for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'AZO_EMAS'); end if;
    update public.t2_maydon_brigada_azo set gacha = p_sana, yangilandi = now() where id = a.id;
    v_id := a.id;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'maydon_brigada_azo', 'maydon', null,
    format('brigada=%s; kadr=%s; amal=%s; sana=%s; actor_id=%s', b.id, p_kadr_id, p_amal, p_sana, p_actor_id), 'actor:' || p_actor_id, null);
  return public._t2_maydon_jurnal(p_kompaniya_id, p_operation_id, 'brigada_azo', p_actor_id,
    jsonb_build_object('ok', true, 'id', v_id, 'kochirildi_brigadadan', v_kochdi));
end $$;

-- ───────────── 8. Yozish: obyekt tabeli ─────────────
-- p_qatorlar: [{ kadr_id, soat, sabab?, izoh?, ochir? }] (1..300). Faqat o'zgargan qator yoziladi (IS DISTINCT FROM). Ruxsat: hr.tabel.write.
create or replace function public.t2_maydon_davomat_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_obyekt_id bigint, p_sana date, p_qatorlar jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; e jsonb; v_kadr bigint; v_soat numeric; v_sabab text; v_izoh text; v_brig bigint; d public.t2_maydon_davomat;
        v_yangi int := 0; v_ozg int := 0; v_tegmadi int := 0; v_ochdi int := 0; v_bor boolean;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'hr.tabel.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  v_prev := public._t2_maydon_takror(p_kompaniya_id, p_operation_id, 'davomat_yoz'); if v_prev is not null then return v_prev; end if;
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  if not coalesce(public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, p_obyekt_id), false) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  if p_sana is null or p_sana > public._t2_maydon_bugun() or p_sana < public._t2_maydon_bugun() - 62 then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) not between 1 and 300 then
    return jsonb_build_object('ok', false, 'code', 'QATORLAR_1_300');
  end if;
  -- Avval hammasini tekshiradi (bitta xato - hech narsa yozilmaydi).
  for e in select value from jsonb_array_elements(p_qatorlar) loop
    if jsonb_typeof(e) <> 'object' or coalesce(e->>'kadr_id', '') !~ '^[1-9][0-9]{0,17}$' then return jsonb_build_object('ok', false, 'code', 'QATOR_NOTOGRI'); end if;
    if not exists (select 1 from public.t2_kadr_mustaqil k where k.id = (e->>'kadr_id')::bigint and k.kompaniya_id = p_kompaniya_id) then
      return jsonb_build_object('ok', false, 'code', 'KADR_BEGONA', 'kadr_id', (e->>'kadr_id')::bigint);
    end if;
    if coalesce((e->>'ochir')::boolean, false) then continue; end if;
    if coalesce(e->>'soat', '') !~ '^[0-9]{1,2}(\.[0-9]{1,2})?$' or (e->>'soat')::numeric > 24 then return jsonb_build_object('ok', false, 'code', 'SOAT_NOTOGRI'); end if;
    if e->>'sabab' is not null and e->>'sabab' not in ('kasal', 'tatil', 'otgul', 'sababsiz', 'boshqa_obyekt', 'ob_havo', 'boshqa') then return jsonb_build_object('ok', false, 'code', 'SABAB_NOTOGRI'); end if;
    if (e->>'soat')::numeric = 0 and e->>'sabab' is null then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
    if length(coalesce(e->>'izoh', '')) > 300 then return jsonb_build_object('ok', false, 'code', 'IZOH_UZUN'); end if;
  end loop;
  for e in select value from jsonb_array_elements(p_qatorlar) loop
    v_kadr := (e->>'kadr_id')::bigint;
    select * into d from public.t2_maydon_davomat where kompaniya_id = p_kompaniya_id and obyekt_id = p_obyekt_id and sana = p_sana and kadr_id = v_kadr for update;
    v_bor := found;
    if coalesce((e->>'ochir')::boolean, false) then
      if v_bor then delete from public.t2_maydon_davomat where id = d.id; v_ochdi := v_ochdi + 1; else v_tegmadi := v_tegmadi + 1; end if;
      continue;
    end if;
    v_soat := (e->>'soat')::numeric;
    v_sabab := case when v_soat > 0 and e->>'sabab' is distinct from 'boshqa' then null else e->>'sabab' end;
    v_izoh := nullif(btrim(coalesce(e->>'izoh', '')), '');
    v_brig := public._t2_maydon_brigadasi(p_kompaniya_id, v_kadr, p_sana);
    if not v_bor then
      insert into public.t2_maydon_davomat (kompaniya_id, obyekt_id, sana, kadr_id, brigada_id, soat, sabab, izoh, kim)
      values (p_kompaniya_id, p_obyekt_id, p_sana, v_kadr, v_brig, v_soat, v_sabab, v_izoh, p_actor_id);
      v_yangi := v_yangi + 1;
    elsif d.soat is distinct from v_soat or d.sabab is distinct from v_sabab or d.izoh is distinct from v_izoh or d.brigada_id is distinct from v_brig then
      update public.t2_maydon_davomat set soat = v_soat, sabab = v_sabab, izoh = v_izoh, brigada_id = v_brig, versiya = versiya + 1, kim = p_actor_id, yangilandi = now()
       where id = d.id;
      v_ozg := v_ozg + 1;
    else
      v_tegmadi := v_tegmadi + 1;
    end if;
  end loop;
  perform public.t2_audit_yoz(p_kompaniya_id, 'maydon_davomat_yoz', 'maydon', p_obyekt_id,
    format('sana=%s; yangi=%s; ozgardi=%s; ochirildi=%s; actor_id=%s', p_sana, v_yangi, v_ozg, v_ochdi, p_actor_id), 'actor:' || p_actor_id, null);
  return public._t2_maydon_jurnal(p_kompaniya_id, p_operation_id, 'davomat_yoz', p_actor_id,
    jsonb_build_object('ok', true, 'yangi', v_yangi, 'ozgardi', v_ozg, 'ozgarmadi', v_tegmadi, 'ochirildi', v_ochdi));
end $$;

-- ───────────── 9. Yozish: to'xtalish ─────────────
-- Ruxsat: fakt.write (prorab, PTO) yoki self.work.write (master/usta, brigadir). p_javobgar NULL -> sababdan sukut (_t2_maydon_javobgar).
create or replace function public.t2_maydon_prostoy_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_obyekt_id bigint, p_sana date, p_soat numeric,
  p_sabab text, p_javobgar text, p_qator_id bigint, p_brigada_id bigint, p_odam_soni integer, p_izoh text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_id bigint; v_izoh text := nullif(btrim(coalesce(p_izoh, '')), ''); v_jav text;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public._t2_maydon_ruxsat(p_kompaniya_id, p_actor_id, 'self.work.write', 'fakt.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  v_prev := public._t2_maydon_takror(p_kompaniya_id, p_operation_id, 'prostoy_yoz'); if v_prev is not null then return v_prev; end if;
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  if not coalesce(public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, p_obyekt_id), false) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  if p_sana is null or p_sana > public._t2_maydon_bugun() or p_sana < public._t2_maydon_bugun() - 62 then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;
  if p_soat is null or p_soat <= 0 or p_soat > 24 then return jsonb_build_object('ok', false, 'code', 'SOAT_NOTOGRI'); end if;
  if p_sabab is null or p_sabab not in ('ob_havo', 'material_yoq', 'front_yoq', 'texnika', 'buyurtmachi', 'boshqa') then return jsonb_build_object('ok', false, 'code', 'SABAB_NOTOGRI'); end if;
  if p_sabab = 'boshqa' and v_izoh is null then return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK'); end if;
  if length(coalesce(v_izoh, '')) > 1000 then return jsonb_build_object('ok', false, 'code', 'IZOH_UZUN'); end if;
  v_jav := coalesce(p_javobgar, public._t2_maydon_javobgar(p_sabab));
  if v_jav not in ('pudratchi', 'buyurtmachi', 'yetkazuvchi', 'subpudratchi', 'tabiat', 'nomalum') then return jsonb_build_object('ok', false, 'code', 'JAVOBGAR_NOTOGRI'); end if;
  if p_odam_soni is not null and p_odam_soni not between 1 and 500 then return jsonb_build_object('ok', false, 'code', 'ODAM_SONI_NOTOGRI'); end if;
  -- versiya: texnik — bog'langan ish shu obyektning faol smeta ishi ekanini tekshiradi (hajm/narx o'qilmaydi).
  if p_qator_id is not null and not exists (select 1 from public.t2_qator q where q.id = p_qator_id and q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'ISH_BEGONA');
  end if;
  if p_brigada_id is not null and not exists (select 1 from public.t2_maydon_brigada b where b.id = p_brigada_id and b.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'BRIGADA_BEGONA');
  end if;
  insert into public.t2_maydon_prostoy (kompaniya_id, obyekt_id, sana, soat, sabab, javobgar, qator_id, brigada_id, odam_soni, izoh, kim)
  values (p_kompaniya_id, p_obyekt_id, p_sana, p_soat, p_sabab, v_jav, p_qator_id, p_brigada_id, p_odam_soni, v_izoh, p_actor_id) returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'maydon_prostoy_yoz', 'maydon', p_obyekt_id,
    format('prostoy=%s; sana=%s; soat=%s; sabab=%s; javobgar=%s; actor_id=%s', v_id, p_sana, p_soat, p_sabab, v_jav, p_actor_id), 'actor:' || p_actor_id, null);
  return public._t2_maydon_jurnal(p_kompaniya_id, p_operation_id, 'prostoy_yoz', p_actor_id, jsonb_build_object('ok', true, 'id', v_id, 'javobgar', v_jav));
end $$;

create or replace function public.t2_maydon_prostoy_bekor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_prostoy_id bigint, p_sabab text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; p public.t2_maydon_prostoy; v_sabab text := nullif(btrim(coalesce(p_sabab, '')), '');
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public._t2_maydon_ruxsat(p_kompaniya_id, p_actor_id, 'self.work.write', 'fakt.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  v_prev := public._t2_maydon_takror(p_kompaniya_id, p_operation_id, 'prostoy_bekor'); if v_prev is not null then return v_prev; end if;
  if v_sabab is null or length(v_sabab) > 500 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  select * into p from public.t2_maydon_prostoy where id = p_prostoy_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if not coalesce(public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, p.obyekt_id), false) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  if p.holat = 'bekor' then return public._t2_maydon_jurnal(p_kompaniya_id, p_operation_id, 'prostoy_bekor', p_actor_id, jsonb_build_object('ok', true, 'id', p.id, 'ozgarmadi', true)); end if;
  update public.t2_maydon_prostoy set holat = 'bekor', bekor_sabab = v_sabab, bekor_kim = p_actor_id, bekor_vaqt = now() where id = p.id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'maydon_prostoy_bekor', 'maydon', p.obyekt_id, format('prostoy=%s; actor_id=%s', p.id, p_actor_id), 'actor:' || p_actor_id, null);
  return public._t2_maydon_jurnal(p_kompaniya_id, p_operation_id, 'prostoy_bekor', p_actor_id, jsonb_build_object('ok', true, 'id', p.id));
end $$;

-- ───────────── 10. Yozish: master material talabnomasi (3 bosish: ish -> resurs -> miqdor) ─────────────
-- Material nomi va birligi smeta resursidan (qayta so'ralmaydi). Zayavka mavjud t2_usta_zayavka_v1 orqali (self.work.write | procurement.write).
create or replace function public.t2_maydon_material_sorov_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_obyekt_id bigint, p_ish_qator_id bigint, p_resurs_qator_id bigint,
  p_miqdor numeric, p_kerak_sana date, p_izoh text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_ish record; v_res record; v_z jsonb; v_id bigint; v_izoh text := nullif(btrim(coalesce(p_izoh, '')), '');
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public._t2_maydon_ruxsat(p_kompaniya_id, p_actor_id, 'self.work.write', 'procurement.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  v_prev := public._t2_maydon_takror(p_kompaniya_id, p_operation_id, 'material_sorov'); if v_prev is not null then return v_prev; end if;
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  if not coalesce(public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, p_obyekt_id), false) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  if p_miqdor is null or p_miqdor <= 0 then return jsonb_build_object('ok', false, 'code', 'MIQDOR_NOTOGRI'); end if;
  if p_kerak_sana is not null and (p_kerak_sana < public._t2_maydon_bugun() or p_kerak_sana > public._t2_maydon_bugun() + 120) then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;
  if length(coalesce(v_izoh, '')) > 300 then return jsonb_build_object('ok', false, 'code', 'IZOH_UZUN'); end if;
  -- Faqat faol smeta: ish (bl) va uning material resursi (rs, ota_id = ish; mehnat/mashina emas).
  select q.id, q.kod, q.nom into v_ish from public.t2_qator q
   where q.id = p_ish_qator_id and q.obyekt_id = p_obyekt_id and q.tur = 'bl' and q.versiya_holat = 'faol';
  if not found then return jsonb_build_object('ok', false, 'code', 'ISH_BEGONA'); end if;
  select q.id, q.nom, q.birlik into v_res from public.t2_qator q
   where q.id = p_resurs_qator_id and q.ota_id = v_ish.id and q.obyekt_id = p_obyekt_id and q.tur = 'rs' and q.versiya_holat = 'faol'
     and coalesce(q.kat, '') not in ('ЧЕЛ', 'МАШ');
  if not found then return jsonb_build_object('ok', false, 'code', 'RESURS_BEGONA'); end if;
  if nullif(btrim(coalesce(v_res.nom, '')), '') is null then return jsonb_build_object('ok', false, 'code', 'RESURS_NOMSIZ'); end if;
  v_z := public.t2_usta_zayavka_v1(p_actor_id, p_kompaniya_id, p_obyekt_id, v_res.nom, p_miqdor, v_res.birlik, p_kerak_sana,
    left(coalesce(v_ish.kod || ' ', '') || coalesce(v_ish.nom, '') || coalesce(' - ' || v_izoh, ''), 400),
    md5('maydon_material:' || p_kompaniya_id::text || ':' || p_operation_id::text)::uuid);
  if coalesce((v_z->>'ok')::boolean, false) is not true then return v_z; end if;
  insert into public.t2_maydon_material_sorov (kompaniya_id, obyekt_id, ish_qator_id, resurs_qator_id, zayavka_id, nomi, birlik, miqdor, kerak_sana, kim)
  values (p_kompaniya_id, p_obyekt_id, v_ish.id, v_res.id, (v_z->>'id')::bigint, left(btrim(v_res.nom), 300), nullif(left(btrim(coalesce(v_res.birlik, '')), 30), ''),
          p_miqdor, p_kerak_sana, p_actor_id)
  returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'maydon_material_sorov', 'maydon', p_obyekt_id,
    format('sorov=%s; zayavka=%s; ish=%s; resurs=%s; actor_id=%s', v_id, v_z->>'id', v_ish.id, v_res.id, p_actor_id), 'actor:' || p_actor_id, null);
  return public._t2_maydon_jurnal(p_kompaniya_id, p_operation_id, 'material_sorov', p_actor_id,
    jsonb_build_object('ok', true, 'id', v_id, 'zayavka_id', (v_z->>'id')::bigint, 'holat', coalesce(v_z->>'holat', 'submitted'), 'nomi', v_res.nom, 'birlik', v_res.birlik));
end $$;

-- ───────────── 11. Yozish: naryad qabul imzosi ─────────────
-- Faqat bajarilgan / qabul qilingan naryad. Har rolda bitta imzo. Ruxsat: self.work.write (master/usta, brigadir) yoki smeta.write.
create or replace function public.t2_maydon_naryad_imzo_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_naryad_id bigint, p_rol text, p_izoh text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; n record; v_old public.t2_maydon_naryad_imzo; v_id bigint; v_izoh text := nullif(btrim(coalesce(p_izoh, '')), '');
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public._t2_maydon_ruxsat(p_kompaniya_id, p_actor_id, 'self.work.write', 'smeta.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  v_prev := public._t2_maydon_takror(p_kompaniya_id, p_operation_id, 'naryad_imzo'); if v_prev is not null then return v_prev; end if;
  if p_rol is null or p_rol not in ('master', 'brigadir') then return jsonb_build_object('ok', false, 'code', 'ROL_NOTOGRI'); end if;
  if length(coalesce(v_izoh, '')) > 500 then return jsonb_build_object('ok', false, 'code', 'IZOH_UZUN'); end if;
  select x.id, x.obyekt_id, x.holat, x.versiya, x.raqam into n from public.t2_naryad x where x.id = p_naryad_id and x.kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if not coalesce(public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, n.obyekt_id), false) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  if n.holat not in ('bajarildi', 'qabul', 'hisoblandi') then return jsonb_build_object('ok', false, 'code', 'NARYAD_BAJARILMAGAN', 'holat', n.holat); end if;
  select * into v_old from public.t2_maydon_naryad_imzo where naryad_id = n.id and rol = p_rol;
  if found then
    return public._t2_maydon_jurnal(p_kompaniya_id, p_operation_id, 'naryad_imzo', p_actor_id,
      jsonb_build_object('ok', true, 'id', v_old.id, 'allaqachon', true, 'imzoladi_actor_id', v_old.imzoladi_actor_id, 'imzolandi', v_old.imzolandi));
  end if;
  insert into public.t2_maydon_naryad_imzo (kompaniya_id, naryad_id, rol, naryad_holat, naryad_versiya, izoh, imzoladi_actor_id)
  values (p_kompaniya_id, n.id, p_rol, n.holat, n.versiya, v_izoh, p_actor_id) returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'maydon_naryad_imzo', 'maydon', n.obyekt_id,
    format('naryad=%s; rol=%s; holat=%s; versiya=%s; actor_id=%s', n.id, p_rol, n.holat, n.versiya, p_actor_id), 'actor:' || p_actor_id, null);
  return public._t2_maydon_jurnal(p_kompaniya_id, p_operation_id, 'naryad_imzo', p_actor_id, jsonb_build_object('ok', true, 'id', v_id, 'rol', p_rol));
end $$;

-- ───────────── 12. Yozish: buyurtmachiga kunlik hisobot (bir bosish) ─────────────
-- p_bolimlar: { fakt: [{kod,nom,birlik,hajm}] (<=500), texnika: [{nom,raqam,reys,soat,km}] (<=100), foto: {soni}, izoh } - mijoz mavjud
-- o'quvchilardan yig'adi. Odamlar (davomat), to'xtalish, talabnomalar - server shu jadvallardan o'zi yig'adi. Bir xil mazmun -> yangi versiya YO'Q.
-- Raqam kompaniya + yil bo'yicha ketma-ket; shu kunning keyingi versiyasi o'sha raqamni oladi. Ruxsat: fakt.write.
create or replace function public.t2_maydon_kunlik_hisobot_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_obyekt_id bigint, p_sana date, p_bolimlar jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_obj text; v_b jsonb := coalesce(p_bolimlar, '{}'::jsonb); v_fakt jsonb; v_tex jsonb; v_foto integer; v_izoh text;
        v_odam jsonb; v_pros jsonb; v_mat jsonb; v_tarkib jsonb; v_iz text; v_son public.t2_maydon_kunlik_hisobot; v_tartib integer; v_yil integer;
        v_raqam text; v_ver integer; v_id bigint; e jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  v_prev := public._t2_maydon_takror(p_kompaniya_id, p_operation_id, 'kunlik_hisobot'); if v_prev is not null then return v_prev; end if;
  select o.nom into v_obj from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  if not coalesce(public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, p_obyekt_id), false) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  if p_sana is null or p_sana > public._t2_maydon_bugun() or p_sana < public._t2_maydon_bugun() - 62 then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;
  if jsonb_typeof(v_b) <> 'object' then return jsonb_build_object('ok', false, 'code', 'BOLIMLAR_NOTOGRI'); end if;
  v_fakt := coalesce(v_b->'fakt', '[]'::jsonb); v_tex := coalesce(v_b->'texnika', '[]'::jsonb);
  if jsonb_typeof(v_fakt) <> 'array' or jsonb_array_length(v_fakt) > 500 or jsonb_typeof(v_tex) <> 'array' or jsonb_array_length(v_tex) > 100 then
    return jsonb_build_object('ok', false, 'code', 'BOLIMLAR_NOTOGRI');
  end if;
  for e in select value from jsonb_array_elements(v_fakt) loop
    if jsonb_typeof(e) <> 'object' or nullif(btrim(coalesce(e->>'nom', '')), '') is null or length(e->>'nom') > 500
       or jsonb_typeof(e->'hajm') <> 'number' then return jsonb_build_object('ok', false, 'code', 'FAKT_QATOR_NOTOGRI'); end if;
  end loop;
  for e in select value from jsonb_array_elements(v_tex) loop
    if jsonb_typeof(e) <> 'object' or nullif(btrim(coalesce(e->>'nom', '')), '') is null or length(e->>'nom') > 200 then return jsonb_build_object('ok', false, 'code', 'TEXNIKA_QATOR_NOTOGRI'); end if;
  end loop;
  v_foto := case when jsonb_typeof(v_b->'foto'->'soni') = 'number' and (v_b->'foto'->>'soni')::numeric between 0 and 100000 then (v_b->'foto'->>'soni')::integer end;
  v_izoh := nullif(left(btrim(coalesce(v_b->>'izoh', '')), 2000), '');

  select coalesce(jsonb_agg(jsonb_build_object('kadr_id', d.kadr_id, 'ism', k.ism_sharif, 'brigada', b.nom, 'soat', d.soat, 'sabab', d.sabab)
           order by b.nom nulls last, k.ism_sharif, d.kadr_id), '[]'::jsonb)
    into v_odam
    from public.t2_maydon_davomat d join public.t2_kadr_mustaqil k on k.id = d.kadr_id left join public.t2_maydon_brigada b on b.id = d.brigada_id
   where d.kompaniya_id = p_kompaniya_id and d.obyekt_id = p_obyekt_id and d.sana = p_sana;
  -- versiya: texnik — to'xtalishga bog'langan ish nomi (id bo'yicha; tarixdagi qator ham bo'lishi mumkin).
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'soat', p.soat, 'sabab', p.sabab, 'javobgar', p.javobgar, 'ish', q.nom, 'brigada', b.nom,
           'odam_soni', p.odam_soni, 'izoh', p.izoh) order by p.id), '[]'::jsonb)
    into v_pros
    from public.t2_maydon_prostoy p left join public.t2_qator q on q.id = p.qator_id left join public.t2_maydon_brigada b on b.id = p.brigada_id
   where p.kompaniya_id = p_kompaniya_id and p.obyekt_id = p_obyekt_id and p.sana = p_sana and p.holat = 'faol';
  select coalesce(jsonb_agg(jsonb_build_object('nomi', m.nomi, 'birlik', m.birlik, 'miqdor', m.miqdor, 'kerak_sana', m.kerak_sana) order by m.id), '[]'::jsonb)
    into v_mat
    from public.t2_maydon_material_sorov m
   where m.kompaniya_id = p_kompaniya_id and m.obyekt_id = p_obyekt_id and (m.yaratildi at time zone 'Asia/Tashkent')::date = p_sana;

  v_tarkib := jsonb_build_object('sana', p_sana, 'obyekt', v_obj, 'odamlar', v_odam, 'prostoy', v_pros, 'material_sorov', v_mat,
    'fakt', v_fakt, 'texnika', v_tex, 'foto_soni', v_foto, 'izoh', v_izoh,
    'manba', jsonb_build_object('odamlar', 'server', 'prostoy', 'server', 'material_sorov', 'server', 'fakt', 'mijoz', 'texnika', 'mijoz', 'foto', 'mijoz'));
  v_iz := md5(v_tarkib::text);
  perform pg_advisory_xact_lock(hashtextextended('maydon_hisobot:' || p_kompaniya_id::text, 0));
  select * into v_son from public.t2_maydon_kunlik_hisobot where kompaniya_id = p_kompaniya_id and obyekt_id = p_obyekt_id and sana = p_sana order by versiya desc limit 1;
  if found and v_son.iz = v_iz then
    return public._t2_maydon_jurnal(p_kompaniya_id, p_operation_id, 'kunlik_hisobot', p_actor_id,
      jsonb_build_object('ok', true, 'id', v_son.id, 'raqam', v_son.raqam, 'sana', v_son.sana, 'versiya', v_son.versiya, 'ozgarmadi', true));
  end if;
  if found then
    v_yil := v_son.yil; v_tartib := v_son.tartib; v_raqam := v_son.raqam; v_ver := v_son.versiya + 1;
  else
    v_yil := extract(year from p_sana)::integer;
    select coalesce(max(h.tartib), 0) + 1 into v_tartib from public.t2_maydon_kunlik_hisobot h where h.kompaniya_id = p_kompaniya_id and h.yil = v_yil;
    v_raqam := format('ЕО-%s/%s', v_tartib, v_yil); v_ver := 1;
  end if;
  insert into public.t2_maydon_kunlik_hisobot (kompaniya_id, obyekt_id, sana, yil, tartib, raqam, versiya, tarkib, iz, kim)
  values (p_kompaniya_id, p_obyekt_id, p_sana, v_yil, v_tartib, v_raqam, v_ver, v_tarkib, v_iz, p_actor_id) returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'maydon_kunlik_hisobot', 'maydon', p_obyekt_id,
    format('hisobot=%s; raqam=%s; versiya=%s; sana=%s; actor_id=%s', v_id, v_raqam, v_ver, p_sana, p_actor_id), 'actor:' || p_actor_id, null);
  return public._t2_maydon_jurnal(p_kompaniya_id, p_operation_id, 'kunlik_hisobot', p_actor_id,
    jsonb_build_object('ok', true, 'id', v_id, 'raqam', v_raqam, 'sana', p_sana, 'versiya', v_ver));
end $$;

-- ───────────── 13. O'qish (bitta eshik, STABLE - /api/sb GET) ─────────────
-- p_bolim: brigadalar | davomat | prostoy | ishlar | ish_resurs | material | naryad_imzo | hisobotlar | hisobot. Ruxsat: fakt.read.
create or replace function public.t2_maydon_ol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bolim text, p_filtr jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare f jsonb := coalesce(p_filtr, '{}'::jsonb); v_obj bigint; v_dan date; v_gacha date; v_sana date; v_q jsonb; v_k jsonb; v_qid bigint; v_id bigint; v_matn text;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.read');
  if jsonb_typeof(f) <> 'object' then return jsonb_build_object('ok', false, 'code', 'FILTR_NOTOGRI'); end if;
  begin
    v_obj := nullif(f->>'obyekt_id', '')::bigint; v_sana := nullif(f->>'sana', '')::date; v_dan := nullif(f->>'dan', '')::date; v_gacha := nullif(f->>'gacha', '')::date;
    v_qid := nullif(f->>'qator_id', '')::bigint; v_id := nullif(f->>'id', '')::bigint;
  exception when others then return jsonb_build_object('ok', false, 'code', 'FILTR_NOTOGRI');
  end;
  v_matn := nullif(left(btrim(coalesce(f->>'qidiruv', '')), 80), '');
  if v_obj is not null then
    if not exists (select 1 from public.t2_obyekt o where o.id = v_obj and o.kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
    if not coalesce(public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, v_obj), false) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  end if;
  if p_bolim in ('davomat', 'prostoy', 'ishlar', 'ish_resurs', 'material', 'naryad_imzo', 'hisobotlar') and v_obj is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_KERAK'); end if;
  if p_bolim in ('davomat', 'prostoy', 'material', 'hisobotlar') then
    if v_dan is null or v_gacha is null or v_dan > v_gacha or v_gacha - v_dan > 62 then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  end if;

  if p_bolim = 'brigadalar' then
    v_sana := coalesce(v_sana, public._t2_maydon_bugun());
    select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'nom', b.nom, 'holat', b.holat, 'versiya', b.versiya, 'brigadir_kadr_id', b.brigadir_kadr_id,
             'brigadir', bk.ism_sharif,
             'azolar', coalesce((select jsonb_agg(jsonb_build_object('azo_id', a.id, 'kadr_id', a.kadr_id, 'ism', k.ism_sharif, 'dan', a.dan, 'gacha', a.gacha) order by k.ism_sharif, a.id)
                        from public.t2_maydon_brigada_azo a join public.t2_kadr_mustaqil k on k.id = a.kadr_id
                       where a.brigada_id = b.id and a.dan <= v_sana and (a.gacha is null or a.gacha >= v_sana)), '[]'::jsonb))
             order by b.nom, b.id), '[]'::jsonb)
      into v_q
      from public.t2_maydon_brigada b left join public.t2_kadr_mustaqil bk on bk.id = b.brigadir_kadr_id
     where b.kompaniya_id = p_kompaniya_id and b.holat = 'faol';
    -- Kadrlar (tanlash uchun): obyektga biriktirilganlar birinchi. Shaxsiy (PII) va maosh maydonlari qaytarilmaydi.
    select coalesce(jsonb_agg(jsonb_build_object('kadr_id', x.id, 'ism', x.ism_sharif, 'rol', x.rol, 'obyektda', x.obyektda) order by not x.obyektda, x.ism_sharif, x.id), '[]'::jsonb)
      into v_k
      from (select k.id, k.ism_sharif, h.rol,
                   (v_obj is not null and exists (select 1 from public.t2_kadr_bog g where g.kadr_id = k.id and g.obyekt_id = v_obj and g.holat = 'faol'
                       and (g.dan is null or g.dan <= v_sana) and (g.gacha is null or g.gacha >= v_sana))) as obyektda
              from public.t2_kadr_mustaqil k left join public.t2_hr_xodim h on h.kadr_id = k.id
             where k.kompaniya_id = p_kompaniya_id order by k.id limit 1000) x;
    return jsonb_build_object('ok', true, 'bolim', p_bolim, 'sana', v_sana, 'brigadalar', v_q, 'kadrlar', v_k);

  elsif p_bolim = 'davomat' then
    select coalesce(jsonb_agg(jsonb_build_object('sana', d.sana, 'kadr_id', d.kadr_id, 'ism', k.ism_sharif, 'brigada_id', d.brigada_id, 'soat', d.soat,
             'sabab', d.sabab, 'izoh', d.izoh, 'versiya', d.versiya) order by d.sana, k.ism_sharif, d.kadr_id), '[]'::jsonb)
      into v_q
      from public.t2_maydon_davomat d join public.t2_kadr_mustaqil k on k.id = d.kadr_id
     where d.kompaniya_id = p_kompaniya_id and d.obyekt_id = v_obj and d.sana between v_dan and v_gacha;
    return jsonb_build_object('ok', true, 'bolim', p_bolim, 'qatorlar', v_q);

  elsif p_bolim = 'prostoy' then
    -- versiya: texnik — ish nomi id bo'yicha (to'xtalish tarixi; almashtirilgan qator ham ko'rinadi).
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'sana', p.sana, 'soat', p.soat, 'sabab', p.sabab, 'javobgar', p.javobgar, 'qator_id', p.qator_id,
             'ish', q.nom, 'brigada_id', p.brigada_id, 'brigada', b.nom, 'odam_soni', p.odam_soni, 'izoh', p.izoh, 'holat', p.holat, 'bekor_sabab', p.bekor_sabab)
             order by p.sana, p.id), '[]'::jsonb)
      into v_q
      from public.t2_maydon_prostoy p left join public.t2_qator q on q.id = p.qator_id left join public.t2_maydon_brigada b on b.id = p.brigada_id
     where p.kompaniya_id = p_kompaniya_id and p.obyekt_id = v_obj and p.sana between v_dan and v_gacha;
    return jsonb_build_object('ok', true, 'bolim', p_bolim, 'qatorlar', v_q);

  elsif p_bolim = 'ishlar' then
    -- Faol smetadagi, material resursi bor ishlar (talabnoma uchun 1-bosish). Qidiruv: shifr yoki nom.
    select coalesce(jsonb_agg(jsonb_build_object('qator_id', x.id, 'kod', x.kod, 'nom', x.nom, 'birlik', x.birlik, 'resurs_soni', x.n) order by x.tartib nulls last, x.id), '[]'::jsonb)
      into v_q
      from (select q.id, q.kod, q.nom, q.birlik, q.tartib,
                   (select count(*) from public.t2_qator r where r.ota_id = q.id and r.tur = 'rs' and r.versiya_holat = 'faol' and coalesce(r.kat, '') not in ('ЧЕЛ', 'МАШ')) as n
              from public.t2_qator q
             where q.obyekt_id = v_obj and q.tur = 'bl' and q.versiya_holat = 'faol'
               and (v_matn is null or q.nom ilike '%' || v_matn || '%' or q.kod ilike '%' || v_matn || '%')
               and exists (select 1 from public.t2_qator r where r.ota_id = q.id and r.tur = 'rs' and r.versiya_holat = 'faol' and coalesce(r.kat, '') not in ('ЧЕЛ', 'МАШ'))
             order by q.tartib nulls last, q.id limit 60) x;
    return jsonb_build_object('ok', true, 'bolim', p_bolim, 'qatorlar', v_q);

  elsif p_bolim = 'ish_resurs' then
    if v_qid is null then return jsonb_build_object('ok', false, 'code', 'QATOR_KERAK'); end if;
    select coalesce(jsonb_agg(jsonb_build_object('qator_id', r.id, 'kod', r.kod, 'nom', r.nom, 'birlik', r.birlik, 'hajm', r.hajm, 'kat', r.kat) order by r.tartib nulls last, r.id), '[]'::jsonb)
      into v_q
      from public.t2_qator r
     where r.ota_id = v_qid and r.obyekt_id = v_obj and r.tur = 'rs' and r.versiya_holat = 'faol' and coalesce(r.kat, '') not in ('ЧЕЛ', 'МАШ');
    return jsonb_build_object('ok', true, 'bolim', p_bolim, 'qatorlar', v_q);

  elsif p_bolim = 'material' then
    -- versiya: texnik — talabnoma ishining nomi id bo'yicha.
    select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'sana', (m.yaratildi at time zone 'Asia/Tashkent')::date, 'ish_qator_id', m.ish_qator_id, 'ish', q.nom,
             'nomi', m.nomi, 'birlik', m.birlik, 'miqdor', m.miqdor, 'kerak_sana', m.kerak_sana, 'zayavka_id', m.zayavka_id, 'holat', z.status,
             'keldi', z.delivered_qty) order by m.id desc), '[]'::jsonb)
      into v_q
      from public.t2_maydon_material_sorov m left join public.t2_qator q on q.id = m.ish_qator_id left join public.t2_erp_taminot z on z.id = m.zayavka_id
     where m.kompaniya_id = p_kompaniya_id and m.obyekt_id = v_obj and (m.yaratildi at time zone 'Asia/Tashkent')::date between v_dan and v_gacha;
    return jsonb_build_object('ok', true, 'bolim', p_bolim, 'qatorlar', v_q);

  elsif p_bolim = 'naryad_imzo' then
    select coalesce(jsonb_agg(jsonb_build_object('naryad_id', i.naryad_id, 'rol', i.rol, 'imzoladi_actor_id', i.imzoladi_actor_id, 'imzolandi', i.imzolandi,
             'naryad_holat', i.naryad_holat, 'naryad_versiya', i.naryad_versiya, 'izoh', i.izoh) order by i.naryad_id, i.rol), '[]'::jsonb)
      into v_q
      from public.t2_maydon_naryad_imzo i join public.t2_naryad n on n.id = i.naryad_id
     where i.kompaniya_id = p_kompaniya_id and n.obyekt_id = v_obj;
    return jsonb_build_object('ok', true, 'bolim', p_bolim, 'qatorlar', v_q);

  elsif p_bolim = 'hisobotlar' then
    select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'sana', h.sana, 'raqam', h.raqam, 'versiya', h.versiya, 'yaratildi', h.yaratildi) order by h.sana desc, h.versiya desc), '[]'::jsonb)
      into v_q
      from (select distinct on (x.sana) x.* from public.t2_maydon_kunlik_hisobot x
             where x.kompaniya_id = p_kompaniya_id and x.obyekt_id = v_obj and x.sana between v_dan and v_gacha order by x.sana, x.versiya desc) h;
    return jsonb_build_object('ok', true, 'bolim', p_bolim, 'qatorlar', v_q);

  elsif p_bolim = 'hisobot' then
    if v_id is null then return jsonb_build_object('ok', false, 'code', 'ID_KERAK'); end if;
    select jsonb_build_object('id', h.id, 'obyekt_id', h.obyekt_id, 'sana', h.sana, 'raqam', h.raqam, 'versiya', h.versiya, 'tarkib', h.tarkib, 'yaratildi', h.yaratildi)
      into v_q from public.t2_maydon_kunlik_hisobot h where h.id = v_id and h.kompaniya_id = p_kompaniya_id;
    if v_q is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
    if not coalesce(public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, (v_q->>'obyekt_id')::bigint), false) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
    return jsonb_build_object('ok', true, 'bolim', p_bolim, 'hisobot', v_q);
  end if;
  return jsonb_build_object('ok', false, 'code', 'BOLIM_NOMALUM');
end $$;

-- ───────────── 14. Ruxsatlar: faqat service_role ─────────────
revoke all on function public._t2_maydon_bugun() from public, anon, authenticated;
revoke all on function public._t2_maydon_takror(bigint, uuid, text) from public, anon, authenticated;
revoke all on function public._t2_maydon_jurnal(bigint, uuid, text, bigint, jsonb) from public, anon, authenticated;
revoke all on function public._t2_maydon_ruxsat(bigint, bigint, text, text) from public, anon, authenticated;
revoke all on function public._t2_maydon_javobgar(text) from public, anon, authenticated;
revoke all on function public._t2_maydon_brigadasi(bigint, bigint, date) from public, anon, authenticated;
revoke all on function public.t2_maydon_brigada_saqla_v1(bigint, bigint, uuid, bigint, integer, text, bigint, text) from public, anon, authenticated;
revoke all on function public.t2_maydon_brigada_azo_v1(bigint, bigint, uuid, bigint, bigint, text, date) from public, anon, authenticated;
revoke all on function public.t2_maydon_davomat_yoz_v1(bigint, bigint, uuid, bigint, date, jsonb) from public, anon, authenticated;
revoke all on function public.t2_maydon_prostoy_yoz_v1(bigint, bigint, uuid, bigint, date, numeric, text, text, bigint, bigint, integer, text) from public, anon, authenticated;
revoke all on function public.t2_maydon_prostoy_bekor_v1(bigint, bigint, uuid, bigint, text) from public, anon, authenticated;
revoke all on function public.t2_maydon_material_sorov_v1(bigint, bigint, uuid, bigint, bigint, bigint, numeric, date, text) from public, anon, authenticated;
revoke all on function public.t2_maydon_naryad_imzo_v1(bigint, bigint, uuid, bigint, text, text) from public, anon, authenticated;
revoke all on function public.t2_maydon_kunlik_hisobot_v1(bigint, bigint, uuid, bigint, date, jsonb) from public, anon, authenticated;
revoke all on function public.t2_maydon_ol_v1(bigint, bigint, text, jsonb) from public, anon, authenticated;
grant execute on function public.t2_maydon_brigada_saqla_v1(bigint, bigint, uuid, bigint, integer, text, bigint, text) to service_role;
grant execute on function public.t2_maydon_brigada_azo_v1(bigint, bigint, uuid, bigint, bigint, text, date) to service_role;
grant execute on function public.t2_maydon_davomat_yoz_v1(bigint, bigint, uuid, bigint, date, jsonb) to service_role;
grant execute on function public.t2_maydon_prostoy_yoz_v1(bigint, bigint, uuid, bigint, date, numeric, text, text, bigint, bigint, integer, text) to service_role;
grant execute on function public.t2_maydon_prostoy_bekor_v1(bigint, bigint, uuid, bigint, text) to service_role;
grant execute on function public.t2_maydon_material_sorov_v1(bigint, bigint, uuid, bigint, bigint, bigint, numeric, date, text) to service_role;
grant execute on function public.t2_maydon_naryad_imzo_v1(bigint, bigint, uuid, bigint, text, text) to service_role;
grant execute on function public.t2_maydon_kunlik_hisobot_v1(bigint, bigint, uuid, bigint, date, jsonb) to service_role;
grant execute on function public.t2_maydon_ol_v1(bigint, bigint, text, jsonb) to service_role;

comment on function public.t2_maydon_material_sorov_v1(bigint, bigint, uuid, bigint, bigint, bigint, numeric, date, text) is
  'versiya: faol — ish va resurs faqat faol smetadan (nom, birlik). Zayavka t2_usta_zayavka_v1 orqali (parallel zanjir yo''q).';
comment on function public.t2_maydon_kunlik_hisobot_v1(bigint, bigint, uuid, bigint, date, jsonb) is
  'versiya: texnik — t2_qator dan faqat to''xtalishga bog''langan ish NOMI id bo''yicha (tarixdagi qator ham bo''lishi mumkin); hajm va narx o''qilmaydi. Raqam va sana yozuvdan.';
comment on function public.t2_maydon_ol_v1(bigint, bigint, text, jsonb) is
  'versiya: faol — ishlar/ish_resurs faqat faol smeta; prostoy/material bo''limidagi ish nomi id bo''yicha (tarix). Qurilish maydoni o''qishi (fakt.read).';
