-- 20270225100000_t2_sklad_nazorat_postavshik_v1
-- Kirish nazorati jurnali (pasportlar) HTTP 400 berardi: t2_sklad_harakat da `kontragent` ustuni YO'Q, haqiqiy ustun `postavshik`
-- (supabase/baseline/inventory/columns.json) -> 42703. Faqat o'qish funksiyasi almashtiriladi; ma'lumot va pul o'zgarmaydi.
-- Qo'llanmagan: egasi ruxsatisiz ishga tushirilmaydi.

begin;

create or replace function public.t2_sklad_kirish_nazorat_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.read');
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  with k as (
    select n.*, row_number() over (order by n.tekshiruv_sana, n.id) as tartib
      from public.t2_sklad_kirish_nazorat n where n.obyekt_id = p_obyekt_id and n.kompaniya_id = p_kompaniya_id and n.holat <> 'bekor'
  )
  select jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id,
    'yozuvlar', coalesce((select jsonb_agg(jsonb_build_object(
        'id', k.id, 'tartib', k.tartib, 'harakat_id', k.sklad_harakat_id, 'kirim_sana', h.sana, 'nomi', h.nomi, 'birligi', h.birligi, 'miqdor', h.obyomi,
        'yetkazuvchi', h.postavshik, 'qator_id', k.qator_id, 'yetkazuvchi_hujjat', k.yetkazuvchi_hujjat, 'yetkazuvchi_hujjat_sana', k.yetkazuvchi_hujjat_sana,
        'sertifikat_turi', k.sertifikat_turi, 'sertifikat_raqam', k.sertifikat_raqam, 'sertifikat_sana', k.sertifikat_sana,
        'sertifikat_bergan', k.sertifikat_bergan, 'sertifikat_amal_gacha', k.sertifikat_amal_gacha,
        'document_id', k.document_id, 'fayl', d.original_filename, 'natija', k.natija, 'izoh', k.izoh, 'rad_miqdor', k.rad_miqdor,
        'tekshirdi_fio', coalesce(k.tekshirdi_fio, u.ism), 'tekshiruv_sana', k.tekshiruv_sana, 'lab_namuna', k.lab_namuna,
        'lab_protokol_id', k.lab_protokol_id, 'lab_raqam', l.raqam, 'lab_natija', l.natija,
        'holat', k.holat, 'yopish_sabab', k.yopish_sabab) order by k.tartib)
      from k join public.t2_sklad_harakat h on h.id = k.sklad_harakat_id
      left join public.t2_document_registry d on d.id = k.document_id and d.kompaniya_id = k.kompaniya_id
      left join public.t2_lab_protokol l on l.id = k.lab_protokol_id
      left join public.t2_foydalanuvchi u on u.id = k.tekshirdi_actor_id), '[]'::jsonb),
    'karantin', coalesce((select jsonb_agg(jsonb_build_object('nomi', z.nomi, 'birligi', z.birligi, 'miqdor', z.miqdor, 'nazorat_idlar', z.idlar, 'sabab', z.sabab) order by z.nomi)
      from (select btrim(h.nomi) as nomi, h.birligi, sum(k.rad_miqdor) as miqdor, jsonb_agg(k.id order by k.id) as idlar, max(k.izoh) as sabab
              from k join public.t2_sklad_harakat h on h.id = k.sklad_harakat_id
             where k.holat = 'faol' and k.natija = 'rad' group by btrim(h.nomi), h.birligi) z), '[]'::jsonb))
    into v;
  return v;
end $$;

revoke all on function public.t2_sklad_kirish_nazorat_royxat_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_sklad_kirish_nazorat_royxat_v1(bigint, bigint, bigint) to service_role;
comment on function public.t2_sklad_kirish_nazorat_royxat_v1(bigint, bigint, bigint) is 'Kirish nazorati jurnali (o''qish, pul yo''q). stable: /api/sb orqali GET.';

commit;
