-- Ijro hujjatlari reestri: obyektdagi barcha aktlarga biriktirilgan fayllar ro'yxati — FAQAT O'QISH (additiv).
-- Ruxsat qoidasi t2_aosr_ijro_royxat_v1 bilan bir xil: faol a'zolik + document.read, obyekt shu kompaniyaniki.
-- Jadval/ustun o'zgarmaydi. Qaytarish: .rollback.sql (faqat funksiyani olib tashlaydi).
create or replace function public.t2_aosr_fayl_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.read');
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA');
  end if;
  return jsonb_build_object('ok', true, 'fayllar', coalesce((
    select jsonb_agg(jsonb_build_object('aosr_id', f.aosr_id, 'document_id', f.document_id, 'tur', f.tur, 'imzolangan', f.imzolangan, 'fayl', d.original_filename) order by f.aosr_id, f.id)
      from public.t2_aosr_fayl f
      join public.t2_aosr a on a.id = f.aosr_id and a.kompaniya_id = f.kompaniya_id
      left join public.t2_document_registry d on d.id = f.document_id and d.kompaniya_id = f.kompaniya_id
     where a.obyekt_id = p_obyekt_id and f.kompaniya_id = p_kompaniya_id), '[]'::jsonb));
end $$;

revoke all on function public.t2_aosr_fayl_royxat_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_aosr_fayl_royxat_v1(bigint, bigint, bigint) to service_role;
