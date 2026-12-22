-- 20270212012800 - O'ZGARISH REESTRI (WP-14, Z-11): har zamena qatori uchun ASOS (hujjat/qaror) va HOLAT.
-- Faqat YOZUV FAYLI: hech qaysi bazaga qo'llanmagan. Pul YO'Q (faqat matn/holat). Asl smeta qatorlari (t2_qator) o'zgarmaydi.
-- Qayta ishlatiladi: t2_qator (replaces_line_id, change_type='REPLACEMENT'), t2_obyekt, _t2_tomon_azo, t2_require_permission_v2.
-- Parallel o'zgarish jadvali emas: t2_smeta_ozgarish (tasdiq qatlami) ga tegilmaydi; bu ingichka «asos + holat» yorlig'i,
-- zanjirning o'zi t2_qator.replaces_line_id dan o'qiladi (frontend, faqat o'qish).
-- Frontend bu migratsiyasiz ham ishlaydi: reestr topilmasa har zamena «asos kiritilmagan» ko'rinadi.

create table if not exists public.t2_ozgarish_reestr (
  id            bigint generated always as identity primary key,
  kompaniya_id  bigint not null references public.t2_kompaniya(id),
  obyekt_id     bigint not null references public.t2_obyekt(id),
  qator_id      bigint not null references public.t2_qator(id),   -- zamena qatori (change_type = 'REPLACEMENT')
  asos_tur      text not null check (asos_tur in ('hujjat', 'qaror')),
  asos_matn     text not null check (length(btrim(asos_matn)) > 0 and length(asos_matn) <= 2000),
  hujjat_id     bigint,                                             -- ixtiyoriy: hujjat reestri havolasi (yumshoq)
  kelishgan_kim text check (kelishgan_kim is null or length(kelishgan_kim) <= 300),
  chizma_varaq  text check (chizma_varaq is null or length(chizma_varaq) <= 120),
  akt_id        bigint,                                             -- ixtiyoriy: F-2 akti (yumshoq)
  holat         text not null default 'qoralama' check (holat in ('qoralama', 'kelishilgan', 'tasdiqlangan', 'bekor')),
  versiya       integer not null default 1,
  operation_id  uuid,
  actor_id      bigint not null,
  yaratildi     timestamptz not null default now(),
  yangilandi    timestamptz not null default now()
);
create unique index if not exists t2_ozgarish_reestr_qator_uq on public.t2_ozgarish_reestr (qator_id);
create unique index if not exists t2_ozgarish_reestr_op_uq on public.t2_ozgarish_reestr (operation_id) where operation_id is not null;
create index if not exists t2_ozgarish_reestr_obyekt_ix on public.t2_ozgarish_reestr (obyekt_id, holat);
alter table public.t2_ozgarish_reestr enable row level security;
revoke all on table public.t2_ozgarish_reestr from anon, authenticated;

create or replace function public.t2_ozgarish_reestr_ol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.read');
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  return jsonb_build_object('ok', true, 'qatorlar', coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', r.id, 'qator_id', r.qator_id, 'asos_tur', r.asos_tur, 'asos_matn', r.asos_matn, 'hujjat_id', r.hujjat_id,
             'kelishgan_kim', r.kelishgan_kim, 'chizma_varaq', r.chizma_varaq, 'akt_id', r.akt_id,
             'holat', r.holat, 'versiya', r.versiya, 'yangilandi', r.yangilandi) order by r.qator_id)
      from public.t2_ozgarish_reestr r
     where r.obyekt_id = p_obyekt_id and r.kompaniya_id = p_kompaniya_id), '[]'::jsonb));
end $$;

-- Yozish: idempotent (operation_id); bir zamena qatoriga BITTA yozuv (qayta yozilsa versiya oshadi); tasdiqlangan yozuv jimgina o'zgarmaydi.
create or replace function public.t2_ozgarish_reestr_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_qator_id bigint,
  p_asos_tur text, p_asos_matn text, p_holat text, p_operation_id uuid,
  p_kelishgan_kim text default null, p_chizma_varaq text default null, p_akt_id bigint default null, p_hujjat_id bigint default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.t2_ozgarish_reestr; v_tur text; v_ota bigint;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into r from public.t2_ozgarish_reestr where operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'takror', true, 'id', r.id, 'versiya', r.versiya); end if;
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  select q.change_type, q.replaces_line_id into v_tur, v_ota from public.t2_qator q where q.id = p_qator_id and q.obyekt_id = p_obyekt_id and coalesce(q.versiya_holat, 'faol') = 'faol';
  if not found then return jsonb_build_object('ok', false, 'code', 'QATOR_TOPILMADI', 'error', 'Qator bu obyektda yo''q'); end if;
  if v_tur is distinct from 'REPLACEMENT' or v_ota is null then
    return jsonb_build_object('ok', false, 'code', 'ZAMENA_EMAS', 'error', 'Faqat zamena qatoriga asos yoziladi');
  end if;
  if coalesce(p_asos_tur, '') not in ('hujjat', 'qaror') then return jsonb_build_object('ok', false, 'code', 'ASOS_TUR'); end if;
  if p_asos_matn is null or length(btrim(p_asos_matn)) = 0 then return jsonb_build_object('ok', false, 'code', 'ASOS_BOSH', 'error', 'Asos bo''sh bo''lmasin'); end if;
  if coalesce(p_holat, '') not in ('qoralama', 'kelishilgan', 'tasdiqlangan', 'bekor') then return jsonb_build_object('ok', false, 'code', 'HOLAT'); end if;
  select * into r from public.t2_ozgarish_reestr where qator_id = p_qator_id for update;
  if not found then
    insert into public.t2_ozgarish_reestr (kompaniya_id, obyekt_id, qator_id, asos_tur, asos_matn, hujjat_id, kelishgan_kim, chizma_varaq, akt_id, holat, operation_id, actor_id)
    values (p_kompaniya_id, p_obyekt_id, p_qator_id, p_asos_tur, btrim(p_asos_matn), p_hujjat_id, nullif(btrim(p_kelishgan_kim), ''), nullif(btrim(p_chizma_varaq), ''),
            p_akt_id, p_holat, p_operation_id, p_actor_id)
    returning * into r;
    return jsonb_build_object('ok', true, 'id', r.id, 'versiya', r.versiya);
  end if;
  if r.holat = 'tasdiqlangan' and p_holat <> 'bekor' then
    return jsonb_build_object('ok', false, 'code', 'TASDIQLANGAN', 'error', 'Tasdiqlangan yozuv jimgina o''zgarmaydi: avval bekor qiling');
  end if;
  update public.t2_ozgarish_reestr set asos_tur = p_asos_tur, asos_matn = btrim(p_asos_matn), hujjat_id = p_hujjat_id,
         kelishgan_kim = nullif(btrim(p_kelishgan_kim), ''), chizma_varaq = nullif(btrim(p_chizma_varaq), ''), akt_id = p_akt_id,
         holat = p_holat, versiya = versiya + 1, operation_id = p_operation_id, actor_id = p_actor_id, yangilandi = now()
   where id = r.id returning * into r;
  return jsonb_build_object('ok', true, 'id', r.id, 'versiya', r.versiya);
end $$;

revoke all on function public.t2_ozgarish_reestr_ol_v1(bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_ozgarish_reestr_yoz_v1(bigint, bigint, bigint, bigint, text, text, text, uuid, text, text, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_ozgarish_reestr_ol_v1(bigint, bigint, bigint) to service_role;
grant execute on function public.t2_ozgarish_reestr_yoz_v1(bigint, bigint, bigint, bigint, text, text, text, uuid, text, text, bigint, bigint) to service_role;
