-- Ombor qaydlari: telefondagi SANOQ (inventarizatsiya) va PERASXOD sabablari endi serverda ham saqlanadi (ilgari faqat localStorage).
-- Faqat hujjat/izoh: ombor qoldig'i, harakatlar va pul hisobiga TA'SIR QILMAYDI (ikkinchi sklad daftari emas). Yozuv o'zgartirilmaydi - har saqlash yangi qator.
-- Qo'shimcha (additive). Ruxsat: mavjud t2_ombor_kirish_v1 (a'zolik + warehouse/document). Faqat service_role (BFF /api/ombor-buyruq).
begin;

create table if not exists public.t2_ombor_qayd (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  sklad_id bigint not null,
  obyekt_id bigint,
  tur text not null check (tur in ('sanoq', 'perasxod')),
  sana date not null,
  malumot jsonb not null check (jsonb_typeof(malumot) = 'object'),
  actor_id bigint not null,
  operation_id uuid not null,
  yaratilgan timestamptz not null default now(),
  unique (kompaniya_id, operation_id)
);
create index if not exists t2_ombor_qayd_oxirgi_idx on public.t2_ombor_qayd (kompaniya_id, tur, sklad_id, obyekt_id, id desc);
alter table public.t2_ombor_qayd enable row level security;
revoke all on public.t2_ombor_qayd from public, anon, authenticated;
grant select, insert on public.t2_ombor_qayd to service_role;

create or replace function public.t2_ombor_qayd_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_tur text, p_obyekt_id bigint, p_sana date, p_malumot jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_kirish text; v_old public.t2_ombor_qayd; v_id bigint; v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
begin
  v_kirish := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, p_sklad_id, true);
  if v_kirish is distinct from 'OK' then return jsonb_build_object('ok', false, 'code', coalesce(v_kirish, 'PERMISSION_DENIED')); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_tur is null or p_tur not in ('sanoq', 'perasxod') or p_malumot is null or jsonb_typeof(p_malumot) <> 'object' or length(p_malumot::text) > 500000 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  if p_tur = 'perasxod' and p_obyekt_id is null then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  if p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  if coalesce(p_sana, v_bugun) > v_bugun then return jsonb_build_object('ok', false, 'code', 'DATE_IN_FUTURE'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_ombor_qayd:' || p_kompaniya_id || ':' || p_operation_id, 0));
  select * into v_old from public.t2_ombor_qayd q where q.kompaniya_id = p_kompaniya_id and q.operation_id = p_operation_id;
  if found then
    if v_old.sklad_id <> p_sklad_id or v_old.tur <> p_tur or v_old.malumot <> p_malumot or v_old.obyekt_id is distinct from p_obyekt_id then
      return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
    return jsonb_build_object('ok', true, 'id', v_old.id, 'takror', true);
  end if;
  insert into public.t2_ombor_qayd (kompaniya_id, sklad_id, obyekt_id, tur, sana, malumot, actor_id, operation_id)
    values (p_kompaniya_id, p_sklad_id, p_obyekt_id, p_tur, coalesce(p_sana, v_bugun), p_malumot, p_actor_id, p_operation_id)
    returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'ombor_qayd_yozildi', 'sklad', p_obyekt_id,
    format('qayd_id=%s; tur=%s; sklad_id=%s; actor_id=%s', v_id, p_tur, p_sklad_id, p_actor_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id, 'takror', false);
end $$;

create or replace function public.t2_ombor_qayd_oxirgi_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_tur text, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_kirish text; v public.t2_ombor_qayd;
begin
  v_kirish := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, p_sklad_id, false);
  if v_kirish is distinct from 'OK' then return jsonb_build_object('ok', false, 'code', coalesce(v_kirish, 'PERMISSION_DENIED')); end if;
  -- sanoq ombor bo'yicha, perasxod sababi obyekt bo'yicha (ombor almashsa ham yo'qolmaydi)
  select * into v from public.t2_ombor_qayd q
   where q.kompaniya_id = p_kompaniya_id and q.tur = p_tur
     and case when p_tur = 'perasxod' then q.obyekt_id = p_obyekt_id else q.sklad_id = p_sklad_id end
   order by q.id desc limit 1;
  if not found then return jsonb_build_object('ok', true, 'qayd', null); end if;
  return jsonb_build_object('ok', true, 'qayd', jsonb_build_object('id', v.id, 'sana', v.sana, 'malumot', v.malumot, 'vaqt', v.yaratilgan));
end $$;

-- Kirim STORNO qilinganda zayavka holati orqaga qaytadi (holat mashinasi orqaga yurmaydi - faqat shu tor yo'l).
-- Miqdor serverdagi yozuvdan olinadi; yozuv haqiqatan bekor qilingan va aynan shu zayavkaga belgilangan bo'lishi shart; har yozuv uchun BIR MARTA.
create or replace function public.t2_ombor_zayavka_qaytar_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_harakat_id bigint, p_zayavka_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_kirish text; h public.t2_sklad_harakat; z public.t2_erp_taminot; v_op uuid; v_tag text; v_sof numeric; v_yangi numeric; v_holat text;
begin
  v_kirish := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, p_sklad_id, true);
  if v_kirish is distinct from 'OK' then return jsonb_build_object('ok', false, 'code', coalesce(v_kirish, 'PERMISSION_DENIED')); end if;
  select * into h from public.t2_sklad_harakat x
   where x.id = p_harakat_id and x.kompaniya_id = p_kompaniya_id and x.c11_sklad_id = p_sklad_id and x.operatsiya = 'prixod';
  if not found then return jsonb_build_object('ok', false, 'code', 'KIRIM_TOPILMADI'); end if;
  if not exists (select 1 from public.t2_sklad_harakat r where r.kompaniya_id = p_kompaniya_id and r.holat = 'faol'
       and ((r.c11_juft_id = h.id and r.manba = 'ombor_tuzat_storno_v1') or r.c11_storno_of_id = h.id)) then
    return jsonb_build_object('ok', false, 'code', 'KIRIM_BEKOR_EMAS'); end if;
  v_tag := 'заявка №' || p_zayavka_id || '([^0-9]|$)';
  if coalesce(h.izoh, '') !~ v_tag then return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_BOGLANMAGAN'); end if;
  select * into z from public.t2_erp_taminot t where t.id = p_zayavka_id and t.kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_TOPILMADI'); end if;
  v_op := md5('ombor_zayavka_qaytar:' || p_kompaniya_id || ':' || p_harakat_id)::uuid;
  if exists (select 1 from public.t2_procurement_request_operation o where o.kompaniya_id = p_kompaniya_id and o.operation_id = v_op) then
    return jsonb_build_object('ok', true, 'status', z.status, 'takror', true); end if;
  if z.status not in ('partially_delivered', 'delivered') then return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_HOLATI', 'status', z.status); end if;
  -- shu zayavkaga belgilangan, bekor qilinmagan ombor kirimlari yig'indisi (ortiq kelganda miqdor kesilgan bo'lishi mumkin)
  select coalesce(sum(x.obyomi), 0) into v_sof from public.t2_sklad_harakat x
   where x.kompaniya_id = p_kompaniya_id and x.operatsiya = 'prixod' and x.holat = 'faol' and x.c11_sklad_id is not null
     and x.c11_storno_of_id is null and x.manba <> 'ombor_tuzat_storno_v1' and coalesce(x.izoh, '') ~ v_tag
     and not exists (select 1 from public.t2_sklad_harakat r where r.kompaniya_id = x.kompaniya_id and r.holat = 'faol'
           and ((r.c11_juft_id = x.id and r.manba = 'ombor_tuzat_storno_v1') or r.c11_storno_of_id = x.id));
  v_yangi := least(z.delivered_qty, greatest(v_sof, z.delivered_qty - h.obyomi, 0));
  v_holat := case when v_yangi <= 0 then 'ordered' when v_yangi < z.requested_qty then 'partially_delivered' else 'delivered' end;
  update public.t2_erp_taminot set status = v_holat, delivered_qty = v_yangi, version = version + 1 where id = z.id returning * into z;
  insert into public.t2_procurement_request_operation (kompaniya_id, operation_id, request_id, action, result_version)
    values (p_kompaniya_id, v_op, z.id, 'transition', z.version);
  perform public.t2_audit_yoz(p_kompaniya_id, 'zayavka_storno_qaytdi', 'taminot', z.obyekt_id,
    format('zayavka_id=%s; harakat_id=%s; holat=%s; yetkazilgan=%s; actor_id=%s', z.id, h.id, v_holat, v_yangi, p_actor_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'status', v_holat, 'delivered_qty', v_yangi, 'takror', false);
end $$;

revoke all on function public.t2_ombor_zayavka_qaytar_v1(bigint, bigint, bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_ombor_zayavka_qaytar_v1(bigint, bigint, bigint, bigint, bigint) to service_role;
revoke all on function public.t2_ombor_qayd_yoz_v1(bigint, bigint, bigint, text, bigint, date, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.t2_ombor_qayd_oxirgi_v1(bigint, bigint, bigint, text, bigint) from public, anon, authenticated;
grant execute on function public.t2_ombor_qayd_yoz_v1(bigint, bigint, bigint, text, bigint, date, jsonb, uuid) to service_role;
grant execute on function public.t2_ombor_qayd_oxirgi_v1(bigint, bigint, bigint, text, bigint) to service_role;
commit;
