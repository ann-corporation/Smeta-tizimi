-- Rollback: marker olib tashlanadi, sum(round(summa, 2)) -> sum(summa) (20261216200000 ta'rifi).
do $mig$
declare v_def text; v_old text;
begin
  v_def := pg_get_functiondef('public._t2_bux_sync(bigint, bigint, text[], jsonb, boolean)'::regprocedure);
  if v_def not like '%BUX_YAXLITLASH_V1%' then return; end if;
  v_old := replace(v_def, 'sum(round(summa, 2)) as summa /* BUX_YAXLITLASH_V1 */', 'sum(summa) as summa');
  if v_old like '%BUX_YAXLITLASH_V1%' then raise exception 'BUX_YAXLITLASH rollback: marker topilmadi'; end if;
  execute v_old;
end
$mig$;
