-- ROLLBACK: 20270216100000_t2_pul_va_zarar_v1. Jadval yaratilmagan; faqat funksiyalar, kesh qatorlari va ikki jadvaldagi oqim triggerlari.
-- t2_sklad_harakat triggerlari QOLDIRILADI: ular 20270212004100 (foyda/zarar keshi) ga ham kerak; ortiqcha qolishi natijani o'zgartirmaydi.
begin;
drop function if exists public.t2_kesh_pul_zarar_v1(bigint, bigint);
drop function if exists public.t2_kesh_pul_qotgan_v1(bigint, bigint);
drop function if exists public._t2_pul_nazorat_versiya_v1(bigint);
drop function if exists public.t2_pul_zarar_v1(bigint, bigint);
drop function if exists public.t2_pul_qotgan_v1(bigint, bigint);
drop function if exists public._t2_pul_nazorat_obyekt_v1(bigint);
drop function if exists public._t2_pul_nazorat_ruxsat_v1(bigint, bigint);
do $$
declare r record; v_op text;
begin
  for r in select * from (values ('public.t2_ombor_narx_keyin'), ('public.t2_qarz_asos')) v(tbl) loop
    if to_regclass(r.tbl) is null then continue; end if;
    foreach v_op in array array['insert', 'update', 'delete'] loop
      execute format('drop trigger if exists %I on %s', 't2_hisob_oqim_' || v_op, r.tbl);
    end loop;
  end loop;
end $$;
delete from public.t2_hisob_kesh where tur in ('pul_qotgan', 'pul_zarar');
commit;
