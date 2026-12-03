-- Rollback: 20270203000100_t2_nakopitelniy_qoldiq_null_v1. Narxsiz qatorda qoldiq_summa yana coalesce(...,0) (eski xulq) ga qaytadi.
-- Imzo/SECURITY DEFINER/grant o'zgarmaydi. Yamoq aynan 1 marta topilishi shart.
begin;

create or replace function pg_temp.rep(d text, a text, b text) returns text language plpgsql as $f$
declare n int;
begin
  n := (length(d) - length(replace(d, a, ''))) / length(a);
  if n <> 1 then raise exception 'NAKOP_NULL_ROLLBACK: yamoq topilmadi yoki takror (% marta): %', n, left(a, 90); end if;
  return replace(d, a, b);
end $f$;

do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)'::regprocedure);
  if position('nakop_null_v1' in d) = 0 then return; end if;  -- qo'llanmagan

  n := pg_temp.rep(d,
    $a$else /* nakop_null_v1 */ (case when zr.v is not null and q.hajm <> 0 and q.summa is not null then q.summa * zr.v / q.hajm else q.summa end) end$a$,
    $b$else coalesce(case when zr.v is not null and q.hajm <> 0 and q.summa is not null then q.summa * zr.v / q.hajm else q.summa end, 0) end$b$);
  execute n;
end $mig$;

commit;
