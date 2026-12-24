-- Orqaga qaytarish: 20270220210000. Ruxsat sharti yana faqat financial.write; yozilgan rekvizitlar saqlanib qoladi.
do $p$
declare
  d text := pg_get_functiondef('public.t2_akt_rekvizit_yoz_v1(bigint,bigint,bigint,integer,jsonb,text,uuid)'::regprocedure);
  n text;
begin
  if position('PTO tor yo''li (20270220210000)' in d) = 0 then return; end if;
  n := regexp_replace(d, '  -- PTO tor yo''li \(20270220210000\).*?  end if;', '  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, ''financial.write'');');
  if position('f2.prepare' in n) > 0 or position('''financial.write'');' in n) = 0 then raise exception 'AKT_REKVIZIT_PTO rollback: langar topilmadi'; end if;
  execute n;
end $p$;
comment on function public.t2_akt_rekvizit_yoz_v1(bigint, bigint, bigint, integer, jsonb, text, uuid) is
  'Tasdiqlangan aktga FAQAT metama''lumot yozadi (raqam, imzo sanasi, qog''oz jami + daraja, skan, har biri manbasi bilan). Akt summasi/qatori/holati o''zgarmaydi. financial.write; idempotent operation_id; versiya; audit. versiya: texnik';
