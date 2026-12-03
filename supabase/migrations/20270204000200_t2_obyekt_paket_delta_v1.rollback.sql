-- Delta jurnalini olib tashlaydi: triggerlar, funksiyalar, jurnal jadvallari. Paket/biznes ma'lumoti o'zgarmaydi.
do $$
declare r record; v_op text;
begin
  for r in select * from (values ('public.t2_qator'),('public.t2_akt_qator'),('public.t2_akt'),('public.t2_akt_podval'),
      ('public.t2_nakrutka_podval'),('public.t2_svod_yaxlit'),('public.t2_smeta_versiya'),('public.t2_shartnoma_bog'),
      ('public.t2_nakrutka_koef'),('snapshot.qaytarish_jurnal')) v(tbl)
  loop
    if to_regclass(r.tbl) is null then continue; end if;
    foreach v_op in array array['insert','update','delete'] loop
      execute format('drop trigger if exists %I on %s', 't2_obyekt_jurnal_' || v_op, r.tbl);
    end loop;
  end loop;
end $$;
drop function if exists public.t2_obyekt_paket_delta_v1(bigint, bigint, text, text);
drop function if exists public.t2_obyekt_paket_toliq_v1(bigint, bigint);
drop function if exists public.t2_obyekt_paket_kod_v1();
drop function if exists public.t2_obyekt_jurnal_tozala_v1(integer, integer);
drop function if exists public.t2_obyekt_jurnal_qator_tr();
drop function if exists public.t2_obyekt_jurnal_akt_qator_tr();
drop function if exists public.t2_obyekt_jurnal_akt_tr();
drop function if exists public.t2_obyekt_jurnal_meta_tr();
drop function if exists public.t2_obyekt_jurnal_koef_tr();
drop function if exists public.t2_obyekt_jurnal_qaytarish_tr();
drop table if exists public.t2_obyekt_jurnal;
drop table if exists public.t2_obyekt_jurnal_chegara;
delete from public.t2_arxiv_siyosat where jadval = 't2_obyekt_jurnal';
