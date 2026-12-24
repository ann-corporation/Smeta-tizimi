-- FORMA 3 QORALAMASI PTO GA: PTO muhandisi Forma 3 ni o'zi tayyorlaydi, tasdiq va ESF buxgalter yoki direktorda qoladi.
-- ROL RUXSATI KENGAYADI: egasi 2026-12-24 da tasdiqladi (PR 1250; docs/IDORA_TOMONI_YOLI.md).
--
-- Faqat bitta o'zgarish: t2_forma3_yarat_v1 rol ro'yxatiga 'pto' qo'shiladi. Bu funksiya har doim holat='qoralama' yozadi va summani
-- tasdiqlangan F-2 lardan O'ZI hisoblaydi: summa yuborib bo'lmaydi. Qayta hisoblash (t2_forma3_qayta_hisobla_v1), dastlabki hisob,
-- ESF holati (t2_forma3_esf_holat_v1) va to'lov funksiyalari TEGILMAYDI: PTO uchun ular avvalgidek yopiq.
-- Ta'rif amaldagisidan olinadi (matn yamog'i), qayta qo'llash zararsiz; grantlar o'zgarmaydi.
do $p$
declare
  d text := pg_get_functiondef('public.t2_forma3_yarat_v1(bigint,bigint,bigint,bigint,date,date,bigint[],text,uuid)'::regprocedure);
  eski constant text := 'if v_rol not in (''boss'',''superadmin'',''rahbar'',''bugalter'') then';
  yangi constant text := 'if v_rol not in (''boss'',''superadmin'',''rahbar'',''bugalter'',''pto'') then';
begin
  if position(yangi in d) > 0 then return; end if;
  if (length(d) - length(replace(d, eski, ''))) <> length(eski) then raise exception 'FORMA3_PTO: rol tekshiruvi langari topilmadi'; end if;
  execute replace(d, eski, yangi);
end $p$;
