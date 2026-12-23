-- Qabul (faqat o'qish): obyektlar, ruxsatlar. Migratsiyadan keyin ishga tushiriladi; hech narsa yozilmaydi.
do $$
declare f text;
begin
  if to_regclass('public.t2_juft_fakt_belgi') is null or to_regclass('public.t2_obyekt_sinonim') is null then
    raise exception 'ACCEPT: jadval yo''q';
  end if;
  foreach f in array array[
    'public.t2_kesh_pto_qarz_v1(bigint,bigint,bigint,integer)',
    'public.t2_juft_fakt_belgi_v1(bigint,bigint,bigint,bigint,bigint,text,boolean,uuid)',
    'public.t2_obyekt_sinonim_royxat_v1(bigint,bigint)',
    'public.t2_obyekt_sinonim_yoz_v1(bigint,bigint,bigint,text,bigint,uuid)']
  loop
    if to_regprocedure(f) is null then raise exception 'ACCEPT: funksiya yo''q %', f; end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then
      raise exception 'ACCEPT: ochiq ruxsat %', f;
    end if;
    if not has_function_privilege('service_role', f, 'execute') then raise exception 'ACCEPT: service_role ruxsati yo''q %', f; end if;
  end loop;
  if has_table_privilege('anon', 'public.t2_juft_fakt_belgi', 'select') or has_table_privilege('authenticated', 'public.t2_obyekt_sinonim', 'select') then
    raise exception 'ACCEPT: jadval ochiq';
  end if;
  if (public.t2_kesh_pto_qarz_v1(null, null)->>'code') is distinct from 'PARAMS' then raise exception 'ACCEPT: PARAMS'; end if;
end $$;
