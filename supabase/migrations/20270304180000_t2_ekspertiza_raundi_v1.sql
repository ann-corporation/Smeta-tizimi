-- 20270304180000 — Ekspertiza raundi bitta joyda: topshirildi → izohlar → javob → tuzatilgan varaq → xulosa, har bosqichda muddat.
-- MAVJUDI USTIGA quriladi, nusxa yo'q:
--   * ekspertiza tashkiloti QURAI da bo'lsa, raund — mavjud hujjat zanjiri (t2_hujjat_zanjir, bitta qadam). Holat va qaror o'sha yerdan O'QILADI.
--   * izoh boshqa kompaniyaga berilsa — mavjud murojaat (t2_tomon_murojaat, turi 'ekspertiza_izoh'). Uning holati va javobi o'sha yerdan O'QILADI.
--   * tuzatilgan varaq — mavjud chizma revizyasi (t2_chizma_revizya). Xulosa fayli — t2_document_registry.
-- Yangi: uchta yupqa jadval (ekspertiza, raund sanalari, izohlar) va 6 RPC. Mavjud funksiya/jadval QAYTA TA'RIFLANMAYDI.
-- Tashkilot QURAI da bo'lmasa (odatiy hol), natijani foydalanuvchi qog'ozdan yozadi: o'z kompaniyasiga «tasdiqlang» xabari ketmaydi.
begin;

create table if not exists public.t2_hujjat_ekspertiza (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  obyekt_id bigint not null references public.t2_obyekt(id) on delete cascade,
  nom text not null check (length(btrim(nom)) between 3 and 160),
  bosqich text not null default 'PD' check (bosqich in ('PD', 'RD', 'smeta', 'boshqa')),
  tashkilot text not null check (length(btrim(tashkilot)) between 2 and 160),
  tashkilot_kompaniya_id bigint references public.t2_kompaniya(id) on delete set null,
  ariza_raqam text check (ariza_raqam is null or length(ariza_raqam) <= 60),
  reja_sana date,
  masul_id bigint,
  -- holat: faqat zanjir_id bo'sh bo'lganda amal qiladi; zanjir bo'lsa — zanjirdan hisoblanadi (_t2_hujjat_ekspertiza_holat).
  holat text not null default 'tayyorlanmoqda' check (holat in ('tayyorlanmoqda', 'topshirildi', 'izoh', 'ijobiy', 'salbiy', 'bekor')),
  raund integer not null default 0 check (raund between 0 and 50),
  zanjir_id bigint references public.t2_hujjat_zanjir(id) on delete set null,
  zanjir_siljish integer not null default 0,
  xulosa_raqam text check (xulosa_raqam is null or length(xulosa_raqam) <= 60),
  xulosa_sana date,
  xulosa_document_id bigint references public.t2_document_registry(id) on delete set null,
  izoh text check (izoh is null or length(izoh) <= 1000),
  yaratdi_id bigint not null,
  operation_id uuid,
  versiya integer not null default 1,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now()
);
create unique index if not exists t2_hujjat_ekspertiza_op_uq on public.t2_hujjat_ekspertiza (kompaniya_id, operation_id) where operation_id is not null;
create unique index if not exists t2_hujjat_ekspertiza_zanjir_uq on public.t2_hujjat_ekspertiza (zanjir_id) where zanjir_id is not null;
create index if not exists t2_hujjat_ekspertiza_kompaniya_ix on public.t2_hujjat_ekspertiza (kompaniya_id, obyekt_id, id desc);

create table if not exists public.t2_hujjat_ekspertiza_raund (
  ekspertiza_id bigint not null references public.t2_hujjat_ekspertiza(id) on delete cascade,
  raund integer not null check (raund between 1 and 50),
  topshirildi date not null,
  korish_muddat date,
  izoh_sana date,
  javob_muddat date,
  natija text check (natija is null or natija in ('izoh', 'ijobiy', 'salbiy')),
  primary key (ekspertiza_id, raund)
);

create table if not exists public.t2_hujjat_ekspertiza_izoh (
  id bigint generated always as identity primary key,
  ekspertiza_id bigint not null references public.t2_hujjat_ekspertiza(id) on delete cascade,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  raund integer not null check (raund between 1 and 50),
  tartib integer not null,
  raqam text not null check (length(raqam) between 1 and 20),
  bolim text not null default '' check (length(bolim) <= 80),
  matn text not null check (length(btrim(matn)) between 2 and 4000),
  varaq text check (varaq is null or length(varaq) <= 120),
  masul text check (masul is null or length(masul) <= 120),
  javob text check (javob is null or length(javob) <= 4000),
  javob_actor_id bigint, javob_vaqti timestamptz,
  revizya_id bigint references public.t2_chizma_revizya(id) on delete set null,
  murojaat_id bigint references public.t2_tomon_murojaat(id) on delete set null,
  holat text not null default 'ochiq' check (holat in ('ochiq', 'javob', 'yopildi', 'bekor')),
  qaytish_soni integer not null default 0,
  eski_javoblar jsonb not null default '[]'::jsonb,
  versiya integer not null default 1,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  check (holat <> 'javob' or javob is not null)
);
create unique index if not exists t2_hujjat_ekspertiza_izoh_raqam_uq on public.t2_hujjat_ekspertiza_izoh (ekspertiza_id, raund, bolim, raqam) where holat <> 'bekor';
create index if not exists t2_hujjat_ekspertiza_izoh_murojaat_ix on public.t2_hujjat_ekspertiza_izoh (murojaat_id) where murojaat_id is not null;
create index if not exists t2_hujjat_ekspertiza_izoh_revizya_ix on public.t2_hujjat_ekspertiza_izoh (revizya_id) where revizya_id is not null;

alter table public.t2_hujjat_ekspertiza enable row level security;
alter table public.t2_hujjat_ekspertiza_raund enable row level security;
alter table public.t2_hujjat_ekspertiza_izoh enable row level security;
revoke all on table public.t2_hujjat_ekspertiza, public.t2_hujjat_ekspertiza_raund, public.t2_hujjat_ekspertiza_izoh from public, anon, authenticated;

-- Holat va raund: bitta manba. Zanjir bo'lsa — undan (ekspertiza kompaniyasi qarori), bo'lmasa — jadvaldan.
create or replace function public._t2_hujjat_ekspertiza_holat(e public.t2_hujjat_ekspertiza) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case when e.zanjir_id is null then e.holat else coalesce((
    select case z.holat when 'jarayonda' then 'topshirildi' when 'qaytarildi' then 'izoh' when 'tasdiqlandi' then 'ijobiy' when 'rad' then 'salbiy' else 'bekor' end
      from public.t2_hujjat_zanjir z where z.id = e.zanjir_id), e.holat) end
$$;
create or replace function public._t2_hujjat_ekspertiza_raund(e public.t2_hujjat_ekspertiza) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select z.raund + e.zanjir_siljish from public.t2_hujjat_zanjir z where z.id = e.zanjir_id), e.raund)
$$;

-- Ruxsat: a'zolik + rol (hujjat aylanishidagi bilan bir xil) + document.read/write + obyekt doirasi.
-- Obyekt boshqa kompaniyaniki bo'lsa (loyihachi): yozishda obyekt egasi bergan «obyekt_holat: korish» granti shart; o'z yozuvini o'qish — a'zolik bilan.
create or replace function public._t2_hujjat_ekspertiza_ruxsat(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_yozish boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_egasi bigint;
begin
  perform public._t2_hujjat_azo(p_actor_id, p_kompaniya_id, case when p_yozish then 'yozish' else 'korish' end);
  if not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, case when p_yozish then 'document.write' else 'document.read' end) then
    raise exception 'HUJJAT_ROL_YETARLI_EMAS: hujjat ruxsati yo‘q' using errcode = '42501';
  end if;
  if p_obyekt_id is null then return; end if;
  select o.kompaniya_id into v_egasi from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_egasi = p_kompaniya_id then
    if not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id) then
      raise exception 'HUJJAT_ROL_YETARLI_EMAS: bu obyekt sizga biriktirilmagan' using errcode = '42501';
    end if;
  elsif p_yozish and not public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_egasi, 'obyekt_holat', 'korish', p_obyekt_id) then
    raise exception 'HUJJAT_ROL_YETARLI_EMAS: bu obyekt sizga ochilmagan' using errcode = '42501';
  end if;
end $$;

-- ───── 1. Yaratish / tahrir ─────
create or replace function public.t2_hujjat_ekspertiza_saqla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_ekspertiza_id bigint, p_yuk jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.t2_hujjat_ekspertiza; v_id bigint; v_ob bigint := nullif(p_yuk->>'obyekt_id', '')::bigint; v_tk bigint := nullif(p_yuk->>'tashkilot_kompaniya_id', '')::bigint;
  v_nom text := btrim(coalesce(p_yuk->>'nom', '')); v_t text := btrim(coalesce(p_yuk->>'tashkilot', '')); v_b text := coalesce(nullif(p_yuk->>'bosqich', ''), 'PD');
  v_m bigint := nullif(p_yuk->>'masul_id', '')::bigint; v_a text := nullif(btrim(coalesce(p_yuk->>'ariza_raqam', '')), ''); v_iz text := nullif(btrim(coalesce(p_yuk->>'izoh', '')), '');
  v_h text; v_r integer; v_jm date := nullif(p_yuk->>'joriy_muddat', '')::date;
begin
  if p_ekspertiza_id is not null then
    select * into e from public.t2_hujjat_ekspertiza where id = p_ekspertiza_id and kompaniya_id = p_kompaniya_id for update;
    if not found then
      perform public._t2_hujjat_ekspertiza_ruxsat(p_actor_id, p_kompaniya_id, null, true);
      return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Ekspertiza topilmadi');
    end if;
    v_ob := e.obyekt_id;
  end if;
  if v_ob is null or not exists (select 1 from public.t2_obyekt where id = v_ob) then
    perform public._t2_hujjat_ekspertiza_ruxsat(p_actor_id, p_kompaniya_id, null, true);
    return jsonb_build_object('ok', false, 'code', 'OBYEKT', 'error', 'Obyektni tanlang');
  end if;
  perform public._t2_hujjat_ekspertiza_ruxsat(p_actor_id, p_kompaniya_id, v_ob, true);
  if p_ekspertiza_id is null then
    if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED', 'error', 'So‘rov raqami yo‘q'); end if;
    select id into v_id from public.t2_hujjat_ekspertiza where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'id', v_id, 'takror', true); end if;
  end if;
  if length(v_nom) not between 3 and 160 then return jsonb_build_object('ok', false, 'code', 'NOM', 'error', 'Nom 3–160 belgi bo‘lishi kerak'); end if;
  if v_b not in ('PD', 'RD', 'smeta', 'boshqa') then return jsonb_build_object('ok', false, 'code', 'BOSQICH', 'error', 'Bosqich noto‘g‘ri'); end if;
  if v_tk is not null then
    if v_tk = p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'OZIGA', 'error', 'O‘z kompaniyangizni ekspertiza tashkiloti qilib bo‘lmaydi'); end if;
    if public._t2_hujjat_aloqa_faol(p_kompaniya_id, v_tk) is null then return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Bu kompaniya bilan faol aloqa yo‘q'); end if;
    select k.nom into v_t from public.t2_kompaniya k where k.id = v_tk;
    v_t := left(coalesce(v_t, ''), 160);
  end if;
  if length(v_t) not between 2 and 160 then return jsonb_build_object('ok', false, 'code', 'TASHKILOT', 'error', 'Ekspertiza tashkilotini yozing'); end if;
  if length(coalesce(v_a, '')) > 60 or length(coalesce(v_iz, '')) > 1000 then return jsonb_build_object('ok', false, 'code', 'MATN', 'error', 'Matn juda uzun'); end if;
  if v_m is not null and not exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = v_m and a.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'MASUL_BEGONA', 'error', 'Mas’ul shu kompaniya a’zosi emas'); end if;
  if p_ekspertiza_id is null then
    insert into public.t2_hujjat_ekspertiza (kompaniya_id, obyekt_id, nom, bosqich, tashkilot, tashkilot_kompaniya_id, ariza_raqam, reja_sana, masul_id, izoh, yaratdi_id, operation_id)
    values (p_kompaniya_id, v_ob, v_nom, v_b, v_t, v_tk, v_a, nullif(p_yuk->>'reja_sana', '')::date, v_m, v_iz, p_actor_id, p_operation_id) returning id into v_id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'ekspertiza_yaratildi', 'hujjat_ekspertiza', v_ob, format('ekspertiza_id=%s', v_id), 'actor:' || p_actor_id, null);
    return jsonb_build_object('ok', true, 'id', v_id, 'versiya', 1);
  end if;
  if (p_yuk->>'versiya')::integer is distinct from e.versiya then return jsonb_build_object('ok', false, 'code', 'ESKIRGAN', 'error', 'Ma’lumot yangilangan. Sahifani yangilang'); end if;
  -- Topshirilgandan keyin tashkilot almashtirilmaydi: raundlar tarixi boshqa tashkilotga o'tib qolmasin.
  if e.raund > 0 and (v_tk is distinct from e.tashkilot_kompaniya_id or (v_tk is null and v_t is distinct from e.tashkilot)) then
    return jsonb_build_object('ok', false, 'code', 'TASHKILOT_QULF', 'error', 'Topshirilgandan keyin tashkilot o‘zgarmaydi. Yangi ekspertiza oching');
  end if;
  -- Joriy muddat (ko'rish yoki javob): uzaytirilsa shu yerda tuzatiladi; kalit yuborilmasa — tegilmaydi.
  if p_yuk ? 'joriy_muddat' then
    v_h := public._t2_hujjat_ekspertiza_holat(e); v_r := public._t2_hujjat_ekspertiza_raund(e);
    if v_h in ('topshirildi', 'izoh') then
      if v_jm < (select coalesce(case when v_h = 'izoh' then r.izoh_sana end, r.topshirildi) from public.t2_hujjat_ekspertiza_raund r where r.ekspertiza_id = e.id and r.raund = v_r) then
        return jsonb_build_object('ok', false, 'code', 'MUDDAT', 'error', 'Muddat sanadan oldin bo‘lolmaydi');
      end if;
      update public.t2_hujjat_ekspertiza_raund set korish_muddat = case when v_h = 'topshirildi' then v_jm else korish_muddat end, javob_muddat = case when v_h = 'izoh' then v_jm else javob_muddat end
       where ekspertiza_id = e.id and raund = v_r;
      if v_h = 'topshirildi' and e.zanjir_id is not null then update public.t2_hujjat_zanjir_qadam set muddat = v_jm where zanjir_id = e.zanjir_id and holat = 'navbat'; end if;
    end if;
  end if;
  update public.t2_hujjat_ekspertiza set nom = v_nom, bosqich = v_b, tashkilot = v_t, tashkilot_kompaniya_id = v_tk, ariza_raqam = v_a, reja_sana = nullif(p_yuk->>'reja_sana', '')::date,
    masul_id = v_m, izoh = v_iz, versiya = versiya + 1, yangilandi = now() where id = e.id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'ekspertiza_tahrir', 'hujjat_ekspertiza', v_ob, format('ekspertiza_id=%s', e.id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', e.id, 'versiya', e.versiya + 1);
end $$;

-- ───── 2. Raund amallari: topshirildi | izoh_keldi | xulosa | bekor ─────
create or replace function public.t2_hujjat_ekspertiza_amal_v1(p_actor_id bigint, p_kompaniya_id bigint, p_ekspertiza_id bigint, p_amal text, p_yuk jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.t2_hujjat_ekspertiza; v_h text; v_r integer; v_n integer; v_takror integer := 0; v_tartib integer; j jsonb; x jsonb; v_i integer := 0; v_zh text;
  v_sana date := nullif(p_yuk->>'sana', '')::date; v_muddat date := nullif(p_yuk->>'muddat', '')::date; v_doc bigint := nullif(p_yuk->>'document_id', '')::bigint;
  v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_natija text := p_yuk->>'natija'; v_oldin date; v_ob bigint; v_reestr text; v_rid bigint; v_ids bigint[] := '{}';
begin
  select * into e from public.t2_hujjat_ekspertiza where id = p_ekspertiza_id and kompaniya_id = p_kompaniya_id for update;
  if not found then
    perform public._t2_hujjat_ekspertiza_ruxsat(p_actor_id, p_kompaniya_id, null, true);
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Ekspertiza topilmadi');
  end if;
  perform public._t2_hujjat_ekspertiza_ruxsat(p_actor_id, p_kompaniya_id, e.obyekt_id, true);
  if (p_yuk->>'versiya')::integer is distinct from e.versiya then return jsonb_build_object('ok', false, 'code', 'ESKIRGAN', 'error', 'Ma’lumot yangilangan. Sahifani yangilang'); end if;
  if e.zanjir_id is not null then perform 1 from public.t2_hujjat_zanjir where id = e.zanjir_id for update; end if;
  v_h := public._t2_hujjat_ekspertiza_holat(e); v_r := public._t2_hujjat_ekspertiza_raund(e);
  v_sana := coalesce(v_sana, v_bugun);
  if p_amal <> 'bekor' and v_sana > v_bugun then return jsonb_build_object('ok', false, 'code', 'SANA', 'error', 'Sana kelajakda bo‘lolmaydi'); end if;
  if p_amal in ('topshirildi', 'izoh_keldi') and v_muddat is not null and v_muddat < v_sana then return jsonb_build_object('ok', false, 'code', 'MUDDAT', 'error', 'Muddat sanadan oldin bo‘lolmaydi'); end if;
  select max(greatest(r.topshirildi, coalesce(r.izoh_sana, r.topshirildi))) into v_oldin from public.t2_hujjat_ekspertiza_raund r where r.ekspertiza_id = e.id;
  if p_amal in ('topshirildi', 'izoh_keldi', 'xulosa') and v_oldin is not null and v_sana < v_oldin and not (p_amal = 'izoh_keldi' and v_h = 'izoh') then
    return jsonb_build_object('ok', false, 'code', 'SANA', 'error', 'Sana oldingi bosqichdan oldin bo‘lolmaydi');
  end if;

  if p_amal = 'topshirildi' then
    if v_h not in ('tayyorlanmoqda', 'izoh', 'salbiy') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Hozir topshirib bo‘lmaydi'); end if;
    select count(*) into v_n from public.t2_hujjat_ekspertiza_izoh where ekspertiza_id = e.id and holat = 'ochiq';
    if v_n > 0 and coalesce((p_yuk->>'ochiq_bilan')::boolean, false) is not true then
      return jsonb_build_object('ok', false, 'code', 'OCHIQ_IZOH', 'soni', v_n, 'error', format('%s ta izohga javob yozilmagan', v_n));
    end if;
    if e.tashkilot_kompaniya_id is not null then
      v_ob := (select o.id from public.t2_obyekt o where o.id = e.obyekt_id and o.kompaniya_id = p_kompaniya_id);
      if e.zanjir_id is not null and v_h = 'izoh' then
        update public.t2_hujjat_zanjir_qadam set muddat = v_muddat where zanjir_id = e.zanjir_id and tartib = 1;
        j := public.t2_hujjat_zanjir_qayta_v1(p_actor_id, p_kompaniya_id, e.zanjir_id, nullif(btrim(coalesce(p_yuk->>'izoh', '')), ''), v_doc);
        if (j->>'ok')::boolean is not true then return j; end if;
      else
        -- Birinchi topshirish yoki salbiy xulosadan keyin yangi zanjir (rad etilgan zanjir qayta ochilmaydi).
        j := public.t2_hujjat_zanjir_yarat_v1(p_actor_id, p_kompaniya_id, 'ekspertiza_javob', left('Ekspertiza: ' || e.nom, 200), v_ob, v_doc, 't2_hujjat_ekspertiza', e.id,
               jsonb_build_array(jsonb_build_object('kompaniya_id', e.tashkilot_kompaniya_id, 'rol', 'ekspertiza', 'muddat', v_muddat)), null);
        if (j->>'ok')::boolean is not true then return j; end if;
        update public.t2_hujjat_ekspertiza set zanjir_id = (j->>'id')::bigint, zanjir_siljish = v_r where id = e.id;
      end if;
    end if;
    v_r := v_r + 1;
    insert into public.t2_hujjat_ekspertiza_raund (ekspertiza_id, raund, topshirildi, korish_muddat) values (e.id, v_r, v_sana, v_muddat)
      on conflict (ekspertiza_id, raund) do update set topshirildi = excluded.topshirildi, korish_muddat = excluded.korish_muddat;
    v_zh := 'topshirildi';

  elsif p_amal = 'izoh_keldi' then
    if e.zanjir_id is not null and v_h <> 'izoh' then return jsonb_build_object('ok', false, 'code', 'EKSPERT_QARORI', 'error', 'Bu tashkilot QURAI da: izohlar u hujjatni qaytarganda ochiladi'); end if;
    if v_h not in ('topshirildi', 'izoh') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Avval ekspertizaga topshirilgan bo‘lishi kerak'); end if;
    -- izohlar — yangilari; qaytgan_idlar — ekspertiza javobini qabul qilmagan eski izohlar (yana ochiladi, eski javob tarixda qoladi).
    if jsonb_typeof(coalesce(p_yuk->'izohlar', '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p_yuk->'qaytgan_idlar', '[]'::jsonb)) <> 'array' then
      return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK', 'error', 'Izohlar ro‘yxati noto‘g‘ri'); end if;
    select coalesce(array_agg(distinct q.v::bigint), '{}') into v_ids from jsonb_array_elements_text(coalesce(p_yuk->'qaytgan_idlar', '[]'::jsonb)) as q(v);
    v_n := jsonb_array_length(coalesce(p_yuk->'izohlar', '[]'::jsonb));
    if v_n > 300 or v_n + cardinality(v_ids) < 1 then return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK', 'error', '1–300 ta izoh kiriting'); end if;
    if (select count(*) from public.t2_hujjat_ekspertiza_izoh where ekspertiza_id = e.id and id = any (v_ids) and holat in ('javob', 'yopildi')) <> cardinality(v_ids) then
      return jsonb_build_object('ok', false, 'code', 'IZOH_BAND', 'error', 'Qaytgan deb belgilangan izohlardan biri allaqachon ochiq'); end if;
    update public.t2_hujjat_ekspertiza_izoh set
      eski_javoblar = eski_javoblar || jsonb_build_array(jsonb_build_object('javob', javob, 'vaqt', javob_vaqti, 'revizya_id', revizya_id, 'murojaat_id', murojaat_id)),
      javob = null, javob_actor_id = null, javob_vaqti = null, revizya_id = null, murojaat_id = null, holat = 'ochiq', qaytish_soni = qaytish_soni + 1, versiya = versiya + 1, yangilandi = now()
     where ekspertiza_id = e.id and id = any (v_ids);
    select coalesce(max(tartib), 0) into v_tartib from public.t2_hujjat_ekspertiza_izoh where ekspertiza_id = e.id and raund = v_r;
    for x in select * from jsonb_array_elements(coalesce(p_yuk->'izohlar', '[]'::jsonb)) loop
      v_i := v_i + 1;
      if length(btrim(coalesce(x->>'raqam', ''))) not between 1 and 20 or length(btrim(coalesce(x->>'matn', ''))) not between 2 and 4000
         or length(coalesce(x->>'bolim', '')) > 80 or length(coalesce(x->>'varaq', '')) > 120 then
        raise exception 'EKSPERTIZA_IZOH_NOTOGRI: %-qator', v_i using errcode = '22023';
      end if;
      insert into public.t2_hujjat_ekspertiza_izoh (ekspertiza_id, kompaniya_id, raund, tartib, raqam, bolim, matn, varaq)
      values (e.id, p_kompaniya_id, v_r, v_tartib + v_i, btrim(x->>'raqam'), btrim(coalesce(x->>'bolim', '')), btrim(x->>'matn'), nullif(btrim(coalesce(x->>'varaq', '')), ''))
      on conflict (ekspertiza_id, raund, bolim, raqam) where holat <> 'bekor' do nothing;
      if not found then v_takror := v_takror + 1; end if;
    end loop;
    insert into public.t2_hujjat_ekspertiza_raund (ekspertiza_id, raund, topshirildi, izoh_sana, javob_muddat, natija) values (e.id, v_r, v_sana, v_sana, v_muddat, 'izoh')
      on conflict (ekspertiza_id, raund) do update set izoh_sana = coalesce(t2_hujjat_ekspertiza_raund.izoh_sana, excluded.izoh_sana),
        javob_muddat = coalesce(excluded.javob_muddat, t2_hujjat_ekspertiza_raund.javob_muddat), natija = 'izoh';
    v_zh := 'izoh';

  elsif p_amal = 'xulosa' then
    if v_natija is null or v_natija not in ('ijobiy', 'salbiy') then return jsonb_build_object('ok', false, 'code', 'NATIJA', 'error', 'Xulosa: ijobiy yoki salbiy'); end if;
    if e.zanjir_id is not null and v_h <> v_natija then return jsonb_build_object('ok', false, 'code', 'EKSPERT_QARORI', 'error', 'Bu tashkilot QURAI da: xulosani u o‘zi beradi'); end if;
    -- Qog'ozdan yozilgan xulosa xato bo'lsa (raqam, sana yoki natija) tuzatiladi; zanjirda natija faqat tashkilotniki.
    if v_h not in ('topshirildi', 'izoh', 'ijobiy', 'salbiy') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Hozir xulosa yozib bo‘lmaydi'); end if;
    if nullif(btrim(coalesce(p_yuk->>'raqam', '')), '') is null or length(btrim(p_yuk->>'raqam')) > 60 then return jsonb_build_object('ok', false, 'code', 'RAQAM', 'error', 'Xulosa raqamini yozing'); end if;
    if v_doc is not null and not exists (select 1 from public.t2_document_registry d where d.id = v_doc and d.kompaniya_id = p_kompaniya_id and d.canonical_storage_status = 'stored') then
      return jsonb_build_object('ok', false, 'code', 'HUJJAT_BEGONA', 'error', 'Fayl sizniki emas yoki saqlanmagan'); end if;
    update public.t2_hujjat_ekspertiza set xulosa_raqam = btrim(p_yuk->>'raqam'), xulosa_sana = v_sana, xulosa_document_id = coalesce(v_doc, xulosa_document_id) where id = e.id;
    update public.t2_hujjat_ekspertiza_raund set natija = v_natija where ekspertiza_id = e.id and raund = v_r;
    -- Ijobiy xulosa javob berilgan izohlarni yopadi; javobsiz izoh ochiq qoladi va ko'rinib turadi.
    if v_natija = 'ijobiy' then
      update public.t2_hujjat_ekspertiza_izoh set holat = 'yopildi', versiya = versiya + 1, yangilandi = now() where ekspertiza_id = e.id and holat = 'javob';
    end if;
    -- Obyekt ruxsatlari reestriga ham yozish (faqat so'ralsa va obyekt o'ziniki bo'lsa): mavjud RPC, o'z ruxsat qoidasi bilan.
    -- Shu raund uchun yozuv oldin qo'shilgan bo'lsa — yangisi ochilmaydi, o'shasi tuzatiladi.
    select x.id into v_rid from public.t2_obyekt_ruxsat x where x.kompaniya_id = p_kompaniya_id and x.operation_id = md5('ekspertiza:' || e.id || ':' || v_r)::uuid;
    if v_natija = 'salbiy' and v_rid is not null then v_reestr := 'TUZATING';
    elsif v_natija = 'ijobiy' and coalesce((p_yuk->>'reestrga')::boolean, false) then
      begin
        select public.t2_obyekt_ruxsat_saqla_v1(p_actor_id, p_kompaniya_id, e.obyekt_id, v_rid, 'ekspertiza', e.tashkilot, btrim(p_yuk->>'raqam'), v_sana, coalesce(v_muddat, x.muddat), 'amalda',
                 x.masul_id, x.fayl_id, x.izoh, md5('ekspertiza:' || e.id || ':' || v_r)::uuid) into j
          from (select 1) b left join public.t2_obyekt_ruxsat x on x.id = v_rid;
        v_reestr := case when (j->>'ok')::boolean then 'yozildi' else coalesce(j->>'code', 'XATO') end;
      exception when insufficient_privilege then v_reestr := 'ROL_RUXSATSIZ';
      end;
    end if;
    v_zh := v_natija;

  elsif p_amal = 'bekor' then
    if v_h not in ('tayyorlanmoqda', 'topshirildi', 'izoh') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Yakunlangan ekspertiza bekor qilinmaydi'); end if;
    if e.zanjir_id is not null then
      j := public.t2_hujjat_zanjir_bekor_v1(p_actor_id, p_kompaniya_id, e.zanjir_id, left(nullif(btrim(coalesce(p_yuk->>'sabab', '')), ''), 500));
      if (j->>'ok')::boolean is not true then return j; end if;
    end if;
    v_zh := 'bekor';
  else
    return jsonb_build_object('ok', false, 'code', 'AMAL', 'error', 'Amal noma’lum');
  end if;

  update public.t2_hujjat_ekspertiza set holat = v_zh, raund = v_r, versiya = versiya + 1, yangilandi = now() where id = e.id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'ekspertiza_' || p_amal, 'hujjat_ekspertiza', e.obyekt_id, format('ekspertiza_id=%s raund=%s holat=%s', e.id, v_r, v_zh), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', e.id, 'holat', v_zh, 'raund', v_r, 'versiya', e.versiya + 1, 'qoshildi', v_i - v_takror, 'takror', v_takror, 'qaytgan', cardinality(v_ids), 'reestr', v_reestr);
end $$;

-- ───── 3. Izoh amallari: javob (tuzatilgan varaq bilan) | masul | berish | yopish | bekor ─────
create or replace function public.t2_hujjat_ekspertiza_izoh_v1(p_actor_id bigint, p_kompaniya_id bigint, p_ekspertiza_id bigint, p_amal text, p_yuk jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.t2_hujjat_ekspertiza; i public.t2_hujjat_ekspertiza_izoh; v_id bigint := nullif(p_yuk->>'izoh_id', '')::bigint; v_h text; v_matn text; v_rev bigint; v_ids bigint[]; v_n integer;
  a public.t2_tomon_aloqa; v_q bigint; v_eg bigint; j jsonb; v_sar text;
begin
  select * into e from public.t2_hujjat_ekspertiza where id = p_ekspertiza_id and kompaniya_id = p_kompaniya_id for update;
  if not found then
    perform public._t2_hujjat_ekspertiza_ruxsat(p_actor_id, p_kompaniya_id, null, true);
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Ekspertiza topilmadi');
  end if;
  perform public._t2_hujjat_ekspertiza_ruxsat(p_actor_id, p_kompaniya_id, e.obyekt_id, true);
  v_h := public._t2_hujjat_ekspertiza_holat(e);
  if v_h = 'bekor' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Ekspertiza bekor qilingan'); end if;

  if p_amal = 'berish' then
    -- Bir nechta izoh — bitta murojaat: ijrochi bitta xabar oladi, javobi shu izohlarning hammasida ko'rinadi.
    if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED', 'error', 'So‘rov raqami yo‘q'); end if;
    if exists (select 1 from public.t2_tomon_murojaat m join public.t2_hujjat_ekspertiza_izoh s on s.murojaat_id = m.id and s.ekspertiza_id = e.id
                where m.beruvchi_kompaniya_id = p_kompaniya_id and m.operation_id = p_operation_id) then return jsonb_build_object('ok', true, 'takror', true); end if;
    if jsonb_typeof(p_yuk->'izoh_idlar') is distinct from 'array' then return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK', 'error', 'Izohlarni belgilang'); end if;
    select array_agg(distinct q.v::bigint) into v_ids from jsonb_array_elements_text(p_yuk->'izoh_idlar') as q(v);
    if coalesce(array_length(v_ids, 1), 0) not between 1 and 100 then return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK', 'error', 'Izohlarni belgilang'); end if;
    select count(*), string_agg(s.raqam || case when s.bolim <> '' then ' (' || s.bolim || ')' else '' end || '. ' || s.matn || case when s.varaq is not null then ' [' || s.varaq || ']' else '' end, E'\n' order by s.raund, s.tartib),
           left(string_agg(s.raqam, ', ' order by s.raund, s.tartib), 60)
      into v_n, v_matn, v_sar from public.t2_hujjat_ekspertiza_izoh s where s.ekspertiza_id = e.id and s.id = any (v_ids) and s.holat = 'ochiq' and s.murojaat_id is null;
    if v_n <> array_length(v_ids, 1) then return jsonb_build_object('ok', false, 'code', 'IZOH_BAND', 'error', 'Belgilangan izohlardan biri yopilgan yoki allaqachon berilgan'); end if;
    if length(v_matn) > 4000 then return jsonb_build_object('ok', false, 'code', 'UZUN', 'error', 'Izohlar matni juda uzun. Kamroq belgilab, bo‘lib bering'); end if;
    select * into a from public.t2_tomon_aloqa where id = nullif(p_yuk->>'aloqa_id', '')::bigint and p_kompaniya_id in (taklif_kompaniya_id, qabul_kompaniya_id);
    if not found then return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Kompaniyani tanlang'); end if;
    v_q := public._t2_tomon_qarshi(a, p_kompaniya_id);
    select o.kompaniya_id into v_eg from public.t2_obyekt o where o.id = e.obyekt_id;
    j := public.t2_tomon_murojaat_yarat_v1(p_actor_id, p_kompaniya_id, a.id, 'ekspertiza_izoh', left('Ekspertiza izohlari: ' || v_sar, 200), v_matn, 'oddiy', nullif(p_yuk->>'muddat', '')::date,
           case when v_eg in (p_kompaniya_id, v_q) then e.obyekt_id end, left(e.nom, 300), p_operation_id);
    if (j->>'ok')::boolean is not true then return j; end if;
    update public.t2_hujjat_ekspertiza_izoh set murojaat_id = (j->>'id')::bigint, versiya = versiya + 1, yangilandi = now() where id = any (v_ids) and ekspertiza_id = e.id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'ekspertiza_izoh_berildi', 'hujjat_ekspertiza', e.obyekt_id, format('ekspertiza_id=%s murojaat_id=%s soni=%s', e.id, j->>'id', v_n), 'actor:' || p_actor_id, null);
    return jsonb_build_object('ok', true, 'murojaat_id', (j->>'id')::bigint, 'soni', v_n);
  end if;

  select * into i from public.t2_hujjat_ekspertiza_izoh where id = v_id and ekspertiza_id = e.id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Izoh topilmadi'); end if;
  if (p_yuk->>'versiya')::integer is distinct from i.versiya then return jsonb_build_object('ok', false, 'code', 'ESKIRGAN', 'error', 'Ma’lumot yangilangan. Sahifani yangilang'); end if;

  if p_amal = 'javob' then
    if i.holat not in ('ochiq', 'javob') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Bu izoh yopilgan'); end if;
    v_matn := nullif(btrim(coalesce(p_yuk->>'javob', '')), '');
    if v_matn is null or length(v_matn) not between 2 and 4000 then return jsonb_build_object('ok', false, 'code', 'JAVOB_KERAK', 'error', 'Javob matnini yozing'); end if;
    v_rev := nullif(p_yuk->>'revizya_id', '')::bigint;
    if v_rev is not null and not exists (
      select 1 from public.t2_chizma_revizya r join public.t2_chizma_toplam t on t.id = r.toplam_id
       where r.id = v_rev and r.holat <> 'bekor' and t.obyekt_id = e.obyekt_id and (t.kompaniya_id = p_kompaniya_id
         or exists (select 1 from public.t2_tomon_taqdim q join public.t2_tomon_aloqa al on al.id = q.aloqa_id and al.holat = 'faol'
                     where q.manba_jadval = 't2_chizma_revizya' and q.manba_id = r.id and q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q.holat <> 'qaytarilgan'))) then
      return jsonb_build_object('ok', false, 'code', 'VARAQ_BEGONA', 'error', 'Bu varaq shu obyektniki emas yoki sizga topshirilmagan');
    end if;
    update public.t2_hujjat_ekspertiza_izoh set javob = v_matn, revizya_id = v_rev, varaq = coalesce(nullif(btrim(left(coalesce(p_yuk->>'varaq', ''), 120)), ''), varaq), holat = 'javob',
      javob_actor_id = p_actor_id, javob_vaqti = now(), versiya = versiya + 1, yangilandi = now() where id = i.id;
  elsif p_amal = 'masul' then
    update public.t2_hujjat_ekspertiza_izoh set masul = nullif(btrim(left(coalesce(p_yuk->>'masul', ''), 120)), ''), versiya = versiya + 1, yangilandi = now() where id = i.id;
  elsif p_amal = 'yopish' then
    if i.holat <> 'javob' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Avval javob yozing'); end if;
    update public.t2_hujjat_ekspertiza_izoh set holat = 'yopildi', versiya = versiya + 1, yangilandi = now() where id = i.id;
  elsif p_amal = 'bekor' then
    if i.holat <> 'ochiq' or i.qaytish_soni > 0 or i.murojaat_id is not null then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Faqat xato kiritilgan, hali javobsiz izoh olib tashlanadi'); end if;
    update public.t2_hujjat_ekspertiza_izoh set holat = 'bekor', versiya = versiya + 1, yangilandi = now() where id = i.id;
  else
    return jsonb_build_object('ok', false, 'code', 'AMAL', 'error', 'Amal noma’lum');
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'ekspertiza_izoh_' || p_amal, 'hujjat_ekspertiza', e.obyekt_id, format('ekspertiza_id=%s izoh_id=%s', e.id, i.id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', i.id, 'versiya', i.versiya + 1);
end $$;

-- ───── 4. O'qish ─────
create or replace function public._t2_hujjat_ekspertiza_json(e public.t2_hujjat_ekspertiza, p_kompaniya_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id', e.id, 'obyekt_id', e.obyekt_id, 'obyekt_nom', o.nom, 'obyekt_ozimniki', o.kompaniya_id = p_kompaniya_id, 'nom', e.nom, 'bosqich', e.bosqich,
    'tashkilot', e.tashkilot, 'tashkilot_kompaniya_id', e.tashkilot_kompaniya_id, 'ariza_raqam', e.ariza_raqam, 'reja_sana', e.reja_sana, 'masul_id', e.masul_id,
    'masul_nom', (select f.ism from public.t2_foydalanuvchi f where f.id = e.masul_id), 'izoh', e.izoh, 'zanjir_id', e.zanjir_id, 'versiya', e.versiya,
    'holat', h.holat, 'raund', h.raund, 'xulosa_raqam', e.xulosa_raqam, 'xulosa_sana', e.xulosa_sana, 'xulosa_document_id', e.xulosa_document_id,
    'topshirildi', r.topshirildi,
    'muddat', m.muddat, 'kechikkan', coalesce(m.muddat < (now() at time zone 'Asia/Tashkent')::date, false),
    'izoh_soni', s.soni, 'ochiq_soni', s.ochiq, 'javob_soni', s.javob)
  from (select public._t2_hujjat_ekspertiza_holat(e) as holat, public._t2_hujjat_ekspertiza_raund(e) as raund) h
  join public.t2_obyekt o on o.id = e.obyekt_id
  left join public.t2_hujjat_ekspertiza_raund r on r.ekspertiza_id = e.id and r.raund = h.raund
  -- Hozir qaysi muddat yuradi: tayyorlash → reja; ekspertizada → ko'rish muddati; izohda → javob muddati.
  cross join lateral (select case h.holat when 'tayyorlanmoqda' then e.reja_sana when 'topshirildi' then r.korish_muddat when 'izoh' then r.javob_muddat end as muddat) m
  cross join lateral (select count(*) as soni, count(*) filter (where x.holat = 'ochiq') as ochiq, count(*) filter (where x.holat = 'javob') as javob
                        from public.t2_hujjat_ekspertiza_izoh x where x.ekspertiza_id = e.id and x.holat <> 'bekor') s
$$;

create or replace function public.t2_hujjat_ekspertiza_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public._t2_hujjat_ekspertiza_ruxsat(p_actor_id, p_kompaniya_id, null, false);
  select coalesce(jsonb_agg(q.x order by q.id desc), '[]'::jsonb) into v from (
    select e.id, public._t2_hujjat_ekspertiza_json(e, p_kompaniya_id) as x from public.t2_hujjat_ekspertiza e join public.t2_obyekt o on o.id = e.obyekt_id
     where e.kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or e.obyekt_id = p_obyekt_id)
       and (o.kompaniya_id <> p_kompaniya_id or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, e.obyekt_id))
     order by e.id desc limit 200) q;
  return jsonb_build_object('ok', true, 'qatorlar', v);
end $$;

create or replace function public.t2_hujjat_ekspertiza_tafsilot_v1(p_actor_id bigint, p_kompaniya_id bigint, p_ekspertiza_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare e public.t2_hujjat_ekspertiza;
begin
  perform public._t2_hujjat_ekspertiza_ruxsat(p_actor_id, p_kompaniya_id, null, false);
  select * into e from public.t2_hujjat_ekspertiza where id = p_ekspertiza_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Ekspertiza topilmadi'); end if;
  perform public._t2_hujjat_ekspertiza_ruxsat(p_actor_id, p_kompaniya_id, e.obyekt_id, false);
  return jsonb_build_object('ok', true, 'ekspertiza', public._t2_hujjat_ekspertiza_json(e, p_kompaniya_id),
    'ekspert_matni', (select s.izoh from public.t2_hujjat_zanjir_qadam s where s.zanjir_id = e.zanjir_id and s.tartib = 1),
    'raundlar', coalesce((select jsonb_agg(jsonb_build_object('raund', r.raund, 'topshirildi', r.topshirildi, 'korish_muddat', r.korish_muddat, 'izoh_sana', r.izoh_sana, 'javob_muddat', r.javob_muddat, 'natija', r.natija,
        'izoh_soni', (select count(*) from public.t2_hujjat_ekspertiza_izoh x where x.ekspertiza_id = e.id and x.raund = r.raund and x.holat <> 'bekor')) order by r.raund)
      from public.t2_hujjat_ekspertiza_raund r where r.ekspertiza_id = e.id), '[]'::jsonb),
    'izohlar', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'raund', x.raund, 'raqam', x.raqam, 'bolim', x.bolim, 'matn', x.matn, 'varaq', x.varaq, 'masul', x.masul, 'holat', x.holat, 'versiya', x.versiya,
        'javob', x.javob, 'javob_vaqti', x.javob_vaqti, 'qaytgan', x.qaytish_soni, 'eski_javoblar', x.eski_javoblar,
        'revizya', case when c.id is null then null else jsonb_build_object('id', c.id, 'varaq', t.marka || '-' || t.varaq, 'revizya', c.revizya, 'holat', c.holat) end,
        'murojaat', case when m.id is null then null else jsonb_build_object('id', m.id, 'kompaniya_nom', k.nom, 'holat', m.holat, 'muddat', m.muddat, 'javob_matn', m.javob_matn,
          'kechikkan', coalesce(m.holat = 'ochiq' and m.muddat < (now() at time zone 'Asia/Tashkent')::date, false)) end) order by x.raund, x.tartib)
      from public.t2_hujjat_ekspertiza_izoh x
      left join public.t2_chizma_revizya c on c.id = x.revizya_id left join public.t2_chizma_toplam t on t.id = c.toplam_id
      left join public.t2_tomon_murojaat m on m.id = x.murojaat_id left join public.t2_kompaniya k on k.id = m.ijrochi_kompaniya_id
      where x.ekspertiza_id = e.id and x.holat <> 'bekor'), '[]'::jsonb));
end $$;

-- ───── 5. Muddat eslatmasi: 3 va 1 kun qolganda, o'tganda — bir marta. Faqat mas'ulga (bo'lmasa — yaratganga). ─────
-- Mavjud t2_hujjat_eslatma_v1 tegilmaydi; zanjirli (ekspertiza QURAI da) ko'rish muddatini o'sha eslatadi, shu sabab bu yerda takrorlanmaydi.
create or replace function public.t2_hujjat_ekspertiza_eslatma_v1() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; v_n integer := 0; v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_mavzu text;
begin
  for r in select e.id, e.kompaniya_id, e.obyekt_id, coalesce((select a.foydalanuvchi_id from public.t2_azolik a where a.kompaniya_id = e.kompaniya_id and a.foydalanuvchi_id = e.masul_id and a.holat = 'faol' limit 1),
                    (select a.foydalanuvchi_id from public.t2_azolik a where a.kompaniya_id = e.kompaniya_id and a.foydalanuvchi_id = e.yaratdi_id and a.holat = 'faol' limit 1)) as kim,
                  h.holat, h.raund, case h.holat when 'tayyorlanmoqda' then e.reja_sana when 'topshirildi' then x.korish_muddat when 'izoh' then x.javob_muddat end as muddat, e.zanjir_id
             from public.t2_hujjat_ekspertiza e
             cross join lateral (select public._t2_hujjat_ekspertiza_holat(e) as holat, public._t2_hujjat_ekspertiza_raund(e) as raund) h
             left join public.t2_hujjat_ekspertiza_raund x on x.ekspertiza_id = e.id and x.raund = h.raund
            where h.holat in ('tayyorlanmoqda', 'topshirildi', 'izoh') loop
    continue when r.kim is null or r.muddat is null or (r.holat = 'topshirildi' and r.zanjir_id is not null) or r.muddat not in (v_bugun + 3, v_bugun + 1, v_bugun - 1);
    v_mavzu := case when r.muddat < v_bugun then 'hujjat.muddat_otdi' else 'hujjat.muddat_yaqin' end;
    perform public.t2_outbox_yoz(r.kompaniya_id, v_mavzu, 't2_hujjat_ekspertiza', r.id, jsonb_build_object('ekspertiza_id', r.id, 'muddat', r.muddat), null,
      md5('ekspertiza:' || r.id || ':' || r.raund || ':' || r.holat || ':' || r.muddat || ':' || (r.muddat - v_bugun))::uuid, r.obyekt_id, null, '{}'::bigint[], array[r.kim]);
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'hodisa', v_n);
end $$;

comment on table public.t2_hujjat_ekspertiza is 'Ekspertiza (loyiha yoki smeta) — raundlar egasi. Holat: zanjir_id bo''lsa hujjat zanjiridan, bo''lmasa shu jadvaldan.';
comment on table public.t2_hujjat_ekspertiza_raund is 'Ekspertiza raundi sanalari: topshirildi, ko''rish muddati, izoh sanasi, javob muddati.';
comment on table public.t2_hujjat_ekspertiza_izoh is 'Ekspertiza izohi va javobi; tuzatilgan varaq — t2_chizma_revizya, boshqa kompaniyaga berilgani — t2_tomon_murojaat.';

do $$ declare f text; begin
  foreach f in array array[
    '_t2_hujjat_ekspertiza_holat(public.t2_hujjat_ekspertiza)', '_t2_hujjat_ekspertiza_raund(public.t2_hujjat_ekspertiza)', '_t2_hujjat_ekspertiza_ruxsat(bigint,bigint,bigint,boolean)',
    '_t2_hujjat_ekspertiza_json(public.t2_hujjat_ekspertiza,bigint)']
  loop execute format('revoke all on function public.%s from public, anon, authenticated, service_role', f); end loop;
  foreach f in array array[
    't2_hujjat_ekspertiza_saqla_v1(bigint,bigint,bigint,jsonb,uuid)', 't2_hujjat_ekspertiza_amal_v1(bigint,bigint,bigint,text,jsonb)', 't2_hujjat_ekspertiza_izoh_v1(bigint,bigint,bigint,text,jsonb,uuid)',
    't2_hujjat_ekspertiza_royxat_v1(bigint,bigint,bigint)', 't2_hujjat_ekspertiza_tafsilot_v1(bigint,bigint,bigint)', 't2_hujjat_ekspertiza_eslatma_v1()']
  loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- pg_cron: 03:20 UTC = 08:20 Toshkent. Yo'q bo'lsa — ogohlantirish.
do $cron$ begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then raise warning 'pg_cron yoqilmagan — t2-ekspertiza-eslatma yaratilmadi'; return; end if;
  if exists (select 1 from cron.job where jobname = 't2-ekspertiza-eslatma') then perform cron.unschedule('t2-ekspertiza-eslatma'); end if;
  perform cron.schedule('t2-ekspertiza-eslatma', '20 3 * * *', 'select public.t2_hujjat_ekspertiza_eslatma_v1()');
end $cron$;
commit;
