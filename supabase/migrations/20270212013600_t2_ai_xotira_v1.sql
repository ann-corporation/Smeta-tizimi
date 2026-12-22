-- AI-XOTIRA-KONTEKST-20261222 (egasi 22.12.2026: «AI xotirasi va konteksti ideal ishlashi kerak»).
-- Uzoq muddatli xotira MAVJUD t2_agent_xotira jadvalida (yangi parallel jadval yo'q) — u kengaytiriladi:
--   obyekt_id (obyekt doirasi), tur (afzallik/qaror/atama/havola/ochiq_masala), havola (tizimdagi yozuvga ichki yo'l: «bir marta kiritish»),
--   muallif_id (kim yozdi), operation_id (idempotentlik). Manba (suhbat/qolda) — mavjud `manba` ustuni, vaqt — yaratildi/yangilandi.
-- Doira qoidasi: hech narsa kompaniya chegarasidan o'tmaydi. Har o'qish/yozish t2_actor_kompaniya_azo_tekshir bilan FAOL a'zolikni tekshiradi:
--   kompaniyadan chiqqan foydalanuvchi o'z shaxsiy yozuvlarini ham ko'rmaydi. Foydalanuvchi yozuvi faqat egasiga; obyekt yozuvi faqat shu kompaniya obyektiga.
-- Jonli faktlar (summa, holat, soni) xotiraga yozilmaydi — ilova filtri (frontend/src/lib/ai-xotira/filtr.ts) + bu yerdagi himoya (_t2_ai_xotira_maxfiy).
-- Eski t2_smeta_xotira_v1 obyekt yozuvlarini qaytarmaydi (aks holda obyekt xotirasi boshqa obyekt suhbatiga tushardi).
-- Faqat service_role. Prod'ga egasi «ha» desagina qo'llanadi. Qaytarish: .rollback.sql. Qabul: .acceptance.sql. BEGIN/COMMIT yo'q.
set local statement_timeout = '60s';

alter table public.t2_agent_xotira add column if not exists obyekt_id bigint references public.t2_obyekt(id) on delete cascade;
alter table public.t2_agent_xotira add column if not exists tur text;
alter table public.t2_agent_xotira add column if not exists havola jsonb;
alter table public.t2_agent_xotira add column if not exists muallif_id bigint;
alter table public.t2_agent_xotira add column if not exists operation_id text;
alter table public.t2_agent_xotira drop constraint if exists t2_agent_xotira_tur_chk;
alter table public.t2_agent_xotira add constraint t2_agent_xotira_tur_chk check (tur is null or tur in ('afzallik', 'qaror', 'atama', 'havola', 'ochiq_masala'));
alter table public.t2_agent_xotira drop constraint if exists t2_agent_xotira_obyekt_chk;
alter table public.t2_agent_xotira add constraint t2_agent_xotira_obyekt_chk check (obyekt_id is null or (kompaniya_id is not null and foydalanuvchi_id is null));
alter table public.t2_agent_xotira drop constraint if exists t2_agent_xotira_havola_chk;
alter table public.t2_agent_xotira add constraint t2_agent_xotira_havola_chk check (havola is null or (jsonb_typeof(havola) = 'object' and coalesce(havola->>'yol', '') ~ '^/[A-Za-z0-9/_-]{1,120}$'));
create index if not exists t2_agent_xotira_obyekt_ix on public.t2_agent_xotira (kompaniya_id, obyekt_id) where obyekt_id is not null;
alter table public.t2_agent_xotira enable row level security;
revoke all on table public.t2_agent_xotira from public, anon, authenticated;

-- Idempotentlik kvitansiyasi: bir xil operation_id qayta kelsa birinchi natija qaytadi.
create table if not exists public.t2_ai_xotira_amal (
  operation_id text primary key check (length(operation_id) between 8 and 80),
  actor_id bigint not null,
  kompaniya_id bigint not null,
  natija jsonb not null,
  yaratildi timestamptz not null default now()
);
alter table public.t2_ai_xotira_amal enable row level security;
revoke all on table public.t2_ai_xotira_amal from public, anon, authenticated;

-- Himoya qatlami: parol, bir martalik kod, karta/hisob raqami, API kalit/token. Ilova filtri asosiy; bu — server darajasidagi qulf.
create or replace function public._t2_ai_xotira_maxfiy(p text) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(p, '') ~* '(parol|пароль|password|passwd|api[ _-]?key|secret|секрет|bearer |token|токен|private key|cvv|cvc)'
      or coalesce(p, '') ~* '(sms|otp|kod|код|code|pin|пин)[^0-9]{0,12}[0-9]{4,8}'
      or regexp_replace(coalesce(p, ''), '[ -]', '', 'g') ~ '[0-9]{13,}'
      or coalesce(p, '') ~ '(sk|pk|rk)[-_][A-Za-z0-9_-]{16,}'
      or coalesce(p, '') ~ 'eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.'
      or coalesce(p, '') ~ '[A-Fa-f0-9]{32,}'
$$;

create or replace function public._t2_ai_xotira_qator(x public.t2_agent_xotira, p_actor_id bigint, p_rol text) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'id', x.id,
    'doira', case when x.kompaniya_id is null then 'tizim' when x.obyekt_id is not null then 'obyekt' when x.foydalanuvchi_id is not null then 'foydalanuvchi' else 'kompaniya' end,
    'kompaniya_id', x.kompaniya_id, 'foydalanuvchi_id', x.foydalanuvchi_id, 'obyekt_id', x.obyekt_id,
    'obyekt_nom', (select o.nom from public.t2_obyekt o where o.id = x.obyekt_id),
    'tur', coalesce(x.tur, 'afzallik'), 'mazmun', x.mazmun, 'havola', x.havola, 'manba', x.manba,
    'muallif_id', coalesce(x.muallif_id, nullif(substring(x.manba from '^actor:([0-9]{1,18})$'), '')::bigint),
    'muallif_ozi', coalesce(x.muallif_id, nullif(substring(x.manba from '^actor:([0-9]{1,18})$'), '')::bigint) is not distinct from p_actor_id,
    'yaratildi', x.yaratildi, 'yangilandi', x.yangilandi,
    'tahrir_mumkin', case when x.kompaniya_id is null then false when x.foydalanuvchi_id is not null then x.foydalanuvchi_id = p_actor_id else coalesce(p_rol, '') <> 'kuzatuvchi' end)
$$;

-- O'qish. p_rejim: 'kontekst' — modelga (obyekt yozuvlari faqat p_obyekt_id), 'ekran' — «Nimani eslab qoldim» (kompaniyaning barcha obyektlari).
create or replace function public.t2_ai_xotira_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_rejim text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text; v_rows jsonb;
begin
  if p_actor_id is null or p_kompaniya_id is null then return jsonb_build_object('ok', false, 'code', 'PARAMS'); end if;
  if coalesce(p_rejim, '') not in ('kontekst', 'ekran') then return jsonb_build_object('ok', false, 'code', 'PARAMS'); end if;
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_DENIED');
  end if;
  select coalesce(jsonb_agg(public._t2_ai_xotira_qator(x, p_actor_id, v_rol) order by x.id), '[]'::jsonb) into v_rows
    from (select * from public.t2_agent_xotira x
           where x.kalit like 'smeta.%' and x.profil_kod is null and x.mazmun <> '-'
             and ((x.kompaniya_id is null and x.foydalanuvchi_id is null and x.obyekt_id is null)
               or (x.kompaniya_id = p_kompaniya_id and x.obyekt_id is null and (x.foydalanuvchi_id is null or x.foydalanuvchi_id = p_actor_id))
               or (x.kompaniya_id = p_kompaniya_id and x.obyekt_id is not null and x.foydalanuvchi_id is null
                   and (p_rejim = 'ekran' or x.obyekt_id = p_obyekt_id)))
           order by x.id limit 300) x;
  return jsonb_build_object('ok', true, 'yozuvlar', v_rows);
end $$;

-- Yozish / tuzatish. p_id null — yangi; aks holda shu yozuv tuzatiladi (doira o'zgarmaydi). Foydalanuvchi — o'zi uchun har qanday a'zo;
-- kompaniya va obyekt — kuzatuvchidan boshqa a'zo. Tizim yozuvi bu yerdan yozilmaydi.
create or replace function public.t2_ai_xotira_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id text, p_id bigint,
  p_doira text, p_obyekt_id bigint, p_tur text, p_mazmun text, p_havola jsonb, p_manba text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_rol text; v_old jsonb; v_x public.t2_agent_xotira; v_f bigint; v_o bigint; v_kalit text; v_mazmun text; v_n int; v_id bigint; v_res jsonb;
begin
  if p_operation_id is null or length(btrim(p_operation_id)) not between 8 and 80 then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select natija into v_old from public.t2_ai_xotira_amal where operation_id = p_operation_id;
  if v_old is not null then return v_old || jsonb_build_object('takror', true); end if;
  v_mazmun := btrim(regexp_replace(coalesce(p_mazmun, ''), '\s+', ' ', 'g'));
  if length(v_mazmun) not between 4 and 400 or v_mazmun = '-' then return jsonb_build_object('ok', false, 'code', 'XOTIRA_INVALID'); end if;
  if public._t2_ai_xotira_maxfiy(v_mazmun) then return jsonb_build_object('ok', false, 'code', 'XOTIRA_MAXFIY'); end if;
  if p_tur is not null and p_tur not in ('afzallik', 'qaror', 'atama', 'havola', 'ochiq_masala') then return jsonb_build_object('ok', false, 'code', 'TUR_INVALID'); end if;
  if p_havola is not null and (jsonb_typeof(p_havola) <> 'object' or coalesce(p_havola->>'yol', '') !~ '^/[A-Za-z0-9/_-]{1,120}$') then
    return jsonb_build_object('ok', false, 'code', 'HAVOLA_INVALID'); end if;
  if coalesce(p_manba, '') not in ('suhbat', 'qolda') then return jsonb_build_object('ok', false, 'code', 'MANBA_INVALID'); end if;

  if p_id is not null then
    select * into v_x from public.t2_agent_xotira where id = p_id and kompaniya_id = p_kompaniya_id and profil_kod is null and kalit like 'smeta.%' for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
    if (v_x.foydalanuvchi_id is not null and v_x.foydalanuvchi_id <> p_actor_id) or (v_x.foydalanuvchi_id is null and v_rol = 'kuzatuvchi') then
      return jsonb_build_object('ok', false, 'code', 'WRITE_ROLE_REQUIRED'); end if;
    update public.t2_agent_xotira set mazmun = v_mazmun, tur = coalesce(p_tur, tur), havola = p_havola, manba = p_manba, muallif_id = p_actor_id,
           operation_id = p_operation_id, versiya = versiya + 1, yangilandi = now()
     where id = v_x.id and (mazmun, coalesce(tur, ''), coalesce(havola, 'null'::jsonb)) is distinct from (v_mazmun, coalesce(p_tur, tur, ''), coalesce(p_havola, 'null'::jsonb));
    v_res := jsonb_build_object('ok', true, 'id', v_x.id, 'tuzatildi', true);
  else
    if p_doira not in ('foydalanuvchi', 'kompaniya', 'obyekt') then return jsonb_build_object('ok', false, 'code', 'DARAJA_INVALID'); end if;
    if p_doira <> 'foydalanuvchi' and v_rol = 'kuzatuvchi' then return jsonb_build_object('ok', false, 'code', 'WRITE_ROLE_REQUIRED'); end if;
    if p_doira = 'obyekt' then
      if p_obyekt_id is null or not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
        return jsonb_build_object('ok', false, 'code', 'OBYEKT_DENIED'); end if;
      v_o := p_obyekt_id;
    elsif p_obyekt_id is not null then return jsonb_build_object('ok', false, 'code', 'PARAMS');
    end if;
    v_f := case when p_doira = 'foydalanuvchi' then p_actor_id end;
    v_kalit := 'smeta.ai.' || coalesce(v_o::text || '.', '') || substr(md5(lower(v_mazmun)), 1, 16);
    perform pg_advisory_xact_lock(hashtextextended('t2_ai_xotira:' || p_kompaniya_id || ':' || coalesce(v_f, 0), 0));
    select count(*) into v_n from public.t2_agent_xotira where kompaniya_id = p_kompaniya_id and foydalanuvchi_id is not distinct from v_f;
    if v_n >= 200 and not exists (select 1 from public.t2_agent_xotira where kompaniya_id = p_kompaniya_id and foydalanuvchi_id is not distinct from v_f and profil_kod is null and kalit = v_kalit) then
      return jsonb_build_object('ok', false, 'code', 'XOTIRA_TO_LA'); end if;
    insert into public.t2_agent_xotira (kompaniya_id, foydalanuvchi_id, obyekt_id, profil_kod, kalit, mazmun, tur, havola, manba, muallif_id, operation_id)
    values (p_kompaniya_id, v_f, v_o, null, v_kalit, v_mazmun, coalesce(p_tur, 'afzallik'), p_havola, p_manba, p_actor_id, p_operation_id)
    on conflict (coalesce(kompaniya_id, 0::bigint), coalesce(foydalanuvchi_id, 0::bigint), coalesce(profil_kod, ''::text), kalit)
    do update set mazmun = excluded.mazmun, tur = excluded.tur, havola = excluded.havola, manba = excluded.manba, muallif_id = excluded.muallif_id,
                  operation_id = excluded.operation_id, versiya = public.t2_agent_xotira.versiya + 1, yangilandi = now()
    returning id into v_id;
    v_res := jsonb_build_object('ok', true, 'id', v_id);
  end if;
  insert into public.t2_ai_xotira_amal(operation_id, actor_id, kompaniya_id, natija) values (p_operation_id, p_actor_id, p_kompaniya_id, v_res);
  perform public.t2_audit_yoz(p_kompaniya_id, 'ai_xotira_yoz', 'ai', null, format('id=%s op=%s', v_res->>'id', p_operation_id), 'actor:' || p_actor_id, null);
  return v_res;
end $$;

-- O'chirish: yozuv butunlay o'chadi (modelga boshqa hech qachon bormaydi). Huquq — tuzatish bilan bir xil.
create or replace function public.t2_ai_xotira_ochir_v1(p_actor_id bigint, p_kompaniya_id bigint, p_id bigint, p_operation_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_rol text; v_old jsonb; v_x public.t2_agent_xotira; v_res jsonb;
begin
  if p_operation_id is null or length(btrim(p_operation_id)) not between 8 and 80 then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  select natija into v_old from public.t2_ai_xotira_amal where operation_id = p_operation_id;
  if v_old is not null then return v_old || jsonb_build_object('takror', true); end if;
  select * into v_x from public.t2_agent_xotira where id = p_id and kompaniya_id = p_kompaniya_id and profil_kod is null and kalit like 'smeta.%' for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if (v_x.foydalanuvchi_id is not null and v_x.foydalanuvchi_id <> p_actor_id) or (v_x.foydalanuvchi_id is null and v_rol = 'kuzatuvchi') then
    return jsonb_build_object('ok', false, 'code', 'WRITE_ROLE_REQUIRED'); end if;
  delete from public.t2_agent_xotira where id = v_x.id;
  v_res := jsonb_build_object('ok', true, 'id', v_x.id, 'ochirildi', true);
  insert into public.t2_ai_xotira_amal(operation_id, actor_id, kompaniya_id, natija) values (p_operation_id, p_actor_id, p_kompaniya_id, v_res);
  perform public.t2_audit_yoz(p_kompaniya_id, 'ai_xotira_ochir', 'ai', null, format('id=%s op=%s', v_x.id, p_operation_id), 'actor:' || p_actor_id, null);
  return v_res;
end $$;

-- Eski o'qish (smeta AI, Jarvis eski yo'li): obyekt yozuvlari kompaniya xotirasi sifatida chiqmasin. Oxirgi ta'rif 20261106440000 dan, faqat `obyekt_id is null` qo'shildi.
create or replace function public.t2_smeta_xotira_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare g jsonb;
begin
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not (g->>'ok')::boolean then return g; end if;
  return jsonb_build_object('ok', true,
    'tizim', coalesce((select jsonb_agg(jsonb_build_object('kalit', kalit, 'mazmun', mazmun, 'yangilandi', yangilandi) order by yangilandi desc)
      from (select * from t2_agent_xotira where kompaniya_id is null and foydalanuvchi_id is null and obyekt_id is null and kalit like 'smeta.%' order by yangilandi desc limit 60) z), '[]'),
    'kompaniya', coalesce((select jsonb_agg(jsonb_build_object('kalit', kalit, 'mazmun', mazmun, 'yangilandi', yangilandi) order by yangilandi desc)
      from (select * from t2_agent_xotira where kompaniya_id = p_kompaniya_id and foydalanuvchi_id is null and obyekt_id is null and kalit like 'smeta.%' order by yangilandi desc limit 60) z), '[]'),
    'foydalanuvchi', coalesce((select jsonb_agg(jsonb_build_object('kalit', kalit, 'mazmun', mazmun, 'yangilandi', yangilandi) order by yangilandi desc)
      from (select * from t2_agent_xotira where kompaniya_id = p_kompaniya_id and foydalanuvchi_id = p_actor_id and obyekt_id is null and kalit like 'smeta.%' order by yangilandi desc limit 60) z), '[]'),
    'superadmin', public.t2_platforma_superadmin(p_actor_id));
end $$;

revoke all on function public._t2_ai_xotira_maxfiy(text) from public, anon, authenticated;
revoke all on function public._t2_ai_xotira_qator(public.t2_agent_xotira, bigint, text) from public, anon, authenticated;
revoke all on function public.t2_ai_xotira_royxat_v1(bigint, bigint, bigint, text) from public, anon, authenticated;
revoke all on function public.t2_ai_xotira_yoz_v1(bigint, bigint, text, bigint, text, bigint, text, text, jsonb, text) from public, anon, authenticated;
revoke all on function public.t2_ai_xotira_ochir_v1(bigint, bigint, bigint, text) from public, anon, authenticated;
revoke all on function public.t2_smeta_xotira_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public._t2_ai_xotira_maxfiy(text) to service_role;
grant execute on function public._t2_ai_xotira_qator(public.t2_agent_xotira, bigint, text) to service_role;
grant execute on function public.t2_ai_xotira_royxat_v1(bigint, bigint, bigint, text) to service_role;
grant execute on function public.t2_ai_xotira_yoz_v1(bigint, bigint, text, bigint, text, bigint, text, text, jsonb, text) to service_role;
grant execute on function public.t2_ai_xotira_ochir_v1(bigint, bigint, bigint, text) to service_role;
grant execute on function public.t2_smeta_xotira_v1(bigint, bigint) to service_role;
