-- Acceptance: 20270212010800_t2_ai_ochirgich_v1 (AI o'chirgich). Faqat o'qiydi (yozuv YO'Q); noto'g'ri bo'lsa xato ko'taradi.
do $$
begin
  if to_regclass('public.t2_ai_ochirgich_platforma') is null or to_regclass('public.t2_ai_ochirgich_jurnal') is null then raise exception 'ACCEPT: o''chirgich jadvallari yoq'; end if;
  if (select count(*) from public.t2_ai_ochirgich_platforma) <> 1 then raise exception 'ACCEPT: platforma qatori bitta bo''lishi kerak'; end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_agent_kompaniya_sozlama' and column_name = 'ochirish_sabab')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_agent_kompaniya_sozlama' and column_name = 'ochirgan_actor_id')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_agent_kompaniya_sozlama' and column_name = 'ochirilgan_vaqt') then
    raise exception 'ACCEPT: kompaniya sozlamasida kim/qachon/sabab yoq';
  end if;
  -- qopqoq: sarf tekshiruvi o'chirgichni o'qiydi (yagona yo'l)
  if position('t2_ai_ochirgich_platforma' in pg_get_functiondef('public.t2_agent_sarf_tekshir_v1(bigint,bigint)'::regprocedure)) = 0
     or position('PLATFORMA_AI_OCHIQ' in pg_get_functiondef('public.t2_agent_sarf_tekshir_v1(bigint,bigint)'::regprocedure)) = 0 then raise exception 'ACCEPT: sarf tekshiruvi o''chirgichni o''qimaydi'; end if;
  -- eski saqlash AI bayrog'ini sababsiz o'zgartirmaydi
  if position('SABAB_KERAK' in pg_get_functiondef('public.t2_agent_kompaniya_sozlama_saqla_v1(bigint,bigint,boolean,numeric,boolean)'::regprocedure)) = 0 then raise exception 'ACCEPT: eski saqlash sababsiz o''zgartiradi'; end if;
  -- huquqlar: jadvallar yopiq, RPC lar faqat service_role
  if has_table_privilege('anon', 'public.t2_ai_ochirgich_platforma', 'select') or has_table_privilege('authenticated', 'public.t2_ai_ochirgich_platforma', 'select')
     or has_table_privilege('authenticated', 'public.t2_ai_ochirgich_jurnal', 'select') or has_table_privilege('anon', 'public.t2_ai_ochirgich_jurnal', 'insert') then raise exception 'ACCEPT: o''chirgich jadvali ochiq'; end if;
  if has_function_privilege('authenticated', 'public.t2_ai_ochirgich_belgila_v1(bigint,bigint,boolean,text,uuid)', 'execute')
     or has_function_privilege('anon', 'public.t2_ai_ochirgich_holat_v1(bigint,bigint)', 'execute')
     or not has_function_privilege('service_role', 'public.t2_ai_ochirgich_belgila_v1(bigint,bigint,boolean,text,uuid)', 'execute') then raise exception 'ACCEPT: RPC huquqlari noto''g''ri'; end if;
  -- jurnal o'zgarmas
  if not exists (select 1 from pg_trigger where tgrelid = 'public.t2_ai_ochirgich_jurnal'::regclass and tgname = 't2_ai_ochirgich_jurnal_ozgarmas' and not tgisinternal) then raise exception 'ACCEPT: jurnal o''zgarmas emas'; end if;
end $$;
