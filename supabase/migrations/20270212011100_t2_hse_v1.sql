-- 20270212011100_t2_hse_v1 — mehnat muhofazasi (охрана труда): instruktaj yozuvlari (kirish, birlamchi, takroriy, rejadan tashqari, maqsadli).
-- File only: never applied by the author (L0 tests and applies). Depends on: t2_kompaniya, t2_obyekt, t2_kadr_mustaqil, t2_kadr_bog (HR),
-- public.t2_actor_kompaniya_azo_tekshir, public.t2_permission_allowed_v2.
--
-- WHY A NEW TABLE: no existing table records who was briefed, when, by whom. t2_hr_* holds pay data, t2_kadr_bog only the employee-object link.
-- NAME: `t2_hr_hse_instruktaj` deliberately does not end in _log/_tarix/_audit/_jurnal/_ozgarish/_qoralama/_versiya: it is the legal source of the printed
-- journals, kept as the company's own record (never auto-archived or auto-deleted). Hence NO archive-policy entry is needed.
--
-- WHAT IS STORED: one row per (briefing operation, employee): object, kind, date, instructor's name as text (the instructor may not be a user), topic.
-- No PII (no PINFL/passport/pay): the screen reads names and positions only. Rows are never edited or deleted: a mistake is cancelled by a storno
-- stamp (bekor + reason + operation), the cancelled row stays visible in the audit trail and is ignored by the due-date calculation.
-- NOTHING CHANGES UNTIL APPLIED: the web screen keeps working with the HR roster, generates documents, and says plainly that briefings cannot be saved yet.
--
-- PERMISSIONS (existing capabilities only, no new role array): read = document.read OR hr.read; write = document.write
-- (role mehnat_muhofaza already holds document.read/document.write, see 20270208000700).

create table if not exists public.t2_hr_hse_instruktaj (
  id                 bigint generated always as identity primary key,
  kompaniya_id       bigint not null references public.t2_kompaniya(id),
  obyekt_id          bigint not null references public.t2_obyekt(id),
  kadr_id            bigint not null references public.t2_kadr_mustaqil(id),
  tur                text   not null check (tur in ('kirish', 'birlamchi', 'takroriy', 'rejadan_tashqari', 'maqsadli')),
  sana               date   not null,
  instruktor         text   not null check (length(btrim(instruktor)) between 2 and 120),
  mavzu              text   check (mavzu is null or length(mavzu) between 1 and 300),
  operation_id       uuid   not null,
  yaratgan           bigint not null,
  yaratildi          timestamptz not null default clock_timestamp(),
  bekor              timestamptz,
  bekor_sabab        text   check (bekor_sabab is null or length(bekor_sabab) between 3 and 300),
  bekor_operation_id uuid,
  bekor_kim          bigint,
  check ((bekor is null) = (bekor_sabab is null)),
  unique (kompaniya_id, operation_id, kadr_id)
);
create index if not exists t2_hr_hse_instruktaj_kadr_idx on public.t2_hr_hse_instruktaj (kompaniya_id, kadr_id, sana desc);
create index if not exists t2_hr_hse_instruktaj_obyekt_idx on public.t2_hr_hse_instruktaj (kompaniya_id, obyekt_id);
alter table public.t2_hr_hse_instruktaj enable row level security;
revoke all on public.t2_hr_hse_instruktaj from public, anon, authenticated, service_role;
grant select on public.t2_hr_hse_instruktaj to service_role;

create or replace function public._t2_hr_hse_ruxsat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_perms text[])
returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
declare p text;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  foreach p in array p_perms loop
    if coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, p), false) then return; end if;
  end loop;
  raise exception 'PERMISSION_DENIED: %', array_to_string(p_perms, '|') using errcode = '42501';
end $$;

-- READ. Company objects; with an object: the people attached to it now (name + position + attachment dates) and ALL briefing rows of those people
-- (any object: the repeat-briefing clock belongs to the person, not to the site). Nothing about pay or personal documents.
create or replace function public.t2_hr_hse_royxat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_odamlar jsonb := '[]'::jsonb; v_yozuvlar jsonb := '[]'::jsonb;
begin
  perform public._t2_hr_hse_ruxsat_v1(p_kompaniya_id, p_actor_id, array['document.read', 'hr.read']);
  if p_obyekt_id is not null then
    if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor') then
      return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ');
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('kadr_id', k.id, 'ism', k.ism_sharif, 'lavozim', k.lavozim, 'dan', b.dan, 'gacha', b.gacha)
                    order by k.ism_sharif, k.id), '[]'::jsonb)
      into v_odamlar
      from public.t2_kadr_bog b join public.t2_kadr_mustaqil k on k.id = b.kadr_id
     where b.obyekt_id = p_obyekt_id and b.holat = 'faol' and k.kompaniya_id = p_kompaniya_id and coalesce(k.holat, 'faol') <> 'bekor';
    select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'kadr_id', y.kadr_id, 'obyekt_id', y.obyekt_id, 'tur', y.tur, 'sana', y.sana,
                    'instruktor', y.instruktor, 'mavzu', y.mavzu, 'bekor', y.bekor is not null) order by y.sana desc, y.id desc), '[]'::jsonb)
      into v_yozuvlar
      from (select * from public.t2_hr_hse_instruktaj h
             where h.kompaniya_id = p_kompaniya_id
               and h.kadr_id in (select b.kadr_id from public.t2_kadr_bog b where b.obyekt_id = p_obyekt_id and b.holat = 'faol')
             order by h.sana desc, h.id desc limit 5000) y;
  end if;
  return jsonb_build_object('ok', true,
    'obyektlar', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom) order by o.nom)
                             from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor'), '[]'::jsonb),
    'odamlar', v_odamlar, 'yozuvlar', v_yozuvlar);
end $$;

-- WRITE: one operation = one briefing given to a group. Idempotent by (company, operation_id): a retry returns {ok, takror:true} and writes nothing.
create or replace function public.t2_hr_hse_instruktaj_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_obyekt_id bigint, p_tur text, p_sana date, p_instruktor text, p_mavzu text, p_kadr_ids bigint[]
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ids bigint[]; v_n int; v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_ins text := btrim(coalesce(p_instruktor, ''));
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public._t2_hr_hse_ruxsat_v1(p_kompaniya_id, p_actor_id, array['document.write']);
  perform pg_advisory_xact_lock(hashtextextended('hse:' || p_kompaniya_id::text || ':' || p_operation_id::text, 0));
  if exists (select 1 from public.t2_hr_hse_instruktaj where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id) then
    return jsonb_build_object('ok', true, 'takror', true,
      'soni', (select count(*) from public.t2_hr_hse_instruktaj where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id));
  end if;
  if p_tur is null or p_tur not in ('kirish', 'birlamchi', 'takroriy', 'rejadan_tashqari', 'maqsadli') then return jsonb_build_object('ok', false, 'code', 'TUR_INVALID'); end if;
  if p_sana is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK'); end if;
  if p_sana > v_bugun then return jsonb_build_object('ok', false, 'code', 'SANA_KELAJAK'); end if;
  if length(v_ins) < 2 or length(v_ins) > 120 then return jsonb_build_object('ok', false, 'code', 'INSTRUKTOR_KERAK'); end if;
  if p_mavzu is not null and length(p_mavzu) > 300 then return jsonb_build_object('ok', false, 'code', 'MAVZU_UZUN'); end if;
  select coalesce(array_agg(distinct x), '{}') into v_ids from unnest(coalesce(p_kadr_ids, '{}')) x where x is not null;
  if coalesce(array_length(v_ids, 1), 0) < 1 or array_length(v_ids, 1) > 500 then return jsonb_build_object('ok', false, 'code', 'KADRLAR_KERAK'); end if;
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor') then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ');
  end if;
  -- every selected person must be an active employee of THIS company attached to THIS object (no briefing recorded for strangers).
  if exists (select 1 from unnest(v_ids) k(id)
              where not exists (select 1 from public.t2_kadr_bog b join public.t2_kadr_mustaqil m on m.id = b.kadr_id
                                 where b.kadr_id = k.id and b.obyekt_id = p_obyekt_id and b.holat = 'faol'
                                   and m.kompaniya_id = p_kompaniya_id and coalesce(m.holat, 'faol') <> 'bekor')) then
    return jsonb_build_object('ok', false, 'code', 'KADR_OBYEKTDA_EMAS');
  end if;
  insert into public.t2_hr_hse_instruktaj (kompaniya_id, obyekt_id, kadr_id, tur, sana, instruktor, mavzu, operation_id, yaratgan)
    select p_kompaniya_id, p_obyekt_id, k, p_tur, p_sana, v_ins, nullif(btrim(coalesce(p_mavzu, '')), ''), p_operation_id, p_actor_id from unnest(v_ids) k;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'soni', v_n);
end $$;

-- STORNO: marks one row cancelled with a reason; never deletes. Retry with the same operation_id is a no-op.
create or replace function public.t2_hr_hse_instruktaj_bekor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_id bigint, p_sabab text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.t2_hr_hse_instruktaj%rowtype; v_s text := btrim(coalesce(p_sabab, ''));
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public._t2_hr_hse_ruxsat_v1(p_kompaniya_id, p_actor_id, array['document.write']);
  select * into r from public.t2_hr_hse_instruktaj where id = p_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'YOZUV_YOQ'); end if;
  if r.bekor is not null then return jsonb_build_object('ok', true, 'takror', true); end if;
  if length(v_s) < 3 or length(v_s) > 300 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  update public.t2_hr_hse_instruktaj set bekor = clock_timestamp(), bekor_sabab = v_s, bekor_operation_id = p_operation_id, bekor_kim = p_actor_id where id = r.id;
  return jsonb_build_object('ok', true, 'soni', 1);
end $$;

do $$ declare f text; begin
  foreach f in array array[
    'public._t2_hr_hse_ruxsat_v1(bigint,bigint,text[])',
    'public.t2_hr_hse_royxat_v1(bigint,bigint,bigint)',
    'public.t2_hr_hse_instruktaj_yoz_v1(bigint,bigint,uuid,bigint,text,date,text,text,bigint[])',
    'public.t2_hr_hse_instruktaj_bekor_v1(bigint,bigint,uuid,bigint,text)']
  loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f || ' to service_role';
  end loop;
end $$;
