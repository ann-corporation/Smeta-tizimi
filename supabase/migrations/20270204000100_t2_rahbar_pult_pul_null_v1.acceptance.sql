-- Acceptance 20270204000100: haqiqiy ma'lumot, BEGIN..ROLLBACK. Forward fayldan KEYIN. Kutiladi: bad = 0.
begin;
-- 1) Pult ishlaydi, yangi maydon bor, 'xavfli' har elementida pul_tasiri_nomalum bayrog'i bor.
do $t$
declare r record; v jsonb; v_ok boolean := false;
begin
  for r in select a.kompaniya_id, a.foydalanuvchi_id from public.t2_azolik a where a.holat = 'faol' order by a.kompaniya_id, a.id limit 30 loop
    begin
      v := public.t2_rahbar_pult_v1(r.kompaniya_id, r.foydalanuvchi_id);
      if (v->>'ok') = 'true' and v ? 'xavfli_pul_nomalum'
         and not exists (select 1 from jsonb_array_elements(v->'xavfli') x where not (x ? 'pul_tasiri_nomalum'))
         and (v->>'xavfli_pul_nomalum')::int = (select count(*) from jsonb_array_elements(v->'xavfli') x where x->'pul_tasiri' = 'null'::jsonb) then
        v_ok := true; exit;
      end if;
    exception when others then null;
    end;
  end loop;
  create temp table _ac_pn on commit drop as select case when v_ok then 0 else 1 end as bad;
end $t$;
select 'rahbar_pult_pul_nomalum' as tekshiruv, bad from _ac_pn;
rollback;
