-- 20270304130000 rollback: navbat yadrosining yamalgan satri qaytadi. Berilgan topshiriqlar (t2_topshiriq) o'z joyida qoladi.
-- Bayon jadvallari faqat BO'SH bo'lsa o'chadi: yozilgan bayon yo'qolmaydi.
do $do$
declare f regprocedure; d text; v_bosh boolean := true;
  v_eski constant text := $q$return jsonb_build_object('ok', true, 'qatorlar', v_qator, 'jami', v_jami, 'oqilmagan', v_oqilmagan);$q$;
  v_yangi constant text := $q$return public._t2_planyorka_navbat_v1(jsonb_build_object('ok', true, 'qatorlar', v_qator, 'jami', v_jami, 'oqilmagan', v_oqilmagan), p_kompaniya_id, p_actor_id, p_offset, p_obyekt_id);$q$;
begin
  f := to_regprocedure('public._t2_kutilmoqda_asos(bigint,bigint,integer,integer,bigint)');
  if f is not null then
    d := pg_get_functiondef(f);
    if position(v_yangi in d) > 0 then execute replace(d, v_yangi, v_eski);
    elsif position('_t2_planyorka_navbat_v1' in d) > 0 then raise exception 'KUTILMAGAN_TANA: _t2_kutilmoqda_asos'; end if;
  end if;
  if to_regclass('public.t2_planyorka') is not null then execute 'select not exists (select 1 from public.t2_planyorka)' into v_bosh; end if;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 't2\_planyorka%' or p.proname like '\_t2\_planyorka%') loop
    execute format('drop function %s', f);
  end loop;
  if v_bosh then
    drop table if exists public.t2_planyorka_band; drop table if exists public.t2_planyorka_tomon; drop table if exists public.t2_planyorka;
  else
    raise notice 't2_planyorka da yozuv bor: jadvallar saqlandi';
  end if;
end $do$;
