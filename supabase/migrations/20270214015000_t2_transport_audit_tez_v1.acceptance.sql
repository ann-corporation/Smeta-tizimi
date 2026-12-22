-- Acceptance (faqat o'qish): yangi shakl qo'llangan.
do $$
begin
  if position('join juft on juft.id = mt.id' in pg_get_functiondef('public._t2_qator_transport_xato_v1(bigint)'::regprocedure)) = 0 then
    raise exception 'FAIL: transport audit eski shaklda';
  end if;
end $$;
