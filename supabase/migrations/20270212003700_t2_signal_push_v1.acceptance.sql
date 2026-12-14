-- Acceptance: signal triggerlari asosiy yozuvni bekor qilmaydi (pg_net/sozlama yo'q holda ham), sozlama o'chiq bo'lsa yubormaydi.
-- Faqat migratsiya qo'llangandan keyin. BITTA tranzaksiya, ROLLBACK; 1-2 foydalanuvchi.
begin;

do $$
declare v_ok boolean; v_n int;
begin
  -- 1) sozlama o'chiq: funksiya false qaytaradi, xato yo'q
  update public.t2_signal_push_sozlama set yoqilgan = false where id = 1;
  select public._t2_signal_push_yubor_v1(array[1::bigint, 2::bigint], 'balans', null) into v_ok;
  if v_ok is distinct from false then raise exception 'sozlama o''chiq, lekin yuborildi'; end if;
  -- 2) noto'g'ri tur va bo'sh ro'yxat
  select public._t2_signal_push_yubor_v1(array[1::bigint], 'xabar', null) into v_ok;
  if v_ok then raise exception 'noto''g''ri tur o''tdi'; end if;
  select public._t2_signal_push_yubor_v1(array[]::bigint[], 'balans', null) into v_ok;
  if v_ok then raise exception 'bo''sh ro''yxat o''tdi'; end if;
  -- 3) yoqilgan, lekin pg_net/vault kaliti yo'q: false (xatosiz)
  update public.t2_signal_push_sozlama set url = 'https://example.test/api/signal-tick', yoqilgan = true where id = 1;
  select public._t2_signal_push_yubor_v1(array[1::bigint], 'bildirish', null) into v_ok;
  if v_ok and to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then raise exception 'pg_net yo''q, lekin true'; end if;
  -- 4) triggerlar mavjud (statement-level)
  select count(*) into v_n from pg_trigger where tgname in ('t2_signal_push_bildirishnoma', 't2_signal_push_token') and not tgisinternal;
  if v_n <> 2 then raise exception 'triggerlar soni % (kutilgan 2)', v_n; end if;
  raise notice 'signal push acceptance -- OK';
end $$;

rollback;