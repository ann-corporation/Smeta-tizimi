-- Qabul (faqat o'qish): RAHBAR-PANEL-KESH-20261208. Qo'llangach ishga tushiring; har bir tekshiruv xato bo'lsa exception.
do $$
declare v_def text; v_q text; v_p jsonb; v_t0 timestamptz; v_ms numeric;
begin
  if to_regprocedure('public.t2_kesh_farq_v1(bigint,bigint,bigint[])') is null then raise exception 'KESH_V2: t2_kesh_farq_v1 yo''q'; end if;
  if to_regprocedure('public.t2_kesh_eskirgan_yangila_v1(integer,integer,integer)') is null then raise exception 'KESH_V2: t2_kesh_eskirgan_yangila_v1 yo''q'; end if;
  select pg_get_functiondef('public.t2_rahbar_panel_v1(bigint,bigint,date,date,bigint)'::regprocedure) into v_def;
  if position('_t2_kesh_panel_holat_v1' in v_def) = 0 then raise exception 'KESH_V2: panelda kesh bloki yo''q'; end if;
  select pg_get_functiondef('snapshot.qaytar(bigint,text,text)'::regprocedure) into v_q;
  if position('_t2_kesh_belgila_v1' in v_q) = 0 then raise exception 'KESH_V2: snapshot.qaytar iflos belgilamaydi'; end if;
  if position('14 days' in pg_get_functiondef('public._t2_summa_paket_kesh_v1(bigint[],text,date,date)'::regprocedure)) = 0 then
    raise exception 'KESH_V2: o''qish TTL i yangilanmagan';
  end if;
end $$;
-- Panel <= 10 s (kompaniya 123; actor — kompaniya a'zosi, financial.read). Qo'lda: select public.t2_rahbar_panel_v1(123, <actor>) -> javobda 'kesh' bloki.
-- Farq: select public.t2_kesh_farq_v1(123, <actor>);  -- farq_soni = 0 kutiladi (iflos=true obyektlar bundan mustasno)
