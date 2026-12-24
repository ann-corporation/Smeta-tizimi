-- Orqaga qaytarish: 20270220200000. Rol ro'yxatidan 'pto' olinadi. PTO yaratgan qoralamalar saqlanib qoladi (yozuv o'chirilmaydi).
do $p$
declare
  d text := pg_get_functiondef('public.t2_forma3_yarat_v1(bigint,bigint,bigint,bigint,date,date,bigint[],text,uuid)'::regprocedure);
  yangi constant text := 'if v_rol not in (''boss'',''superadmin'',''rahbar'',''bugalter'',''pto'') then';
begin
  if position(yangi in d) > 0 then
    execute replace(d, yangi, 'if v_rol not in (''boss'',''superadmin'',''rahbar'',''bugalter'') then');
  end if;
end $p$;
