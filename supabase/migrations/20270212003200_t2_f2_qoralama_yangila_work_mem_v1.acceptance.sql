-- Acceptance: t2_f2_qoralama_yangila_v1 natijasi work_mem sozlamasi bilan va usiz bir xil.
-- BITTA tranzaksiya, oxirida ROLLBACK; faqat 1 ta kichik akt (id 1666, 7 qator, kompaniya 123). Hech narsa yozilmaydi.
-- Eski = sozlamasiz (reset), yangi = migratsiyadagi sozlama. 'versiya' ikkala chaqiruvda har safar +1 bo'lgani uchun taqqoslashda tashlanadi.
begin;

do $$
declare
  f constant regprocedure := 'public.t2_f2_qoralama_yangila_v1(bigint,bigint,bigint,integer,jsonb,uuid,text)'::regprocedure;
  v_pl jsonb; v_old jsonb; v_new jsonb;
begin
  select jsonb_agg(jsonb_build_object('qator_id', qator_id, 'certified_quantity', certified_quantity + 1,
           'certified_unit_price', certified_unit_price, 'certified_amount', (certified_quantity + 1) * certified_unit_price,
           'price_intentionally_absent', provenance_status = 'price_intentionally_absent', 'izoh', izoh,
           'raw_snapshot', raw_snapshot, 'certified_source_hash', certified_source_hash) order by id)
    into v_pl from public.t2_akt_qator where akt_id = 1666;

  execute 'alter function public.t2_f2_qoralama_yangila_v1(bigint,bigint,bigint,integer,jsonb,uuid,text) reset work_mem';
  v_old := public.t2_f2_qoralama_yangila_v1(183, 123, 1666, (select versiya from public.t2_akt where id = 1666), v_pl, gen_random_uuid());

  execute 'alter function public.t2_f2_qoralama_yangila_v1(bigint,bigint,bigint,integer,jsonb,uuid,text) set work_mem = ''16MB''';
  v_new := public.t2_f2_qoralama_yangila_v1(183, 123, 1666, (select versiya from public.t2_akt where id = 1666), v_pl, gen_random_uuid());

  if (select proconfig from pg_proc where oid = f) is null or not exists (select 1 from pg_proc p, unnest(p.proconfig) c where p.oid = f and c = 'work_mem=16MB') then
    raise exception 'work_mem=16MB funksiya sozlamasida yo''q';
  end if;
  if (v_old - 'versiya' - 'resurs_tushgan') is distinct from (v_new - 'versiya' - 'resurs_tushgan') then
    raise exception 'natija farq qildi: % vs %', v_old, v_new;
  end if;
  raise notice 'akt 1666: natija bir xil (ok=%, qator_soni=%) -- TENG', v_new->>'ok', v_new->>'qator_soni';
end $$;

rollback;
