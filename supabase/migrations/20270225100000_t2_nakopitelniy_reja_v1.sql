-- 20270225100000 - NAKOPITELNIY REJA (faqat tezlik; arifmetika, yaxlitlash, chiqish JSON, imzo, ruxsat o'zgarmaydi).
-- Muammo: katta obyektda t2_nakopitelniy_v2 24-74 s. Sabab (pglite sintetik qayta tiklash): planner obyekt qatorlarini 1 ta deb baholaganda
-- (eskirgan/noaniq statistika) holat (_t2_qator_holat_v2), F-2 pre-agregat va massiv join'lari to'liq to'plam ustida join-filter'li
-- nested loop bo'lib ketadi (kvadratik/kubik). Yangi statistika bilan o'sha so'rovlar millisekundlarda ishlaydi.
-- Yechim: uchta to'plam so'rovi (holat, qatorlar, jami) davomida tranzaksiya-ichi enable_nestloop=off (hash/merge join), so'ng qiymat tiklanadi.
--   jit ham shu oraliqda off: majburiy lateral nested loop narxi disable_cost bilan JIT chegarasidan oshib, keraksiz kompilyatsiya qilinmasin.
--   Jadval o'qiydigan qator-boshi funksiyalar (t2_almashtirilgan_hajm, t2_zamena_reja_hajm) shu oraliqdan TASHQARIDA chaqiriladi
--   (ularning ichki rejasi o'zgarmasin): zamena reja hajmi endi alohida massivga bir marta hisoblanadi (sharti so'zma-so'z o'sha).
-- Usul: JONLI ta'rif (pg_get_functiondef) ichida aniq satrlar almashtiriladi; har langar aynan 1 marta bo'lishi shart (aks holda EXCEPTION).
-- Qayta qo'llash xavfsiz (belgi 'nakop_reja_v1'). Tranzaksiya buyruqlari yo'q (bitta DO = atomar; acceptance begin..rollback ichida \ir qiladi).
-- Rollback: .rollback.sql. Migratsiyani EGASI qo'llaydi.
do $mig$
declare
  d text; v_nom text[]; v_eski text[]; v_yangi text[]; i int; v_a int; v_b int; v_lateral text; v_shart text;
  v_off constant text := 'perform set_config(''enable_nestloop'', ''off'', true), set_config(''jit'', ''off'', true); ';
  v_on constant text := 'perform set_config(''enable_nestloop'', v_nl, true), set_config(''jit'', v_jit, true); ';
  v_bosh constant text := 'left join lateral (select case when ';
  v_oxir constant text := ' then public.t2_zamena_reja_hajm(q.id) end as v) zr on true';
begin
  d := pg_get_functiondef('public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)'::regprocedure);
  if position('nakop_reja_v1' in d) > 0 then return; end if;
  if position('tez_v1' in d) = 0 or position('nomalum_nol_emas_v1' in d) = 0 then
    raise exception 'NAKOP_REJA: t2_nakopitelniy_v2 ta''rifi kutilgan holatda emas (drift)';
  end if;

  -- zamena reja sharti jonli ta'rifning o'zidan olinadi (nusxa ko'chirilmaydi).
  foreach v_shart in array array[v_bosh, v_oxir] loop
    if (length(d) - length(replace(d, v_shart, ''))) / length(v_shart) <> 1 then
      raise exception 'NAKOP_REJA: drift - langar aynan 1 marta topilmadi: %', v_shart;
    end if;
  end loop;
  v_a := position(v_bosh in d);
  v_b := position(v_oxir in d);
  v_lateral := substr(d, v_a, v_b + length(v_oxir) - v_a);
  v_shart := substr(d, v_a + length(v_bosh), v_b - v_a - length(v_bosh));
  d := replace(d, v_lateral, 'left join unnest(v_zq, v_zv) as zr(id, v) on zr.id = q.id');

  v_eski := array[
    'v_aq bigint[]; v_av numeric[]; v_alm_jami numeric := 0;',
    'select array_agg(h.qator_id), array_agg(h.fakt_hajm), array_agg(h.fakt_summa),',
    'select array_agg(z.id), array_agg(z.v),',
    'or q.ota_id in (select r.replaces_line_id from public.t2_qator r where r.replaces_line_id is not null))) z;',
    'v_keyingi := v_olindi > v_lim;',
    'if v_off = 0 then',
    'if to_regclass(''public.t2_obyekt_nakrutka'') is not null then'];
  v_yangi := array[
    v_eski[1] || ' v_zq bigint[]; v_zv numeric[]; v_nl text := current_setting(''enable_nestloop''); v_jit text := current_setting(''jit''); /* nakop_reja_v1 */',
    v_off || v_eski[2],
    v_on || v_eski[3],
    v_eski[4] || E'\n  select array_agg(q.id), array_agg(public.t2_zamena_reja_hajm(q.id)) into v_zq, v_zv\n    from public.t2_qator q\n   where q.obyekt_id = p_obyekt_id and (' || v_shart || E');\n  ' || v_off,
    v_on || v_eski[5],
    v_eski[6] || ' ' || v_off,
    v_on || v_eski[7]];
  for i in 1 .. array_length(v_eski, 1) loop
    if (length(d) - length(replace(d, v_eski[i], ''))) / length(v_eski[i]) <> 1 then
      raise exception 'NAKOP_REJA: drift - langar aynan 1 marta topilmadi: %', v_eski[i];
    end if;
    d := replace(d, v_eski[i], v_yangi[i]);
  end loop;
  execute d;
end $mig$;
