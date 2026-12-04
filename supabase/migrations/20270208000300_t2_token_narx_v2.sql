-- Q1-TOKEN-NARX-V2-20261205 — token narx jadvali v2: amal kodi -> token, ko'p to'lovchi, yechish nuqtasi.
-- Egasi qarori 2026-12-05 (pul modeli v2, §1.4): har pullik amal = narx jadvalida bitta yozuv; sukut 0 + 'tasdiqlanmagan'.
-- Faqat NARX JADVALI. Token yechadigan kod YO'Q: t2_token_sarfla_v1 / t2_token_hisobla* / t2_token_harakat o'zgarmaydi.
-- Nega yangi kichik jadval: t2_token_narx PK = amal (bitta qator/amal) -> bir amalga bir nechta to'lovchi sig'maydi;
-- shuningdek bu kodlarni t2_token_narx ga qo'shsak t2_token_sarfla_v1 (faol amal bo'yicha izlaydi) ularni jonli deb oladi.
begin;

create table if not exists public.t2_token_narx_tolovchi (
  id bigint generated always as identity primary key,
  amal_kodi text not null check (amal_kodi ~ '^[a-z0-9_]+$'),
  tolovchi text not null check (tolovchi ~ '^[a-z0-9_]+$'),     -- GC, sub, usta, buyurtmachi, brigada, boshlovchi, qiymat_oluvchi ... (kichik harf: gc, sub, ...)
  token numeric(12,4) not null default 0 check (token >= 0),    -- komissiya_turi='qatiy': token soni; 'foiz': foiz (0..100)
  komissiya_turi text not null default 'qatiy' check (komissiya_turi in ('qatiy', 'foiz')),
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
  constraint t2_token_narx_tolovchi_yechish check (not yechish_nuqtasi or pul_oqimi is not null)
);
-- Bir pul oqimi bir to'lovchidan ko'pi bilan BITTA amalda yechiladi.
create unique index if not exists t2_token_narx_tolovchi_yechish_uq
  on public.t2_token_narx_tolovchi (pul_oqimi, tolovchi) where yechish_nuqtasi;
alter table public.t2_token_narx_tolovchi enable row level security;
revoke all on public.t2_token_narx_tolovchi from anon, authenticated;

-- Boshlang'ich kodlar: hammasi 0 / tasdiqlanmagan / yechish_nuqtasi=false (narx uydirilmaydi).
-- S7 panel ko'rish = BEPUL: qator YO'Q (qator yo'qligi = bepul; 0 qator ham «pullik, narx kutilmoqda» deb o'qilmasin).
insert into public.t2_token_narx_tolovchi (amal_kodi, tolovchi, pul_oqimi, izoh) values
  ('sub_topshir',            'gc',            'sub_topshir',    'GC subga ish topshiradi'),
  ('sub_akt_yoz',            'sub',           'sub_akt',        'sub akt yozadi'),
  ('sub_akt_yubor',          'sub',           'sub_akt',        'sub aktni yuboradi'),
  ('sub_akt_qaror',          'gc',            'sub_akt',        'GC sub aktiga qaror qiladi'),
  ('sub_akt_qaror',          'sub',           'sub_akt',        'GC sub aktiga qaror qiladi (sub ham to''laydi)'),
  ('usta_fakt_qoralama_v1',  'usta',          'usta_fakt',      'usta/brigadir fakt qoralamasi'),
  ('usta_fakt_qaror_v1',     'gc',            'usta_fakt',      'GC usta faktiga qaror qiladi'),
  ('naryad_yoz',             'gc',            'naryad',         'naryad yozish'),
  ('naryad_hisoblandi',      'gc',            'naryad',         'naryad hisoblandi'),
  ('naryad_hisoblandi',      'brigada',       'naryad',         'naryad hisoblandi (brigada ham to''laydi)'),
  ('tolov_xabar',            'buyurtmachi',   'tolov_xabar',    'to''lov xabari'),
  ('tolov_qaror',            'gc',            'tolov',          'GC to''lovga qaror qiladi'),
  ('tolov_yoz',              'gc',            'tolov',          'to''lov yozildi'),
  ('tolov_yoz',              'sub',           'tolov',          'to''lov yozildi (sub ham to''laydi)'),
  ('sub_kunlik_yoz',         'sub',           'sub_kunlik',     'sub kunlik yozuv'),
  ('sub_akt_kunlikdan',      'sub',           'sub_akt',        'kunlikdan akt hosil qilish'),
  ('havola_imzo_aosr',       'boshlovchi',    'havola_aosr',    'havola orqali AOSR imzosi'),
  ('havola_imzo_aosr',       'qiymat_oluvchi','havola_aosr',    'havola orqali AOSR imzosi'),
  ('havola_imzo_f2',         'boshlovchi',    'havola_f2',      'havola orqali F-2 imzosi'),
  ('havola_imzo_f2',         'qiymat_oluvchi','havola_f2',      'havola orqali F-2 imzosi'),
  ('havola_tasdiq',          'boshlovchi',    'havola_tasdiq',  'havola orqali tasdiq'),
  ('havola_tasdiq',          'qiymat_oluvchi','havola_tasdiq',  'havola orqali tasdiq'),
  ('havola_protokol_yuklash','boshlovchi',    'havola_protokol','havola orqali protokol yuklash'),
  ('havola_protokol_yuklash','qiymat_oluvchi','havola_protokol','havola orqali protokol yuklash')
on conflict (amal_kodi, tolovchi) do nothing;

-- O'qish (yagona narx ko'rinishi). t2_token_narx kabi: jadval yopiq, faqat service_role RPC orqali.
create or replace function public.t2_token_narx_jadval_v1(p_amal_kodi text default null) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true, 'qatorlar', coalesce(jsonb_agg(jsonb_build_object(
    'amal_kodi', amal_kodi, 'tolovchi', tolovchi, 'token', token, 'komissiya_turi', komissiya_turi, 'holat', holat,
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
