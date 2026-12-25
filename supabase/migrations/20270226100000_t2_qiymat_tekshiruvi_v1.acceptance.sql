-- Faqat o'qiydi: funksiya/trigger joyida va sof tekshiruvchi kutilgan javobni beradi. Ma'lumot yozmaydi.
do $acc$
declare v jsonb;
begin
  v := public._t2_lab_olchov_tekshir('beton_kub', 'mos', '{"olchangan_mpa":"20,1","talab_mpa":"25","yosh_kun":"28"}'::jsonb, null);
  if v->>'code' is distinct from 'LAB_NATIJA_ZID' then raise exception 'ACC: talabdan past natija «mos» o''tdi: %', v; end if;
  v := public._t2_lab_olchov_tekshir('beton_kub', 'mos', '{"olchangan_mpa":"25","talab_mpa":"25","yosh_kun":"28","quyma_sana":"2026-01-01"}'::jsonb, date '2026-01-29');
  if v is not null then raise exception 'ACC: to''g''ri natija rad etildi: %', v; end if;
  if public._t2_lab_olchov_tekshir('beton_kub', 'mos_emas', '{"olchangan_mpa":"99999","talab_mpa":"25","yosh_kun":"28"}'::jsonb, null)->>'code' is distinct from 'LAB_QIYMAT' then
    raise exception 'ACC: me''yordan tashqari qiymat o''tdi'; end if;
  if position('FAYL_KERAK' in pg_get_functiondef('public.t2_chizma_revizya_yarat_v1(bigint,bigint,bigint,bigint,text,text,uuid)'::regprocedure)) = 0 then raise exception 'ACC: faylsiz revizya tekshiruvi yo''q'; end if;
  if position('NARX_NOTOGRI' in pg_get_functiondef('public.t2_narx_manba_yoz_v1(bigint,jsonb,jsonb,text,bigint,integer,uuid,text)'::regprocedure)) = 0 then raise exception 'ACC: narx manbasi tekshiruvi yo''q'; end if;
  if position('_t2_lab_olchov_tekshir' in pg_get_functiondef('public.t2_lab_sorov_natija_v1(bigint,bigint,bigint,integer,jsonb,bigint[])'::regprocedure)) = 0 then raise exception 'ACC: lab tekshiruvi ulanmagan'; end if;
  if not exists (select 1 from pg_trigger where tgname = 't2_birja_taklif_narx_qorovul' and tgrelid = 'public.t2_birja_taklif'::regclass) then raise exception 'ACC: taklif narx triggeri yo''q'; end if;
  if has_function_privilege('anon', 'public._t2_lab_olchov_tekshir(text,text,jsonb,date)', 'execute') then raise exception 'ACC: anon yordamchini chaqira oladi'; end if;
end $acc$;
