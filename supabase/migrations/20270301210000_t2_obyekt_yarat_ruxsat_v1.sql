-- 20270301210000 - t2_obyekt_yarat_v1: object.write tekshiruvi fayl tartibida ham qolsin (egasi ruxsati bilan).
-- Ildiz sabab: 20261021090000 (tekshiruvsiz tana) fayl nomi bo'yicha 20261017100629 (tekshiruvli) dan KEYIN turadi.
-- Productionda tekshiruv bor - bu migratsiya u yerda HECH NARSA qilmaydi. Tekshiruv yo'q bazada qo'shadi,
-- 20270301110000 ning rahbar + oyna yaratish istisnosi saqlanadi. Langar topilmasa - rad (fail-closed).
begin;

do $mig$
declare
  d text := replace(pg_get_functiondef('public.t2_obyekt_yarat_v1(bigint,bigint,bigint,text,uuid)'::regprocedure), chr(13), '');
  v_istisno constant text := $a$= '_t2_sub_oyna_yarat_v1';$a$;
  v_if constant text := $a$if v_sub is not true and v_rol not in ('admin','superadmin','boss','director','pto') then$a$;
begin
  if d ~ 'perform\s+public\.t2_require_permission_v2\s*\([^;]*''object\.write''\s*\)' then
    return;
  end if;
  if position('t2_require_permission_v2' in d) > 0 or position('t2_permission_allowed_v2' in d) > 0
     or (length(d) - length(replace(d, v_istisno, ''))) <> length(v_istisno)
     or (length(d) - length(replace(d, v_if, ''))) <> length(v_if) then
    raise exception 'OBYEKT_YARAT_RUXSAT_DRIFT: t2_obyekt_yarat_v1 kutilgan shaklda emas';
  end if;
  d := replace(d, v_istisno, v_istisno || $b$
  if v_sub is not true then perform public.t2_require_permission_v2(p_kompaniya_id,p_actor_id,'object.write'); end if;$b$);
  d := replace(d, v_if, $b$if v_sub is not true and v_rol not in ('admin','superadmin','boss','director','pto') and not public.t2_permission_allowed_v2(p_kompaniya_id,p_actor_id,'object.write') then$b$);
  execute d;
end $mig$;

commit;
