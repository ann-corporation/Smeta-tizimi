-- T2-OBYEKT-RUXSAT-V1: obyekt bo'yicha ruxsatnomalar va kommunal texnik shartlar (TSh) reestri (davlat organlari va kommunal tarmoq tomoni).
-- QO'LLANMAYDI (egasi tasdiqlaydi). Backfill YO'Q, issiq jadvalga trigger YO'Q.
--  1) t2_obyekt_ruxsat — BITTA jadval, ikki guruh (tur bo'yicha): ruxsat (qurilish ruxsatnomasi, ekspertiza xulosasi, GASN/nazorat xabarnomasi,
--     qabul komissiyasi dalolatnomasi) va TSh (elektr, suv, gaz, kanalizatsiya, issiqlik). Har yozuv: beruvchi, raqam, sana, muddat, holat,
--     fayl (MAVJUD t2_hm_fayl = Disk; baytlar R2'da, bu yerda faqat id), mas'ul shaxs.
--  2) Ko'rish: obyekt a'zosi (company.read + _t2_obyekt_doira_ok — mavjud obyekt doirasi). Tahrir: document.write + rol boss/director/admin/pto.
--  3) Muddat eslatmasi: t2_obyekt_ruxsat_eslatma_v1() muddatiga 30/7/1 kun qolganlar uchun MAVJUD t2_outbox_yoz -> t2_bildirishnoma
--     mexanizmiga 'hujjat.muddat_yaqin' yozadi (Telegram/push yetkazish ham shu mavzu orqali tayyor). Kuniga bir marta (pg_cron, bo'lsa).
-- Pul YO'Q. t2_qator o'quvchisi YO'Q (versiya: texnik). Faqat service_role (shlyuz /api/ruxsat). BEGIN/COMMIT yo'q.
-- Hajm: ~330 B/qator, obyektga ~5-15 qator; 1500 qator/yil ~0.5 MB.
set local statement_timeout = '60s';

create table if not exists public.t2_obyekt_ruxsat (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  obyekt_id bigint not null references public.t2_obyekt(id) on delete cascade,
  tur text not null check (tur in (
    'qurilish_ruxsat', 'ekspertiza', 'gasn_xabarnoma', 'qabul_dalolatnoma', 'boshqa_ruxsat',
    'elektr_tsh', 'suv_tsh', 'gaz_tsh', 'kanal_tsh', 'issiqlik_tsh')),
  beruvchi_nom text check (beruvchi_nom is null or length(btrim(beruvchi_nom)) between 2 and 160),
  raqam text check (raqam is null or length(btrim(raqam)) between 1 and 60),
  sana date,
  muddat date,
  holat text not null default 'amalda' check (holat in ('ariza', 'amalda', 'rad', 'bekor')),
  masul_id bigint,
  fayl_id bigint references public.t2_hm_fayl(id) on delete set null,
  izoh text check (izoh is null or length(izoh) <= 500),
  yaratdi_id bigint not null,
  yangiladi_id bigint,
  operation_id uuid,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  check (muddat is null or sana is null or muddat >= sana)
);
create index if not exists t2_obyekt_ruxsat_obyekt_ix on public.t2_obyekt_ruxsat (kompaniya_id, obyekt_id, id desc);
create index if not exists t2_obyekt_ruxsat_muddat_ix on public.t2_obyekt_ruxsat (muddat) where holat = 'amalda' and muddat is not null;
create unique index if not exists t2_obyekt_ruxsat_op_uq on public.t2_obyekt_ruxsat (kompaniya_id, operation_id) where operation_id is not null;
alter table public.t2_obyekt_ruxsat enable row level security;
revoke all on public.t2_obyekt_ruxsat from public, anon, authenticated;
comment on table public.t2_obyekt_ruxsat is
  'Obyekt ruxsatnomalari va kommunal texnik shartlar reestri. Fayl — faqat t2_hm_fayl id (R2). Faqat t2_obyekt_ruxsat_* funksiyalari yozadi.';

-- ───────── Ichki yordamchilar ─────────
create or replace function public._t2_obyekt_ruxsat_guruh_v1(p_tur text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case when p_tur in ('elektr_tsh', 'suv_tsh', 'gaz_tsh', 'kanal_tsh', 'issiqlik_tsh') then 'tsh' else 'ruxsat' end
$$;

-- Hosila holat (saqlanmaydi): amalda | tugayapti (<=30 kun) | muddati_otgan | ariza | rad | bekor.
create or replace function public._t2_obyekt_ruxsat_holat_v1(p_holat text, p_muddat date) returns text
language sql stable set search_path = public, pg_temp as $$
  select case when p_holat <> 'amalda' then p_holat when p_muddat is null then 'amalda'
              when p_muddat < current_date then 'muddati_otgan' when p_muddat <= current_date + 30 then 'tugayapti' else 'amalda' end
$$;

-- Tahrir huquqi: faqat direktor (boss/director), PTO, admin (yoki platforma superadmini). Ko'rish — obyekt a'zolari.
create or replace function public._t2_obyekt_ruxsat_tahrir_ok_v1(p_actor_id bigint, p_kompaniya_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.t2_platforma_superadmin(p_actor_id) or exists (
    select 1 from public.t2_azolik a
     where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' and a.rol in ('boss', 'director', 'admin', 'pto'))
$$;

-- ───────── Saqlash (yaratish / yangilash) ─────────
create or replace function public.t2_obyekt_ruxsat_saqla_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_ruxsat_id bigint, p_tur text, p_beruvchi_nom text, p_raqam text,
  p_sana date, p_muddat date, p_holat text, p_masul_id bigint, p_fayl_id bigint, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_nom text := nullif(btrim(coalesce(p_beruvchi_nom, '')), ''); v_raqam text := nullif(btrim(coalesce(p_raqam, '')), '');
  v_izoh text := nullif(btrim(coalesce(p_izoh, '')), ''); v_holat text := coalesce(nullif(p_holat, ''), 'amalda');
  r public.t2_obyekt_ruxsat; v_id bigint; v_yangi integer;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  if not public._t2_obyekt_ruxsat_tahrir_ok_v1(p_actor_id, p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'ROL_RUXSATSIZ', 'error', 'Tahrir faqat direktor, PTO va admin uchun.');
  end if;
  if p_ruxsat_id is null and p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_tur is null or p_tur not in ('qurilish_ruxsat', 'ekspertiza', 'gasn_xabarnoma', 'qabul_dalolatnoma', 'boshqa_ruxsat',
                                    'elektr_tsh', 'suv_tsh', 'gaz_tsh', 'kanal_tsh', 'issiqlik_tsh') then
    return jsonb_build_object('ok', false, 'code', 'TUR_NOTOGRI'); end if;
  if v_holat not in ('ariza', 'amalda', 'rad', 'bekor') then return jsonb_build_object('ok', false, 'code', 'HOLAT_NOTOGRI'); end if;
  if (v_nom is not null and length(v_nom) not between 2 and 160) or (v_raqam is not null and length(v_raqam) > 60) or length(coalesce(v_izoh, '')) > 500 then
    return jsonb_build_object('ok', false, 'code', 'MATN_NOTOGRI'); end if;
  if p_muddat is not null and p_sana is not null and p_muddat < p_sana then return jsonb_build_object('ok', false, 'code', 'MUDDAT_NOTOGRI'); end if;
  if p_ruxsat_id is not null then
    select * into r from public.t2_obyekt_ruxsat where id = p_ruxsat_id and kompaniya_id = p_kompaniya_id;
    if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
    if p_obyekt_id is distinct from r.obyekt_id then return jsonb_build_object('ok', false, 'code', 'OBYEKT_OZGARMAYDI'); end if;
  elsif not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA');
  end if;
  if not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  if p_masul_id is not null and not exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_masul_id and a.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'MASUL_BEGONA'); end if;
  if p_fayl_id is not null and not exists (select 1 from public.t2_hm_fayl f where f.id = p_fayl_id and f.kompaniya_id = p_kompaniya_id and f.savatda is null) then
    return jsonb_build_object('ok', false, 'code', 'FAYL_BEGONA'); end if;

  if p_ruxsat_id is null then
    insert into public.t2_obyekt_ruxsat (kompaniya_id, obyekt_id, tur, beruvchi_nom, raqam, sana, muddat, holat, masul_id, fayl_id, izoh, yaratdi_id, operation_id)
      values (p_kompaniya_id, p_obyekt_id, p_tur, v_nom, v_raqam, p_sana, p_muddat, v_holat, p_masul_id, p_fayl_id, v_izoh, p_actor_id, p_operation_id)
      on conflict (kompaniya_id, operation_id) where operation_id is not null do nothing
      returning id into v_id;
    if v_id is null then
      select id into v_id from public.t2_obyekt_ruxsat where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
      return jsonb_build_object('ok', true, 'id', v_id, 'takror', true);
    end if;
    perform public.t2_audit_yoz(p_kompaniya_id, 'obyekt_ruxsat_yarat', 'obyekt_ruxsat', p_obyekt_id, format('ruxsat=%s tur=%s', v_id, p_tur), 'actor:' || p_actor_id, null);
    return jsonb_build_object('ok', true, 'id', v_id);
  end if;
  -- Yangilash: faqat o'zgargan qatorga tegiladi.
  update public.t2_obyekt_ruxsat set tur = p_tur, beruvchi_nom = v_nom, raqam = v_raqam, sana = p_sana, muddat = p_muddat, holat = v_holat,
         masul_id = p_masul_id, fayl_id = p_fayl_id, izoh = v_izoh, yangiladi_id = p_actor_id, yangilandi = now()
   where id = p_ruxsat_id and kompaniya_id = p_kompaniya_id
     and (tur, beruvchi_nom, raqam, sana, muddat, holat, masul_id, fayl_id, izoh)
         is distinct from (p_tur, v_nom, v_raqam, p_sana, p_muddat, v_holat, p_masul_id, p_fayl_id, v_izoh);
  get diagnostics v_yangi = row_count;
  if v_yangi > 0 then
    perform public.t2_audit_yoz(p_kompaniya_id, 'obyekt_ruxsat_yangila', 'obyekt_ruxsat', p_obyekt_id, format('ruxsat=%s tur=%s holat=%s', p_ruxsat_id, p_tur, v_holat), 'actor:' || p_actor_id, null);
  end if;
  return jsonb_build_object('ok', true, 'id', p_ruxsat_id, 'ozgarmadi', v_yangi = 0);
end $$;

-- ───────── Ro'yxat (faqat o'qish) ─────────
create or replace function public.t2_obyekt_ruxsat_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint default null, p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 200); v_q jsonb;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.read');
  select coalesce(jsonb_agg(x.j order by (x.muddat is null), x.muddat, x.id desc), '[]'::jsonb) into v_q from (
    select r.id, r.muddat, jsonb_build_object(
      'id', r.id, 'obyekt_id', r.obyekt_id, 'obyekt_nom', o.nom, 'tur', r.tur, 'guruh', public._t2_obyekt_ruxsat_guruh_v1(r.tur),
      'beruvchi_nom', r.beruvchi_nom, 'raqam', r.raqam, 'sana', r.sana, 'muddat', r.muddat,
      'holat', r.holat, 'holat_hosila', public._t2_obyekt_ruxsat_holat_v1(r.holat, r.muddat),
      'kun_qoldi', case when r.holat = 'amalda' and r.muddat is not null then r.muddat - current_date end,
      'masul_id', r.masul_id, 'masul_nom', coalesce(f.ism, f.login), 'fayl_id', r.fayl_id, 'fayl_nom', hf.nom, 'izoh', r.izoh) as j
      from public.t2_obyekt_ruxsat r
      join public.t2_obyekt o on o.id = r.obyekt_id
      left join public.t2_foydalanuvchi f on f.id = r.masul_id
      left join public.t2_hm_fayl hf on hf.id = r.fayl_id
     where r.kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or r.obyekt_id = p_obyekt_id)
       and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, r.obyekt_id)
     order by (r.muddat is null), r.muddat, r.id desc limit v_lim) x;
  return jsonb_build_object('ok', true, 'qatorlar', v_q, 'tahrir', public._t2_obyekt_ruxsat_tahrir_ok_v1(p_actor_id, p_kompaniya_id));
end $$;

-- ───────── Muddat eslatmasi: 30 / 7 / 1 kun qolganda (mavjud outbox -> bildirishnoma) ─────────
-- Kuniga bir marta (service_role / pg_cron). Idempotent: operation_id = md5(id : kun : muddat) — muddat o'zgarsa yangi eslatma.
-- Qabul qiluvchilar: mas'ul shaxs + kompaniyaning boss/admin/rahbar/director/pto a'zolari (t2_outbox_ishlov_v1 qoidasi).
create or replace function public.t2_obyekt_ruxsat_eslatma_v1()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; v_n integer := 0;
begin
  for r in select x.id, x.kompaniya_id, x.obyekt_id, x.tur, x.muddat, x.masul_id, (x.muddat - current_date) as kun
             from public.t2_obyekt_ruxsat x
            where x.holat = 'amalda' and x.muddat in (current_date + 30, current_date + 7, current_date + 1) loop
    perform public.t2_outbox_yoz(r.kompaniya_id, 'hujjat.muddat_yaqin', 't2_obyekt_ruxsat', r.id,
      jsonb_build_object('ruxsat_id', r.id, 'obyekt_id', r.obyekt_id, 'tur', r.tur, 'muddat', r.muddat, 'kun', r.kun), null,
      md5('ruxsat:' || r.id || ':' || r.kun || ':' || r.muddat)::uuid, r.obyekt_id, null,
      array[r.kompaniya_id], case when r.masul_id is null then '{}'::bigint[] else array[r.masul_id] end);
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'hodisa', v_n);
end $$;

comment on function public.t2_obyekt_ruxsat_saqla_v1(bigint,bigint,bigint,bigint,text,text,text,date,date,text,bigint,bigint,text,uuid) is
  'versiya: texnik. Obyekt ruxsatnomasi/TSh yaratish va yangilash (document.write + rol boss/director/admin/pto; operation_id; audit).';
comment on function public.t2_obyekt_ruxsat_royxat_v1(bigint,bigint,bigint,integer) is
  'versiya: texnik. Obyekt ruxsatnoma/TSh ro''yxati (company.read + obyekt doirasi; faqat o''qish).';
comment on function public.t2_obyekt_ruxsat_eslatma_v1() is
  'versiya: texnik. Muddatiga 30/7/1 kun qolgan ruxsat/TSh uchun outbox hodisasi (hujjat.muddat_yaqin); kuniga bir marta.';

do $$ declare f text; begin
  foreach f in array array[
    'public._t2_obyekt_ruxsat_guruh_v1(text)', 'public._t2_obyekt_ruxsat_holat_v1(text,date)', 'public._t2_obyekt_ruxsat_tahrir_ok_v1(bigint,bigint)',
    'public.t2_obyekt_ruxsat_saqla_v1(bigint,bigint,bigint,bigint,text,text,text,date,date,text,bigint,bigint,text,uuid)',
    'public.t2_obyekt_ruxsat_royxat_v1(bigint,bigint,bigint,integer)', 'public.t2_obyekt_ruxsat_eslatma_v1()']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- pg_cron (prodda yoqilgan): 03:10 UTC = 08:10 Toshkent. Yo'q bo'lsa — ogohlantirish (tashqi scheduler chaqiradi).
do $cron$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise warning 'pg_cron yoqilmagan — t2-obyekt-ruxsat-eslatma job yaratilmadi';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 't2-obyekt-ruxsat-eslatma') then perform cron.unschedule('t2-obyekt-ruxsat-eslatma'); end if;
  perform cron.schedule('t2-obyekt-ruxsat-eslatma', '10 3 * * *', 'select public.t2_obyekt_ruxsat_eslatma_v1()');
end $cron$;
