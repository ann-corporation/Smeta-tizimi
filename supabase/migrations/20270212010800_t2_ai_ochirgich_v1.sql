-- AI O'CHIRGICH: bitta tugma bilan pullik AI chaqiruvlarini to'xtatish. Ikki daraja:
--   1) PLATFORMA: superadmin hamma uchun to'xtatadi (provayder nosozligi, nazoratsiz sarf, hodisa);
--   2) KOMPANIYA: kompaniya admini faqat o'z kompaniyasi uchun to'xtatadi (MAVJUD t2_agent_kompaniya_sozlama.ai_yoqilgan kengaytiriladi).
-- Qopqoq YANGI mexanizm EMAS: barcha AI yo'llari (aiHisobli, Workers AI, fon ishchilar) AVVALDAN t2_agent_sarf_tekshir_v1 dan o'tadi — o'chirgich
-- shu funksiya ichida o'qiladi (1 ta PK qatori, qo'shimcha so'rov yo'q). O'chiq bo'lsa tekshiruv RAD etadi => provayderga so'rov ketmaydi, token yechilmaydi.
-- Faqat mavjud jadvallarda YO'Q narsa qo'shiladi: kim, qachon, sabab (majburiy) va har o'zgarish uchun audit qatori.
-- Fail-safe: platforma qatori yo'q/o'qilmasa — AI yoqiq (avvalgidek). Migratsiya qo'llanmaguncha hamma narsa avvalgidek ishlaydi.
set local statement_timeout = '60s';

-- ═══ 1. Platforma o'chirgichi (bitta qator) ═══
create table if not exists public.t2_ai_ochirgich_platforma (
  id smallint primary key default 1 check (id = 1),
  ochirilgan boolean not null default false,
  sabab text,
  actor_id bigint,
  vaqt timestamptz
);
insert into public.t2_ai_ochirgich_platforma (id, ochirilgan) values (1, false) on conflict (id) do nothing;
alter table public.t2_ai_ochirgich_platforma enable row level security;
revoke all on public.t2_ai_ochirgich_platforma from public, anon, authenticated;

-- ═══ 2. Kompaniya o'chirgichi: mavjud sozlamaga kim/qachon/sabab ═══
alter table public.t2_agent_kompaniya_sozlama add column if not exists ochirgan_actor_id bigint;
alter table public.t2_agent_kompaniya_sozlama add column if not exists ochirilgan_vaqt timestamptz;
alter table public.t2_agent_kompaniya_sozlama add column if not exists ochirish_sabab text;

-- ═══ 3. Audit jurnali: har o'zgarish uchun bitta qator (o'zgarmas) ═══
create table if not exists public.t2_ai_ochirgich_jurnal (
  id bigint generated always as identity primary key,
  vaqt timestamptz not null default now(),
  daraja text not null check (daraja in ('platforma', 'kompaniya')),
  kompaniya_id bigint, -- ataylab FK yo'q: jurnal o'zgarmas, kompaniya o'chsa ham qator qoladi
  oldingi_ochirilgan boolean not null,
  ochirilgan boolean not null,
  sabab text not null check (length(btrim(sabab)) between 5 and 500),
  actor_id bigint not null,
  operation_id uuid not null unique,
  check (daraja <> 'platforma' or kompaniya_id is null),
  check (daraja <> 'kompaniya' or kompaniya_id is not null)
);
create index if not exists t2_ai_ochirgich_jurnal_komp_ix on public.t2_ai_ochirgich_jurnal (kompaniya_id, vaqt desc);
alter table public.t2_ai_ochirgich_jurnal enable row level security;
revoke all on public.t2_ai_ochirgich_jurnal from public, anon, authenticated;

create or replace function public._t2_ai_ochirgich_jurnal_ozgarmas() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin raise exception 'AI_OCHIRGICH_JURNAL_OZGARMAS: jurnal qatori o''zgartirilmaydi va o''chirilmaydi' using errcode = '55000'; end $$;
drop trigger if exists t2_ai_ochirgich_jurnal_ozgarmas on public.t2_ai_ochirgich_jurnal;
create trigger t2_ai_ochirgich_jurnal_ozgarmas before update or delete on public.t2_ai_ochirgich_jurnal for each row execute function public._t2_ai_ochirgich_jurnal_ozgarmas();

-- ═══ 4. Yozish: platforma (superadmin) yoki kompaniya (kompaniya admini) — sabab majburiy, operation_id bilan idempotent ═══
create or replace function public.t2_ai_ochirgich_belgila_v1(p_actor_id bigint, p_kompaniya_id bigint, p_ochirilgan boolean, p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb; v_sabab text := btrim(coalesce(p_sabab, '')); v_old boolean; z public.t2_agent_kompaniya_sozlama%rowtype; j public.t2_ai_ochirgich_jurnal%rowtype; v_daraja text;
begin
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not (g->>'ok')::boolean then return g; end if;
  -- platforma (kompaniya_id null): guard faqat superadminga ruxsat beradi; kompaniya: admin/boss/director
  if p_kompaniya_id is not null and not public._t2_agent_qaror_rol_ok(g->>'rol') then return jsonb_build_object('ok', false, 'code', 'WRITE_ROLE_REQUIRED'); end if;
  if p_ochirilgan is null or p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'AI_OCHIRGICH_INVALID'); end if;
  if length(v_sabab) < 5 or length(v_sabab) > 500 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK', 'xabar', 'Sababni yozing (kamida 5 belgi)'); end if;
  v_daraja := case when p_kompaniya_id is null then 'platforma' else 'kompaniya' end;
  select * into j from public.t2_ai_ochirgich_jurnal where operation_id = p_operation_id;
  if found then
    if j.actor_id = p_actor_id and j.daraja = v_daraja and j.kompaniya_id is not distinct from p_kompaniya_id and j.ochirilgan = p_ochirilgan then
      return jsonb_build_object('ok', true, 'ochirilgan', j.ochirilgan, 'takror', true);
    end if;
    return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT');
  end if;
  if p_kompaniya_id is null then
    insert into public.t2_ai_ochirgich_platforma (id, ochirilgan) values (1, false) on conflict (id) do nothing;
    select ochirilgan into v_old from public.t2_ai_ochirgich_platforma where id = 1 for update;
    if v_old = p_ochirilgan then return jsonb_build_object('ok', true, 'ochirilgan', v_old, 'ozgarmadi', true); end if;
    update public.t2_ai_ochirgich_platforma set ochirilgan = p_ochirilgan, sabab = v_sabab, actor_id = p_actor_id, vaqt = now() where id = 1;
  else
    select * into z from public.t2_agent_kompaniya_sozlama where kompaniya_id = p_kompaniya_id for update;
    v_old := not coalesce(z.ai_yoqilgan, true);
    if v_old = p_ochirilgan then return jsonb_build_object('ok', true, 'ochirilgan', v_old, 'ozgarmadi', true); end if;
    insert into public.t2_agent_kompaniya_sozlama (kompaniya_id, ai_yoqilgan, actor_id, ochirgan_actor_id, ochirilgan_vaqt, ochirish_sabab)
    values (p_kompaniya_id, not p_ochirilgan, p_actor_id, p_actor_id, now(), v_sabab)
    on conflict (kompaniya_id) do update set ai_yoqilgan = excluded.ai_yoqilgan, actor_id = excluded.actor_id, yangilandi = now(),
      ochirgan_actor_id = excluded.ochirgan_actor_id, ochirilgan_vaqt = excluded.ochirilgan_vaqt, ochirish_sabab = excluded.ochirish_sabab;
  end if;
  insert into public.t2_ai_ochirgich_jurnal (daraja, kompaniya_id, oldingi_ochirilgan, ochirilgan, sabab, actor_id, operation_id)
  values (v_daraja, p_kompaniya_id, v_old, p_ochirilgan, v_sabab, p_actor_id, p_operation_id);
  if p_kompaniya_id is not null then
    perform public.t2_audit_yoz(p_kompaniya_id, 'ai_ochirgich', 'kompaniya', null,
      format('ai=%s sabab=%s', case when p_ochirilgan then 'ochirildi' else 'yoqildi' end, v_sabab), 'actor:' || p_actor_id, null);
  end if;
  return jsonb_build_object('ok', true, 'ochirilgan', p_ochirilgan);
end $$;

-- ═══ 5. O'qish: foydalanuvchi holati (a'zo) va admin tafsiloti. Narx/USD/marja HECH QACHON qaytmaydi. ═══
create or replace function public.t2_ai_ochirgich_holat_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb; po public.t2_ai_ochirgich_platforma%rowtype; z public.t2_agent_kompaniya_sozlama%rowtype; v_tahrir boolean; v_komp_off boolean := false; v_pl_off boolean;
  v_det jsonb := '{}'::jsonb; v_jur jsonb; v_kim text;
begin
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not (g->>'ok')::boolean then return g; end if;
  select * into po from public.t2_ai_ochirgich_platforma where id = 1;
  v_pl_off := coalesce(po.ochirilgan, false);
  v_tahrir := case when p_kompaniya_id is null then true else public._t2_agent_qaror_rol_ok(g->>'rol') end;
  if p_kompaniya_id is not null then
    select * into z from public.t2_agent_kompaniya_sozlama where kompaniya_id = p_kompaniya_id;
    v_komp_off := found and not z.ai_yoqilgan;
  end if;
  if v_tahrir and (v_pl_off and p_kompaniya_id is null) then
    select login into v_kim from public.t2_foydalanuvchi where id = po.actor_id;
    v_det := jsonb_build_object('sabab', po.sabab, 'kim', v_kim, 'actor_id', po.actor_id, 'vaqt', po.vaqt);
  elsif v_tahrir and v_komp_off then
    select login into v_kim from public.t2_foydalanuvchi where id = z.ochirgan_actor_id;
    v_det := jsonb_build_object('sabab', z.ochirish_sabab, 'kim', v_kim, 'actor_id', z.ochirgan_actor_id, 'vaqt', z.ochirilgan_vaqt);
  end if;
  if v_tahrir then
    select coalesce(jsonb_agg(x order by x.vaqt desc), '[]'::jsonb) into v_jur from (
      select a.vaqt, a.daraja, a.ochirilgan, a.sabab, a.actor_id, (select login from public.t2_foydalanuvchi u where u.id = a.actor_id) as kim
        from public.t2_ai_ochirgich_jurnal a
       where a.kompaniya_id is not distinct from p_kompaniya_id and a.daraja = case when p_kompaniya_id is null then 'platforma' else 'kompaniya' end
       order by a.vaqt desc limit 10) x;
  end if;
  return jsonb_build_object('ok', true, 'ochirgich', true,
    'ai_ochiq', not (v_pl_off or v_komp_off),
    'daraja', case when v_pl_off then 'platforma' when v_komp_off then 'kompaniya' end,
    'kim_yoqadi', case when v_pl_off then 'platforma_admini' when v_komp_off then 'kompaniya_admini' end,
    'platforma_ochirilgan', v_pl_off, 'kompaniya_ochirilgan', v_komp_off,
    'tahrir_mumkin', v_tahrir, 'tafsilot', v_det, 'jurnal', coalesce(v_jur, '[]'::jsonb));
end $$;

-- ═══ 6. Eski saqlash: AI yoqish/o'chirish endi FAQAT sababli o'chirgich orqali (sababsiz o'zgarish yo'q); qolgan maydonlar avvalgidek ═══
create or replace function public.t2_agent_kompaniya_sozlama_saqla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_ai_yoqilgan boolean, p_token_limit numeric, p_kuzatuv_ruxsat boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb; v_hozir boolean;
begin
  if p_kompaniya_id is null then return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_KERAK'); end if;
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not (g->>'ok')::boolean then return g; end if;
  if not public._t2_agent_qaror_rol_ok(g->>'rol') then return jsonb_build_object('ok', false, 'code', 'WRITE_ROLE_REQUIRED'); end if;
  if p_token_limit is not null and (p_token_limit < 0 or p_token_limit > 100000000) then return jsonb_build_object('ok', false, 'code', 'LIMIT_INVALID'); end if;
  select coalesce((select ai_yoqilgan from public.t2_agent_kompaniya_sozlama where kompaniya_id = p_kompaniya_id), true) into v_hozir;
  if coalesce(p_ai_yoqilgan, true) is distinct from v_hozir then
    return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK', 'xabar', 'AI ni yoqish/o''chirish uchun sabab yozing (AI o''chirgichi)');
  end if;
  insert into t2_agent_kompaniya_sozlama (kompaniya_id, ai_yoqilgan, oylik_token_limit, kuzatuv_ruxsat, actor_id)
  values (p_kompaniya_id, v_hozir, p_token_limit, coalesce(p_kuzatuv_ruxsat, true), p_actor_id)
  on conflict (kompaniya_id) do update set oylik_token_limit = excluded.oylik_token_limit,
    kuzatuv_ruxsat = excluded.kuzatuv_ruxsat, actor_id = excluded.actor_id, yangilandi = now();
  perform public.t2_audit_yoz(p_kompaniya_id, 'ai_sozlama_ozgardi', 'kompaniya', null,
    format('ai=%s token_limit=%s kuzatuv=%s', v_hozir, coalesce(p_token_limit::text, '-'), coalesce(p_kuzatuv_ruxsat, true)), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true);
end $$;

-- ═══ 7. QOPQOQ: sarf tekshiruvi (OBUNA migratsiyasidagi eng so'nggi tana) + platforma o'chirgichi. Boshqa mantiq O'ZGARMAGAN. ═══
create or replace function public.t2_agent_sarf_tekshir_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb; pl public.t2_agent_byudjet%rowtype; ko public.t2_agent_byudjet%rowtype; z public.t2_agent_kompaniya_sozlama%rowtype; v_pl numeric; v_ko numeric; v_tok numeric;
  v_y jsonb; v_pl_off boolean;
begin
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not (g->>'ok')::boolean then return g; end if;
  -- AI O'CHIRGICH (platforma): o'chiq bo'lsa model CHAQIRILMAYDI va token yechilmaydi. Qator yo'q/o'qilmasa — yoqiq (fail-safe).
  select ochirilgan into v_pl_off from public.t2_ai_ochirgich_platforma where id = 1;
  if coalesce(v_pl_off, false) then
    return jsonb_build_object('ok', false, 'code', 'PLATFORMA_AI_OCHIQ', 'xabar', 'AI vaqtincha o''chirilgan', 'kim_yoqadi', 'platforma_admini');
  end if;
  select * into pl from t2_agent_byudjet where kompaniya_id is null;
  if not found or not pl.faol then return jsonb_build_object('ok', false, 'code', 'BYUDJET_YOQ', 'xabar', 'AI uchun oylik limit belgilanmagan'); end if;
  v_pl := public._t2_agent_oy_sarfi_v1(null);
  if v_pl >= pl.oylik_limit_usd then return jsonb_build_object('ok', false, 'code', 'BYUDJET_TUGADI', 'doira', 'platforma', 'xabar', 'AI ning platforma oylik limiti tugadi'); end if;
  if p_kompaniya_id is not null then
    select * into z from t2_agent_kompaniya_sozlama where kompaniya_id = p_kompaniya_id;
    if found and not z.ai_yoqilgan then return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_AI_OCHIQ', 'xabar', 'Kompaniya admini AI ni o''chirgan', 'kim_yoqadi', 'kompaniya_admini'); end if;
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

-- ═══ 8. Fon ishchi: o'chirgich kodi ham «limit» holati (xato emas) — AI qadami keyin qayta uriniladi ═══
create or replace function public.t2_ai_ish_ai_yoz_v1(p_ish_id bigint, p_ok boolean, p_xulosa text, p_kirish integer, p_chiqish integer, p_narx numeric, p_model text, p_xato_kod text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare i public.t2_ai_ish%rowtype; v_limit boolean := coalesce(p_xato_kod, '') in ('BYUDJET_YOQ', 'BYUDJET_TUGADI', 'TOKEN_YETMAYDI', 'TOKEN_LIMIT_TUGADI', 'KOMPANIYA_AI_OCHIQ', 'PLATFORMA_AI_OCHIQ', 'FON_BYUDJET_TUGADI');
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

revoke all on function public.t2_ai_ochirgich_belgila_v1(bigint, bigint, boolean, text, uuid), public.t2_ai_ochirgich_holat_v1(bigint, bigint),
  public._t2_ai_ochirgich_jurnal_ozgarmas() from public, anon, authenticated;
grant execute on function public.t2_ai_ochirgich_belgila_v1(bigint, bigint, boolean, text, uuid), public.t2_ai_ochirgich_holat_v1(bigint, bigint) to service_role;
-- Almashtirilgan funksiyalar (saqla, sarf_tekshir, ai_ish_ai_yoz) huquqlarini `create or replace` saqlaydi — qayta berilmaydi.

-- Arxiv siyosati: jurnal doim saqlanadi (egasi 2026-12-22 tasdiqladi).
do $$ begin
  if to_regclass('public.t2_arxiv_siyosat') is not null then
    insert into public.t2_arxiv_siyosat (jadval, rejim, saqlash_kun, kalit, kalit_tur, vaqt, shart_ustun, shart_emas, format, tiklash, izoh) values
  ('t2_ai_ochirgich_jurnal', 'saqlanadi', null, null, null, null, null, null, '-', '-', 'AI o''chirgich jurnali (kim, qachon, nima uchun o''chirdi/yoqdi); audit uchun doim saqlanadi, kichik, sovuq arxivga o''tkazilmaydi; egasi 2026-12-22 tasdiqladi')
    on conflict (jadval) do nothing;
  end if;
end $$;
