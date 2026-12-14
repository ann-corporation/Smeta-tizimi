-- Rollback: SINOV-BONUS-HIMOYA-20261215. Darvoza va triggerlar olinadi (bonus yana avvalgidek avtomatik beriladi). Berilgan bonuslar/daftar tegilmaydi (clawback yoq).
-- Ushlab turilgan (kutish) yozuvlar jadvallar bilan birga o'chadi: ularga bonus berilmagan edi. Telefon_manba='gateway' qatorlari bo'lsa cheklov kengaytirilgan holda QOLADI (tasdiq yo'qolmasin).
drop trigger if exists t2_sinov_bonus_a_darvoza on public.t2_token_harakat;
drop trigger if exists t2_ozi_royxat_sinov_ip on public.t2_ozi_royxat_log;
drop function if exists public._t2_token_sinov_darvoza_trg();
drop function if exists public._t2_token_sinov_ip_trg();
drop function if exists public.t2_token_sinov_amal_v1(bigint, bigint, text, text, uuid);
drop function if exists public.t2_token_sinov_shubhali_royxat_v1(bigint, integer);
drop function if exists public.t2_token_sinov_sozlama_saqla_v1(bigint, text, numeric, uuid);
drop function if exists public.t2_token_sinov_holat_v1(bigint);
drop function if exists public.t2_telefon_gateway_tasdiqla_v1(bigint, bigint);
drop function if exists public.t2_telefon_gateway_kod_v1(bigint);
drop function if exists public.t2_telefon_gateway_yozuv_v1(bigint, text, text, text);
drop function if exists public.t2_telefon_gateway_boshla_v1(bigint, text, text, uuid);
drop function if exists public._t2_token_sinov_chiqar_v1(bigint, boolean, bigint);
drop function if exists public._t2_token_sinov_ruxsat_v1(bigint);
drop function if exists public._t2_token_sinov_ip_shubha_v1(bigint);
drop function if exists public._t2_token_sinov_tel_v1(bigint);
drop function if exists public._t2_token_sinov_audit_v1(text, bigint, bigint, text, bigint, jsonb, uuid);
drop function if exists public._t2_token_sinov_s_v1(text);
drop table if exists public.t2_telefon_gateway_log;
drop table if exists public.t2_token_sinov_kutish;
drop table if exists public.t2_token_sinov_telefon;
drop table if exists public.t2_token_sinov_sozlama;
drop table if exists public.t2_token_sinov_audit;
do $$ begin
  if not exists (select 1 from public.t2_foydalanuvchi where telefon_manba = 'gateway') then
    alter table public.t2_foydalanuvchi drop constraint if exists t2_foydalanuvchi_telefon_manba_chk;
    alter table public.t2_foydalanuvchi add constraint t2_foydalanuvchi_telefon_manba_chk check (telefon_manba is null or telefon_manba in ('admin', 'telegram'));
  end if;
end $$;
notify pgrst, 'reload schema';

do $$
begin
  if to_regclass('public.t2_arxiv_siyosat') is not null then
    delete from public.t2_arxiv_siyosat where jadval in ('t2_token_sinov_audit', 't2_telefon_gateway_log');
  end if;
end $$;

-- t2_sinov_boshlash_v1 ni avvalgi (20270210000100) ta'rifga qaytarish
drop function if exists public.t2_telefon_telegram_tasdiqla_v1(bigint, text, text);
create or replace function public.t2_sinov_boshlash_v1(p_actor_id bigint, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_prev public.t2_onboarding_command_log%rowtype; v_ism text; v_k jsonb; v_kid bigint; v_res jsonb; v_bonus numeric; v_ip text; v_old jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then
    if v_prev.actor_id <> p_actor_id or v_prev.command <> 'sinov_boshlash' then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
    return v_prev.natija || '{"takror":true}'::jsonb;
  end if;
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  select ism into v_ism from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol';
  if not found then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_sinov_boshlash:' || p_actor_id, 0));
  -- Bir foydalanuvchi — bir sinov (boshqa operation_id bilan qayta chaqirilsa ham: oldingi natija, bonus qayta berilmaydi).
  select natija into v_old from public.t2_onboarding_command_log where actor_id = p_actor_id and command = 'sinov_boshlash' order by created_at limit 1;
  if v_old is not null then return v_old || '{"takror":true}'::jsonb; end if;
  if exists (select 1 from public.t2_azolik where foydalanuvchi_id = p_actor_id and holat = 'faol')
     or exists (select 1 from public.t2_onboarding_command_log where actor_id = p_actor_id and command = 'kompaniya_ozi_och') then
    return jsonb_build_object('ok', false, 'code', 'SINOV_KERAKMAS', 'xato', 'Sizda allaqachon ish joyi bor.');
  end if;
  -- Suiiste'mol chegarasi: umumiy sutkalik (DB hajmi) va IP-xesh bo'yicha (ro'yxat jurnalidagi belgi).
  perform pg_advisory_xact_lock(hashtextextended('t2_sinov_limit', 0));
  if (select count(*) from public.t2_onboarding_command_log where command = 'sinov_boshlash' and created_at > now() - interval '24 hours') >= 300 then
    return jsonb_build_object('ok', false, 'code', 'LIMIT', 'xato', 'Bugungi sinov joylari tugadi. Ertaga urinib ko''ring yoki kompaniya so''rovini yuboring.');
  end if;
  select ip_belgi into v_ip from public.t2_ozi_royxat_log where foydalanuvchi_id = p_actor_id and ip_belgi is not null order by id limit 1;
  if v_ip is not null and (select count(*) from public.t2_onboarding_command_log c join public.t2_ozi_royxat_log r on r.foydalanuvchi_id = c.actor_id
        where c.command = 'sinov_boshlash' and c.created_at > now() - interval '24 hours' and r.ip_belgi = v_ip) >= 5 then
    return jsonb_build_object('ok', false, 'code', 'LIMIT', 'xato', 'Bu qurilmadan bugun sinov limiti tugadi. Ertaga urinib ko''ring.');
  end if;

  v_k := public._t2_kompaniya_yarat_asosiy(p_actor_id, 'Sinov — ' || coalesce(nullif(btrim(left(v_ism, 80)), ''), 'foydalanuvchi'), null, null);
  if coalesce((v_k->>'ok')::boolean, false) is not true then return v_k; end if;
  v_kid := (v_k->>'kompaniya_id')::bigint;
  update public.t2_kompaniya set turi = 'shaxsiy' where id = v_kid;
  select coalesce(nullif(royxat_bonus_token, 0), 1000) into v_bonus from public.t2_token_sozlama where id = 1;
  v_bonus := coalesce(v_bonus, 1000);
  insert into public.t2_token_harakat (kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, izoh, meta, operation_id)
  values (v_kid, p_actor_id, v_bonus, 'bonus', 'sinov_boshlangich', 'sinov_boshlangich', jsonb_build_object('sabab', 'sinov_boshlangich'),
          md5('sinov_boshlangich:' || p_actor_id)::uuid)
  on conflict (operation_id) do nothing;
  perform public.t2_audit_yoz(v_kid, 'sinov_boshlash', 'onboarding', null, format('kompaniya=%s bonus=%s (bir martalik, sinov_boshlangich)', v_kid, v_bonus), 'actor:' || p_actor_id, v_ip);
  v_res := jsonb_build_object('ok', true, 'kompaniya_id', v_kid, 'kod', v_k->>'kod', 'rol', 'boss', 'bonus_token', v_bonus, 'balans', public.t2_token_balans(v_kid));
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'sinov_boshlash', v_res);
  return v_res;
end $f$;

