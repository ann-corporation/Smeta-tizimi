-- ACCEPTANCE: 20270204001400 (buxgalteriya S7: QQS/ESF holati) - 20261126500000/100 qo'llangan bazada; BEGIN..ROLLBACK, FAQAT sintetik fixture.
-- Tekshiradi: ustunlar + CHECK, ESF yozish (validatsiya, idempotent), xavf/to'lov bo'yicha tasnif, tasnif jami = QQS reyestri (t2_bux_nds_v1), izolyatsiya.
begin;
set local statement_timeout = '120s';
do $acc$
declare
  ka bigint; kb bigint; ua bigint; ub bigint; sh bigint; a1 bigint; a2 bigint; r jsonb; reg jsonb; n numeric; v_op uuid := gen_random_uuid();
begin
  insert into public.t2_kompaniya (nom, kod, faol) values ('_TEST_BUXS7_A_', gen_random_uuid()::text, true) returning id into ka;
  insert into public.t2_kompaniya (nom, kod, faol) values ('_TEST_BUXS7_B_', gen_random_uuid()::text, true) returning id into kb;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('ts7_a_' || ka, 'bugalter A', 'faol') returning id into ua;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('ts7_b_' || ka, 'bugalter B', 'faol') returning id into ub;
  insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (ua, ka, 'bugalter', 'faol'), (ub, kb, 'bugalter', 'faol');
  perform public.t2_bux_boshlash_v1(ua, ka, gen_random_uuid());
  set local session_replication_role = replica;
  insert into public.t2_shartnoma (kompaniya_id, raqam, asosiy, turi, taraf) values (ka, 'S7-1', false, 'Yetkazib berish', 'TEST YETKAZUVCHI') returning id into sh;
  insert into public.t2_qarz_asos (kompaniya_id, shartnoma_id, tur, hujjat_raqam, sana, summa) values (ka, sh, 'yetkazib_berish', 'S7-N1', current_date, 1120) returning id into a1;
  insert into public.t2_qarz_asos (kompaniya_id, shartnoma_id, tur, hujjat_raqam, sana, summa) values (ka, sh, 'yetkazib_berish', 'S7-N2', current_date, 2240) returning id into a2;
  insert into public.t2_bux_provodka (kompaniya_id, sana, dt_kod, kt_kod, summa, shartnoma_id, manba_tur, manba_id, qism, tur) values
    (ka, current_date, '1010', '6010', 1000, sh, 'qarz_yetkazish', a1, 'asosiy', 'avto'), (ka, current_date, '4410', '6010', 120, sh, 'qarz_yetkazish', a1, 'nds_xarid', 'avto'),
    (ka, current_date, '1010', '6010', 2000, sh, 'qarz_yetkazish', a2, 'asosiy', 'avto'), (ka, current_date, '4410', '6010', 240, sh, 'qarz_yetkazish', a2, 'nds_xarid', 'avto');
  set local session_replication_role = origin;

  r := public.t2_bux_qqs_esf_yoz_v1(ua, ka, a1, 'E1', current_date, 'past', 'qabul', null, v_op);
  if (r->>'ok')::boolean is not true then raise exception 'ACC S7: yozish %', r; end if;
  if public.t2_bux_qqs_esf_yoz_v1(ua, ka, a1, 'X', null, 'yuqori', 'qabul', null, v_op) <> r then raise exception 'ACC S7: idempotent emas'; end if;
  r := public.t2_bux_qqs_esf_yoz_v1(ua, ka, a2, 'E2', current_date, 'yuqori', 'qabul', null, gen_random_uuid());
  if (r->>'ok')::boolean is not true then raise exception 'ACC S7: yozish 2 %', r; end if;
  if (public.t2_bux_qqs_esf_yoz_v1(ua, ka, a2, null, null, 'zzz', 'qabul', null, gen_random_uuid()))->>'code' <> 'ESF_XAVF_INVALID' then raise exception 'ACC S7: xavf tekshiruvi'; end if;

  r := public.t2_bux_qqs_holat_v1(ka, ua, date_trunc('month', current_date)::date, current_date);
  if (r->'xarid_jami'->'tan_olingan'->>'nds')::numeric <> 120 or (r->'xarid_jami'->'tolov_kutilmoqda'->>'nds')::numeric <> 240 then raise exception 'ACC S7: tasnif %', r->'xarid_jami'; end if;
  reg := public.t2_bux_nds_v1(ka, ua, date_trunc('month', current_date)::date, current_date);
  select coalesce(sum((z->>'nds')::numeric), 0) into n from jsonb_array_elements(reg->'xarid') z;
  if n <> (r->>'xarid_nds_reyestr')::numeric or n <> 360 then raise exception 'ACC S7: reyestr farqi % vs %', n, r->>'xarid_nds_reyestr'; end if;
  begin perform public.t2_bux_qqs_holat_v1(ka, ub, null, null); raise exception 'ACC S7: izolyatsiya buzildi';
  exception when sqlstate '42501' then null; end;
  raise exception 'ACC S7 OK (rollback uchun)';
end $acc$;
rollback;
