-- T2-BUXGALTERIYA-S0-FIX - _t2_bux_sync: «bo'lishi kerak» summalarini jurnal aniqligiga (numeric(18,2)) yaxlitlash.
-- Muammo: jurnal numeric(18,2), manba summasi 2 xonadan ortiq bo'lsa (masalan 100.005) har sinxronda ±0.01 delta yoziladi va to'xtamaydi.
-- Yechim: FAQAT d CTE da sum(summa) -> sum(round(summa, 2)). Funksiya pg_get_functiondef orqali o'zgartiriladi (20261216200000 dagi so'nggi ta'rif),
-- marker BUX_YAXLITLASH_V1; takror yurgizish zararsiz (marker bor bo'lsa o'tkazib yuboriladi). 2 xonali summalarda natija o'zgarmaydi.
-- Prodga qo'llanmaydi (egasi qarori).
do $mig$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public._t2_bux_sync(bigint, bigint, text[], jsonb, boolean)'::regprocedure);
  if v_def like '%BUX_YAXLITLASH_V1%' then return; end if;
  if (length(v_def) - length(replace(v_def, 'sum(summa) as summa' || E'\n' || '      from d0', ''))) <> length('sum(summa) as summa' || E'\n' || '      from d0') then
    raise exception 'BUX_YAXLITLASH: kutilgan bitta moslik topilmadi (_t2_bux_sync ta''rifi o''zgargan)';
  end if;
  v_new := replace(v_def, 'sum(summa) as summa' || E'\n' || '      from d0', 'sum(round(summa, 2)) as summa /* BUX_YAXLITLASH_V1 */' || E'\n' || '      from d0');
  execute v_new;
end
$mig$;
