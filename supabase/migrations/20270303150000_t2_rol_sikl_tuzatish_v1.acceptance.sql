-- ACCEPTANCE 20270303150000_t2_rol_sikl_tuzatish_v1: hamma qator ok = true bo'lishi shart (faqat katalog o'qiladi).
with b(fn, belgi) as (values ('t2_ombor_tuzat_v1', 'ombor_tuzat_narx:'), ('t2_ombor_tuzat_v1', 'OPERATION_ID_CONFLICT'), ('t2_zayavka_xarid_oldim_v1', 'keldi_miqdor'), ('t2_zayavka_navbatim_v1', 'x.keldi_miqdor'), ('t2_aosr_yoz_v2', '''TASDIQLANGAN'''), ('t2_aosr_yoz', '''TASDIQLANGAN'''), ('t2_nakrutka_koef_saqla_v1', 'where p_shartnoma_id is null'), ('t2_f2_qoralama_preview_v1', '_t2_f2_takror_xato'), ('t2_tolov_tahrir', 'SUMMA_MANFIY'), ('t2_faktura_yoz', 'OPERATION_ID_BAND'), ('t2_nazorat_tekshiruv_yoz_v1', 'TEKSHIRUV_ROL')),
p as (select b.fn, b.belgi, pr.oid, pr.prosrc, pr.prosecdef from b left join pg_proc pr on pr.proname = b.fn and pr.pronamespace = 'public'::regnamespace)
select 'yama: ' || fn || ' / ' || belgi as nom, count(oid)::int as tekshirilgan, count(oid) = 1 and bool_and(position(belgi in prosrc) > 0) as ok from p group by fn, belgi
union all select 'anon yopiq', count(*)::int, bool_and(not has_function_privilege('anon', oid, 'execute')) from p where oid is not null
union all select 'service_role ochiq', count(*)::int, bool_and(has_function_privilege('service_role', oid, 'execute')) from p where oid is not null
order by 1;
