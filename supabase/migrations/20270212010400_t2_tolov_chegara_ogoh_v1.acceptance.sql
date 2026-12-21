-- Qabul 20270212010400. Faqat tuzilma, huquq va tana tekshiriladi (ma'lumot yozilmaydi). Oxirida ROLLBACK.
begin;
do $$
declare v_oid oid; f text; d text;
begin
  foreach f in array array['public._t2_tolov_ogoh_qur_v1(text,numeric,numeric,numeric,bigint,text)', 'public._t2_shartnoma_jami_qqs_v1(bigint)',
                           'public._t2_tolov_ogoh_v1(bigint)', 'public.t2_tolov_ogoh_v1(bigint,bigint,bigint)', 'public._t2_tomon_tolov_ogoh_v1(bigint)',
                           'public.t2_zakazchik_tolov_yoz_v1(bigint,bigint,bigint,bigint,numeric,date,text,text,uuid)',
                           'public.t2_tolov_yoz(bigint,numeric,text,date,bigint,text,uuid,bigint,text,text)'] loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'TOLOV_CHEGARA: funksiya yo''q %', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then
      raise exception 'TOLOV_CHEGARA: anon/authenticated ochiq %', f;
    end if;
  end loop;
  d := pg_get_functiondef('public.t2_zakazchik_tolov_yoz_v1(bigint,bigint,bigint,bigint,numeric,date,text,text,uuid)'::regprocedure);
  if d !~ '_t2_tomon_tolov_ogoh_v1' then raise exception 'TOLOV_CHEGARA: ogohlantirish chaqiruvi yo''q'; end if;
  d := pg_get_functiondef('public.t2_tolov_yoz(bigint,numeric,text,date,bigint,text,uuid,bigint,text,text)'::regprocedure);
  if d !~ '_t2_tolov_ogoh_v1' or d ~* 'security definer' then raise exception 'TOLOV_CHEGARA: t2_tolov_yoz ogohlantirishi yo''q yoki SECURITY DEFINER bo''lib qolgan'; end if;
  d := pg_get_functiondef('public.t2_zakazchik_tolov_yoz_v1(bigint,bigint,bigint,bigint,numeric,date,text,text,uuid)'::regprocedure);
  -- ogohlantirish rad etmaydi: yozuv o'zgarmaydi (insert tanasi eskisi bilan bir xil, 'rad' sababi qo'shilmagan)
  if d ~ 'OVERPAY|ORTIQCHA_TOLOV' then raise exception 'TOLOV_CHEGARA: rad kodi qo''shilgan'; end if;
  if (select count(*) from public.t2_tomon_tolov where yaratildi > now() - interval '1 minute') > 0 then
    raise exception 'TOLOV_CHEGARA: migratsiya paytida xabar yozilgan';
  end if;
end $$;
rollback;
