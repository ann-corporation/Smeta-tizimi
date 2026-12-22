-- 20270212013200 - SO'ROV PAKETI (WP-18): nazorat/audit organi so'ragan hujjatlar bandlari, mas'ul tomon, fayl va versiya zanjiri.
-- Har (kompaniya, so'rov) uchun BITTA hujjat (jsonb, sxema 'sorov-v1'): bandlar, mas'ul, muddat, fayllarga havola (hujjat reestri id).
-- Fayl baytlari bu yerda YO'Q: faqat havola (t2_document_registry). Pul YO'Q. Ichki izoh hujjat ichida saqlanadi, TASHQI eksport mijozda
-- (faqat oq ro'yxatdagi maydonlar) yig'iladi - server tashqi eksport yasamaydi.
-- Server qoidasi: aynan BITTA amaldagi versiya (aks holda AMALDAGI kodi). Frontend bu migratsiyasiz ham ishlaydi (brauzer qoralamasi, ogohlantirish bilan).
-- DB hajmi: ~ 10-80 KB / so'rov (cheklov 400 KB). Faqat additiv.

create table if not exists public.t2_sorov_hujjat (
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  sorov_id text not null check (length(sorov_id) between 1 and 64),
  hujjat jsonb not null check (jsonb_typeof(hujjat) = 'object' and pg_column_size(hujjat) <= 400000),
  versiya integer not null default 1,
  yangiladi_actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  primary key (kompaniya_id, sorov_id)
);
alter table public.t2_sorov_hujjat enable row level security;
revoke all on table public.t2_sorov_hujjat from anon, authenticated;

create or replace function public.t2_sorov_ol_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.read');
  return jsonb_build_object('ok', true,
    'paketlar', coalesce((select jsonb_agg(h.hujjat order by h.yaratildi desc) from public.t2_sorov_hujjat h where h.kompaniya_id = p_kompaniya_id), '[]'::jsonb),
    'versiyalar', coalesce((select jsonb_object_agg(h.sorov_id, h.versiya) from public.t2_sorov_hujjat h where h.kompaniya_id = p_kompaniya_id), '{}'::jsonb));
end $$;

-- Saqlash: kutilgan versiya mos kelmasa yozilmaydi; bir xil hujjat qayta yuborilsa versiya oshmaydi (idempotent).
create or replace function public.t2_sorov_saqla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sorov_id text, p_hujjat jsonb, p_kutilgan_versiya integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.t2_sorov_hujjat; amaldagi integer;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.write');
  if p_hujjat is null or jsonb_typeof(p_hujjat) <> 'object' or coalesce(p_hujjat->>'sxema', '') <> 'sorov-v1'
     or coalesce(p_hujjat->>'id', '') <> coalesce(p_sorov_id, '') or jsonb_typeof(p_hujjat->'versiyalar') <> 'array' then
    return jsonb_build_object('ok', false, 'code', 'HUJJAT', 'error', 'So''rov hujjati noto''g''ri');
  end if;
  if pg_column_size(p_hujjat) > 400000 then
    return jsonb_build_object('ok', false, 'code', 'KATTA', 'error', 'So''rov hujjati juda katta');
  end if;
  select count(*) into amaldagi from jsonb_array_elements(p_hujjat->'versiyalar') v where (v->>'amaldagi') = 'true';
  if amaldagi <> 1 then
    return jsonb_build_object('ok', false, 'code', 'AMALDAGI', 'error', 'Aynan bitta amaldagi versiya bo''lishi kerak');
  end if;
  select * into o from public.t2_sorov_hujjat where kompaniya_id = p_kompaniya_id and sorov_id = p_sorov_id for update;
  if not found then
    insert into public.t2_sorov_hujjat (kompaniya_id, sorov_id, hujjat, yangiladi_actor_id) values (p_kompaniya_id, p_sorov_id, p_hujjat, p_actor_id)
    on conflict (kompaniya_id, sorov_id) do nothing;
    select * into o from public.t2_sorov_hujjat where kompaniya_id = p_kompaniya_id and sorov_id = p_sorov_id;
    if o.hujjat is distinct from p_hujjat then
      return jsonb_build_object('ok', false, 'code', 'VERSIYA', 'error', 'Boshqa qurilmada o''zgargan: avval yangilang');
    end if;
    return jsonb_build_object('ok', true, 'versiya', o.versiya);
  end if;
  if o.hujjat is not distinct from p_hujjat then return jsonb_build_object('ok', true, 'versiya', o.versiya); end if;
  if o.versiya <> coalesce(p_kutilgan_versiya, 0) then
    return jsonb_build_object('ok', false, 'code', 'VERSIYA', 'error', 'Boshqa qurilmada o''zgargan: avval yangilang');
  end if;
  update public.t2_sorov_hujjat set hujjat = p_hujjat, versiya = versiya + 1, yangiladi_actor_id = p_actor_id, yangilandi = now()
   where kompaniya_id = p_kompaniya_id and sorov_id = p_sorov_id returning * into o;
  return jsonb_build_object('ok', true, 'versiya', o.versiya);
end $$;

revoke all on function public.t2_sorov_ol_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_sorov_saqla_v1(bigint, bigint, text, jsonb, integer) from public, anon, authenticated;
grant execute on function public.t2_sorov_ol_v1(bigint, bigint) to service_role;
grant execute on function public.t2_sorov_saqla_v1(bigint, bigint, text, jsonb, integer) to service_role;
