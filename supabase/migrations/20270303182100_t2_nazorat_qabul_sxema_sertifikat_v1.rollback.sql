-- Rollback 20270303182100: t2_nazorat_qabul_v1 dan faqat qo'shilgan bo'lak (sxema, sertifikat) olinadi, boshqa migratsiyalar o'zgartirgan satrlar qoladi. Ma'lumot o'zgarmaydi.
begin;
do $mig$
declare
  d text := pg_get_functiondef('public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer)'::regprocedure);
  v_boshi constant text := $q$,
      -- Ijro sxemasi va material sifat hujjati: FAQAT shu nazoratchiga$q$;
  v_oxiri constant text := $q$
    ) order by s.n), '[]'::jsonb) into v_q$q$;
  i integer := position(v_boshi in d);
  j integer := position(v_oxiri in d);
begin
  if position('t2_aosr_ijro_sxema' in d) > 0 then
    if i = 0 or j <= i then raise exception '20270303182100 rollback: qo''shilgan bo''lak chegarasi topilmadi'; end if;
    execute left(d, i - 1) || substr(d, j);
  end if;
end $mig$;
comment on function public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer) is null;
drop function if exists public._t2_nazorat_hujjat_yuborilgan_v1(bigint,bigint,bigint);
commit;
