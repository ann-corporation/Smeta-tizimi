-- Q1-TOKEN-NARX-V2-20261205 — token narx jadvali v2: amal kodi -> token, ko'p to'lovchi, yechish nuqtasi.
-- Egasi qarori 2026-12-05: pul modeli v3 (#887 §1). (a) BEPUL toifa qotiriladi - narx qo'yib/yechish nuqtasi qilib bo'lmaydi;
-- (b) PULLIK faqat tizim ish qilganda (rasmiy hujjat fayli, hisob/tahlil/AI, tender/tanlash xizmati, bozorda bitim);
-- (c) har pul oqimiga bitta yechish nuqtasi - to'lov yozilganda. Pullik sukut: 0 + 'tasdiqlanmagan'. Davlat organlari to'lamaydi.
-- Faqat NARX JADVALI. Token yechadigan kod YO'Q: t2_token_sarfla_v1 / t2_token_hisobla* / t2_token_harakat o'zgarmaydi.
-- Nega yangi kichik jadval: t2_token_narx PK = amal (bitta qator/amal) -> bir amalga bir nechta to'lovchi sig'maydi;
-- shuningdek bu kodlarni t2_token_narx ga qo'shsak t2_token_sarfla_v1 (faol amal bo'yicha izlaydi) ularni jonli deb oladi.
begin;

create table if not exists public.t2_token_narx_tolovchi (
  id bigint generated always as identity primary key,
  amal_kodi text not null check (amal_kodi ~ '^[a-z0-9_]+$'),
  tolovchi text not null check (tolovchi ~ '^[a-z0-9_]+$'),     -- GC, sub, usta, buyurtmachi, brigada, boshlovchi, qiymat_oluvchi ... (kichik harf: gc, sub, ...)
  token numeric(12,4) not null default 0 check (token >= 0),    -- komissiya_turi='qatiy': token soni; 'foiz': foiz (0..100)
  -- qatiy: token soni; foiz: 0..100; koeff: real xarajat x token (disk/AI kabi o'lchanadigan resurs, egasi 05.12: disk = 2 x xarajat)
  komissiya_turi text not null default 'qatiy' check (komissiya_turi in ('qatiy', 'foiz', 'koeff')),
  parametr jsonb check (parametr is null or jsonb_typeof(parametr) = 'object'),   -- bepul kvota, xarajat birligi va h.k.
  toifa text not null default 'pullik' check (toifa in ('bepul', 'pullik')),   -- v3 §1: bepul = qotirilgan
  birlik text not null default 'amal' check (birlik in ('amal', 'hujjat', 'obyekt_oy', 'gb_oy')),  -- pullik: nima uchun bir marta
  holat text not null default 'tasdiqlanmagan' check (holat in ('tasdiqlanmagan', 'tasdiqlangan')),
  pul_oqimi text check (pul_oqimi is null or pul_oqimi ~ '^[a-z0-9_]+$'),  -- bitta pul oqimi = bir nechta amal ustida
  yechish_nuqtasi boolean not null default false,               -- shu oqim shu to'lovchidan AYNAN shu amalda yechiladi
  izoh text,
  tasdiqladi_actor_id bigint,
  tasdiqlandi timestamptz,
  tasdiq_operation_id uuid,
  yaratildi timestamptz not null default now(),
  constraint t2_token_narx_tolovchi_uq unique (amal_kodi, tolovchi),
  constraint t2_token_narx_tolovchi_foiz check (komissiya_turi <> 'foiz' or token <= 100),
  constraint t2_token_narx_tolovchi_yechish check (not yechish_nuqtasi or pul_oqimi is not null),
  -- v3 (a): bepul amal hech qachon token olmaydi, yechish nuqtasi bo'lmaydi, to'lovchisi 'hech_kim'.
  constraint t2_token_narx_tolovchi_bepul check (toifa <> 'bepul' or (token = 0 and not yechish_nuqtasi and tolovchi = 'hech_kim')),
  -- Davlat organlari to'lamaydi.
  constraint t2_token_narx_tolovchi_davlat check (tolovchi not in ('davlat', 'inspeksiya', 'ekspertiza', 'shaffof_qurilish'))
);
-- Bir pul oqimi bir to'lovchidan ko'pi bilan BITTA amalda yechiladi.
create unique index if not exists t2_token_narx_tolovchi_yechish_uq
  on public.t2_token_narx_tolovchi (pul_oqimi, tolovchi) where yechish_nuqtasi;
alter table public.t2_token_narx_tolovchi enable row level security;
revoke all on public.t2_token_narx_tolovchi from anon, authenticated;

-- (a) BEPUL - qotirilgan (v3 §1a + tomon sessiyalari ro'yxatidagi qaror/kiritish amallari). Qator bor = «bepul» ochiq yozilgan.
insert into public.t2_token_narx_tolovchi (amal_kodi, tolovchi, toifa, izoh) select k, 'hech_kim', 'bepul', i from (values
  ('imzo_tizim', 'imzo (tizim kaliti)'), ('imzo_eri', 'imzo (ERI)'), ('eri_imzo_sorov', 'ERI imzo so''rovi'), ('hujjat_imzo', 'api/imzo yoz - hujjat imzosi'),
  ('tasdiq', 'tasdiq'), ('rad', 'rad'), ('qaytarish', 'qaytarish'), ('izoh', 'izoh'), ('javob', 'javob'),
  ('hujjat_korish', 'hujjatni ko''rish'), ('kutilmoqda_korish', 'kutilmoqda ro''yxati'), ('panel_korish', 'panelni oddiy ko''rish'), ('s7_panel_korish', 'S7 to''lov paneli'),
  ('havola_amal', 'havola amali'), ('havola_imzo_aosr', 'havola orqali AOSR imzosi'), ('havola_imzo_f2', 'havola orqali F-2 imzosi'),
  ('havola_tasdiq', 'havola orqali tasdiq'), ('havola_protokol_yuklash', 'havola orqali protokol yuklash'),
  ('royxatdan_otish', 'ro''yxatdan o''tish'), ('azo_rol', 'a''zo/rol boshqaruvi'),
  ('fakt_yoz', 'o''z fakti'), ('foto_yoz', 'foto'), ('ombor_yoz', 'ombor'), ('eksport', 'eksport'), ('shaffof_eksport', '«Shaffof qurilish» eksporti (v3: eksport bepul)'),
  ('sub_topshir', 'GC subga ish topshiradi'), ('sub_akt_yoz', 'sub akt yozadi'), ('sub_akt_yubor', 'sub aktni yuboradi'), ('sub_akt_qaror', 'GC sub aktiga qaror'),
  ('sub_kunlik_yoz', 'sub kunlik yozuv'), ('sub_akt_kunlikdan', 'kunlikdan akt qoralamasi'),
  ('usta_fakt_qoralama_v1', 'usta/brigadir fakt qoralamasi'), ('usta_fakt_qaror_v1', 'GC usta faktiga qaror'), ('naryad_yoz', 'naryad yozish'),
  ('tolov_xabar', 'to''lov xabari'), ('tolov_qaror', 'to''lovga qaror'), ('texnadzor_qabul', 'texnadzor qabuli'),
  ('nuqson_karta', 'nuqson kartasi'), ('kafolat_dalvo', 'kafolat da''vosi'), ('qabul_zanjir', 'qabul zanjiri')
) v(k, i)
on conflict (amal_kodi, tolovchi) do nothing;

-- (b) PULLIK - tizim ish qilganda. Hammasi 0 / tasdiqlanmagan; narx uydirilmaydi.
-- (c) Yechish nuqtasi: to'lov yozilganda (tolov_yoz). Boshqa pullik kodlar o'z oqimining yagona nuqtasi (hujjat yasalganda bir marta).
insert into public.t2_token_narx_tolovchi (amal_kodi, tolovchi, pul_oqimi, birlik, izoh) values
  ('tolov_yoz',                 'gc',              'tolov',            'amal',      'to''lov yozildi - pul oqimi yechish nuqtasi'),
  ('tolov_yoz',                 'sub',             'tolov',            'amal',      'to''lov yozildi (sub ham to''laydi)'),
  ('naryad_hisoblandi',         'gc',              'naryad',           'amal',      'naryad hisobi (tizim hisoblaydi)'),
  ('naryad_hisoblandi',         'brigada',         'naryad',           'amal',      'naryad hisobi (brigada ham to''laydi)'),
  ('buyurtmachi_nazorat_panel', 'buyurtmachi',     'nazorat_panel',    'obyekt_oy', 'buyurtmachi nazorat paneli (tahlil), obyekt-oy'),
  ('buyurtmachi_hisobot',       'buyurtmachi',     'buyurtmachi_hisobot','hujjat',  'buyurtmachi hisoboti'),
  ('f2_tekshiruv',              'buyurtmachi',     'f2_tekshiruv',     'hujjat',    'F-2 tekshiruvi (tahlil)'),
  ('tender_elon',               'buyurtmachi',     'tender',           'amal',      'tender e''loni'),
  ('tender_bayonnoma',          'buyurtmachi',     'tender_bayonnoma', 'hujjat',    'tender bayonnomasi'),
  ('pudratchi_tanlash',         'buyurtmachi',     'pudratchi_tanlash','amal',      'pudratchi tanlash xizmati'),
  ('profil_korish',             'buyurtmachi',     'pudratchi_tanlash','amal',      'tanlash xizmatida pudratchi profili'),
  ('lab_buyurtma_olish',        'laboratoriya',    'lab_bitim',        'amal',      'bozorda bitim: laboratoriya buyurtmasi'),
  ('lab_protokol',              'laboratoriya',    'lab_protokol',     'hujjat',    'rasmiy protokol fayli'),
  ('texnadzor_shartnoma',       'texnadzor',       'texnadzor_bitim',  'amal',      'bozorda bitim: texnadzor shartnomasi'),
  ('texnadzor_hisobot',         'texnadzor',       'texnadzor_hisobot','hujjat',    'texnadzor hisoboti fayli'),
  ('yakuniy_qabul',             'hujjat_yasovchi', 'yakuniy_qabul',    'hujjat',    'YAKUNIY_QABUL dalolatnomasi, yasalganda bir marta'),
  ('defekt_vedomost',           'hujjat_yasovchi', 'defekt_vedomost',  'hujjat',    'DEFEKT_VEDOMOST, yasalganda bir marta'),
  ('topshirish_paket',          'hujjat_yasovchi', 'topshirish_paket', 'hujjat',    'ijro/topshirish paketi, yasalganda bir marta'),
  ('pasport_ochish',            'hujjat_yasovchi', 'pasport_ochish',   'hujjat',    'obyekt pasportini ochish, bir marta')
on conflict (amal_kodi, tolovchi) do nothing;

-- Disk (egasi 05.12, «AI token kabi»): foydalanuvchiga 100 MB, kompaniyaga jami 300 MB bepul; ortig'i real xarajatning 2 baravari
-- (xarajat $10/GB -> $20/GB). Egasi raqamlarni o'zi bergan - holat 'tasdiqlangan'. Token yechadigan kod bu PR da YO'Q.
insert into public.t2_token_narx_tolovchi (amal_kodi, tolovchi, toifa, birlik, komissiya_turi, token, holat, tasdiqlandi, pul_oqimi, parametr, izoh) values
  ('disk_ortiqcha', 'kompaniya', 'pullik', 'gb_oy', 'koeff', 2, 'tasdiqlangan', now(), 'disk',
   '{"bepul_mb_foydalanuvchi": 100, "bepul_mb_kompaniya": 300, "xarajat_usd_gb_oy": 10}'::jsonb,
   'egasi 05.12: kvotadan ortiq disk = 2 x real xarajat, AI token kabi o''lchanadi')
on conflict (amal_kodi, tolovchi) do nothing;

-- v3 (c): to'lov oqimining yechish nuqtasi - to'lov yozilganda (narx hali 0/tasdiqlanmagan, ya'ni hech narsa yechilmaydi).
update public.t2_token_narx_tolovchi set yechish_nuqtasi = true where amal_kodi = 'tolov_yoz' and not yechish_nuqtasi;

-- O'qish (yagona narx ko'rinishi). t2_token_narx kabi: jadval yopiq, faqat service_role RPC orqali.
create or replace function public.t2_token_narx_jadval_v1(p_amal_kodi text default null) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true, 'qatorlar', coalesce(jsonb_agg(jsonb_build_object(
    'amal_kodi', amal_kodi, 'tolovchi', tolovchi, 'toifa', toifa, 'birlik', birlik, 'token', token, 'komissiya_turi', komissiya_turi, 'parametr', parametr, 'holat', holat,
    'pul_oqimi', pul_oqimi, 'yechish_nuqtasi', yechish_nuqtasi, 'izoh', izoh, 'tasdiqlandi', tasdiqlandi)
    order by amal_kodi, tolovchi), '[]'::jsonb))
  from public.t2_token_narx_tolovchi where p_amal_kodi is null or amal_kodi = p_amal_kodi;
$$;

-- Egasi narxni tasdiqlaydi (faqat platforma superadmin). operation_id bo'yicha idempotent; audit t2_audit_yoz.
create or replace function public.t2_token_narx_tasdiqla_v1(p_actor_id bigint, p_amal_kodi text, p_tolovchi text, p_token numeric, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ak bigint; v public.t2_token_narx_tolovchi%rowtype;
begin
  v_ak := public._t2_boshqaruv_tekshir(p_actor_id);   -- SUPERADMIN_KERAK (42501)
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_REQUIRED'); end if;
  select * into v from public.t2_token_narx_tolovchi where amal_kodi = p_amal_kodi and tolovchi = p_tolovchi for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if v.toifa = 'bepul' then return jsonb_build_object('ok', false, 'code', 'BEPUL_QOTIRILGAN'); end if;
  if v.tasdiq_operation_id = p_operation_id then return jsonb_build_object('ok', true, 'idempotent', true); end if;
  if p_token is null or p_token < 0 or (v.komissiya_turi = 'foiz' and p_token > 100) then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  update public.t2_token_narx_tolovchi set token = p_token, holat = 'tasdiqlangan', tasdiqladi_actor_id = p_actor_id,
    tasdiqlandi = now(), tasdiq_operation_id = p_operation_id where id = v.id;
  perform public.t2_audit_yoz(v_ak, 'token_narx', 'tasdiq', null,
    format('%s/%s: %s -> %s (%s)', p_amal_kodi, p_tolovchi, v.token, p_token, v.holat), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'idempotent', false);
end $$;

-- Egasi yechish nuqtasini belgilaydi (bir oqim + to'lovchi = bitta amal). Holat o'zgarmaydi.
create or replace function public.t2_token_narx_yechish_nuqtasi_v1(p_actor_id bigint, p_amal_kodi text, p_tolovchi text, p_yoqish boolean, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ak bigint; v public.t2_token_narx_tolovchi%rowtype;
begin
  v_ak := public._t2_boshqaruv_tekshir(p_actor_id);
  if p_operation_id is null or p_yoqish is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_REQUIRED'); end if;
  select * into v from public.t2_token_narx_tolovchi where amal_kodi = p_amal_kodi and tolovchi = p_tolovchi for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if v.toifa = 'bepul' then return jsonb_build_object('ok', false, 'code', 'BEPUL_QOTIRILGAN'); end if;
  if v.yechish_nuqtasi = p_yoqish then return jsonb_build_object('ok', true, 'idempotent', true); end if;
  begin
    update public.t2_token_narx_tolovchi set yechish_nuqtasi = p_yoqish where id = v.id;
  exception when unique_violation then return jsonb_build_object('ok', false, 'code', 'OQIM_BAND');
            when check_violation then return jsonb_build_object('ok', false, 'code', 'PUL_OQIMI_YOQ');
  end;
  perform public.t2_audit_yoz(v_ak, 'token_narx', 'yechish_nuqtasi', null,
    format('%s/%s oqim=%s yechish %s -> %s', p_amal_kodi, p_tolovchi, v.pul_oqimi, v.yechish_nuqtasi, p_yoqish), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'idempotent', false);
end $$;

revoke all on function public.t2_token_narx_jadval_v1(text) from public, anon, authenticated;
revoke all on function public.t2_token_narx_tasdiqla_v1(bigint, text, text, numeric, uuid) from public, anon, authenticated;
revoke all on function public.t2_token_narx_yechish_nuqtasi_v1(bigint, text, text, boolean, uuid) from public, anon, authenticated;
grant execute on function public.t2_token_narx_jadval_v1(text) to service_role;
grant execute on function public.t2_token_narx_tasdiqla_v1(bigint, text, text, numeric, uuid) to service_role;
grant execute on function public.t2_token_narx_yechish_nuqtasi_v1(bigint, text, text, boolean, uuid) to service_role;
commit;
