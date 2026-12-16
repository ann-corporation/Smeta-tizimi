-- Qabul 20270212003600. Faqat tuzilma va huquqlar (ma'lumot yozilmaydi, psql o'zgaruvchisi yo'q). Oxirida ROLLBACK.
begin;
do $$
declare v_oid oid; f text;
begin
  foreach f in array array['public.t2_audit_jurnal_v1(bigint,bigint,bigint,text,text,text,timestamptz,timestamptz,integer,timestamptz,bigint)',
                          'public._t2_audit_matn_v1(text,text)', 'public._t2_audit_son_v1(jsonb,text)'] loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'AUDIT_JURNAL: funksiya yo''q %', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then raise exception 'AUDIT_JURNAL: anon/authenticated ochiq %', f; end if;
  end loop;
  if not has_function_privilege('service_role', to_regprocedure('public.t2_audit_jurnal_v1(bigint,bigint,bigint,text,text,text,timestamptz,timestamptz,integer,timestamptz,bigint)'), 'execute') then
    raise exception 'AUDIT_JURNAL: service_role yopiq';
  end if;
  if to_regclass('public.t2_audit_log_komp_vaqt_idx') is null then raise exception 'AUDIT_JURNAL: (kompaniya_id, yaratilgan_vaqt) indeksi yo''q (20270212004900 qo''llanmagan)'; end if;
  -- Faqat o'qiydi: insert/update/delete yo'q.
  if pg_get_functiondef('public.t2_audit_jurnal_v1(bigint,bigint,bigint,text,text,text,timestamptz,timestamptz,integer,timestamptz,bigint)'::regprocedure) ~* '\m(insert into|update public|delete from)' then
    raise exception 'AUDIT_JURNAL: funksiya yozadi';
  end if;
  -- Sir ustunlari (parol/token) chiqarilmaydi.
  if pg_get_functiondef('public.t2_audit_jurnal_v1(bigint,bigint,bigint,text,text,text,timestamptz,timestamptz,integer,timestamptz,bigint)'::regprocedure) ~* 'parol_hash|google_sub' then
    raise exception 'AUDIT_JURNAL: maxfiy ustun tegilgan';
  end if;
end $$;
rollback;
