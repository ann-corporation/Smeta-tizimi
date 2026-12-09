-- Acceptance: t2_f2_tafsilot natijasi work_mem 2MB (eski) va 16MB (yangi) da bir xil.
-- Faqat company 123 ning 2 ta obyekti (151, 153); BITTA tranzaksiya, oxirida ROLLBACK.
-- Hech narsa yozilmaydi; company 17 va akt №40 ga tegilmaydi.
begin;

do $$
declare
  v_o int;
  v_old text; v_new text;
  v_old_sum numeric; v_new_sum numeric;
  v_n_old bigint; v_n_new bigint;
  q text := $q$
    select md5(coalesce(string_agg(t::text, '|' order by akt_qator_id), '')),
           coalesce(sum(summa),0), count(*)
    from (select * from public.t2_f2_tafsilot
           where obyekt_id = %s and tur = 'f2' and kompaniya_id = any (array[123])
           order by akt_qator_id limit 200000) t
  $q$;
begin
  foreach v_o in array array[151, 153] loop
    perform set_config('work_mem', '2MB', true);
    execute format(q, v_o) into v_old, v_old_sum, v_n_old;
    perform set_config('work_mem', '16MB', true);
    execute format(q, v_o) into v_new, v_new_sum, v_n_new;
    if v_old is distinct from v_new or v_old_sum is distinct from v_new_sum or v_n_old <> v_n_new then
      raise exception 'obyekt %: natija farq qildi (md5 % vs %, summa % vs %)', v_o, v_old, v_new, v_old_sum, v_new_sum;
    end if;
    raise notice 'obyekt %: qator=% summa=% md5=% -- TENG', v_o, v_n_new, v_new_sum, v_new;
  end loop;
end $$;

-- Spill isboti (qo'lda): 2MB da "Sort Method: external merge Disk", 16MB da "quicksort Memory".
set local work_mem = '2MB';
explain (analyze, buffers, costs off, timing off)
  select * from public.t2_f2_tafsilot
   where obyekt_id = 151 and tur = 'f2' and kompaniya_id = any (array[123])
   order by akt_qator_id limit 200000;
set local work_mem = '16MB';
explain (analyze, buffers, costs off, timing off)
  select * from public.t2_f2_tafsilot
   where obyekt_id = 151 and tur = 'f2' and kompaniya_id = any (array[123])
   order by akt_qator_id limit 200000;

rollback;
