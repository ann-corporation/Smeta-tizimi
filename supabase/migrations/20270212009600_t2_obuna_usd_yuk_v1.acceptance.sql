-- Acceptance: 20270212009600_t2_obuna_usd_yuk_v1 (obuna USD + yuk bo'yicha kompaniya narxi). Faqat o'qiydi (yozuv YO'Q); noto'g'ri bo'lsa xato ko'taradi.
do $$
begin
  if to_regclass('public.t2_obuna_sozlama') is null or to_regclass('public.t2_obuna_yuk_narx') is null or to_regclass('public.t2_obuna_yuk_kesh') is null then
    raise exception 'ACCEPT: yuk jadvallari yoq'; end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_obuna_reja' and column_name = 'oylik_usd')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_obuna_reja' and column_name = 'yillik_usd') then
    raise exception 'ACCEPT: oylik_usd/yillik_usd ustunlari yoq'; end if;
  -- shaxsiy narxlar (USD): 0 / 5 / 20 / 100 (egasi qarori; keyin pultda o'zgarishi mumkin, faqat bo'sh emasligi va belgisi tekshiriladi)
  if (select count(*) from public.t2_obuna_reja where kod in ('bepul', 'oddiy', 'kuchli', 'ekotizim') and daraja = 'shaxsiy') <> 4 then raise exception 'ACCEPT: shaxsiy rejalar toliq emas'; end if;
  if (select count(*) from public.t2_obuna_reja where kod in ('jamoa_oddiy', 'jamoa_kuchli', 'jamoa_ekotizim') and daraja = 'kompaniya') <> 3 then raise exception 'ACCEPT: jamoa rejalari toliq emas'; end if;
  -- narx_belgilandi=true faqat narx qo'yilgan rejalarda
  if exists (select 1 from public.t2_obuna_reja where coalesce(narx_belgilandi, false) and oylik_usd is null and oylik_som is null) then
    raise exception 'ACCEPT: narx_belgilandi=true, lekin narx yoq'; end if;
  -- har kompaniya rejasida 4 ulchov kvota/narxi
  if exists (select 1 from public.t2_obuna_reja r where r.daraja = 'kompaniya' and r.kod in ('jamoa_oddiy', 'jamoa_kuchli', 'jamoa_ekotizim')
              and (select count(*) from public.t2_obuna_yuk_narx y where y.reja_kod = r.kod) < 4) then raise exception 'ACCEPT: yuk narxlari toliq emas'; end if;
  if (select count(*) from public.t2_obuna_sozlama where id = 1) <> 1 then raise exception 'ACCEPT: obuna sozlamasi yoq'; end if;
  -- limit yagona manbadan o'qiladi
  if position('_t2_obuna_limit_v1' in pg_get_functiondef('public._t2_obuna_yech_v1(bigint,bigint,numeric,boolean,boolean)'::regprocedure)) = 0
     or position('_t2_obuna_limit_v1' in pg_get_functiondef('public.t2_obuna_holat_v1(bigint,bigint)'::regprocedure)) = 0 then raise exception 'ACCEPT: limit helperga ulanmagan'; end if;
  -- huquqlar: jadvallar yopiq, RPC lar faqat service_role
  if has_table_privilege('anon', 'public.t2_obuna_yuk_narx', 'select') or has_table_privilege('authenticated', 'public.t2_obuna_yuk_kesh', 'select')
     or has_table_privilege('authenticated', 'public.t2_obuna_sozlama', 'select') then raise exception 'ACCEPT: yuk jadvali ochiq'; end if;
  if has_function_privilege('authenticated', 'public.t2_obuna_yuk_hisob_v1(bigint,bigint,text)', 'execute')
     or has_function_privilege('anon', 'public.t2_boshqaruv_obuna_narx_saqla_v1(bigint,text,numeric,numeric,numeric,numeric,numeric,boolean,uuid,boolean)', 'execute')
     or has_function_privilege('authenticated', 'public._t2_obuna_limit_v1(public.t2_obuna_reja)', 'execute') then raise exception 'ACCEPT: yuk RPC ochiq'; end if;
  if not has_function_privilege('service_role', 'public.t2_obuna_yuk_hisob_v1(bigint,bigint,text)', 'execute') then raise exception 'ACCEPT: service_role RPC yoq'; end if;
end $$;
