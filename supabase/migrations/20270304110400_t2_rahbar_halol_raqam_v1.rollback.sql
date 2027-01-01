-- Qaytarish: ikkala yamoq olinadi (boshqa yamoqlar qoladi), yordamchilar o'chadi. Ma'lumot o'zgarmaydi: faqat o'qish funksiyalari.
do $p$
declare r record; f oid; d text; n text;
begin
  for r in select * from (values
    ('t2_rahbar_panel_v1', $a$
    || jsonb_build_object('toliqlik', public._t2_rentabellik_toliqlik_v1(p_kompaniya_id, v_ob, v_dan, v_gacha, v_f2d)) /* rahbar_halol_raqam_v1 */;$a$, ';'),
    ('t2_pul_qotgan_v1', $a$
  v_f3siz := v_f3siz || jsonb_build_object('oldindan', public._t2_pul_qotgan_oldindan_v1(p_kompaniya_id, v_ob, v_svod)) /* rahbar_halol_raqam_v1 */;$a$, '')
  ) x(fn, yamoq, asl) loop
    select p.oid into strict f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    d := replace(pg_get_functiondef(f), E'\r', '');
    continue when position('rahbar_halol_raqam_v1' in d) = 0;
    n := replace(d, r.yamoq, r.asl);
    if position('rahbar_halol_raqam_v1' in n) > 0 then raise exception '20270304110400 rollback: % yamog''i topilmadi', r.fn; end if;
    execute n;
  end loop;
end $p$;
drop function if exists public._t2_rentabellik_toliqlik_v1(bigint, bigint[], date, date, jsonb);
drop function if exists public._t2_pul_qotgan_oldindan_v1(bigint, bigint[], jsonb);
notify pgrst, 'reload schema';
