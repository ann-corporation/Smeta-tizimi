-- Qabul (BEGIN..ROLLBACK, sintetik): 20270203000100_t2_nakopitelniy_qoldiq_null_v1 qo'llangandan KEYIN. Hech narsa saqlanmaydi.
begin;
do $test$
declare c bigint; a bigint; o bigint; rz bigint; q_malum bigint; q_nol bigint; f2 bigint; r jsonb; rm jsonb; rn jsonb; j jsonb;
begin
  insert into public.t2_kompaniya(nom,kod) values('_TEST_NAKNULL_',gen_random_uuid()::text) returning id into c;
  insert into public.t2_foydalanuvchi(login) values('_TEST_NAKNULL_'||gen_random_uuid()) returning id into a;
  insert into public.t2_azolik(foydalanuvchi_id,kompaniya_id,rol) values(a,c,'pto');
  insert into public.t2_obyekt(nom,kompaniya_id) values('_TEST_NAKNULL_',c) returning id into o;
  insert into public.t2_qator(obyekt_id,kompaniya_id,tur,nom,tartib) values(o,c,'rz','_TEST_NAKNULL_rz',1) returning id into rz;
  -- malum narxli qator (summa 1000) va narxsiz qator (summa NULL, hajm 10)
  insert into public.t2_qator(obyekt_id,kompaniya_id,ota_id,tur,nom,birlik,hajm,narx,summa,tartib) values(o,c,rz,'mat','_TEST_NAKNULL_malum','m3',10,100,1000,2) returning id into q_malum;
  insert into public.t2_qator(obyekt_id,kompaniya_id,ota_id,tur,nom,birlik,hajm,narx,summa,tartib) values(o,c,rz,'mat','_TEST_NAKNULL_narxsiz','dona',10,null,null,3) returning id into q_nol;
  insert into public.t2_akt(obyekt_id,tur,oy,holat) values(o,'f2','2026-10-01','qoralama') returning id into f2;
  insert into public.t2_akt_qator(akt_id,qator_id,obyekt_id,hajm,narx,summa) values(f2,q_malum,o,4,100,400);
  insert into public.t2_akt_qator(akt_id,qator_id,obyekt_id,hajm,narx,summa) values(f2,q_nol,o,3,null,null);
  update public.t2_akt set holat='tasdiqlangan' where id=f2;
  r := public.t2_nakopitelniy_v2(o, a);
  j := r->'jami';
  select e into rm from jsonb_array_elements(r->'qatorlar') e where (e->>'qator_id')::bigint = q_malum;
  select e into rn from jsonb_array_elements(r->'qatorlar') e where (e->>'qator_id')::bigint = q_nol;
  -- A) malum qator o'zgarmagan: 1000 - 400 = 600
  if (rm->>'qoldiq_summa')::numeric <> 600 then raise exception 'A1: malum qator qoldig''i 600 emas: %', rm; end if;
  -- B) narxsiz qator: qoldiq_summa NULL (0 emas), hajm qoldig'i esa malum (10 - 3 = 7)
  if jsonb_typeof(rn->'qoldiq_summa') <> 'null' then raise exception 'B1: narxsiz qator qoldiq_summa NULL emas: %', rn; end if;
  if (rn->>'qoldiq_hajm')::numeric <> 7 then raise exception 'B2: narxsiz qator qoldiq_hajm 7 emas: %', rn; end if;
  -- C) jami O'ZGARMAGAN: faqat malum qismlar (1000 - 400 = 600), narxsiz qator soni hisoblagichda
  if (j->>'qoldiq_summa')::numeric <> 600 then raise exception 'C1: jami qoldiq_summa 600 emas: %', j; end if;
  if (j->>'smeta_summa_nomalum')::int <> 1 then raise exception 'C2: smeta_summa_nomalum 1 emas: %', j; end if;
  -- D) t2_qator_holat bilan bir xil
  if (select h.qoldiq_summa from public.t2_qator_holat h where h.qator_id = q_nol) is not null then raise exception 'D1: holat qoldiq_summa NULL emas'; end if;
  raise notice 'NAKOPITELNIY_QOLDIQ_NULL_V1 ACC: ok';
end $test$;
rollback;
