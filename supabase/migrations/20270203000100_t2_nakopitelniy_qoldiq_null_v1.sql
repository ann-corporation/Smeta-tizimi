-- 20270203000100 - NAKOPITELNIY: narxsiz (smeta summasi NOMA'LUM) qatorda qoldiq_summa = NULL (0 emas).
-- PTO invariant I7b (PR #826): t2_nakopitelniy_v2 qator qoldig'ini `coalesce(q.summa, 0) - F-2 - almashtirilgan` bilan hisoblardi: narx yo'q (summa NULL)
-- qatorda qoldiq_summa = 0.00 chiqardi, t2_qator_holat (slichitelniy manbasi) esa NULL beradi. MONEY qoidasi: null = noma'lum, hech qachon 0 emas.
-- O'zgarish — FAQAT shu bitta ifoda (qator, almashtirilgan bo'lmagan va zamena-hajmsiz tarmoq): `coalesce(<smeta summa>, 0)` -> `(<smeta summa>)`;
-- NULL ushbu qatorning qoldig'iga o'tadi. JAMI (v_jami) O'ZGARMAYDI: u allaqachon mavjud konvensiyada — faqat MALUM qismlar yig'indisi
-- (sum(q.summa) NULL ni o'tkazadi) + `smeta_summa_nomalum` / `f2_summa_nomalum` hisoblagichlari; yangi bayroq/ustun QO'SHILMAYDI.
-- Imzo, qaytish ustunlari, SECURITY DEFINER, grant — o'zgarmaydi. Tanasi prod ta'rifidan (pg_get_functiondef) olinadi; yamoq aynan 1 marta topilishi shart (drift himoyasi).
-- Migratsiyani EGASI qo'llaydi. Rollback: .rollback.sql. Qabul: .acceptance.sql.
begin;

create or replace function pg_temp.rep(d text, a text, b text) returns text language plpgsql as $f$
declare n int;
begin
  n := (length(d) - length(replace(d, a, ''))) / length(a);
  if n <> 1 then raise exception 'NAKOP_NULL: yamoq topilmadi yoki takror (% marta): %', n, left(a, 90); end if;
  return replace(d, a, b);
end $f$;

do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)'::regprocedure);
  if position('nakop_null_v1' in d) > 0 then return; end if;  -- allaqachon qo'llangan

  n := pg_temp.rep(d,
    $a$else coalesce(case when zr.v is not null and q.hajm <> 0 and q.summa is not null then q.summa * zr.v / q.hajm else q.summa end, 0) end$a$,
    $b$else /* nakop_null_v1 */ (case when zr.v is not null and q.hajm <> 0 and q.summa is not null then q.summa * zr.v / q.hajm else q.summa end) end$b$);
  execute n;
end $mig$;

commit;
