-- 20270212010900 - CHIZMADAN HAJM OLISH (takeoff): o'lchovlarni chizma revizyasiga bog'lab saqlash.
-- Har (kompaniya, chizma revizyasi) uchun BITTA hujjat (jsonb): masshtab(lar) + o'lchovlar. Yangi revizya yuklansa - yangi qator;
-- eskisi o'zgarmaydi va frontendda «eski reviziya» deb belgilanadi (jim qayta ishlatilmaydi).
-- Qayta ishlatiladi: t2_chizma_revizya / t2_chizma_toplam (fayl va revizya), t2_tomon_taqdim (qabul qilgan pudratchi ko'rishi), t2_require_permission_v2.
-- Parallel hujjat jadvali YO'Q: faqat ingichka jsonb. Pul YO'Q (faqat hajm). Smetaga yuborish brauzer qoralamasida (migratsiyaga bog'liq emas).
-- Frontend bu migratsiyasiz ham to'liq ishlaydi (brauzer qoralamasi); egasi qo'llagach qurilmalar orasida ko'rinadi.
-- DB hajmi: ~ 20-100 KB / revizya (cheklov 400 KB). Faqat additiv.

create table if not exists public.t2_chizma_olchov (
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  revizya_id bigint not null references public.t2_chizma_revizya(id),
  hujjat jsonb not null check (jsonb_typeof(hujjat) = 'object' and pg_column_size(hujjat) <= 400000),
  versiya integer not null default 1,
  yangiladi_actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  primary key (kompaniya_id, revizya_id)
);
alter table public.t2_chizma_olchov enable row level security;
revoke all on table public.t2_chizma_olchov from anon, authenticated;

-- Kompaniya shu revizyani ko'ra oladimi: egasi (loyihachi) yoki unga taqdim qilingan pudratchi/texnadzor.
create or replace function public._t2_chizma_olchov_kor_v1(p_kompaniya_id bigint, p_revizya_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_chizma_revizya r join public.t2_chizma_toplam t on t.id = r.toplam_id
                  where r.id = p_revizya_id and t.kompaniya_id = p_kompaniya_id)
      or exists (select 1 from public.t2_tomon_taqdim q
                  where q.manba_jadval = 't2_chizma_revizya' and q.manba_id = p_revizya_id and q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id);
$$;
revoke all on function public._t2_chizma_olchov_kor_v1(bigint, bigint) from public, anon, authenticated;

create or replace function public.t2_chizma_olchov_ol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_revizya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare o public.t2_chizma_olchov;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.read');
  if not public._t2_chizma_olchov_kor_v1(p_kompaniya_id, p_revizya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Revizya topilmadi');
  end if;
  select * into o from public.t2_chizma_olchov where kompaniya_id = p_kompaniya_id and revizya_id = p_revizya_id;
  if not found then return jsonb_build_object('ok', true, 'hujjat', null, 'versiya', 0); end if;
  return jsonb_build_object('ok', true, 'hujjat', o.hujjat, 'versiya', o.versiya);
end $$;

-- Saqlash: kutilgan versiya mos kelmasa yozilmaydi (boshqa qurilma o'zgartirgan). Bir xil hujjat qayta yuborilsa versiya oshmaydi (idempotent).
create or replace function public.t2_chizma_olchov_saqla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_revizya_id bigint, p_hujjat jsonb, p_kutilgan_versiya integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.t2_chizma_olchov;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.write');
  if not public._t2_chizma_olchov_kor_v1(p_kompaniya_id, p_revizya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Revizya topilmadi');
  end if;
  if p_hujjat is null or jsonb_typeof(p_hujjat) <> 'object' or coalesce(p_hujjat->>'sxema', '') <> 'chizma-olchov-v1'
     or coalesce(p_hujjat->>'revizyaId', '') <> p_revizya_id::text then
    return jsonb_build_object('ok', false, 'code', 'HUJJAT', 'error', 'O''lchov hujjati noto''g''ri yoki boshqa revizyaniki');
  end if;
  if pg_column_size(p_hujjat) > 400000 then
    return jsonb_build_object('ok', false, 'code', 'KATTA', 'error', 'O''lchov hujjati juda katta');
  end if;
  select * into o from public.t2_chizma_olchov where kompaniya_id = p_kompaniya_id and revizya_id = p_revizya_id for update;
  if not found then
    insert into public.t2_chizma_olchov (kompaniya_id, revizya_id, hujjat, yangiladi_actor_id) values (p_kompaniya_id, p_revizya_id, p_hujjat, p_actor_id)
    on conflict (kompaniya_id, revizya_id) do nothing;
    select * into o from public.t2_chizma_olchov where kompaniya_id = p_kompaniya_id and revizya_id = p_revizya_id;
    if o.hujjat is distinct from p_hujjat then
      return jsonb_build_object('ok', false, 'code', 'VERSIYA', 'error', 'Boshqa qurilmada o''zgargan: avval yangilang');
    end if;
    return jsonb_build_object('ok', true, 'versiya', o.versiya);
  end if;
  if o.hujjat is not distinct from p_hujjat then return jsonb_build_object('ok', true, 'versiya', o.versiya); end if;
  if o.versiya <> coalesce(p_kutilgan_versiya, 0) then
    return jsonb_build_object('ok', false, 'code', 'VERSIYA', 'error', 'Boshqa qurilmada o''zgargan: avval yangilang');
  end if;
  update public.t2_chizma_olchov set hujjat = p_hujjat, versiya = versiya + 1, yangiladi_actor_id = p_actor_id, yangilandi = now()
   where kompaniya_id = p_kompaniya_id and revizya_id = p_revizya_id returning * into o;
  return jsonb_build_object('ok', true, 'versiya', o.versiya);
end $$;

revoke all on function public.t2_chizma_olchov_ol_v1(bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_chizma_olchov_saqla_v1(bigint, bigint, bigint, jsonb, integer) from public, anon, authenticated;
grant execute on function public.t2_chizma_olchov_ol_v1(bigint, bigint, bigint) to service_role;
grant execute on function public.t2_chizma_olchov_saqla_v1(bigint, bigint, bigint, jsonb, integer) to service_role;
