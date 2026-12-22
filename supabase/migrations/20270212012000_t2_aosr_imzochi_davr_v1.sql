-- 20270212012000 - WP-16 / A-03: imzochi DAVRLARI (imzochi almashsa, akt sanasidagi kishi chiqadi).
-- t2_obyekt_imzochi har (daraja, rol) uchun BITTA joriy qator saqlaydi: imzochi almashsa eski kishi yo'qoladi va eski aktlar
-- (akt sanasidagi kishi) noto'g'ri tekshiriladi. Bu migratsiya faqat QO'SHADI (mavjud jadval/funksiyalar o'zgarmaydi):
--   * t2_obyekt_imzochi_davr  - (obyekt, ixtiyoriy razdel, rol) bo'yicha [dan, gacha] davrlar;
--   * t2_imzochi_davr_yoz_v1  - davr qo'shish (idempotent: operation_id; kesishgan davr rad etiladi);
--   * t2_imzochi_davr_royxat_v1 - obyekt davrlari ro'yxati;
--   * t2_imzochi_sanada_v1    - berilgan sanada har rol bo'yicha kim imzolagan (razdel davri obyekt davridan ustun);
--                               davr topilmagan rol `yetishmaydi` ro'yxatida - joriy kishi o'ylab topilmaydi.
-- Mavjud aktlar va t2_obyekt_imzochi ga TEGILMAYDI (rule 13). Faqat service_role. Frontend bu funksiyalar yo'q bo'lsa avvalgidek ishlaydi.
-- Rollback: 20270212012000_t2_aosr_imzochi_davr_v1.rollback.sql.
set local statement_timeout = '120s';

create table if not exists public.t2_obyekt_imzochi_davr (
  id            bigint generated always as identity primary key,
  kompaniya_id  bigint not null references public.t2_kompaniya(id) on delete cascade,
  obyekt_id     bigint not null references public.t2_obyekt(id) on delete cascade,
  razdel_id     bigint references public.t2_qator(id) on delete cascade,
  rol           text   not null check (rol in ('zakazchik','pudratchi','subpudratchi','texnadzor','loyihachi')),
  tashkilot     text   check (tashkilot is null or length(tashkilot) <= 200),
  lavozim       text   check (lavozim   is null or length(lavozim)   <= 200),
  fio           text   not null check (length(btrim(fio)) between 1 and 200),
  dan           date   not null,
  gacha         date,
  operation_id  uuid,
  yozgan_actor  bigint,
  yaratildi     timestamptz not null default now(),
  constraint t2_obyekt_imzochi_davr_oraliq_ck check (gacha is null or gacha >= dan)
);
create unique index if not exists t2_obyekt_imzochi_davr_op_uq on public.t2_obyekt_imzochi_davr (operation_id) where operation_id is not null;
create index if not exists t2_obyekt_imzochi_davr_qidiruv_idx on public.t2_obyekt_imzochi_davr (obyekt_id, rol, dan);
comment on table public.t2_obyekt_imzochi_davr is
  'Imzochi davrlari (WP-16/A-03): obyekt/razdel + rol bo''yicha [dan, gacha]. Faqat t2_imzochi_davr_*_v1 va t2_imzochi_sanada_v1 (service_role).';
alter table public.t2_obyekt_imzochi_davr enable row level security;
revoke all on public.t2_obyekt_imzochi_davr from public, anon, authenticated;

create or replace function public.t2_imzochi_davr_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_razdel_id bigint, p_rol text, p_fio text,
  p_lavozim text, p_tashkilot text, p_dan date, p_gacha date, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_id bigint; v_res jsonb; v_kes bigint;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_KERAK', 'error', 'operation_id majburiy'); end if;
  v_prev := public._t2_aosr_log_oqi_v1(p_operation_id);
  if v_prev is not null then return v_prev; end if;
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  if p_razdel_id is not null and not exists (select 1 from public.t2_qator where id = p_razdel_id and obyekt_id = p_obyekt_id and tur = 'rz' and versiya_holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'RAZDEL_TOPILMADI', 'error', 'Razdel bu obyektda yo''q');
  end if;
  if p_rol is null or p_rol not in ('zakazchik','pudratchi','subpudratchi','texnadzor','loyihachi') then
    return jsonb_build_object('ok', false, 'code', 'ROL_NOTOGRI', 'error', 'Rol noto''g''ri');
  end if;
  if nullif(btrim(coalesce(p_fio, '')), '') is null or length(btrim(p_fio)) > 200 then
    return jsonb_build_object('ok', false, 'code', 'FIO_KERAK', 'error', 'F.I.Sh. kerak (1..200 belgi)');
  end if;
  if p_dan is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK', 'error', 'Boshlanish sanasi kerak'); end if;
  if p_gacha is not null and p_gacha < p_dan then return jsonb_build_object('ok', false, 'code', 'SANA_TESKARI', 'error', 'Tugash boshlanishdan oldin bo''lolmaydi'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_imzochi_davr:' || p_obyekt_id::text, 0));
  -- Bir xil (obyekt, razdel, rol) uchun davrlar kesishmaydi (null gacha = cheksiz).
  select d.id into v_kes from public.t2_obyekt_imzochi_davr d
   where d.obyekt_id = p_obyekt_id and d.rol = p_rol and d.razdel_id is not distinct from p_razdel_id
     and d.dan <= coalesce(p_gacha, 'infinity'::date) and coalesce(d.gacha, 'infinity'::date) >= p_dan
   limit 1;
  if found then return jsonb_build_object('ok', false, 'code', 'DAVR_KESISHADI', 'error', 'Bu rol uchun davr mavjud davr bilan kesishadi', 'davr_id', v_kes); end if;
  insert into public.t2_obyekt_imzochi_davr (kompaniya_id, obyekt_id, razdel_id, rol, tashkilot, lavozim, fio, dan, gacha, operation_id, yozgan_actor)
  values (p_kompaniya_id, p_obyekt_id, p_razdel_id, p_rol, nullif(btrim(coalesce(p_tashkilot, '')), ''), nullif(btrim(coalesce(p_lavozim, '')), ''),
          btrim(p_fio), p_dan, p_gacha, p_operation_id, p_actor_id)
  returning id into v_id;
  v_res := jsonb_build_object('ok', true, 'id', v_id);
  perform public.t2_audit_yoz(p_kompaniya_id, 'imzochi_davr_yoz', 'smeta', p_obyekt_id,
    format('rol=%s dan=%s gacha=%s razdel=%s operation_id=%s', p_rol, p_dan, coalesce(p_gacha::text, '-'), coalesce(p_razdel_id::text, '-'), p_operation_id), 'actor:' || p_actor_id::text, null);
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'imzochi_davr_yoz_v1', v_res);
  return v_res;
end $$;

create or replace function public.t2_imzochi_davr_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  return jsonb_build_object('ok', true, 'davrlar', coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'rol', d.rol, 'razdel_id', d.razdel_id, 'fio', d.fio, 'lavozim', d.lavozim,
                                        'tashkilot', d.tashkilot, 'dan', d.dan, 'gacha', d.gacha) order by d.rol, d.dan)
      from public.t2_obyekt_imzochi_davr d where d.obyekt_id = p_obyekt_id and d.kompaniya_id = p_kompaniya_id), '[]'::jsonb));
end $$;

create or replace function public.t2_imzochi_sanada_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_razdel_id bigint, p_sana date)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text; d record; v_out jsonb := '{}'::jsonb; v_yet jsonb := '[]'::jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if p_sana is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK', 'error', 'Sana kerak'); end if;
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi');
  end if;
  foreach v_rol in array array['zakazchik','pudratchi','subpudratchi','texnadzor','loyihachi'] loop
    select x.fio, x.lavozim, x.tashkilot, x.dan, x.gacha, x.razdel_id into d
      from public.t2_obyekt_imzochi_davr x
     where x.obyekt_id = p_obyekt_id and x.kompaniya_id = p_kompaniya_id and x.rol = v_rol
       and (x.razdel_id is null or x.razdel_id = p_razdel_id)
       and x.dan <= p_sana and (x.gacha is null or x.gacha >= p_sana)
     order by (x.razdel_id is not null) desc, x.dan desc limit 1;
    if found then
      v_out := v_out || jsonb_build_object(v_rol, jsonb_strip_nulls(jsonb_build_object('fio', d.fio, 'lavozim', d.lavozim, 'tashkilot', d.tashkilot,
                'dan', d.dan, 'gacha', d.gacha, 'daraja', case when d.razdel_id is null then 'obyekt' else 'razdel' end)));
    else
      v_yet := v_yet || to_jsonb(v_rol);
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'sana', p_sana, 'imzochilar', v_out, 'yetishmaydi', v_yet);
end $$;

revoke all on function public.t2_imzochi_davr_yoz_v1(bigint,bigint,bigint,bigint,text,text,text,text,date,date,uuid) from public, anon, authenticated;
revoke all on function public.t2_imzochi_davr_royxat_v1(bigint,bigint,bigint) from public, anon, authenticated;
revoke all on function public.t2_imzochi_sanada_v1(bigint,bigint,bigint,bigint,date) from public, anon, authenticated;
grant execute on function public.t2_imzochi_davr_yoz_v1(bigint,bigint,bigint,bigint,text,text,text,text,date,date,uuid) to service_role;
grant execute on function public.t2_imzochi_davr_royxat_v1(bigint,bigint,bigint) to service_role;
grant execute on function public.t2_imzochi_sanada_v1(bigint,bigint,bigint,bigint,date) to service_role;
