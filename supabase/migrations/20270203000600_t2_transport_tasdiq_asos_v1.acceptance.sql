-- Qabul sinovi: FAQAT ROLLBACK ichida. F-2 tasdiqlanganda transport asosi audit jurnaliga yoziladi; himoya o'zgarmagan; qoralamada yozuv yo'q.
begin;
do $$
declare k bigint; o bigint; rz bigint; bl bigint; m1 bigint; m2 bigint; akt bigint; n0 int; n1 int; taf text;
begin
  insert into public.t2_kompaniya (nom, kod, faol) values ('ACC TA', 'ACCTA' || floor(random() * 1e6), true) returning id into k;
  insert into public.t2_obyekt (nom, kompaniya_id) values ('_ACC_TA_', k) returning id into o;
  insert into public.t2_qator (obyekt_id, kompaniya_id, tur, nom, tartib) values (o, k, 'rz', '_ACC_RZ_', 950001) returning id into rz;
  insert into public.t2_qator (obyekt_id, kompaniya_id, ota_id, tur, nom, birlik, hajm, summa, tartib) values (o, k, rz, 'bl', '_ACC_ISH_', 'm3', 1, 0, 950002) returning id into bl;
  insert into public.t2_qator (obyekt_id, kompaniya_id, ota_id, tur, kod, nom, birlik, hajm, narx, summa, kat, tartib, transport_usul)
    values (o, k, bl, 'rs', 'С12303', 'ГПС ACC', 'm3', 100, 10, 1000, 'МАТ', 950003, 'tkm') returning id into m1;
  insert into public.t2_qator (obyekt_id, kompaniya_id, ota_id, tur, kod, nom, birlik, hajm, narx, summa, kat, tartib, transport_usul)
    values (o, k, bl, 'rs', '12304', 'ASFALT ACC', 'm3', 50, 10, 500, 'МАТ', 950004, 'narx_ichida') returning id into m2;
  insert into public.t2_qator (obyekt_id, kompaniya_id, ota_id, tur, kod, nom, birlik, hajm, narx, summa, kat, tartib, transport_manba_qator_id, transport_zichlik, transport_km)
    values (o, k, bl, 'rs', 'Т·КМ', 'ТРАНСПОРТ ACC', 'Т·КМ', 1500, 1000, 1500000, 'МАШ', 950005, m1, 1.5, 10);
  insert into public.t2_akt (obyekt_id, kompaniya_id, tur, raqam, oy, holat) values (o, k, 'f2', 'ACC-TA-1', date '2026-11-01', 'qoralama') returning id into akt;

  select count(*) into n0 from public.t2_audit_log where amal_turi = 'f2_transport_asos' and obyekt_id = o;
  if n0 <> 0 then raise exception 'ACC: TA1 qoralamada audit yozuvi bor'; end if;

  update public.t2_akt set holat = 'tasdiqlangan' where id = akt;

  select count(*) into n1 from public.t2_audit_log where amal_turi = 'f2_transport_asos' and obyekt_id = o;
  if n1 <> 1 then raise exception 'ACC: TA2 tasdiqda audit yozuvi: %', n1; end if;
  select tafsilot into taf from public.t2_audit_log where amal_turi = 'f2_transport_asos' and obyekt_id = o;
  if (taf::jsonb->>'akt_id')::bigint <> akt or (taf::jsonb->'xulosa'->>'tkm')::int <> 1 or (taf::jsonb->'xulosa'->>'narx_ichida')::int <> 1
     or jsonb_array_length(taf::jsonb->'tkm_qatorlar') <> 1 or (taf::jsonb->'tkm_qatorlar'->0->>'km')::numeric <> 10 then
    raise exception 'ACC: TA3 tafsilot mazmuni: %', taf;
  end if;

  -- TA4: takror UPDATE (holat o'zgarmagan) yangi yozuv qo'shmaydi
  -- prodda tasdiqlangan akt o'zgarmas (immutability trigger) — o'zgartirish rad etilsa ham takror yozuv bo'lmasligi tekshiriladi
  begin update public.t2_akt set raqam = 'ACC-TA-1B' where id = akt; exception when others then null; end;
  select count(*) into n1 from public.t2_audit_log where amal_turi = 'f2_transport_asos' and obyekt_id = o;
  if n1 <> 1 then raise exception 'ACC: TA4 takror yozuv: %', n1; end if;
end $$;
rollback;
