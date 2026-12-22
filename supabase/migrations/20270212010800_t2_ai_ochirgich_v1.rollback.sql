-- Qaytarish: 20270212010800_t2_ai_ochirgich_v1. Avvalgi funksiya tanalari AYNAN tiklanadi (manba: 20270212009500, 20261106310000, 20261218500000).
-- MA'LUMOT: o'chirgich holati va audit jurnali o'chiriladi. Platforma yoki kompaniya o'chirilgan bo'lsa — qaytarishdan oldin yoqing
-- (kompaniya ai_yoqilgan=false qiymati SAQLANADI, platforma o'chirgichi esa yo'qoladi => platforma AI avvalgidek yoqiq).
set local statement_timeout = '60s';

create or replace function public.t2_agent_sarf_tekshir_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb; pl public.t2_agent_byudjet%rowtype; ko public.t2_agent_byudjet%rowtype; z public.t2_agent_kompaniya_sozlama%rowtype; v_pl numeric; v_ko numeric; v_tok numeric;
  v_y jsonb;
begin
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not (g->>'ok')::boolean then return g; end if;
  select * into pl from t2_agent_byudjet where kompaniya_id is null;
  if not found or not pl.faol then return jsonb_build_object('ok', false, 'code', 'BYUDJET_YOQ', 'xabar', 'AI uchun oylik limit belgilanmagan'); end if;
  v_pl := public._t2_agent_oy_sarfi_v1(null);
  if v_pl >= pl.oylik_limit_usd then return jsonb_build_object('ok', false, 'code', 'BYUDJET_TUGADI', 'doira', 'platforma', 'xabar', 'AI ning platforma oylik limiti tugadi'); end if;
  if p_kompaniya_id is not null then
    select * into z from t2_agent_kompaniya_sozlama where kompaniya_id = p_kompaniya_id;
    if found and not z.ai_yoqilgan then return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_AI_OCHIQ', 'xabar', 'Kompaniya admini AI ni o''chirgan'); end if;
    if found and z.oylik_token_limit is not null then
      select coalesce(sum(mijoz_token), 0) into v_tok from t2_agent_sarf where kompaniya_id = p_kompaniya_id and vaqt >= date_trunc('month', now());
      if v_tok >= z.oylik_token_limit then return jsonb_build_object('ok', false, 'code', 'TOKEN_LIMIT_TUGADI', 'xabar', 'Kompaniyaning AI oylik token limiti tugadi'); end if;
    end if;
    select * into ko from t2_agent_byudjet where kompaniya_id = p_kompaniya_id and faol;
    if found then
      v_ko := public._t2_agent_oy_sarfi_v1(p_kompaniya_id);
      if v_ko >= ko.oylik_limit_usd then return jsonb_build_object('ok', false, 'code', 'BYUDJET_TUGADI', 'doira', 'kompaniya', 'xabar', 'Kompaniyaning AI oylik limiti tugadi'); end if;
    end if;
    -- OBUNA (yagona helper, faqat tekshiruv): oynada joy bo'lsa — balans shart emas; to'lgan va ortiqcha yopiq — LIMIT_TUGADI.
    v_y := public._t2_obuna_yech_v1(p_kompaniya_id, p_actor_id, 1, false, true);
    if v_y->>'code' = 'LIMIT_TUGADI' then
      return jsonb_build_object('ok', false, 'code', 'LIMIT_TUGADI', 'tiklanadi', v_y->'tiklanadi', 'oyna', v_y->'oyna', 'xabar', 'Obuna limiti tugadi');
    end if;
    if v_y->>'manba' <> 'obuna' and public.t2_token_balans(coalesce((v_y->>'hamyon')::bigint, p_kompaniya_id)) <= 0 then
      return jsonb_build_object('ok', false, 'code', 'TOKEN_YETMAYDI', 'xabar', 'Tokenlar yetarli emas — hisobni to''ldiring');
    end if;
  end if;
  return jsonb_build_object('ok', true, 'platforma_qoldi_usd', pl.oylik_limit_usd - v_pl, 'ogohlantirish', v_pl >= pl.oylik_limit_usd * pl.ogohlantirish_foiz / 100.0);
end $$;

create or replace function public.t2_agent_kompaniya_sozlama_saqla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_ai_yoqilgan boolean, p_token_limit numeric, p_kuzatuv_ruxsat boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb;
begin
  if p_kompaniya_id is null then return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_KERAK'); end if;
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not (g->>'ok')::boolean then return g; end if;
  if not public._t2_agent_qaror_rol_ok(g->>'rol') then return jsonb_build_object('ok', false, 'code', 'WRITE_ROLE_REQUIRED'); end if;
  if p_token_limit is not null and (p_token_limit < 0 or p_token_limit > 100000000) then return jsonb_build_object('ok', false, 'code', 'LIMIT_INVALID'); end if;
  insert into t2_agent_kompaniya_sozlama (kompaniya_id, ai_yoqilgan, oylik_token_limit, kuzatuv_ruxsat, actor_id)
  values (p_kompaniya_id, coalesce(p_ai_yoqilgan, true), p_token_limit, coalesce(p_kuzatuv_ruxsat, true), p_actor_id)
  on conflict (kompaniya_id) do update set ai_yoqilgan = excluded.ai_yoqilgan, oylik_token_limit = excluded.oylik_token_limit,
    kuzatuv_ruxsat = excluded.kuzatuv_ruxsat, actor_id = excluded.actor_id, yangilandi = now();
  perform public.t2_audit_yoz(p_kompaniya_id, 'ai_sozlama_ozgardi', 'kompaniya', null,
    format('ai=%s token_limit=%s kuzatuv=%s', coalesce(p_ai_yoqilgan, true), coalesce(p_token_limit::text, '-'), coalesce(p_kuzatuv_ruxsat, true)), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.t2_ai_ish_ai_yoz_v1(p_ish_id bigint, p_ok boolean, p_xulosa text, p_kirish integer, p_chiqish integer, p_narx numeric, p_model text, p_xato_kod text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare i public.t2_ai_ish%rowtype; v_limit boolean := coalesce(p_xato_kod, '') in ('BYUDJET_YOQ', 'BYUDJET_TUGADI', 'TOKEN_YETMAYDI', 'TOKEN_LIMIT_TUGADI', 'KOMPANIYA_AI_OCHIQ', 'FON_BYUDJET_TUGADI');
begin
  select * into i from public.t2_ai_ish where id = p_ish_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'ISH_YOQ'); end if;
  if i.ai_holat <> 'ishlayapti' then return jsonb_build_object('ok', false, 'code', 'AI_HOLAT', 'ai_holat', i.ai_holat); end if;
  if coalesce(p_ok, false) then
    if p_xulosa is null or length(btrim(p_xulosa)) < 3 then return jsonb_build_object('ok', false, 'code', 'XULOSA_BOSH'); end if;
    update public.t2_ai_natija set xulosa = left(btrim(p_xulosa), 4000), quruq = false where ish_id = i.id;
    update public.t2_ai_ish set ai_holat = 'tayyor', faktlar = '[]'::jsonb, kirish_token = greatest(coalesce(p_kirish, 0), 0), chiqish_token = greatest(coalesce(p_chiqish, 0), 0),
           narx_usd = p_narx, model = left(p_model, 120) where id = i.id;
    return jsonb_build_object('ok', true, 'ish_id', i.id, 'ai_holat', 'tayyor');
  end if;
  -- AI muvaffaqiyatsiz: quruq natija joyida qoladi; limit kodlari ishni `limit` holatiga o'tkazadi (token yechilmagan)
  update public.t2_ai_ish set ai_holat = case when v_limit then 'limit' else 'xato' end, holat = case when v_limit then 'limit' else holat end,
         xato_kod = left(coalesce(p_xato_kod, 'AI_XATO'), 60), faktlar = '[]'::jsonb where id = i.id;
  return jsonb_build_object('ok', true, 'ish_id', i.id, 'ai_holat', case when v_limit then 'limit' else 'xato' end);
end $$;

drop function if exists public.t2_ai_ochirgich_belgila_v1(bigint, bigint, boolean, text, uuid);
drop function if exists public.t2_ai_ochirgich_holat_v1(bigint, bigint);
drop trigger if exists t2_ai_ochirgich_jurnal_ozgarmas on public.t2_ai_ochirgich_jurnal;
drop function if exists public._t2_ai_ochirgich_jurnal_ozgarmas();
do $$ begin if to_regclass('public.t2_arxiv_siyosat') is not null then delete from public.t2_arxiv_siyosat where jadval = 't2_ai_ochirgich_jurnal'; end if; end $$;
drop table if exists public.t2_ai_ochirgich_jurnal;
drop table if exists public.t2_ai_ochirgich_platforma;
alter table public.t2_agent_kompaniya_sozlama drop column if exists ochirgan_actor_id;
alter table public.t2_agent_kompaniya_sozlama drop column if exists ochirilgan_vaqt;
alter table public.t2_agent_kompaniya_sozlama drop column if exists ochirish_sabab;
