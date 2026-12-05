-- ACCEPTANCE: 20270204000700_t2_bux_pul_yadro_v1. BEGIN..ROLLBACK, faqat sintetik sonlar (haqiqiy summa yo'q).
-- Tekshiradi: yadro round() va ::numeric(18,2) bilan bir xil natija beradi; NULL -> NULL; bol sukut 1.
begin;

do $acc$
declare r record; n integer := 0;
begin
  for r in select a, b, c from (values (3.333::numeric, 7.77::numeric, 1::numeric), (1.005, 1, 1), (-2.345, 1, 1), (12345.678, 13.5, 100),
                                       (1000, 2, 36), (0.125, 0.1, 1), (10, 1, 3)) v(a, b, c) loop
    if public._t2_bux_pul_v1(r.a, r.b, r.c) is distinct from round(r.a * r.b / r.c, 2) then raise exception 'YADRO_ROUND_FARQ %', r; end if;
    if public._t2_bux_pul_v1(r.a, r.b, r.c) is distinct from (r.a * r.b / r.c)::numeric(18, 2) then raise exception 'YADRO_CAST_FARQ %', r; end if;
    n := n + 1;
  end loop;
  if public._t2_bux_pul_v1(null, 5) is not null or public._t2_bux_pul_v1(5, null) is not null or public._t2_bux_pul_v1(5, 5, null) is not null then
    raise exception 'NULL_0_BOLDI';
  end if;
  if public._t2_bux_pul_v1(2.5, 4) <> 10.00 then raise exception 'BOL_SUKUT'; end if;
  raise notice 'bux pul yadrosi: % holat OK', n;
end $acc$;

rollback;
