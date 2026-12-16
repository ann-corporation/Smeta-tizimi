-- 20270212003600_t2_audit_jurnal_v1 — «Audit jurnali: kim, nima, qachon, nima uchun» (egasi 2026-12-17).
-- Bitta kompaniya/obyekt/hujjat bo'yicha BIRLASHGAN vaqt chizig'i (t2_audit_log ustida, FAQAT O'QISH; jadval/ustun/trigger o'zgarmaydi).
-- Ruxsat: mavjud rol-vakolat tekshiruvi (t2_actor_kompaniya_azo_tekshir) — boss/admin/superadmin; HECH QANDAY yangi kirish ochilmaydi.
-- Yengillik (Free): faqat (kompaniya_id, yaratilgan_vaqt desc) indeksi bo'yicha keyset-sahifalash (offset/count(*) yo'q), sahifa <= 100 qator;
--   matn filtrlari (kim/hujjat) vaqt oynasi bilan cheklanadi (sukut 92 kun); filtr ro'yxatlari (modul/kishilar) faqat birinchi sahifada, 90 kun oynasida.
-- Maydonlar: kim_nom (ism -> niqoblangan email/telefon -> username; xom sir hech qachon), kanal (web/mcp/ai/trigger/avto/tizim), amal, hujjat,
--   pul_oldin/pul_keyin/pul_farq (akt: hujjat_jami; tolov: summa — QAYD ETILGAN qiymat), sabab (sabab|sabab_izoh|izoh|reason), operation_id,
--   mijoz/sessiya (MCP yozuvlari), ip, oldin/keyin. Prodga faqat L0 qo'llaydi.
set local lock_timeout = '5s';

-- Tafsilot matnidan (JSON bo'lishi shart emas — qirqilgan bo'lsa ham) bitta qator qiymatini oladi: "kalit":"qiymat".
create or replace function public._t2_audit_matn_v1(p_tafsilot text, p_kalit text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select nullif(btrim(replace(replace(replace(
           substring(left(coalesce(p_tafsilot, ''), 20000) from ('"' || p_kalit || '"\s*:\s*"((?:[^"\\]|\\.)*)"')),
           '\"', '"'), '\n', ' '), '\\', '\')), '')
$$;

-- jsonb dan xavfsiz son (raqam yoki raqamli matn; boshqasi -> null; hech qachon xato bermaydi).
create or replace function public._t2_audit_son_v1(p jsonb, p_kalit text) returns numeric
language sql immutable set search_path = public, pg_temp as $$
  select case
    when p is null or jsonb_typeof(p) <> 'object' then null
    when jsonb_typeof(p -> p_kalit) = 'number' then (p ->> p_kalit)::numeric
    when jsonb_typeof(p -> p_kalit) = 'string' and (p ->> p_kalit) ~ '^-?[0-9]{1,18}(\.[0-9]{1,8})?$' then (p ->> p_kalit)::numeric
    else null end
$$;

create or replace function public.t2_audit_jurnal_v1(
  p_actor_id bigint, p_kompaniya_id bigint,
  p_obyekt_id bigint default null, p_modul text default null, p_kim text default null, p_hujjat text default null,
  p_dan timestamptz default null, p_gacha timestamptz default null,
  p_limit integer default 50, p_oldin_vaqt timestamptz default null, p_oldin_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_rol text;
  v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_modul text := nullif(btrim(coalesce(p_modul, '')), '');
  v_kim text := nullif(btrim(coalesce(p_kim, '')), '');
  v_hujjat text := nullif(btrim(coalesce(p_hujjat, '')), '');
  v_dan timestamptz := p_dan;
  v_kim_like text; v_hujjat_like text; v_idlar bigint[];
  v_qator jsonb; v_yana boolean; v_oxirgi jsonb; v_kishilar jsonb; v_modullar jsonb;
begin
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if v_rol not in ('boss', 'admin', 'superadmin') then
    return jsonb_build_object('ok', false, 'code', 'MANAGEMENT_ROLE_REQUIRED');
  end if;

  if (v_kim is not null or v_hujjat is not null) and v_dan is null then v_dan := now() - interval '92 days'; end if;
  v_kim := left(v_kim, 80); v_hujjat := left(v_hujjat, 80);
  v_kim_like := '%' || replace(replace(replace(coalesce(v_kim, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  v_hujjat_like := '%' || replace(replace(replace(coalesce(v_hujjat, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  -- «kim» ismi bo'yicha qidiruv: faqat shu kompaniya a'zolari orasidan (kichik jadval, azolik indeksi).
  if v_kim is not null then
    select array_agg(u.id) into v_idlar
      from public.t2_azolik z join public.t2_foydalanuvchi u on u.id = z.foydalanuvchi_id
     where z.kompaniya_id = p_kompaniya_id and (u.ism ilike v_kim_like or u.id::text = v_kim or u.username ilike v_kim_like);
  end if;

  with s as (
    select a.* from public.t2_audit_log a
     where a.kompaniya_id = p_kompaniya_id
       and (p_obyekt_id is null or a.obyekt_id = p_obyekt_id)
       and (v_modul is null or a.modul = v_modul)
       and (v_dan is null or a.yaratilgan_vaqt >= v_dan)
       and (p_gacha is null or a.yaratilgan_vaqt < p_gacha)
       and (p_oldin_vaqt is null or (a.yaratilgan_vaqt, a.id) < (p_oldin_vaqt, coalesce(p_oldin_id, 9223372036854775807)))
       and (v_kim is null or a.kim ilike v_kim_like or substring(a.kim from 'actor:([0-9]{1,12})')::bigint = any (coalesce(v_idlar, '{}'::bigint[])))
       and (v_hujjat is null or a.tafsilot ilike v_hujjat_like)
     order by a.yaratilgan_vaqt desc, a.id desc
     limit v_lim + 1),
  t as (select s.*, row_number() over (order by s.yaratilgan_vaqt desc, s.id desc) rn from s),
  d as (
    select t.*, t.rn <= v_lim as korsat,
           case when t.kim ~ 'actor:[0-9]{1,12}' then substring(t.kim from 'actor:([0-9]{1,12})')::bigint end as aid
      from t),
  r as (
    select d.*, u.ism, u.email, u.telefon, u.username,
           public._t2_audit_matn_v1(d.tafsilot, 'mijoz') as mijoz,
           public._t2_audit_matn_v1(d.tafsilot, 'sessiya') as sessiya,
           coalesce(public._t2_audit_matn_v1(d.tafsilot, 'sabab'), public._t2_audit_matn_v1(d.tafsilot, 'sabab_izoh'),
                    public._t2_audit_matn_v1(d.tafsilot, 'izoh'), public._t2_audit_matn_v1(d.tafsilot, 'reason'),
                    nullif(btrim(d.keyin ->> 'lifecycle_reason'), '')) as sabab,
           coalesce(public._t2_audit_matn_v1(d.tafsilot, 'operation_id'), nullif(d.keyin ->> 'operation_id', '')) as op_id,
           (d.aid is not null and public.t2_platforma_superadmin(d.aid)
             and not exists (select 1 from public.t2_azolik z where z.kompaniya_id = p_kompaniya_id and z.foydalanuvchi_id = d.aid and z.holat = 'faol')) as platforma_xodimi
      from d left join public.t2_foydalanuvchi u on u.id = d.aid
     where d.korsat),
  p as (
    select r.*,
           case when r.modul = 'tolov' then 'summa' else 'hujjat_jami' end as pul_kalit
      from r)
  select
    coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'vaqt', p.yaratilgan_vaqt, 'obyekt_id', p.obyekt_id, 'modul', p.modul, 'amal', p.amal_turi,
      'kim_id', p.aid,
      'kim_nom', case
          when p.platforma_xodimi then 'Platforma xodimi'
          when p.aid is not null then coalesce(
            nullif(btrim(p.ism), ''),
            case when p.email like '%@%' then left(split_part(p.email, '@', 1), 2) || '***@' || split_part(p.email, '@', 2) end,
            case when length(regexp_replace(coalesce(p.telefon, ''), '\D', '', 'g')) >= 4 then '***' || right(regexp_replace(p.telefon, '\D', '', 'g'), 4) end,
            nullif(btrim(p.username), ''), 'Foydalanuvchi #' || p.aid)
          else coalesce(p.kim, 'noma''lum') end,
      'kanal', case
          when p.modul = 'ai' or p.kim ~* '^(ai|agent)' then 'ai'
          when p.kim like 'mcp%' or p.amal_turi like 'mcp.%' or p.modul = 'mcp' then 'mcp'
          when p.kim like 'trigger:%' then 'trigger'
          when p.kim like 'avto%' then 'avto'
          when p.kim like 'tizim%' then 'tizim'
          when p.kim like 'actor:%' then 'web'
          else 'nomalum' end,
      'hujjat', case
          when p.modul = 'akt' then nullif(btrim(split_part(p.tafsilot, ' · ', 1)), '')
          when p.tafsilot ~ 'akt=[0-9]+' then 'akt #' || substring(p.tafsilot from 'akt=([0-9]+)')
          when left(p.tafsilot, 20000) ~ '"akt_id"\s*:\s*[0-9]+' then 'akt #' || substring(left(p.tafsilot, 20000) from '"akt_id"\s*:\s*([0-9]+)')
          when p.tafsilot is not null and left(p.tafsilot, 1) <> '{' then left(nullif(btrim(split_part(p.tafsilot, ' · ', 1)), ''), 80)
          else null end,
      'pul_oldin', public._t2_audit_son_v1(p.oldin, p.pul_kalit),
      'pul_keyin', public._t2_audit_son_v1(p.keyin, p.pul_kalit),
      'pul_farq', case when public._t2_audit_son_v1(p.oldin, p.pul_kalit) is not null and public._t2_audit_son_v1(p.keyin, p.pul_kalit) is not null
                       then public._t2_audit_son_v1(p.keyin, p.pul_kalit) - public._t2_audit_son_v1(p.oldin, p.pul_kalit) end,
      'sabab', left(p.sabab, 500), 'operation_id', left(p.op_id, 64), 'mijoz', left(p.mijoz, 80), 'sessiya', left(p.sessiya, 40),
      'ip', p.ip_manzil,
      'tafsilot', left(case when left(p.tafsilot, 1) = '{' then null else p.tafsilot end, 400),
      'oldin', p.oldin, 'keyin', p.keyin) order by p.yaratilgan_vaqt desc, p.id desc), '[]'::jsonb),
    (select count(*) > v_lim from t)
    into v_qator, v_yana
    from p;

  if jsonb_array_length(v_qator) > 0 then
    v_oxirgi := jsonb_build_object('vaqt', v_qator -> (jsonb_array_length(v_qator) - 1) -> 'vaqt', 'id', v_qator -> (jsonb_array_length(v_qator) - 1) -> 'id');
  end if;

  -- Filtr ro'yxatlari — faqat birinchi sahifada (kursorsiz), 90 kunlik oyna, qat'iy cheklangan.
  if p_oldin_vaqt is null then
    select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'nom', q.nom) order by q.nom), '[]'::jsonb) into v_kishilar from (
      select u.id, coalesce(nullif(btrim(u.ism), ''),
               case when u.email like '%@%' then left(split_part(u.email, '@', 1), 2) || '***@' || split_part(u.email, '@', 2) end,
               nullif(btrim(u.username), ''), 'Foydalanuvchi #' || u.id) as nom
        from public.t2_azolik z join public.t2_foydalanuvchi u on u.id = z.foydalanuvchi_id
       where z.kompaniya_id = p_kompaniya_id and z.holat = 'faol' limit 200) q;
    select coalesce(jsonb_agg(m.modul order by m.modul), '[]'::jsonb) into v_modullar from (
      select distinct a.modul from public.t2_audit_log a
       where a.kompaniya_id = p_kompaniya_id and a.modul is not null and a.yaratilgan_vaqt >= now() - interval '90 days' limit 60) m;
  end if;

  return jsonb_build_object('ok', true, 'qatorlar', v_qator, 'yana_bor', v_yana, 'keyingi', v_oxirgi,
    'kishilar', v_kishilar, 'modullar', v_modullar);
end $$;

revoke all on function public.t2_audit_jurnal_v1(bigint, bigint, bigint, text, text, text, timestamptz, timestamptz, integer, timestamptz, bigint) from public, anon, authenticated;
grant execute on function public.t2_audit_jurnal_v1(bigint, bigint, bigint, text, text, text, timestamptz, timestamptz, integer, timestamptz, bigint) to service_role;
revoke all on function public._t2_audit_matn_v1(text, text) from public, anon, authenticated;
revoke all on function public._t2_audit_son_v1(jsonb, text) from public, anon, authenticated;
