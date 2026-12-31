-- 20270303204000 — XAVF XABARI KIMDA VA NIMA BO'LDI (mehnat muhofazasi muhandisi va oddiy ishchi). Asos: docs/HAR_TOMON.md, 14 va 16-qatorlar.
--
-- NEGA: qorovul va ishchi «Xavf ko'rdim» deb yozadi (t2_dv_yozuv, tur = 'hodisa'), lekin keyin nima bo'lgani hech qayerda yo'q edi: muhandis xabarni
--   darvoza lentasidan qidirardi va hodisa jurnaliga boshidan qo'lda yozardi, ishchi esa xabari ko'rildimi - bilmasdi.
-- NIMA QO'SHILADI:
--   * t2_hse_xabar - xavf xabarining taqdiri: ko'rildi / bartaraf etildi (izoh bilan) / hodisa jurnaliga yozildi (hodisa_id). Bitta xabar - bitta qator.
--     Avtomatik ko'chirish YO'Q: hodisani faqat muhandisning O'ZI, mavjud hodisa funksiyasi (t2_hse_hodisa_yoz_v1) orqali yozadi; bog' va hodisa bitta tranzaksiyada,
--     shuning uchun bitta xabardan ikki hodisa ochilmaydi. t2_dv_yozuv O'ZGARMAYDI (jurnal qotirilgan).
--   * t2_hse_hodisa_foto - hodisa surati (mavjud hujjat omboridagi rasm, t2_document_registry).
--   * t2_hr_kun_xabar - ishchi «bu kun noto'g'ri yozilgan» deydi; tabel yurituvchi (hr.tabel.write: prorab, brigadir, kadr) ko'radi va javob beradi.
--     Bu yozuv TABELNI O'ZGARTIRMAYDI: tabelni faqat mavjud yo'l (hr.tabel.write) yozadi.
-- RUXSAT (yangi rol va capability yo'q): xabarni ko'rish - darvoza jurnalini ko'rish bilan bir xil (_t2_dv_huquq_v1 'kor'); yopish - quality.inspect yoki control.company.write;
--   hodisa yozish - ustiga document.write (hodisa funksiyasi o'zi tekshiradi). Hammasida obyekt doirasi (_t2_obyekt_doira_ok).
-- PUL YO'Q: hech bir summa, oylik yoki narx o'qilmaydi. IDEMPOTENTLIK: operation_id. AUDIT: t2_audit_yoz.
-- Additiv; mavjud funksiya qayta yozilmaydi. Talab: 20270212014300, 20270220100000.

begin;
set local lock_timeout = '3s';

create table if not exists public.t2_hse_xabar (
  id            bigint generated always as identity primary key,
  kompaniya_id  bigint not null references public.t2_kompaniya(id),
  obyekt_id     bigint not null references public.t2_obyekt(id),
  yozuv_id      bigint not null unique references public.t2_dv_yozuv(id),
  holat         text   not null check (holat in ('korildi', 'bartaraf', 'hodisa')),
  hodisa_id     bigint references public.t2_hse_hodisa(id),
  izoh          text   check (izoh is null or length(btrim(izoh)) between 3 and 500),
  korgan        bigint not null references public.t2_foydalanuvchi(id),
  korildi       timestamptz not null default clock_timestamp(),
  yakunlagan    bigint references public.t2_foydalanuvchi(id),
  yakunlandi    timestamptz,
  operation_id  uuid   not null,
  check ((holat = 'hodisa') = (hodisa_id is not null)),
  check (holat <> 'bartaraf' or izoh is not null),
  check ((holat = 'korildi') = (yakunlandi is null)),
  check ((yakunlandi is null) = (yakunlagan is null))
);
create index if not exists t2_hse_xabar_obyekt_idx on public.t2_hse_xabar (kompaniya_id, obyekt_id);

-- Javobsiz xavf xabarlari muddatsiz qidiriladi: jurnalning qolgan (ko'p) yozuvlari o'qilmasin.
create index if not exists t2_dv_yozuv_hodisa_idx on public.t2_dv_yozuv (kompaniya_id, obyekt_id, vaqt desc) where tur = 'hodisa';

create table if not exists public.t2_hse_hodisa_foto (
  id            bigint generated always as identity primary key,
  kompaniya_id  bigint not null references public.t2_kompaniya(id),
  hodisa_id     bigint not null references public.t2_hse_hodisa(id),
  hujjat_id     bigint not null,
  operation_id  uuid   not null,
  yaratgan      bigint not null references public.t2_foydalanuvchi(id),
  yaratildi     timestamptz not null default clock_timestamp(),
  unique (hodisa_id, hujjat_id),
  unique (kompaniya_id, operation_id)
);

create table if not exists public.t2_hr_kun_xabar (
  id            bigint generated always as identity primary key,
  kompaniya_id  bigint not null references public.t2_kompaniya(id),
  kadr_id       bigint not null references public.t2_kadr_mustaqil(id),
  sana          date   not null,
  matn          text   not null check (length(btrim(matn)) between 2 and 300),
  holat         text   not null default 'yangi' check (holat in ('yangi', 'tuzatildi', 'togri')),
  javob         text   check (javob is null or length(btrim(javob)) between 2 and 300),
  yaratgan      bigint not null references public.t2_foydalanuvchi(id),
  yaratildi     timestamptz not null default clock_timestamp(),
  korgan        bigint references public.t2_foydalanuvchi(id),
  korildi       timestamptz,
  operation_id  uuid   not null,
  unique (kompaniya_id, operation_id),
  check ((holat = 'yangi') = (korildi is null)),
  check ((korildi is null) = (korgan is null))
);
-- Bitta kun bo'yicha bitta ochiq xabar: ishchi qayta-qayta bossa ro'yxat ko'paymaydi.
create unique index if not exists t2_hr_kun_xabar_ochiq_uq on public.t2_hr_kun_xabar (kadr_id, sana) where holat = 'yangi';
create index if not exists t2_hr_kun_xabar_kompaniya_idx on public.t2_hr_kun_xabar (kompaniya_id, yaratildi desc);

do $$ declare t text; begin
  foreach t in array array['t2_hse_xabar', 't2_hse_hodisa_foto', 't2_hr_kun_xabar'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on public.%I to service_role', t);
  end loop;
end $$;

-- ───────────── 0. Kim SHAXSIY ma'lumotni ko'radi (jabrlanuvchi ismi, tashxis, mastlik, tavsif, hodisa surati, xabar bergan odam) ─────────────
-- document.read yetmaydi: u usta, omborchi, laborant va kuzatuvchida ham bor. mehnat_muhofaza rolining capability lari laborantniki bilan AYNAN bir xil,
-- shuning uchun shu yagona rol a'zolikdan tanib olinadi (yangi capability - rollar yadrosi ishi, bu yerda qo'shilmaydi).
-- Boshqaruv: mehnat muhofazasi muhandisi va korxona rahbariyati (control.company.read). Xavf xabarini KIM bergani faqat shularga ko'rinadi.
create or replace function public._t2_hse_boshqaruv_v1(p_kompaniya_id bigint, p_actor_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'control.company.read'), false)
      or exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' and a.rol = 'mehnat_muhofaza') $$;

-- Shaxsiy qism: boshqaruv, kadrlar (hr.pii.read) va obyekt prorabi (object.write + hr.tabel.write). Obyekt doirasi alohida tekshiriladi.
create or replace function public._t2_hse_shaxsiy_v1(p_kompaniya_id bigint, p_actor_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public._t2_hse_boshqaruv_v1(p_kompaniya_id, p_actor_id)
      or coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'hr.pii.read'), false)
      or (coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'object.write'), false)
          and coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'hr.tabel.write'), false)) $$;

-- Bitta hodisa: shaxsiy qismni ko'ra oladigan yoki hodisani O'ZI yozgan odam, obyekti doirasida.
create or replace function public._t2_hse_hodisa_ochiq_v1(p_kompaniya_id bigint, p_actor_id bigint, p_hodisa_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_hse_hodisa h where h.id = p_hodisa_id and h.kompaniya_id = p_kompaniya_id
    and coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, h.obyekt_id), false)
    and (h.yaratgan = p_actor_id or public._t2_hse_shaxsiy_v1(p_kompaniya_id, p_actor_id))) $$;

-- ───────────── 1. Xavf xabarlari: muhandis ro'yxati (avval javobsizlari) va hodisa suratlari ─────────────
create or replace function public.t2_hse_xabarlar_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_ob bigint[]; v_yop boolean; v_kim boolean := public._t2_hse_boshqaruv_v1(p_kompaniya_id, p_actor_id); v_x jsonb; v_jami integer; v_f jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (public._t2_dv_huquq_v1(p_kompaniya_id, p_actor_id)->>'kor')::boolean then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if p_obyekt_id is not null and not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id), false) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA');
  end if;
  v_yop := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.inspect'), false)
        or coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'control.company.write'), false);
  select coalesce(array_agg(o.id), '{}') into v_ob from public.t2_obyekt o
   where o.kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or o.id = p_obyekt_id) and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id);
  -- Javobsiz xabar eskirsa ham yo'qolmaydi; javob berilgani 14 kun ko'rinadi.
  with s as (
    select y.id, y.obyekt_id, y.vaqt, y.matn, y.foto_r2 is not null as foto, y.yaratgan, x.holat, x.hodisa_id, x.izoh, x.korildi, x.yakunlandi
      from public.t2_dv_yozuv y left join public.t2_hse_xabar x on x.yozuv_id = y.id
     where y.kompaniya_id = p_kompaniya_id and y.obyekt_id = any (v_ob) and y.tur = 'hodisa' and not public._t2_dv_tuzatilgan_v1(y.id)
       and (x.yakunlandi is null or x.yakunlandi > now() - interval '14 days'))
  select (select count(*) from s where yakunlandi is null),
         coalesce((select jsonb_agg(z.o order by z.tartib, z.vaqt desc, z.id desc) from (
           select s.id, s.vaqt, case when s.holat is null then 0 when s.yakunlandi is null then 1 else 2 end tartib,
                  jsonb_build_object('yozuv_id', s.id, 'obyekt_id', s.obyekt_id, 'obyekt', o.nom, 'vaqt', s.vaqt, 'matn', s.matn, 'foto', s.foto, 'kim', case when v_kim or s.yaratgan = p_actor_id then f.ism end,
                    'kim_rol', (select a.rol from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = s.yaratgan and a.holat = 'faol' limit 1),
                    'holat', coalesce(s.holat, 'yangi'), 'hodisa_id', s.hodisa_id, 'hodisa_raqam', (select h.raqam from public.t2_hse_hodisa h where h.id = s.hodisa_id),
                    'izoh', s.izoh, 'korildi', s.korildi) o
             from s join public.t2_obyekt o on o.id = s.obyekt_id left join public.t2_foydalanuvchi f on f.id = s.yaratgan
            order by tartib, s.vaqt desc limit 100) z), '[]'::jsonb)
    into v_jami, v_x;
  select coalesce(jsonb_agg(jsonb_build_object('hodisa_id', t.hodisa_id, 'hujjat_id', t.hujjat_id) order by t.id), '[]'::jsonb) into v_f
    from public.t2_hse_hodisa_foto t join public.t2_hse_hodisa h on h.id = t.hodisa_id
   where t.kompaniya_id = p_kompaniya_id and h.obyekt_id = any (v_ob) and public._t2_hse_hodisa_ochiq_v1(p_kompaniya_id, p_actor_id, h.id);
  return jsonb_build_object('ok', true, 'yopa_oladi', v_yop, 'ochiq_soni', v_jami, 'xabarlar', v_x, 'fotolar', v_f);
end $$;

-- ───────────── 2. Xabarga javob: ko'rildi / bartaraf etildi / hodisa ochildi ─────────────
create or replace function public.t2_hse_xabar_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_yozuv_id bigint, p_amal text, p_izoh text default null, p_hodisa jsonb default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb; y public.t2_dv_yozuv%rowtype; x public.t2_hse_xabar%rowtype; v_izoh text := nullif(btrim(coalesce(p_izoh, '')), ''); v_bor boolean;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.inspect'), false)
     and not coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'control.company.write'), false) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  if p_amal is null or p_amal not in ('korildi', 'bartaraf', 'hodisa') then return jsonb_build_object('ok', false, 'code', 'AMAL_NOTOGRI'); end if;
  select * into y from public.t2_dv_yozuv where id = p_yozuv_id and kompaniya_id = p_kompaniya_id and tur = 'hodisa';
  if not found or not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, y.obyekt_id), false) then return jsonb_build_object('ok', false, 'code', 'XABAR_YOQ'); end if;
  perform pg_advisory_xact_lock(hashtextextended('hse-xabar:' || y.id, 0));
  if public._t2_dv_tuzatilgan_v1(y.id) then return jsonb_build_object('ok', false, 'code', 'XABAR_TUZATILGAN'); end if;
  select * into x from public.t2_hse_xabar where yozuv_id = y.id for update; v_bor := found;
  if v_bor and x.yakunlandi is not null then
    if x.operation_id = p_operation_id then return jsonb_build_object('ok', true, 'takror', true, 'holat', x.holat, 'id', x.hodisa_id); end if;
    return jsonb_build_object('ok', false, 'code', 'XABAR_YOPILGAN', 'holat', x.holat, 'hodisa_id', x.hodisa_id);
  end if;

  if p_amal = 'korildi' then
    if v_bor then return jsonb_build_object('ok', true, 'takror', true, 'holat', x.holat); end if;
    insert into public.t2_hse_xabar (kompaniya_id, obyekt_id, yozuv_id, holat, korgan, operation_id) values (p_kompaniya_id, y.obyekt_id, y.id, 'korildi', p_actor_id, p_operation_id);
    v := jsonb_build_object('ok', true, 'holat', 'korildi');
  elsif p_amal = 'bartaraf' then
    if v_izoh is null or length(v_izoh) not between 3 and 500 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
    insert into public.t2_hse_xabar (kompaniya_id, obyekt_id, yozuv_id, holat, izoh, korgan, yakunlagan, yakunlandi, operation_id)
    values (p_kompaniya_id, y.obyekt_id, y.id, 'bartaraf', v_izoh, p_actor_id, p_actor_id, clock_timestamp(), p_operation_id)
    on conflict (yozuv_id) do update set holat = 'bartaraf', izoh = excluded.izoh, yakunlagan = excluded.yakunlagan, yakunlandi = excluded.yakunlandi, operation_id = excluded.operation_id;
    v := jsonb_build_object('ok', true, 'holat', 'bartaraf');
  else
    -- Hodisa MAVJUD funksiya bilan yoziladi (raqam, tekshiruv, document.write, audit o'sha yerda); obyekt - xabarniki, boshqasiga ko'chirib bo'lmaydi.
    if p_hodisa is null or jsonb_typeof(p_hodisa) <> 'object' then return jsonb_build_object('ok', false, 'code', 'HODISA_NOTOGRI'); end if;
    v := public.t2_hse_hodisa_yoz_v1(p_actor_id, p_kompaniya_id, p_operation_id, null, null, (p_hodisa - 'holat') || jsonb_build_object('obyekt_id', y.obyekt_id));
    if (v->>'ok') is distinct from 'true' then return v; end if;
    insert into public.t2_hse_xabar (kompaniya_id, obyekt_id, yozuv_id, holat, hodisa_id, korgan, yakunlagan, yakunlandi, operation_id)
    values (p_kompaniya_id, y.obyekt_id, y.id, 'hodisa', (v->>'id')::bigint, p_actor_id, p_actor_id, clock_timestamp(), p_operation_id)
    on conflict (yozuv_id) do update set holat = 'hodisa', hodisa_id = excluded.hodisa_id, yakunlagan = excluded.yakunlagan, yakunlandi = excluded.yakunlandi, operation_id = excluded.operation_id;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'hse_xabar_' || p_amal, 'hse', y.obyekt_id, format('xabar=%s; op=%s', y.id, p_operation_id), 'actor:' || p_actor_id, null);
  return v;
end $$;

-- ───────────── 3. Hodisa surati ─────────────
create or replace function public.t2_hse_hodisa_foto_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_hodisa_id bigint, p_hujjat_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ob bigint; v_id bigint;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public._t2_hr_hse_ruxsat_v1(p_kompaniya_id, p_actor_id, array['document.write']);
  select h.obyekt_id into v_ob from public.t2_hse_hodisa h where h.id = p_hodisa_id and h.kompaniya_id = p_kompaniya_id and h.holat = 'tergov';
  if not found or not public._t2_hse_hodisa_ochiq_v1(p_kompaniya_id, p_actor_id, p_hodisa_id) then return jsonb_build_object('ok', false, 'code', 'HODISA_YOQ'); end if;
  -- Faqat shu odam shu obyektga «hodisa surati» turida yuklagan rasm: shartnoma yoki boshqa hujjat hodisaga «surat» bo'lib ilinmaydi, surat turi esa yuklab olishni yopadi (20270303204200).
  if not exists (select 1 from public.t2_document_registry d where d.id = p_hujjat_id and d.kompaniya_id = p_kompaniya_id and d.obyekt_id = v_ob
                   and d.document_type = 'hse_hodisa_surat' and d.actor_id = p_actor_id and d.mime_type like 'image/%') then return jsonb_build_object('ok', false, 'code', 'HUJJAT_YOQ'); end if;
  insert into public.t2_hse_hodisa_foto (kompaniya_id, hodisa_id, hujjat_id, operation_id, yaratgan) values (p_kompaniya_id, p_hodisa_id, p_hujjat_id, p_operation_id, p_actor_id)
  on conflict do nothing returning id into v_id;
  if v_id is null then return jsonb_build_object('ok', true, 'takror', true); end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'hse_hodisa_foto', 'hse', v_ob, format('hodisa=%s; hujjat=%s', p_hodisa_id, p_hujjat_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- ───────────── 4. Ishchi: o'z xabarlari va «bu kun noto'g'ri» ─────────────
create or replace function public.t2_ishchi_xabarlarim_v1(p_kompaniya_id bigint, p_actor_id bigint, p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'self.work.read');
  return jsonb_build_object('ok', true,
    'xavf', coalesce((select jsonb_agg(z.o order by z.vaqt desc) from (
      select y.vaqt, jsonb_build_object('operation_id', y.operation_id, 'vaqt', y.vaqt, 'matn', y.matn, 'obyekt', o.nom, 'holat', coalesce(x.holat, 'yangi'),
               'korildi', x.korildi, 'kim', f.ism, 'izoh', case when x.holat = 'bartaraf' then x.izoh end) o
        from public.t2_dv_yozuv y join public.t2_obyekt o on o.id = y.obyekt_id left join public.t2_hse_xabar x on x.yozuv_id = y.id left join public.t2_foydalanuvchi f on f.id = x.korgan
       where y.kompaniya_id = p_kompaniya_id and y.yaratgan = p_actor_id and y.tur = 'hodisa' and y.vaqt > now() - interval '30 days' and not public._t2_dv_tuzatilgan_v1(y.id)
       order by y.vaqt desc limit 10) z), '[]'::jsonb),
    'kunlar', coalesce((select jsonb_agg(z.o order by z.sana desc, z.id desc) from (
      select k.sana, k.id, jsonb_build_object('operation_id', k.operation_id, 'sana', k.sana, 'matn', k.matn, 'holat', k.holat, 'javob', k.javob, 'kim', f.ism) o
        from public.t2_hr_kun_xabar k join public.t2_kadr_mustaqil m on m.id = k.kadr_id and m.foydalanuvchi_id = p_actor_id left join public.t2_foydalanuvchi f on f.id = k.korgan
       where k.kompaniya_id = p_kompaniya_id and k.sana >= (now() at time zone 'Asia/Tashkent')::date - 45
       order by k.sana desc, k.id desc limit 20) z), '[]'::jsonb));
end $$;

create or replace function public.t2_ishchi_kun_xato_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_kadr bigint; v_sana date; v_matn text := btrim(coalesce(p_data->>'matn', '')); v_id bigint; v_bugun date := (now() at time zone 'Asia/Tashkent')::date; k public.t2_hr_kun_xabar%rowtype;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'self.work.read');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  -- Kim haqida: DOIM o'zi (mijoz kadr raqamini yubora olmaydi).
  select id into v_kadr from public.t2_kadr_mustaqil where kompaniya_id = p_kompaniya_id and foydalanuvchi_id = p_actor_id and coalesce(holat, 'faol') = 'faol' order by id limit 1;
  if not found then return jsonb_build_object('ok', false, 'code', 'KADR_BOGLANMAGAN'); end if;
  select * into k from public.t2_hr_kun_xabar where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then return case when k.yaratgan = p_actor_id then jsonb_build_object('ok', true, 'id', k.id, 'takror', true) else jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT') end; end if;
  begin v_sana := case when p_data->>'sana' ~ '^\d{4}-\d{2}-\d{2}$' then (p_data->>'sana')::date end; exception when others then v_sana := null; end;
  if v_sana is null or v_sana > v_bugun or v_sana < v_bugun - 45 then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;
  if length(v_matn) not between 2 and 300 then return jsonb_build_object('ok', false, 'code', 'MATN_KERAK'); end if;
  insert into public.t2_hr_kun_xabar (kompaniya_id, kadr_id, sana, matn, yaratgan, operation_id) values (p_kompaniya_id, v_kadr, v_sana, v_matn, p_actor_id, p_operation_id)
  on conflict (kadr_id, sana) where holat = 'yangi' do update set matn = excluded.matn returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'ishchi_kun_xato', 'hr', null, format('xabar=%s; sana=%s', v_id, v_sana), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- ───────────── 5. Tabel yurituvchi: ishchilar aytgan kunlar ─────────────
-- Ko'rish: hr.tabel.write va shu odam ishlaydigan obyektlardan kamida bittasi doirada (obyektga bog'lanmagan odam - faqat hr.write egasiga).
create or replace function public._t2_hr_kun_xabar_ok_v1(p_kompaniya_id bigint, p_actor_id bigint, p_kadr_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'hr.write'), false)
      or exists (select 1 from public.t2_kadr_bog b where b.kadr_id = p_kadr_id and b.holat = 'faol' and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, b.obyekt_id)) $$;

create or replace function public.t2_hr_kun_xabarlar_v1(p_kompaniya_id bigint, p_actor_id bigint, p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_ob bigint := case when p_data->>'obyekt_id' ~ '^[0-9]{1,18}$' then (p_data->>'obyekt_id')::bigint end;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'hr.tabel.write');
  if v_ob is not null and not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, v_ob), false) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA'); end if;
  return jsonb_build_object('ok', true, 'qatorlar', coalesce((select jsonb_agg(z.o order by z.id) from (
    select k.id, jsonb_build_object('id', k.id, 'kadr_id', k.kadr_id, 'ism', m.ism_sharif, 'sana', k.sana, 'matn', k.matn, 'yaratildi', k.yaratildi,
             -- Hozir nima yozilgan: dala tabeli (shu obyekt) va oylik tabel belgisi; yo'q bo'lsa NULL (noma'lum).
             'soat', (select d.soat from public.t2_maydon_davomat d where d.kompaniya_id = p_kompaniya_id and d.kadr_id = k.kadr_id and d.sana = k.sana and (v_ob is null or d.obyekt_id = v_ob) order by d.soat desc limit 1),
             'belgi', (select coalesce(t.kunlar->>(extract(day from k.sana)::int::text), t.kunlar->>to_char(k.sana, 'DD')) from public.t2_hr_tabel t where t.kadr_id = k.kadr_id and t.oy = date_trunc('month', k.sana)::date)) o
      from public.t2_hr_kun_xabar k join public.t2_kadr_mustaqil m on m.id = k.kadr_id
     where k.kompaniya_id = p_kompaniya_id and k.holat = 'yangi'
       and (v_ob is null or exists (select 1 from public.t2_kadr_bog b where b.kadr_id = k.kadr_id and b.obyekt_id = v_ob and b.holat = 'faol'))
       and public._t2_hr_kun_xabar_ok_v1(p_kompaniya_id, p_actor_id, k.kadr_id)
     order by k.id limit 100) z), '[]'::jsonb));
end $$;

create or replace function public.t2_hr_kun_xabar_yop_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare k public.t2_hr_kun_xabar%rowtype; v_h text := p_data->>'holat'; v_j text := nullif(btrim(coalesce(p_data->>'javob', '')), '');
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'hr.tabel.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if v_h is null or v_h not in ('tuzatildi', 'togri') then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
  -- «To'g'ri yozilgan» degan javob sababsiz bo'lmaydi: ishchi nega rad etilganini ko'rsin.
  if v_h = 'togri' and (v_j is null or length(v_j) not between 2 and 300) then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  select * into k from public.t2_hr_kun_xabar where id = case when p_data->>'id' ~ '^[0-9]{1,18}$' then (p_data->>'id')::bigint end and kompaniya_id = p_kompaniya_id for update;
  if not found or not public._t2_hr_kun_xabar_ok_v1(p_kompaniya_id, p_actor_id, k.kadr_id) then return jsonb_build_object('ok', false, 'code', 'XABAR_YOQ'); end if;
  if k.holat <> 'yangi' then return jsonb_build_object('ok', true, 'takror', true, 'holat', k.holat); end if;
  update public.t2_hr_kun_xabar set holat = v_h, javob = left(v_j, 300), korgan = p_actor_id, korildi = clock_timestamp() where id = k.id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'ishchi_kun_javob', 'hr', null, format('xabar=%s; holat=%s; op=%s', k.id, v_h, p_operation_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'holat', v_h);
end $$;

do $$ declare f text; begin
  foreach f in array array['t2_hse_xabarlar_v1(bigint,bigint,bigint)', 't2_hse_xabar_yoz_v1(bigint,bigint,uuid,bigint,text,text,jsonb)', 't2_hse_hodisa_foto_v1(bigint,bigint,uuid,bigint,bigint)',
    't2_ishchi_xabarlarim_v1(bigint,bigint,jsonb)', 't2_ishchi_kun_xato_v1(bigint,bigint,uuid,jsonb)', '_t2_hr_kun_xabar_ok_v1(bigint,bigint,bigint)',
    '_t2_hse_boshqaruv_v1(bigint,bigint)', '_t2_hse_shaxsiy_v1(bigint,bigint)', '_t2_hse_hodisa_ochiq_v1(bigint,bigint,bigint)',
    't2_hr_kun_xabarlar_v1(bigint,bigint,jsonb)', 't2_hr_kun_xabar_yop_v1(bigint,bigint,uuid,jsonb)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end $$;

comment on table public.t2_hse_xabar is 'Xavf xabarining (t2_dv_yozuv hodisa) taqdiri: korildi / bartaraf / hodisa. Avtomatik ko''chirish yo''q, hodisani muhandis o''zi ochadi.';
comment on table public.t2_hr_kun_xabar is 'Ishchi «bu kun noto''g''ri yozilgan» degan xabar va javobi. Tabelni o''zgartirmaydi.';
commit;
