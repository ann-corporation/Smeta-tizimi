-- Acceptance 20270204000600_t2_transport_toliq_v1: FAQAT ROLLBACK ichida, sintetik. Real bazada yurgizilmagan.
begin;
do $$
declare k bigint; o bigint; bl bigint; m1 bigint; m2 bigint; a_ bigint; ex0 numeric; ex1 numeric;
begin
  if not public._t2_transport_tashish_v1('bl', 'Е310-0101', null) or not public._t2_transport_tashish_v1('bl', '', 'Автовозка щебня')
     or public._t2_transport_tashish_v1('rz', '', 'Перевозка') or public._t2_transport_tashish_v1('bl', '', 'Транспортные расходы на привозные материалы') then
    raise exception 'ACC: perevozka namunasi';
  end if;
  insert into public.t2_kompaniya (nom, kod, faol) values ('ACC TT', 'ACCTT' || floor(random() * 1e6), true) returning id into k;
  insert into public.t2_obyekt (nom, kompaniya_id) values ('_ACC_TT_', k) returning id into o;
  insert into public.t2_qator (obyekt_id, kompaniya_id, tur, kod, nom, birlik, hajm, narx, summa, kat, tartib)
    values (o, k, 'bl', 'Е310-0101', 'Перевозка щебня', 'т', 1, 0, 0, null, 950001) returning id into bl;
  insert into public.t2_qator (obyekt_id, kompaniya_id, tur, kod, nom, birlik, hajm, narx, summa, kat, tartib)
    values (o, k, 'rs', '12101', 'Щебень ACC', 'm3', 10, 100, 1000, 'МАТ', 950002) returning id into m1;
  insert into public.t2_qator (obyekt_id, kompaniya_id, tur, kod, nom, birlik, hajm, narx, summa, kat, tartib)
    values (o, k, 'rs', '11001', 'Бетон ACC', 'm3', 10, 100, 1000, 'МАТ', 950003) returning id into m2;
  select (agg->>'tr_ex_mat')::numeric into ex0 from public._t2_summa_agg_v1(array[o], 'smeta', null, null, null, null, null);
  update public.t2_qator set transport_usul = 'ish', transport_ish_qator_id = bl where id = m1;
  select (agg->>'tr_ex_mat')::numeric into ex1 from public._t2_summa_agg_v1(array[o], 'smeta', null, null, null, null, null);
  if ex0 <> 0 or ex1 <> 1000 then raise exception 'ACC: tr_ex_mat % -> %', ex0, ex1; end if;
  begin
    update public.t2_qator set transport_usul = 'ish', transport_ish_qator_id = m2 where id = m2;
    raise exception 'ACC: perevozka bo''lmagan qator qabul qilindi';
  exception when check_violation then null; end;
end $$;
rollback;
select 'acceptance OK' natija;
