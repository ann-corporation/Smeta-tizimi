-- Qabul: (1) yangi bo'lak xeshlari eski _jadval_bolaklar bilan aynan bir xil; (2) ikkinchi snapshot tez; (3) mcp_oldi dedupe.
set local statement_timeout = '5min';
set local lock_timeout = '20s';
create temp table _qabul(n text, qiymat text) on commit drop;
do $$
declare v_o bigint := 152; v_t bigint := 153; v_sh bigint[]; r record; v_farq int := 0; v_bolak int := 0; t0 timestamptz; v1 bigint; v2 bigint; v3 bigint;
begin
  raise notice 'boshlandi %', clock_timestamp();
  v_sh := snapshot._shartnomalar(v_o);
  for r in select j.jadval from snapshot.jadval_royxat j order by j.tartib loop
    select v_farq + count(*) filter (where e.o_xesh is distinct from y.o_xesh or e.o_soni is distinct from y.o_soni),
           v_bolak + count(*)
      into v_farq, v_bolak
      from snapshot._jadval_bolaklar(r.jadval, v_o, v_sh) e
      full join snapshot._jadval_bolaklar_iz(r.jadval, v_o, v_sh) y on y.o_bolak = e.o_bolak;
  end loop;
  insert into _qabul values ('bolak_soni', v_bolak), ('xesh_farq', v_farq);
  raise notice 'tenglik: % bolak, farq %', v_bolak, v_farq;
  if v_farq > 0 then raise exception 'QABUL: % ta bolak xeshi eski bilan mos emas', v_farq; end if;

  t0 := clock_timestamp(); v1 := snapshot.ol(v_t, 'qolda', 'qabul-1', 'qabul');
  raise notice 'ol_1 %', clock_timestamp()-t0;
  insert into _qabul values ('ol_1_ms', (extract(epoch from clock_timestamp()-t0)*1000)::int);
  t0 := clock_timestamp(); v2 := snapshot.ol(v_t, 'qolda', 'qabul-2', 'qabul');
  raise notice 'ol_2 %', clock_timestamp()-t0;
  insert into _qabul values ('ol_2_ms', (extract(epoch from clock_timestamp()-t0)*1000)::int);
  if (select umumiy_xesh from snapshot.obyekt_snapshot where id = v1) is distinct from (select umumiy_xesh from snapshot.obyekt_snapshot where id = v2) then
    raise exception 'QABUL: ketma-ket snapshot umumiy xeshi farq qildi';
  end if;
  t0 := clock_timestamp(); v3 := snapshot.ol(v_t, 'mcp_oldi', 'qabul-3', 'qabul');
  insert into _qabul values ('mcp_dedupe_ms', (extract(epoch from clock_timestamp()-t0)*1000)::int), ('dedupe_ok', (v3 = v2)::text);
  if v3 <> v2 then raise exception 'QABUL: mcp_oldi dedupe ishlamadi'; end if;
end $$;
select * from _qabul;
