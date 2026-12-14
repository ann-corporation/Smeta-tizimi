-- ACCEPTANCE: 20270212004930 (token onlayn to'lov: Payme/Click). Migratsiya qo'llangandan KEYIN.
-- Faqat kompaniya 123, BITTA tranzaksiya, oxirida ROLLBACK (prodda hech narsa qolmaydi). Hamma obyektlar bo'yicha isbot YO'Q.
begin;
set local statement_timeout = '30s';
do $acc$
declare
  v_k bigint := 123; v_sorov bigint; v_paket text; v_tiyin bigint; r jsonb; v_n integer; v_bal0 numeric; v_bal1 numeric; v_tr text;
begin
  if to_regclass('public.t2_token_tolov_tranzaksiya') is null
     or to_regprocedure('public.t2_token_payme_bajar_v1(text)') is null or to_regprocedure('public.t2_token_click_yakunla_v1(text,bigint,bigint,bigint,integer)') is null
     or to_regprocedure('public.t2_token_tolov_onlayn_yarat_v1(bigint,bigint,text,text,uuid)') is null then
    raise exception 'TOLOV: obyekt yo''q (migratsiya qo''llanmagan)';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_token_tolov_tranzaksiya'::regclass) then raise exception 'TOLOV: RLS yoqilmagan'; end if;
  if has_table_privilege('anon', 'public.t2_token_tolov_tranzaksiya', 'select') or has_table_privilege('authenticated', 'public.t2_token_tolov_tranzaksiya', 'select')
     or has_function_privilege('anon', 'public.t2_token_payme_bajar_v1(text)', 'execute') or has_function_privilege('authenticated', 'public.t2_token_click_yakunla_v1(text,bigint,bigint,bigint,integer)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_token_tolov_onlayn_yarat_v1(bigint,bigint,text,text,uuid)', 'execute')
     or not has_function_privilege('service_role', 'public.t2_token_payme_bajar_v1(text)', 'execute') then raise exception 'TOLOV: ruxsatlar noto''g''ri'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.t2_token_tolov_tranzaksiya'::regclass and tgname = 't2_audit_toliq' and not tgisinternal) then raise exception 'TOLOV: audit triggeri yo''q'; end if;

  select kod into v_paket from public.t2_token_paket where faol order by tartib limit 1;
  if v_paket is null then raise exception 'TOLOV: paket yo''q'; end if;
  -- Buyurtma (to'g'ridan-to'g'ri; yarat funksiyasi aktor talab qiladi) — ROLLBACK bilan yo'qoladi.
  insert into public.t2_tolov_sorov(kompaniya_id, paket_kod, token, summa_som, usul, operation_id)
  select v_k, p.kod, p.token, p.narx_som, 'payme', gen_random_uuid() from public.t2_token_paket p where p.kod = v_paket returning id, public._t2_token_tolov_tiyin_v1(summa_som) into v_sorov, v_tiyin;
  v_bal0 := public.t2_token_balans(v_k);

  r := public.t2_token_payme_tekshir_v1(v_sorov, v_tiyin + 1);
  if r->>'code' is distinct from 'SUMMA_NOTOGRI' then raise exception 'TOLOV: noto''g''ri summa rad etilmadi: %', r; end if;
  r := public.t2_token_payme_yarat_v1('acc-tr-1', 1, v_sorov, v_tiyin);
  if (r->>'ok')::boolean is not true then raise exception 'TOLOV: yaratilmadi %', r; end if;
  r := public.t2_token_payme_bajar_v1('acc-tr-1');
  r := public.t2_token_payme_bajar_v1('acc-tr-1');                                   -- takror: kredit ikkinchi marta YO'Q
  v_bal1 := public.t2_token_balans(v_k);
  select count(*) into v_n from public.t2_token_harakat where operation_id = md5('payme:acc-tr-1')::uuid;
  if v_n <> 1 or v_bal1 - v_bal0 <> (select token from public.t2_tolov_sorov where id = v_sorov) then raise exception 'TOLOV: kredit bir marta emas (n=%, farq=%)', v_n, v_bal1 - v_bal0; end if;
  r := public.t2_token_payme_bekor_v1('acc-tr-1', 5);
  if r->>'code' is distinct from 'BEKOR_MUMKIN_EMAS' then raise exception 'TOLOV: bajarilgan to''lov bekor bo''lib ketdi %', r; end if;
  if public.t2_token_balans(v_k) <> v_bal1 then raise exception 'TOLOV: bekor so''rovi balansni o''zgartirdi'; end if;
  begin
    update public.t2_token_tolov_tranzaksiya set holat = 'yaratildi' where provayder = 'payme' and tashqi_id = 'acc-tr-1';
    raise exception 'TOLOV: holat mashinasi teskari o''tishga yo''l qo''ydi';
  exception when others then
    if sqlerrm not like 'TOLOV_HOLAT_NOMUMKIN%' then raise; end if;
  end;
  select count(*) into v_n from public.t2_audit_log where modul = 'token_tolov_tranzaksiya' and kompaniya_id = v_k;
  raise notice 'TOLOV acceptance OK (audit qatorlari: %, tranzaksiya: %)', v_n, v_tr;
end $acc$;
rollback;
