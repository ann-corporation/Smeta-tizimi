-- JARVIS-CTX-SAQLASH-20261203: Jarvis suhbat konteksti («shu akt / shu obyekt») serverda saqlanadi.
-- Muammo: PR #795 konteksti faqat mijoz xotirasida (`ctx`) — sahifa qayta yuklansa / yangi Cloudflare isolate bo'lsa yo'qoladi.
-- ADDITIV: faqat yangi jadval + 3 funksiya. Mavjud jadval/funksiya o'zgarmaydi. Domen: ai (prefiks t2_jarvis). Migratsiyada BEGIN/COMMIT YO'Q.
-- ISHGA TUSHIRILMAGAN (production'ga qo'llash egasi qarori bilan, alohida).
--
-- HAJM BAHOSI (DB 491/500 MB — byudjet juda tor, shuning uchun ataylab kichik):
--   bitta qator: entities <=10 ta x ({kind<=6 B, id<=8 B, label<=80 B, ts 13 B} + kalitlar ~30 B) = <=~1.4 KB jsonb; odatda 3-4 ta, label'siz = ~0.3 KB.
--   qator + PK indeksi + sarlavha overhead ~0.15 KB => eng yomon ~1.6 KB, odatda ~0.5 KB.
--   (kompaniya, foydalanuvchi) boshiga <=20 qator (yozishda eng eskisi o'chadi) => eng yomon ~32 KB/foydalanuvchi, odatda ~5-10 KB.
--   100 faol foydalanuvchi: eng yomon ~3.2 MB, real <1 MB. Yozuv faqat ctx o'zgarganda (mijoz oxirgi ctx ni qaytarsa — yozilmaydi).
--   TTL: 30 kundan eski qatorlar t2_jarvis_ctx_tozala_v1() bilan o'chadi. YANGI CRON YO'Q (egasi qarori): funksiya qo'lda/mavjud
--   tungi tozalash oynasida chaqiriladi; shu paytgacha 20-qator limiti (lazy) o'sishni cheklaydi.
-- MAXFIYLIK: PK (kompaniya_id, actor_id, suhbat_id). Jadval to'g'ridan yopiq (RLS + no_direct_access + revoke); faqat service_role RPC,
--   actor sessiyadan, a'zolik t2_agent_scope_guard_v1 bilan. Har RPC qatorni actor_id + kompaniya_id bo'yicha cheklaydi (faqat o'z qatorlari).
--   Obyekt/akt/smeta id'lari yozishda ham, o'qishda ham SHU kompaniyaga tegishliligi bo'yicha qayta tekshiriladi (begona/o'chirilgan id tashlanadi).

create table if not exists public.t2_jarvis_ctx (
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  actor_id bigint not null references public.t2_foydalanuvchi(id) on delete cascade,
  suhbat_id text not null check (suhbat_id ~ '^[A-Za-z0-9_.-]{1,40}$'),
  entities jsonb not null default '[]'::jsonb check (jsonb_typeof(entities) = 'array' and jsonb_array_length(entities) <= 10 and octet_length(entities::text) <= 4096),
  updated_at timestamptz not null default now(),
  primary key (kompaniya_id, actor_id, suhbat_id)
);
create index if not exists t2_jarvis_ctx_yangi_idx on public.t2_jarvis_ctx (updated_at);
create index if not exists t2_jarvis_ctx_egasi_idx on public.t2_jarvis_ctx (kompaniya_id, actor_id, updated_at desc);

alter table public.t2_jarvis_ctx enable row level security;
drop policy if exists t2_jarvis_ctx_no_direct_access on public.t2_jarvis_ctx;
create policy t2_jarvis_ctx_no_direct_access on public.t2_jarvis_ctx using (false) with check (false);
revoke all on table public.t2_jarvis_ctx from public, anon, authenticated;
grant select, insert, update, delete on table public.t2_jarvis_ctx to service_role;

-- Kirish entity'larini tozalaydi: faqat kind in (obyekt, akt, smeta), id musbat butun, SHU kompaniyada mavjud; oxirgi 10 (kind,id bo'yicha takrorsiz, eng yangisi qoladi).
create or replace function public._t2_jarvis_ctx_tozala_v1(p_kompaniya_id bigint, p_entities jsonb)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  with raw as (
    select e.v, e.n, e.v ->> 'kind' as kind,
           case when e.v ->> 'id' ~ '^[1-9][0-9]{0,15}$' then (e.v ->> 'id')::bigint end as id
      from jsonb_array_elements(case when jsonb_typeof(p_entities) = 'array' then p_entities else '[]'::jsonb end) with ordinality as e(v, n)
     where jsonb_typeof(e.v) = 'object'
  ), ok as (
    select r.kind, r.id, r.n,
           nullif(left(regexp_replace(btrim(coalesce(r.v ->> 'label', '')), '\s+', ' ', 'g'), 80), '') as label,
           case when r.v ->> 'ts' ~ '^[0-9]{1,13}$' then (r.v ->> 'ts')::bigint else 0 end as ts
      from raw r
     where r.id is not null and r.id <= 9007199254740991 and (
       (r.kind = 'obyekt' and exists (select 1 from public.t2_obyekt o where o.id = r.id and o.kompaniya_id = p_kompaniya_id))
       or (r.kind = 'akt' and exists (select 1 from public.t2_akt a join public.t2_obyekt o on o.id = a.obyekt_id where a.id = r.id and o.kompaniya_id = p_kompaniya_id))
       or (r.kind = 'smeta' and exists (select 1 from public.t2_smeta_paket s where s.id = r.id and s.kompaniya_id = p_kompaniya_id)))
  ), dedup as (
    select distinct on (kind, id) kind, id, label, ts, n from ok order by kind, id, n desc
  ), last10 as (
    select * from dedup order by n desc limit 10
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('kind', kind, 'id', id, 'label', label, 'ts', ts)) order by n), '[]'::jsonb) from last10
$$;

-- O'qish: [{kind,id,label?,ts}] (eskidan yangiga), qayta tekshirilgan.
create or replace function public.t2_jarvis_ctx_ol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_suhbat_id text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb; v_e jsonb;
begin
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not (g ->> 'ok')::boolean then return g; end if;
  if p_suhbat_id is null or p_suhbat_id !~ '^[A-Za-z0-9_.-]{1,40}$' then return jsonb_build_object('ok', false, 'code', 'CTX_INVALID'); end if;
  select c.entities into v_e from public.t2_jarvis_ctx c
   where c.kompaniya_id = p_kompaniya_id and c.actor_id = p_actor_id and c.suhbat_id = p_suhbat_id
     and c.updated_at > now() - interval '30 days';
  return jsonb_build_object('ok', true, 'entities', public._t2_jarvis_ctx_tozala_v1(p_kompaniya_id, coalesce(v_e, '[]'::jsonb)));
end $$;

-- Yozish (idempotent): yangi entity'lar mavjudlariga qo'shiladi, (kind,id) takrorsiz, oxirgi 10. Payload <= 4 KB.
create or replace function public.t2_jarvis_ctx_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_suhbat_id text, p_entities jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb; v_old jsonb; v_new jsonb; v_all jsonb;
begin
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not (g ->> 'ok')::boolean then return g; end if;
  if p_suhbat_id is null or p_suhbat_id !~ '^[A-Za-z0-9_.-]{1,40}$' or p_entities is null or jsonb_typeof(p_entities) <> 'array' then
    return jsonb_build_object('ok', false, 'code', 'CTX_INVALID');
  end if;
  if octet_length(p_entities::text) > 4096 or jsonb_array_length(p_entities) > 50 then
    return jsonb_build_object('ok', false, 'code', 'CTX_TOO_LARGE');
  end if;
  v_new := public._t2_jarvis_ctx_tozala_v1(p_kompaniya_id, p_entities);
  if jsonb_array_length(v_new) = 0 then return jsonb_build_object('ok', true, 'saqlandi', false); end if;
  select c.entities into v_old from public.t2_jarvis_ctx c
   where c.kompaniya_id = p_kompaniya_id and c.actor_id = p_actor_id and c.suhbat_id = p_suhbat_id for update;
  v_all := public._t2_jarvis_ctx_tozala_v1(p_kompaniya_id, coalesce(v_old, '[]'::jsonb) || v_new);
  insert into public.t2_jarvis_ctx (kompaniya_id, actor_id, suhbat_id, entities, updated_at)
  values (p_kompaniya_id, p_actor_id, p_suhbat_id, v_all, now())
  on conflict (kompaniya_id, actor_id, suhbat_id) do update set entities = excluded.entities, updated_at = now();
  -- Lazy o'sish limiti: (kompaniya, foydalanuvchi) boshiga <=20 qator.
  delete from public.t2_jarvis_ctx x where x.kompaniya_id = p_kompaniya_id and x.actor_id = p_actor_id and x.suhbat_id in (
    select y.suhbat_id from public.t2_jarvis_ctx y where y.kompaniya_id = p_kompaniya_id and y.actor_id = p_actor_id
     order by y.updated_at desc, y.suhbat_id offset 20);
  return jsonb_build_object('ok', true, 'saqlandi', true, 'soni', jsonb_array_length(v_all));
end $$;

-- TTL: 30 kundan eski qatorlar (cron YO'Q; qo'lda yoki mavjud tungi oynada chaqiriladi). Partiyalab; o'chirilgan soni qaytadi.
create or replace function public.t2_jarvis_ctx_tozala_v1(p_limit integer default 5000)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n integer;
begin
  with d as (
    select kompaniya_id, actor_id, suhbat_id from public.t2_jarvis_ctx
     where updated_at < now() - interval '30 days' order by updated_at limit greatest(1, least(coalesce(p_limit, 5000), 20000)) for update skip locked)
  delete from public.t2_jarvis_ctx c using d where c.kompaniya_id = d.kompaniya_id and c.actor_id = d.actor_id and c.suhbat_id = d.suhbat_id;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

do $grants$
declare f text;
begin
  foreach f in array array[
    'public._t2_jarvis_ctx_tozala_v1(bigint,jsonb)', 'public.t2_jarvis_ctx_ol_v1(bigint,bigint,text)',
    'public.t2_jarvis_ctx_yoz_v1(bigint,bigint,text,jsonb)', 'public.t2_jarvis_ctx_tozala_v1(integer)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $grants$;
