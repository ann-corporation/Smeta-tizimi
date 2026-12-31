-- Rollback: 20270303210200_t2_texnik_qaror_navbat_v1. Ma'lumot yozilmagan; yamalgan to'rt funksiya tanasi aynan oldingisiga qaytadi.
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_texnik_qaror_navbat_v1(bigint, bigint, text, integer, integer);
do $rb$ declare x record; d text; begin
  for x in select * from (values
    ('public.t2_akt_lifecycle_transition_v1(bigint,bigint,text,bigint,integer,uuid,text)', $s$if not found then return jsonb_build_object('ok', false, 'code', 'AKT_NOT_FOUND'); end if;
  if not public._t2_f2_doira_v1(p_kompaniya_id, p_actor_id, v_akt.obyekt_id) then return jsonb_build_object('ok', false, 'code', 'AKT_NOT_FOUND'); end if;$s$,
     $s$if not found then return jsonb_build_object('ok', false, 'code', 'AKT_NOT_FOUND'); end if;$s$),
    ('public.t2_akt_tasdiqlash_v1(bigint,bigint,integer,uuid)', $s$perform public.t2_require_permission_v2(v_akt.kompaniya_id, p_actor_id, 'f2.approve');
  if not public._t2_f2_doira_v1(v_akt.kompaniya_id, p_actor_id, v_akt.obyekt_id) then return jsonb_build_object('ok', false, 'sabab', 'yoq', 'xabar', 'Hujjat topilmadi: ' || p_akt_id); end if;$s$,
     $s$perform public.t2_require_permission_v2(v_akt.kompaniya_id, p_actor_id, 'f2.approve');$s$),
    ('public._t2_suhbat_hujjat_karta_v1(bigint,text,bigint)', $s$.holat = 'jarayonda' and v_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'bosh_muhandis', 'pto',$s$,
     $s$.holat = 'jarayonda' and v_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto',$s$),
    ('public.t2_nashr_holat_v1(text,bigint)', $s$.holat = 'jarayonda' and v_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'bosh_muhandis', 'pto',$s$,
     $s$.holat = 'jarayonda' and v_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto',$s$)
  ) v(imzo, yangi, eski) loop
    continue when to_regprocedure(x.imzo) is null;
    d := pg_get_functiondef(x.imzo::regprocedure);
    if position(x.yangi in d) > 0 then execute replace(d, x.yangi, x.eski); end if;
    if pg_get_functiondef(x.imzo::regprocedure) ~ '_t2_f2_doira_v1|bosh_muhandis' then raise exception 'ROLLBACK_TOLIQ_EMAS: %', x.imzo; end if;
  end loop;
end $rb$;
drop function if exists public._t2_f2_doira_v1(bigint, bigint, bigint);
commit;
