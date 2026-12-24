-- RUXSAT KENGAYISHI (egasi qarori kutiladi, alohida qaytariladi): OMBORCHI prixod daftarini (Excel) o'zi import qiladi.
-- t2_sklad_markaziy_prixod_import_v1 dagi ruxsat: document.write -> warehouse.write YOKI document.write. Tekshiruvlar, miqdor va yozuv mantig'i o'zgarmaydi.
-- Boshqa yo'l bilan bir xil huquq: omborchi hozir ham bitta-bitta kirim yozadi (t2_ombor_prixod_v1, warehouse.write).
do $p$
declare f regprocedure; d text; n text;
begin
  select p.oid::regprocedure into strict f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 't2_sklad_markaziy_prixod_import_v1';
  d := pg_get_functiondef(f);
  if position('OIM-1' in d) = 0 then
    n := regexp_replace(d, '(PERFORM public\.t2_require_permission_v2\(p_kompaniya_id, p_actor_id, ''document\.write''\);)',
      '/*OIM-1*/IF NOT coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, ''warehouse.write''), false) THEN /*/OIM-1*/\1/*OIM-2*/ END IF;/*/OIM-2*/');
    if n = d then raise exception 'prixod import: ruxsat langari topilmadi'; end if;
    execute n;
  end if;
end $p$;
