-- Har qator ok = true bo'lishi kerak (faqat o'qish, biznes qatori o'qilmaydi).
select 'daraxt: moliya o''qishi yetadi' as nom, position('''financial.read''' in p.prosrc) > 0 and position('t2_azolik_ruxsat_qoshimcha' in p.prosrc) > 0 and position('_t2_obyekt_doira_ok' in p.prosrc) > 0 as ok
  from pg_proc p where p.proname = 't2_kesh_iyerarxiya_v1' and p.pronamespace = 'public'::regnamespace
union all select 'brigada tarkibi: tabel yozadigan ham o''qiydi', position('p_bolim is distinct from ''brigadalar''' in p.prosrc) > 0 from pg_proc p where p.proname = 't2_maydon_ol_v1' and p.pronamespace = 'public'::regnamespace
union all select p.proname || ' tashqariga yopiq', not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')
  from pg_proc p where p.proname in ('t2_kesh_iyerarxiya_v1', 't2_maydon_ol_v1') and p.pronamespace = 'public'::regnamespace;
