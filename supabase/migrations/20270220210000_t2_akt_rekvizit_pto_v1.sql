-- AKT REKVIZITI PTO GA: imzolangan akt raqami, imzo sanasi va skan havolasini PTO o'zi yozadi (qog'oz uning qo'lida).
-- ROL RUXSATI KENGAYADI: egasi 2026-12-24 da tasdiqladi (PR 1250; docs/IDORA_TOMONI_YOLI.md).
--
-- Faqat t2_akt_rekvizit_yoz_v1 dagi ruxsat sharti o'zgaradi:
--   financial.write bor odam — avvalgidek hamma maydon;
--   'pto' roli + f2.prepare — FAQAT raqam, imzo sanasi, skan va ularning manbasi. Qog'oz jami (ИТОГО / ВСЕГО) pul: buxgalter yoki direktorda qoladi.
-- Qolgan hamma qoida o'z joyida: faqat tasdiqlangan akt, manba majburiy, almashtirishga sabab, kelajak sana rad, versiya, audit, operation_id.
-- Akt summasi, qatorlari va holati bu funksiyada hech qachon yozilmaydi. Ta'rif amaldagisidan olinadi (matn yamog'i); qayta qo'llash zararsiz.
do $p$
declare
  d text := pg_get_functiondef('public.t2_akt_rekvizit_yoz_v1(bigint,bigint,bigint,integer,jsonb,text,uuid)'::regprocedure);
  eski constant text := '  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, ''financial.write'');';
  yangi constant text := '  -- PTO tor yo''li (20270220210000): qog''oz jami yo''q so''rov; aks holda financial.write
  if not (public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id) = ''pto'' and public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, ''f2.prepare'')
          and coalesce(jsonb_typeof(p_maydonlar) = ''object'', false)
          and coalesce(not p_maydonlar ?| array[''qogoz_itogo'', ''qogoz_itogo_daraja'', ''qogoz_itogo_manba'', ''qogoz_vsego'', ''qogoz_vsego_daraja'', ''qogoz_vsego_manba''], false)) then
    perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, ''financial.write'');
  end if;';
begin
  if position('PTO tor yo''li (20270220210000)' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, eski, ''))) <> length(eski) then raise exception 'AKT_REKVIZIT_PTO: ruxsat langari topilmadi'; end if;
  execute replace(d, eski, yangi);
end $p$;
comment on function public.t2_akt_rekvizit_yoz_v1(bigint, bigint, bigint, integer, jsonb, text, uuid) is
  'Tasdiqlangan aktga FAQAT metama''lumot yozadi (raqam, imzo sanasi, qog''oz jami + daraja, skan, har biri manbasi bilan). Akt summasi/qatori/holati o''zgarmaydi. financial.write; pto (f2.prepare) faqat raqam, sana, skan; idempotent operation_id; versiya; audit. versiya: texnik';
