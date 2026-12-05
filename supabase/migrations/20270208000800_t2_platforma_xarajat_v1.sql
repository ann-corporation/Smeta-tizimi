-- 20270208000800 - Q1: platforma oylik xarajatlari (superadmin pult PR2 uchun). QO'LLANMAYDI (egasi tasdiqlaydi, tungi poezd).
-- Mavjud: xarajat jadvali YO'Q edi (tekshirildi). Ruxsat _t2_boshqaruv_tekshir (20261105300000, faqat platforma superadmin), audit t2_audit_yoz.
-- Qoidalar: summa NULL = noma'lum (0 emas); manfiy emas; (oy, manba, nom) bo'yicha bitta yozuv; saqlash operation_id bo'yicha idempotent.
-- DB: oyiga ~10 qator (< 0,01 MB/yil).
begin;
set local lock_timeout = '3s';

create table if not exists public.t2_platforma_xarajat (
  id bigint generated always as identity primary key,
  oy date not null check (oy = date_trunc('month', oy)::date),
  manba text not null check (manba in ('supabase', 'cloudflare_pages', 'cloudflare_workers', 'cloudflare_r2', 'ai_openrouter', 'claude_obuna', 'boshqa')),
  nom text not null check (length(btrim(nom)) between 1 and 120),
  summa numeric(14,2) check (summa is null or summa >= 0),
  valyuta text not null default 'USD' check (valyuta in ('USD', 'UZS')),
  izoh text check (izoh is null or length(izoh) <= 1000),
  yaratdi bigint not null,
  yaratildi timestamptz not null default now(),
  yangiladi bigint,
  yangilandi timestamptz,
  operation_id uuid not null,
  constraint t2_platforma_xarajat_uq unique (oy, manba, nom),
  constraint t2_platforma_xarajat_op_uq unique (operation_id)
);
alter table public.t2_platforma_xarajat enable row level security;
revoke all on public.t2_platforma_xarajat from anon, authenticated;

create or replace function public.t2_boshqaruv_xarajat_royxat_v1(p_actor_id bigint, p_oy_dan date default null, p_oy_gacha date default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp
set statement_timeout to '5s' as $$
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  return jsonb_build_object('ok', true, 'qatorlar', coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'oy', x.oy, 'manba', x.manba, 'nom', x.nom, 'summa', x.summa, 'valyuta', x.valyuta,
                                        'izoh', x.izoh, 'yaratildi', x.yaratildi, 'yangilandi', x.yangilandi) order by x.oy desc, x.manba, x.nom)
      from public.t2_platforma_xarajat x
     where (p_oy_dan is null or x.oy >= date_trunc('month', p_oy_dan)::date)
       and (p_oy_gacha is null or x.oy <= date_trunc('month', p_oy_gacha)::date)), '[]'::jsonb),
    -- Jami valyuta bo'yicha; NULL summali qator bo'lsa jami ham NULL (noma'lum), soni alohida.
    'jami', coalesce((select jsonb_object_agg(v.valyuta, jsonb_build_object('summa', v.s, 'nomalum_soni', v.n)) from (
      select valyuta, case when count(*) filter (where summa is null) > 0 then null else sum(summa) end s, count(*) filter (where summa is null) n
        from public.t2_platforma_xarajat
       where (p_oy_dan is null or oy >= date_trunc('month', p_oy_dan)::date) and (p_oy_gacha is null or oy <= date_trunc('month', p_oy_gacha)::date)
       group by valyuta) v), '{}'::jsonb));
end $$;

create or replace function public.t2_boshqaruv_xarajat_saqla_v1(p_actor_id bigint, p_oy date, p_manba text, p_nom text, p_summa numeric,
  p_valyuta text, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp
set statement_timeout to '5s' as $$
declare v_ak bigint; v_id bigint; v_eski numeric; v_yangi boolean;
begin
  v_ak := public._t2_boshqaruv_tekshir(p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_REQUIRED'); end if;
  select id into v_id from public.t2_platforma_xarajat where operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'id', v_id, 'idempotent', true); end if;
  if p_oy is null or p_manba is null or p_nom is null or btrim(p_nom) = '' then return jsonb_build_object('ok', false, 'code', 'MAYDON_KERAK'); end if;
  if p_summa is not null and p_summa < 0 then return jsonb_build_object('ok', false, 'code', 'SUMMA_NOTOGRI'); end if;
  begin
    select id, summa into v_id, v_eski from public.t2_platforma_xarajat
     where oy = date_trunc('month', p_oy)::date and manba = p_manba and nom = btrim(p_nom) for update;
    v_yangi := not found;
    if v_yangi then
      insert into public.t2_platforma_xarajat (oy, manba, nom, summa, valyuta, izoh, yaratdi, operation_id)
      values (date_trunc('month', p_oy)::date, p_manba, btrim(p_nom), p_summa, coalesce(p_valyuta, 'USD'), p_izoh, p_actor_id, p_operation_id)
      returning id into v_id;
    else
      update public.t2_platforma_xarajat set summa = p_summa, valyuta = coalesce(p_valyuta, valyuta), izoh = p_izoh,
             yangiladi = p_actor_id, yangilandi = now(), operation_id = p_operation_id where id = v_id;
    end if;
  exception when check_violation then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI');
  end;
  perform public.t2_audit_yoz(v_ak, 'platforma_xarajat', case when v_yangi then 'yarat' else 'yangila' end, v_id,
    format('%s %s/%s: %s -> %s %s', to_char(p_oy, 'YYYY-MM'), p_manba, btrim(p_nom), coalesce(v_eski::text, 'NULL'), coalesce(p_summa::text, 'NULL'), coalesce(p_valyuta, 'USD')),
    'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id, 'idempotent', false, 'yangi', v_yangi);
end $$;

revoke all on function public.t2_boshqaruv_xarajat_royxat_v1(bigint, date, date) from public, anon, authenticated;
revoke all on function public.t2_boshqaruv_xarajat_saqla_v1(bigint, date, text, text, numeric, text, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_boshqaruv_xarajat_royxat_v1(bigint, date, date) to service_role;
grant execute on function public.t2_boshqaruv_xarajat_saqla_v1(bigint, date, text, text, numeric, text, text, uuid) to service_role;

commit;
