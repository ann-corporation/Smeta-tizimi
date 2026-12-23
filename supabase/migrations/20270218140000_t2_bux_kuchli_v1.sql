-- 20270218140000 — «Uch foyda: nega farq qiladi», obyektlararo material ko'chirish, «Oyni yopishdan oldin» ro'yxati (docs/BUX_1C_DAN_KUCHLI.md).
-- YANGI PUL FORMULASI YO'Q va mavjud raqam O'ZGARMAYDI: foyda t2_kesh_pul_zarar_v1 / t2_bux_obyekt_pnl_v1 dan, hajm x narx _t2_sklad_summa_v1,
--   ayirma _t2_pul_farq_v1; qoldiqni baholash - t2_pul_qotgan_v1 §3.4 usuli (oxirgi kirimlardan, o'sha kirimning haqiqiy narxida), faqat obyekt kesimida.
-- Ko'chirish hujjati jismoniy qoldiqni (t2_sklad_qoldiq) ko'chiradi, t2_sklad_harakat ga prixod/rasxod YOZMAYDI: xarajat beruvchi obyektda qoladi.
--   Xarajat qaysi obyektga tegishli - EGASI QARORI (docs/PUL_VA_ZARAR.md §7, 3-savol). Qarorgacha hujjatda va ekranda shu ochiq aytiladi.
-- null = noma'lum (0 emas). Hamma summa QQS siz. Orqaga: .rollback.sql. Tekshiruv: .acceptance.sql, supabase/tests/bux-kuchli-pglite.mjs.
begin;

-- ===================================================================== 1. Ko'chirish hujjati (bitta hujjat, har qatorda chiqim + kirim jufti)
create table if not exists public.t2_sklad_kochirish (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  raqam integer not null check (raqam > 0),
  sana date not null,
  beruvchi_obyekt_id bigint not null references public.t2_obyekt(id),
  qabul_obyekt_id bigint not null references public.t2_obyekt(id),
  sabab text not null check (length(btrim(sabab)) between 3 and 500),
  holat text not null default 'yozildi' check (holat in ('yozildi', 'bekor')),
  sorov jsonb not null,
  operation_id uuid not null,
  yozdi bigint not null,
  yozildi timestamptz not null default now(),
  bekor_qildi bigint,
  bekor_vaqt timestamptz,
  bekor_sabab text check (bekor_sabab is null or length(bekor_sabab) <= 500),
  constraint t2_sklad_kochirish_op_uq unique (kompaniya_id, operation_id),
  constraint t2_sklad_kochirish_raqam_uq unique (kompaniya_id, raqam),
  constraint t2_sklad_kochirish_boshqa check (beruvchi_obyekt_id <> qabul_obyekt_id),
  constraint t2_sklad_kochirish_bekor check ((holat = 'bekor') = (bekor_qildi is not null and bekor_vaqt is not null and bekor_sabab is not null))
);
create index if not exists t2_sklad_kochirish_beruvchi_ix on public.t2_sklad_kochirish (beruvchi_obyekt_id);
create index if not exists t2_sklad_kochirish_qabul_ix on public.t2_sklad_kochirish (qabul_obyekt_id);

create table if not exists public.t2_sklad_kochirish_harakat (
  id bigint generated always as identity primary key,
  kochirish_id bigint not null references public.t2_sklad_kochirish(id),
  qator_no integer not null check (qator_no > 0),
  tomon text not null check (tomon in ('chiqim', 'kirim')),
  obyekt_id bigint not null references public.t2_obyekt(id),
  nomi text not null check (btrim(nomi) <> ''),
  birligi text,
  miqdor numeric not null check (miqdor > 0),
  constraint t2_sklad_kochirish_harakat_juft_uq unique (kochirish_id, qator_no, tomon)
);
create index if not exists t2_sklad_kochirish_harakat_obyekt_ix on public.t2_sklad_kochirish_harakat (obyekt_id);
alter table public.t2_sklad_kochirish enable row level security;
alter table public.t2_sklad_kochirish_harakat enable row level security;
revoke all on public.t2_sklad_kochirish, public.t2_sklad_kochirish_harakat from public, anon, authenticated;
revoke all on sequence public.t2_sklad_kochirish_id_seq, public.t2_sklad_kochirish_harakat_id_seq from public, anon, authenticated;
comment on table public.t2_sklad_kochirish is 'Obyektdan obyektga material ko''chirish hujjati. Qoldiq (t2_sklad_qoldiq) ko''chadi, xarajat ko''chmaydi: xarajat qoidasi egasi qarorini kutadi.';
comment on table public.t2_sklad_kochirish_harakat is 'Ko''chirish qatorlari: har qator_no uchun beruvchida chiqim, qabul qiluvchida kirim (teng miqdor).';

-- Hujjat o'zgarmaydi: faqat bir marta yozildi -> bekor. Qatorlar umuman o'zgarmaydi.
create or replace function public._t2_sklad_kochirish_qotir() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_table_name = 't2_sklad_kochirish' and tg_op = 'UPDATE' and to_jsonb(old)->>'holat' = 'yozildi' and to_jsonb(new)->>'holat' = 'bekor'
     and (to_jsonb(new) - array['holat', 'bekor_qildi', 'bekor_vaqt', 'bekor_sabab']) = (to_jsonb(old) - array['holat', 'bekor_qildi', 'bekor_vaqt', 'bekor_sabab']) then
    return new;
  end if;
  raise exception 'KOCHIRISH_OZGARMAYDI: hujjat tahrirlanmaydi va o''chirilmaydi, faqat sabab bilan bekor qilinadi' using errcode = '55000';
end $$;
drop trigger if exists t2_sklad_kochirish_qotir on public.t2_sklad_kochirish;
create trigger t2_sklad_kochirish_qotir before update or delete on public.t2_sklad_kochirish for each row execute function public._t2_sklad_kochirish_qotir();
drop trigger if exists t2_sklad_kochirish_harakat_qotir on public.t2_sklad_kochirish_harakat;
create trigger t2_sklad_kochirish_harakat_qotir before update or delete on public.t2_sklad_kochirish_harakat for each row execute function public._t2_sklad_kochirish_qotir();

create or replace function public._t2_sklad_kochirish_ruxsat(p_kompaniya_id bigint, p_actor_id bigint, p_yozish boolean) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id) is null
     or not exists (select 1 from unnest(case when p_yozish then array['warehouse.write', 'document.write'] else array['warehouse.write', 'document.write', 'warehouse.read', 'document.read'] end) x(p)
                     where coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, x.p), false)) then
    raise exception 'PERMISSION_DENIED: material ko''chirish' using errcode = '42501';
  end if;
end $$;

-- YOZISH. p_qatorlar: [{nomi, birligi, miqdor}] - nomi beruvchi obyekt qoldig'idagi aniq nom. Takror operation_id: bir xil so'rov - eski javob, boshqasi - rad.
create or replace function public.t2_sklad_kochirish_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_beruvchi_obyekt_id bigint, p_qabul_obyekt_id bigint,
  p_sana date, p_qatorlar jsonb, p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare d public.t2_sklad_kochirish; v_sorov jsonb; v_raqam integer; v_id bigint; v_kam jsonb; v_birlik jsonb; v_n integer; r record;
begin
  perform public._t2_sklad_kochirish_ruxsat(p_kompaniya_id, p_actor_id, true);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_beruvchi_obyekt_id is null or p_qabul_obyekt_id is null or p_sana is null or length(btrim(coalesce(p_sabab, ''))) not between 3 and 500
     or p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  if p_beruvchi_obyekt_id = p_qabul_obyekt_id then return jsonb_build_object('ok', false, 'code', 'BIR_XIL_OBYEKT'); end if;
  if jsonb_array_length(p_qatorlar) not between 1 and 200
     or exists (select 1 from jsonb_array_elements(p_qatorlar) e where jsonb_typeof(e) <> 'object' or btrim(coalesce(e->>'nomi', '')) = ''
                 or coalesce(e->>'miqdor', '') !~ '^\d{1,12}(\.\d{1,6})?$') then
    return jsonb_build_object('ok', false, 'code', 'QATORLAR_NOTOGRI'); end if;
  if exists (select 1 from jsonb_array_elements(p_qatorlar) e where (e->>'miqdor')::numeric <= 0)
     or (select count(distinct e->>'nomi') from jsonb_array_elements(p_qatorlar) e) <> jsonb_array_length(p_qatorlar) then
    return jsonb_build_object('ok', false, 'code', 'QATORLAR_NOTOGRI'); end if;
  if (select count(*) from public.t2_obyekt o where o.id in (p_beruvchi_obyekt_id, p_qabul_obyekt_id) and o.kompaniya_id = p_kompaniya_id and coalesce(o.holat, '') <> 'bekor') <> 2 then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  if p_sana > (now() at time zone 'Asia/Tashkent')::date then return jsonb_build_object('ok', false, 'code', 'DATE_IN_FUTURE'); end if;

  v_sorov := jsonb_build_object('beruvchi', p_beruvchi_obyekt_id, 'qabul', p_qabul_obyekt_id, 'sana', p_sana, 'sabab', btrim(p_sabab),
    'qatorlar', (select jsonb_agg(jsonb_build_object('nomi', e->>'nomi', 'birligi', nullif(btrim(coalesce(e->>'birligi', '')), ''), 'miqdor', trim_scale((e->>'miqdor')::numeric)) order by e->>'nomi')
                   from jsonb_array_elements(p_qatorlar) e));
  -- Kompaniya bo'yicha navbat: raqam ketma-ketligi va takror so'rov bitta oqimda.
  perform pg_advisory_xact_lock(hashtextextended('t2_sklad_kochirish:' || p_kompaniya_id, 0));
  select * into d from public.t2_sklad_kochirish where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then
    if d.sorov <> v_sorov then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
    return jsonb_build_object('ok', true, 'takror', true, 'kochirish_id', d.id, 'raqam', d.raqam, 'holat', d.holat);
  end if;
  if exists (select 1 from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.holat = 'yopiq' and z.oy = date_trunc('month', p_sana)::date)
     and coalesce((select s.davr_blok from public.t2_bux_sozlama s where s.kompaniya_id = p_kompaniya_id), true) then
    return jsonb_build_object('ok', false, 'code', 'DAVR_YOPIQ'); end if;

  -- Ikkala obyekt qoldig'i M-29 bilan bir xil qatorlarda qulflanadi (tartib bir xil: o'lik qulf bo'lmasin).
  perform 1 from public.t2_sklad_qoldiq s where s.obyekt_id in (p_beruvchi_obyekt_id, p_qabul_obyekt_id)
     and s.nomi in (select e->>'nomi' from jsonb_array_elements(p_qatorlar) e) order by s.obyekt_id, s.nomi for update;
  with q as (select x.nomi, x.birligi, x.miqdor from jsonb_to_recordset(v_sorov->'qatorlar') x(nomi text, birligi text, miqdor numeric)),
  rad as (  -- rad etilgan partiya karantinda: boshqa obyektga ham berilmaydi
    select btrim(h.nomi) as nomi, sum(k.rad_miqdor) as miqdor from public.t2_sklad_kirish_nazorat k join public.t2_sklad_harakat h on h.id = k.sklad_harakat_id
     where k.obyekt_id = p_beruvchi_obyekt_id and k.holat = 'faol' and k.natija = 'rad' group by 1
  )
  select (select jsonb_agg(jsonb_build_object('nomi', q.nomi, 'kerak', q.miqdor, 'bor', greatest(coalesce(s.qoldiq, 0) - coalesce(rad.miqdor, 0), 0), 'karantin', coalesce(rad.miqdor, 0)) order by q.nomi)
            from q left join public.t2_sklad_qoldiq s on s.obyekt_id = p_beruvchi_obyekt_id and s.nomi = q.nomi left join rad on rad.nomi = btrim(q.nomi)
           where coalesce(s.qoldiq, 0) - coalesce(rad.miqdor, 0) < q.miqdor),
         (select jsonb_agg(distinct q.nomi) from q join public.t2_sklad_qoldiq s on s.obyekt_id in (p_beruvchi_obyekt_id, p_qabul_obyekt_id) and s.nomi = q.nomi
           where coalesce(btrim(s.birligi), '') <> coalesce(q.birligi, ''))
    into v_kam, v_birlik;
  if v_birlik is not null then return jsonb_build_object('ok', false, 'code', 'BIRLIK_MOS_EMAS', 'materiallar', v_birlik); end if;
  if v_kam is not null then return jsonb_build_object('ok', false, 'code', 'QOLDIQ_YETMAYDI', 'yetmaydi', v_kam); end if;

  select coalesce(max(k.raqam), 0) + 1 into v_raqam from public.t2_sklad_kochirish k where k.kompaniya_id = p_kompaniya_id;
  insert into public.t2_sklad_kochirish (kompaniya_id, raqam, sana, beruvchi_obyekt_id, qabul_obyekt_id, sabab, sorov, operation_id, yozdi)
  values (p_kompaniya_id, v_raqam, p_sana, p_beruvchi_obyekt_id, p_qabul_obyekt_id, btrim(p_sabab), v_sorov, p_operation_id, p_actor_id) returning id into v_id;
  insert into public.t2_sklad_kochirish_harakat (kochirish_id, qator_no, tomon, obyekt_id, nomi, birligi, miqdor)
  select v_id, x.n::integer, t.tomon, case t.tomon when 'chiqim' then p_beruvchi_obyekt_id else p_qabul_obyekt_id end, x.e->>'nomi', x.e->>'birligi', (x.e->>'miqdor')::numeric
    from jsonb_array_elements(v_sorov->'qatorlar') with ordinality x(e, n) cross join (values ('chiqim'), ('kirim')) t(tomon);
  v_n := jsonb_array_length(v_sorov->'qatorlar');
  for r in select h.nomi, h.birligi, h.miqdor from public.t2_sklad_kochirish_harakat h where h.kochirish_id = v_id and h.tomon = 'chiqim' order by h.qator_no loop
    insert into public.t2_sklad_qoldiq (kompaniya_id, obyekt_id, turi, nomi, birligi, qoldiq)
      select p_kompaniya_id, p_qabul_obyekt_id, s.turi, s.nomi, s.birligi, r.miqdor from public.t2_sklad_qoldiq s where s.obyekt_id = p_beruvchi_obyekt_id and s.nomi = r.nomi
      on conflict (obyekt_id, nomi) do update set qoldiq = t2_sklad_qoldiq.qoldiq + excluded.qoldiq, versiya = t2_sklad_qoldiq.versiya + 1, oxirgi_harakat = now();
    update public.t2_sklad_qoldiq set qoldiq = qoldiq - r.miqdor, versiya = versiya + 1, oxirgi_harakat = now() where obyekt_id = p_beruvchi_obyekt_id and nomi = r.nomi;
  end loop;
  -- Iz ikkala obyekt tarixida ham ko'rinadi.
  perform public.t2_audit_yoz(p_kompaniya_id, 'sklad_kochirish_yoz', 'sklad', o.id,
    format('kochirish_id=%s; raqam=%s; %s; juft_obyekt=%s; qator=%s; sana=%s', v_id, v_raqam, o.tomon, o.juft, v_n, p_sana), 'actor:' || p_actor_id, null)
    from (values (p_beruvchi_obyekt_id, 'chiqim', p_qabul_obyekt_id), (p_qabul_obyekt_id, 'kirim', p_beruvchi_obyekt_id)) o(id, tomon, juft);
  return jsonb_build_object('ok', true, 'takror', false, 'kochirish_id', v_id, 'raqam', v_raqam, 'holat', 'yozildi', 'qator_soni', v_n);
end $$;

-- BEKOR QILISH: miqdor beruvchiga qaytadi - faqat qabul qiluvchida hali turgan bo'lsa. Takror bosish zararsiz.
create or replace function public.t2_sklad_kochirish_bekor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_kochirish_id bigint, p_sabab text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare d public.t2_sklad_kochirish; v_kam jsonb; r record;
begin
  perform public._t2_sklad_kochirish_ruxsat(p_kompaniya_id, p_actor_id, true);
  if length(btrim(coalesce(p_sabab, ''))) not between 3 and 500 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_sklad_kochirish:' || p_kompaniya_id, 0));
  select * into d from public.t2_sklad_kochirish where id = p_kochirish_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'HUJJAT_TOPILMADI'); end if;
  if d.holat = 'bekor' then return jsonb_build_object('ok', true, 'takror', true, 'kochirish_id', d.id, 'raqam', d.raqam, 'holat', 'bekor'); end if;
  if exists (select 1 from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.holat = 'yopiq' and z.oy = date_trunc('month', d.sana)::date)
     and coalesce((select s.davr_blok from public.t2_bux_sozlama s where s.kompaniya_id = p_kompaniya_id), true) then
    return jsonb_build_object('ok', false, 'code', 'DAVR_YOPIQ'); end if;
  perform 1 from public.t2_sklad_qoldiq s where s.obyekt_id in (d.beruvchi_obyekt_id, d.qabul_obyekt_id)
     and s.nomi in (select h.nomi from public.t2_sklad_kochirish_harakat h where h.kochirish_id = d.id) order by s.obyekt_id, s.nomi for update;
  select jsonb_agg(jsonb_build_object('nomi', h.nomi, 'kerak', h.miqdor, 'bor', greatest(coalesce(s.qoldiq, 0), 0)) order by h.qator_no) into v_kam
    from public.t2_sklad_kochirish_harakat h left join public.t2_sklad_qoldiq s on s.obyekt_id = d.qabul_obyekt_id and s.nomi = h.nomi
   where h.kochirish_id = d.id and h.tomon = 'kirim' and coalesce(s.qoldiq, 0) < h.miqdor;
  if v_kam is not null then return jsonb_build_object('ok', false, 'code', 'QAYTARIB_BOLMAYDI', 'yetmaydi', v_kam); end if;
  for r in select h.nomi, h.miqdor from public.t2_sklad_kochirish_harakat h where h.kochirish_id = d.id and h.tomon = 'kirim' order by h.qator_no loop
    update public.t2_sklad_qoldiq set qoldiq = qoldiq - r.miqdor, versiya = versiya + 1, oxirgi_harakat = now() where obyekt_id = d.qabul_obyekt_id and nomi = r.nomi;
    update public.t2_sklad_qoldiq set qoldiq = qoldiq + r.miqdor, versiya = versiya + 1, oxirgi_harakat = now() where obyekt_id = d.beruvchi_obyekt_id and nomi = r.nomi;
  end loop;
  update public.t2_sklad_kochirish set holat = 'bekor', bekor_qildi = p_actor_id, bekor_vaqt = now(), bekor_sabab = btrim(p_sabab) where id = d.id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'sklad_kochirish_bekor', 'sklad', o.id, format('kochirish_id=%s; raqam=%s; sabab=%s', d.id, d.raqam, btrim(p_sabab)), 'actor:' || p_actor_id, null)
    from unnest(array[d.beruvchi_obyekt_id, d.qabul_obyekt_id]) o(id);
  return jsonb_build_object('ok', true, 'takror', false, 'kochirish_id', d.id, 'raqam', d.raqam, 'holat', 'bekor');
end $$;

create or replace function public.t2_sklad_kochirish_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_sklad_kochirish_ruxsat(p_kompaniya_id, p_actor_id, false);
  return jsonb_build_object('ok', true, 'xarajat_qoidasi', null,   -- egasi qarorigacha: xarajat beruvchi obyektda qoladi
    'jami', (select count(*) from public.t2_sklad_kochirish k where k.kompaniya_id = p_kompaniya_id),
    'qatorlar', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'raqam', k.raqam, 'sana', k.sana, 'holat', k.holat, 'sabab', k.sabab, 'bekor_sabab', k.bekor_sabab,
        'beruvchi_id', k.beruvchi_obyekt_id, 'beruvchi', b.nom, 'qabul_id', k.qabul_obyekt_id, 'qabul', q.nom, 'yozildi', k.yozildi,
        'materiallar', (select jsonb_agg(jsonb_build_object('nomi', h.nomi, 'birligi', h.birligi, 'miqdor', h.miqdor) order by h.qator_no)
                          from public.t2_sklad_kochirish_harakat h where h.kochirish_id = k.id and h.tomon = 'chiqim')) order by k.raqam desc)
      from (select * from public.t2_sklad_kochirish x where x.kompaniya_id = p_kompaniya_id order by x.raqam desc limit least(greatest(coalesce(p_limit, 50), 1), 200)) k
      join public.t2_obyekt b on b.id = k.beruvchi_obyekt_id join public.t2_obyekt q on q.id = k.qabul_obyekt_id), '[]'::jsonb));
end $$;

-- ===================================================================== 2. Omborda turgan material, obyekt kesimida (obyekt_id null = markaziy ombor)
-- summa          - obyekt o'zi olgan va hali turgan material, oxirgi kirimlarning haqiqiy narxida (narxsizlari summaga kirmaydi, narxsiz_soni da).
-- kochgan_summa  - boshqa obyektga hujjat bilan ko'chirilgan qismi: material ketgan, xarajati hali shu obyektda.
-- kelgan_soni    - boshqa obyektdan kelib turgan materiallar soni; narxi ko'rsatilmaydi (xarajat qoidasi egasi qarorini kutadi).
create or replace function public._t2_sklad_obyekt_zaxira_v1(p_kompaniya_id bigint)
returns table(obyekt_id bigint, summa numeric, soni bigint, narxsiz_soni bigint, dan date, kochgan_summa numeric, kochgan_narxsiz bigint, kelgan_soni bigint, manfiy_soni bigint, top jsonb)
language sql stable security definer set search_path = public, pg_temp as $$
  with ob as materialized (select public._t2_pul_nazorat_obyekt_v1(p_kompaniya_id) as ids),
  h as materialized (
    select h.id, h.obyekt_id, h.operatsiya, h.sana, h.nomi, h.birligi, h.obyomi, coalesce(nullif(h.narx, 0), kn.narx) as narx,
           public.t2_resurs_nom_kalit(h.nomi) as nk, coalesce(public.t2_resurs_birlik_kalit(h.birligi), '') as bk
      from public.t2_sklad_harakat h cross join ob
      left join lateral (select x.narx from public.t2_ombor_narx_keyin x where x.kompaniya_id = h.kompaniya_id and x.harakat_id = h.id) kn on true
     where h.kompaniya_id = p_kompaniya_id and coalesce(h.holat, 'faol') = 'faol' and h.operatsiya in ('prixod', 'rasxod')
       and (h.obyekt_id is null or h.obyekt_id = any (ob.ids))
  ), oz as (
    select coalesce(h.obyekt_id, 0) as o, h.nk, h.bk, coalesce(sum(h.obyomi) filter (where h.operatsiya = 'prixod'), 0) - coalesce(sum(h.obyomi) filter (where h.operatsiya = 'rasxod'), 0) as q
      from h group by 1, 2, 3
  ), ko as (
    select x.obyekt_id as o, public.t2_resurs_nom_kalit(x.nomi) as nk, coalesce(public.t2_resurs_birlik_kalit(x.birligi), '') as bk,
           coalesce(sum(x.miqdor) filter (where x.tomon = 'chiqim'), 0) as chiqdi, coalesce(sum(x.miqdor) filter (where x.tomon = 'kirim'), 0) as keldi
      from public.t2_sklad_kochirish_harakat x join public.t2_sklad_kochirish k on k.id = x.kochirish_id cross join ob
     where k.kompaniya_id = p_kompaniya_id and k.holat = 'yozildi' and x.obyekt_id = any (ob.ids) group by 1, 2, 3
  ), b as (
    select coalesce(oz.o, ko.o) as o, coalesce(oz.nk, ko.nk) as nk, coalesce(oz.bk, ko.bk) as bk, greatest(coalesce(oz.q, 0), 0) as oldin_q,
           greatest(greatest(coalesce(oz.q, 0), 0) - coalesce(ko.chiqdi, 0), 0) as oz_q, coalesce(ko.keldi, 0) as keldi,
           coalesce(oz.q, 0) - coalesce(ko.chiqdi, 0) + coalesce(ko.keldi, 0) as jismoniy
      from oz full join ko on ko.o = oz.o and ko.nk = oz.nk and ko.bk = oz.bk
  ), p as (
    select b.o, b.nk, b.bk, b.oldin_q, b.oz_q, h.id, h.sana, h.nomi, h.birligi, h.obyomi, h.narx,
           coalesce(sum(h.obyomi) over (partition by b.o, b.nk, b.bk order by h.sana desc nulls last, h.id desc rows between unbounded preceding and 1 preceding), 0) as oldin
      from b join h on coalesce(h.obyekt_id, 0) = b.o and h.nk = b.nk and h.bk = b.bk
     where h.operatsiya = 'prixod' and h.obyomi > 0 and b.oldin_q > 0
  ), m as (
    select p.o, p.nk, p.bk, (array_agg(p.nomi order by p.sana desc nulls last, p.id desc))[1] as nomi, (array_agg(p.birligi order by p.sana desc nulls last, p.id desc))[1] as birligi,
           max(p.oz_q) as qoldiq, min(p.sana) filter (where p.oldin < p.oz_q) as dan,
           sum(public._t2_sklad_summa_v1(least(p.obyomi, p.oz_q - p.oldin), p.narx)) filter (where p.oldin < p.oz_q) as summa,
           sum(public._t2_sklad_summa_v1(least(p.obyomi, p.oldin_q - p.oldin), p.narx)) filter (where p.oldin < p.oldin_q) as oldin_summa,
           coalesce(bool_or(p.narx is null) filter (where p.oldin < p.oz_q), false) as narxsiz,
           coalesce(bool_or(p.narx is null) filter (where p.oldin < p.oldin_q and p.oldin + p.obyomi > p.oz_q), false) as kochgan_narxsiz
      from p group by p.o, p.nk, p.bk
  ), t as (
    select m.*, row_number() over (partition by m.o order by m.summa desc nulls last, m.nomi, m.bk) as rn from m where m.qoldiq > 0
  )
  select nullif(b.o, 0), public._t2_pul_yaxlit_v1(coalesce(sum(m.summa), 0)), count(*) filter (where b.oz_q > 0), count(*) filter (where m.narxsiz), min(m.dan),
         public._t2_pul_farq_v1(coalesce(sum(m.oldin_summa), 0), coalesce(sum(m.summa), 0)), count(*) filter (where m.kochgan_narxsiz and b.oldin_q > b.oz_q),
         count(*) filter (where b.keldi > 0 and b.jismoniy > b.oz_q), count(*) filter (where b.jismoniy < 0),
         coalesce((select jsonb_agg(jsonb_build_object('nomi', t.nomi, 'birligi', t.birligi, 'qoldiq', t.qoldiq, 'summa', t.summa, 'dan', t.dan, 'narxsiz', t.narxsiz) order by t.rn) from t where t.o = b.o and t.rn <= 5), '[]'::jsonb)
    from b left join m on m.o = b.o and m.nk = b.nk and m.bk = b.bk group by b.o
$$;

-- ===================================================================== 3. Yozilishi kerak, lekin jurnalda yo'q provodkalar (o'qish; _t2_bux_sync bilan bir xil solishtirish kaliti)
create or replace function public._t2_bux_provodkasiz_v1(p_kompaniya_id bigint)
returns table(manba_tur text, manba_id bigint, sana date, dt_kod text, kt_kod text, obyekt_id bigint, kat text, farq numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  with x as (
    select d.manba_tur, d.manba_id, d.qism, d.sana, d.dt_kod, d.kt_kod, d.kontragent_id, d.shartnoma_id, d.obyekt_id, d.kat, d.material, d.qator_id, d.summa as kerak, 0::numeric as bor
      from jsonb_to_recordset(public._t2_bux_kerak_v3(p_kompaniya_id)) as d(manba_tur text, manba_id bigint, qism text, sana date, dt_kod text, kt_kod text, summa numeric,
             kontragent_id bigint, shartnoma_id bigint, obyekt_id bigint, kat text, material text, qator_id bigint)
    union all
    select c.manba_tur, c.manba_id, c.qism, c.sana, c.dt_kod, c.kt_kod, c.kontragent_id, c.shartnoma_id, c.obyekt_id, c.kat, c.material, c.qator_id, 0, c.summa
      from public.t2_bux_provodka c where c.kompaniya_id = p_kompaniya_id and c.manba_tur = any (public._t2_bux_turlar())
  )
  select x.manba_tur, x.manba_id, x.sana, x.dt_kod, x.kt_kod, x.obyekt_id, x.kat, sum(x.kerak) - sum(x.bor)
    from x group by x.manba_tur, x.manba_id, x.qism, x.sana, x.dt_kod, x.kt_kod, x.kontragent_id, x.shartnoma_id, x.obyekt_id, x.kat, x.material, x.qator_id
   having sum(x.kerak) <> sum(x.bor)
$$;

-- Kesh kaliti: pul nazorati kaliti + shu hisob kodi + oqimga yozilmaydigan buxgalteriya manbalari.
create or replace function public._t2_bux_kuchli_versiya_v1(p_kompaniya_id bigint) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select md5(jsonb_build_array(public._t2_pul_nazorat_versiya_v1(p_kompaniya_id),
    (select md5(string_agg(p.proname || md5(p.prosrc), ',' order by p.proname, p.oid::regprocedure::text)) from pg_proc p where p.pronamespace = 'public'::regnamespace
       and (p.proname like '\_t2\_bux\_kerak\_v%' or p.proname = any (array['t2_pul_uch_foyda_v1', 't2_bux_davr_tekshir_v1', '_t2_sklad_obyekt_zaxira_v1', '_t2_bux_provodkasiz_v1', 't2_bux_obyekt_pnl_v1',
         't2_bux_mat_sverka_v1', '_t2_bux_m29_hisobla', '_t2_bux_m29_qoida', 't2_bux_amort_yurgiz_v1', 't2_bux_ustama_taqsimot_v1', 't2_bux_tannarx_ulushli_v1', '_t2_bux_turlar']))),
    (select jsonb_build_array(count(*), max(k.id), count(*) filter (where k.holat = 'bekor')) from public.t2_sklad_kochirish k where k.kompaniya_id = p_kompaniya_id),
    (select md5(string_agg(m.kalit || ':' || coalesce(m.dt_kod, '') || ':' || coalesce(m.kt_kod, '') || ':' || coalesce(m.qiymat::text, ''), ',' order by m.kalit)) from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id),
    (select md5(string_agg(z.oy || ':' || z.holat, ',' order by z.oy)) from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id),
    (select md5(string_agg(b.holat || ':' || b.oy || ':' || b.n, ',' order by b.holat, b.oy)) from (select x.holat, date_trunc('month', x.sana)::date as oy, count(*) as n
       from public.t2_bux_bank_qator x where x.kompaniya_id = p_kompaniya_id group by 1, 2) b),
    (select md5(string_agg(y.id || ':' || y.holat || ':' || coalesce(y.hisoblangan::text, '') || ':' || coalesce(y.ndfl::text, '') || ':' || coalesce(y.inps::text, ''), ',' order by y.id))
       from public.t2_hr_oylik y where y.kompaniya_id = p_kompaniya_id),
    (select md5(string_agg(s.kadr_id || ':' || s.obyekt_id || ':' || s.ulush, ',' order by s.kadr_id, s.obyekt_id)) from public.t2_bux_ish_haqi_taqsim s where s.kompaniya_id = p_kompaniya_id),
    (select md5(string_agg(t.id || ':' || t.holat, ',' order by t.id)) from public.t2_m29_tasdiq t where t.kompaniya_id = p_kompaniya_id),
    (select md5(string_agg(j.id || ':' || j.holat, ',' order by j.id)) from public.t2_m29_hujjat j where j.kompaniya_id = p_kompaniya_id),
    (select md5(string_agg(q.id || ':' || q.holat || ':' || coalesce(q.summa::text, ''), ',' order by q.id)) from public.t2_tomon_taqdim q where q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id),
    (select jsonb_build_array(count(*), max(o.yangilandi)) from public.t2_bux_os o where o.kompaniya_id = p_kompaniya_id))::text)
$$;

-- ===================================================================== 4. Uch foyda yonma-yon (hisoblangan qismlar; ko'prik ekranda hisob-yadro bilan yig'iladi)
create or replace function public.t2_pul_uch_foyda_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $fn$
declare v_z jsonb; v_q jsonb; v_bor boolean; v_kut jsonb; v_zax jsonb; v_x jsonb; v_out jsonb := '[]'::jsonb; v_pnl jsonb; o jsonb; v_id bigint; v_obsiz jsonb; v_jami record;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  v_z := public.t2_kesh_pul_zarar_v1(p_kompaniya_id, p_actor_id);
  v_q := public.t2_kesh_pul_qotgan_v1(p_kompaniya_id, p_actor_id);
  if v_z->>'ok' is distinct from 'true' or jsonb_typeof(v_z->'obyektlar') is distinct from 'array' or v_q->>'ok' is distinct from 'true' then
    raise exception 'UCH_FOYDA: pul nazorati javobi kutilganidek emas'; end if;
  v_bor := exists (select 1 from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id);

  -- Hujjati bor, provodkasi yozilmagan qism (jurnal yuritilmasa bu tushuncha yo'q - null).
  if v_bor then
    with d as (
      select coalesce(x.obyekt_id, 0) as o, x.manba_tur, x.manba_id, coalesce(x.kat, case x.manba_tur when 'qarz_ish' then 'SUB' when 'ish_haqi' then 'ЧЕЛ' end, 'NOMALUM') as kat,
             case when x.kt_kod = '9010' then x.farq when x.dt_kod = '9010' then -x.farq end as daromad,
             case when x.dt_kod = '2010' then x.farq when x.kt_kod = '2010' then -x.farq end as xarajat
        from public._t2_bux_provodkasiz_v1(p_kompaniya_id) x
    ), k as (select d.o, d.kat, sum(d.xarajat) as s from d where d.xarajat is not null group by 1, 2),
    g as (select d.o, coalesce(sum(d.daromad), 0) as daromad, count(distinct (d.manba_tur, d.manba_id)) filter (where d.daromad is not null or d.xarajat is not null) as soni from d group by d.o)
    select coalesce(jsonb_object_agg(g.o::text, jsonb_build_object('daromad', public._t2_pul_yaxlit_v1(g.daromad), 'soni', g.soni,
             'xarajat', coalesce((select jsonb_object_agg(k.kat, public._t2_pul_yaxlit_v1(k.s)) from k where k.o = g.o), '{}'::jsonb))), '{}'::jsonb) into v_kut from g;
  end if;
  select coalesce(jsonb_object_agg(coalesce(s.obyekt_id, 0)::text, to_jsonb(s) - 'obyekt_id'), '{}'::jsonb) into v_zax from public._t2_sklad_obyekt_zaxira_v1(p_kompaniya_id) s;
  select public._t2_pul_yaxlit_v1(coalesce(sum((e.value->>'summa')::numeric), 0)) as summa, public._t2_pul_yaxlit_v1(coalesce(sum((e.value->>'kochgan_summa')::numeric), 0)) as kochgan,
         coalesce(sum((e.value->>'narxsiz_soni')::int), 0) as narxsiz, coalesce(sum((e.value->>'manfiy_soni')::int), 0) as manfiy into v_jami from jsonb_each(v_zax) e;
  -- «Foyda / zarar» sahifasining zaxira manbasi: jurnal bo'sh bo'lsa xarajat jadvali (o'sha sahifadagi bilan bir xil filtr: holat = faol).
  select coalesce(jsonb_object_agg(y.o, y.k), '{}'::jsonb) into v_x from (
    select z.obyekt_id::text as o, jsonb_object_agg(z.kat, z.s) as k from (
      select c.obyekt_id, coalesce(c.kat, 'NOMALUM') as kat, sum(c.summa) as s from public.t2_xarajat c
       where c.kompaniya_id = p_kompaniya_id and c.holat = 'faol' and c.obyekt_id is not null group by 1, 2) z group by 1) y;

  for o in select e from jsonb_array_elements(v_z->'obyektlar') e loop
    v_id := (o->>'obyekt_id')::bigint;
    v_pnl := public.t2_bux_obyekt_pnl_v1(p_kompaniya_id, p_actor_id, v_id, null, null, null, 1);
    if v_pnl->>'ok' is distinct from 'true' then raise exception 'UCH_FOYDA: daftar foydasi o''qilmadi (%)', coalesce(v_pnl->>'code', 'XATO'); end if;
    v_out := v_out || jsonb_build_array(jsonb_build_object('obyekt_id', v_id, 'nom', o->'nom',
      'rahbar', jsonb_build_object('f2', o#>'{f2,ustamali}', 'xarajat', o#>'{xarajat,jami}', 'kesim', o#>'{xarajat,kesim}', 'mat_manba', o#>'{xarajat,manba,МАТ}',
                                   'yetishmaydi', o#>'{xarajat,yetishmaydi}', 'narxsiz_soni', o#>'{xarajat,prixod,narxsiz_soni}', 'foyda', o#>'{foyda,ustamali}', 'sabab', o#>'{foyda,sabab}'),
      'jurnal', jsonb_build_object('daromad', v_pnl#>'{daromad,summa}', 'xarajat', v_pnl->'xarajat_daftar',
                                   'kesim', coalesce((select jsonb_object_agg(e->>'kat', e->'summa') from jsonb_array_elements(v_pnl->'elementlar') e), '{}'::jsonb)),
      'jadval_xarajat', coalesce(v_x->(v_id::text), '{}'::jsonb),
      'kutilmoqda', case when v_bor then coalesce(v_kut->(v_id::text), '{"daromad":0,"soni":0,"xarajat":{}}'::jsonb) end,
      'daftar', jsonb_build_object('mat_a', v_pnl#>'{mat,a_summa}', 'mat_b', v_pnl#>'{mat,b_summa}', 'ustama', v_pnl#>'{ustama,summa}',
                                   'foyda_a', v_pnl->'foyda_A', 'foyda_b', v_pnl->'foyda_B', 'sabab_a', v_pnl->'sabab_A', 'sabab_b', v_pnl->'sabab_B'),
      'ombor', coalesce(v_zax->(v_id::text), '{"summa":0,"soni":0,"narxsiz_soni":0,"dan":null,"kochgan_summa":0,"kochgan_narxsiz":0,"kelgan_soni":0,"manfiy_soni":0,"top":[]}'::jsonb)));
  end loop;
  v_obsiz := v_kut->'0';
  return jsonb_build_object('ok', true, 'versiya', 1, 'generated_at', now(), 'jurnal_bor', v_bor, 'obyektlar', v_out, 'boshlanmagan_soni', v_z->'boshlanmagan_soni',
    'obyektsiz_kutilmoqda', v_obsiz,
    'ombor', jsonb_build_object('jami', v_jami.summa, 'kochgan', v_jami.kochgan, 'narxsiz_soni', v_jami.narxsiz, 'manfiy_soni', v_jami.manfiy, 'markaziy', v_zax->'0',
                                'kompaniya_summa', v_q#>'{material,summa}'));
end $fn$;

create or replace function public.t2_kesh_pul_uch_foyda_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ver text; v_r jsonb; v_t0 timestamptz;
begin
  perform public._t2_pul_nazorat_ruxsat_v1(p_kompaniya_id, p_actor_id);
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  v_ver := public._t2_bux_kuchli_versiya_v1(p_kompaniya_id);
  v_r := public._t2_kesh_ol('pul_uch_foyda', 0, 'k=' || p_kompaniya_id, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public.t2_pul_uch_foyda_v1(p_kompaniya_id, p_actor_id);
  if v_r->>'ok' = 'true' then
    perform public._t2_kesh_yoz('pul_uch_foyda', p_kompaniya_id, 0, 'k=' || p_kompaniya_id, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  end if;
  return v_r;
end $$;

-- ===================================================================== 5. Oyni yopishdan oldin: nima yozilmagan / bog'lanmagan (faqat o'qish; yopishni o'zi bloklamaydi)
-- soni null = tekshirib bo'lmadi (sabab bilan), 0 = toza. Matn ekranda, bu yerda faqat kod.
create or replace function public.t2_bux_davr_tekshir_v1(p_kompaniya_id bigint, p_actor_id bigint, p_oy date)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $fn$
declare
  v_oy date; v_son date; v_davr text; v jsonb := '[]'::jsonb; v_ob bigint[]; v_n bigint; v_n2 bigint; v_m jsonb; v_r jsonb; v_q jsonb; v_kerak text[];
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  if p_oy is null then return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  v_oy := date_trunc('month', p_oy)::date; v_son := (v_oy + interval '1 month')::date - 1; v_davr := to_char(v_oy, 'YYYY-MM');
  if v_oy > (now() at time zone 'Asia/Tashkent')::date then return jsonb_build_object('ok', false, 'code', 'DATE_IN_FUTURE'); end if;
  v_ob := public._t2_pul_nazorat_obyekt_v1(p_kompaniya_id);

  -- 5.1. Hujjati bor, provodkasi yo'q yoki eskirgan
  with x as (select d.manba_tur, d.manba_id, bool_or(d.sana between v_oy and v_son) as shu, bool_or(d.sana < v_oy) as oldin from public._t2_bux_provodkasiz_v1(p_kompaniya_id) d group by 1, 2)
  select jsonb_build_array(
    jsonb_build_object('kod', 'PROVODKASIZ', 'soni', count(*) filter (where x.shu), 'turlar', coalesce((select jsonb_object_agg(t.manba_tur, t.n) from (select y.manba_tur, count(*) as n from x y where y.shu group by 1) t), '{}'::jsonb),
      'misol', coalesce((select jsonb_agg(public._t2_bux_hujjat_nomi(p_kompaniya_id, z.manba_tur, z.manba_id)) from (select * from x y where y.shu order by y.manba_tur, y.manba_id limit 5) z), '[]'::jsonb)),
    jsonb_build_object('kod', 'PROVODKASIZ_OLDINGI', 'soni', count(*) filter (where x.oldin))) into v_r from x;
  v := v || v_r;

  -- 5.2. Sotuv: F-2 va F-3
  select count(*) filter (where a.holat = 'qoralama'),
         count(*) filter (where a.holat = 'tasdiqlangan' and not exists (select 1 from public.t2_forma3_akt fa join public.t2_forma3 f on f.id = fa.forma3_id
                                                                          where fa.akt_id = a.id and f.holat <> 'bekor' and f.manba = 'sotuv'))
    into v_n, v_n2 from public.t2_akt a where a.kompaniya_id = p_kompaniya_id and a.obyekt_id = any (v_ob) and a.tur = 'f2' and coalesce(a.sana, a.oy) between v_oy and v_son;
  v := v || jsonb_build_array(jsonb_build_object('kod', 'F2_TASDIQSIZ', 'soni', v_n), jsonb_build_object('kod', 'F2_F3SIZ', 'soni', v_n2));
  select jsonb_build_array(jsonb_build_object('kod', 'F3_SUMMASIZ', 'soni', count(*) filter (where f.sotuv_summa is null)),
           jsonb_build_object('kod', 'F3_ESF_YOQ', 'soni', count(*) filter (where f.sotuv_summa is not null and coalesce(f.esf_holat, 'yoq') not in ('yuborildi', 'qabul')))) into v_r
    from public.t2_forma3 f where f.kompaniya_id = p_kompaniya_id and f.manba = 'sotuv' and f.holat <> 'bekor' and coalesce(f.sotuv_sana, f.davr_oxiri) between v_oy and v_son;
  v := v || v_r;

  -- 5.3. Ombor
  select count(*), coalesce((select jsonb_agg(z.nomi) from (select distinct h2.nomi from public.t2_sklad_harakat h2 left join public.t2_ombor_narx_keyin k2 on k2.kompaniya_id = h2.kompaniya_id and k2.harakat_id = h2.id
                              where h2.kompaniya_id = p_kompaniya_id and h2.operatsiya = 'prixod' and coalesce(h2.holat, 'faol') = 'faol' and h2.sana between v_oy and v_son
                                and (h2.obyekt_id is null or h2.obyekt_id = any (v_ob)) and coalesce(nullif(h2.narx, 0), k2.narx) is null order by h2.nomi limit 5) z), '[]'::jsonb) into v_n, v_m
    from public.t2_sklad_harakat h left join public.t2_ombor_narx_keyin k on k.kompaniya_id = h.kompaniya_id and k.harakat_id = h.id
   where h.kompaniya_id = p_kompaniya_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol' and h.sana between v_oy and v_son
     and (h.obyekt_id is null or h.obyekt_id = any (v_ob)) and coalesce(nullif(h.narx, 0), k.narx) is null;
  v := v || jsonb_build_array(jsonb_build_object('kod', 'KIRIM_NARXSIZ', 'soni', v_n, 'misol', v_m));
  v_q := public._t2_bux_m29_qoida(p_kompaniya_id);
  select count(*) into v_n from public._t2_bux_m29_hisobla(p_kompaniya_id, null, v_oy, v_son) m where m.summa is null;
  v := v || jsonb_build_array(jsonb_build_object('kod', 'M29_NARXSIZ', 'soni', v_n),
    jsonb_build_object('kod', 'M29_QOIDA', 'soni', case when (v_q->>'yoqilgan')::boolean then 0 else 1 end, 'sabab', v_q->>'sabab'));
  select count(*), coalesce(jsonb_agg(x.nom order by x.nom) filter (where x.rn <= 5), '[]'::jsonb) into v_n, v_m from (
    select o.nom, row_number() over (order by o.nom, o.id) as rn from public.t2_obyekt o where o.id = any (v_ob)
       and exists (select 1 from public.t2_akt a where a.obyekt_id = o.id and a.tur = 'fakt' and a.holat <> 'bekor' and coalesce(a.sana, a.oy) between v_oy and v_son)
       and not exists (select 1 from public.t2_m29_hujjat j where j.obyekt_id = o.id and j.davr = v_davr and j.holat = 'bajarildi')) x;
  v := v || jsonb_build_array(jsonb_build_object('kod', 'M29_YOQ', 'soni', v_n, 'misol', v_m),
    jsonb_build_object('kod', 'SPISANIYA_KUTMOQDA', 'soni', (select count(*) from public.t2_m29_tasdiq t where t.kompaniya_id = p_kompaniya_id and t.davr = v_davr and t.holat in ('pto_kutmoqda', 'mjsh_kutmoqda', 'bugalter_kutmoqda', 'bugalter_rad'))),
    jsonb_build_object('kod', 'MANFIY_QOLDIQ', 'soni', (select count(*) from public.t2_sklad_qoldiq s where s.obyekt_id = any (v_ob) and s.qoldiq < 0)),
    jsonb_build_object('kod', 'KOCHIRISH_QOIDASIZ', 'soni', (select count(*) from public.t2_sklad_kochirish k where k.kompaniya_id = p_kompaniya_id and k.holat = 'yozildi' and k.sana between v_oy and v_son)));

  -- 5.4. Bank, to'lov, xarajat, xarid ESF
  v := v || jsonb_build_array(
    jsonb_build_object('kod', 'BANK_KUTMOQDA', 'soni', (select count(*) from public.t2_bux_bank_qator b where b.kompaniya_id = p_kompaniya_id and b.holat = 'kutmoqda' and b.sana between v_oy and v_son)),
    jsonb_build_object('kod', 'TOLOV_EGASIZ', 'soni', (select count(*) from public.t2_tolov t where t.kompaniya_id = p_kompaniya_id and t.holat <> 'bekor' and t.shartnoma_id is null and t.sana between v_oy and v_son)),
    jsonb_build_object('kod', 'AVANS_STAVKASIZ', 'soni', (select count(*) from public.t2_tolov t join public.t2_shartnoma s on s.id = t.shartnoma_id where t.kompaniya_id = p_kompaniya_id and t.holat <> 'bekor' and t.tur = 'avans'
                                                              and lower(coalesce(s.turi, '')) like 'subpudrat%' and t.sana between v_oy and v_son)),
    jsonb_build_object('kod', 'XARAJAT_KATSIZ', 'soni', (select count(*) from public.t2_xarajat x where x.kompaniya_id = p_kompaniya_id and x.holat = 'faol' and x.kat is null and x.sana between v_oy and v_son)),
    jsonb_build_object('kod', 'XARID_ESF_YOQ', 'soni', (select count(*) from public.t2_qarz_asos a where a.kompaniya_id = p_kompaniya_id and a.holat = 'faol' and a.tur in ('yetkazib_berish', 'bajarilgan_ish')
                                                            and a.esf_holat is distinct from 'qabul' and a.sana between v_oy and v_son)),
    jsonb_build_object('kod', 'OYLIK_TASDIQSIZ', 'soni', (select count(*) from public.t2_hr_oylik y where y.kompaniya_id = p_kompaniya_id and y.oy = v_oy and y.holat = 'qoralama')));

  -- 5.5. Yopish provodkalari. Mavjud funksiyalar «ko'rik» rejimida: hech narsa yozmaydi. Qoida qatorlari to'liq bo'lmasa chaqirilmaydi (ko'rik ularni yaratib qo'yardi).
  v_r := public.t2_bux_amort_yurgiz_v1(p_actor_id, p_kompaniya_id, v_oy, true, gen_random_uuid());
  v := v || jsonb_build_array(jsonb_build_object('kod', 'AMORTIZATSIYA', 'soni', case when v_r->>'ok' = 'true' then (v_r->>'yangi')::int + (v_r->>'storno')::int end, 'sabab', v_r->>'code',
    'malumotsiz', (select coalesce(sum(e.value::int), 0) from jsonb_each_text(coalesce(v_r->'otkazilgan', '{}'::jsonb)) e)));
  v_r := null; v_kerak := array['ustama.taqsimot', 'ustama.qoldiq', 'param.ustama_baza', 'param.ustama_ulush', 'xarajat.nak'];
  if (select count(*) from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = any (v_kerak)) = cardinality(v_kerak) then
    v_r := public.t2_bux_ustama_taqsimot_v1(p_actor_id, p_kompaniya_id, v_oy, v_oy, true, gen_random_uuid());
  end if;
  v := v || jsonb_build_array(jsonb_build_object('kod', 'USTAMA', 'soni', case when v_r->>'ok' = 'true' then (v_r#>>'{oylar,0,farq_soni}')::int + (case when v_r#>>'{oylar,0,sabab}' = 'baza_yoq' then 1 else 0 end) end,
    'sabab', case when v_r is null then 'QOIDA_YOQ' else coalesce(v_r->>'code', v_r#>>'{oylar,0,sabab}') end));
  v_r := null; v_kerak := array['tannarx.yopish', 'sotuv.realizatsiya'];
  if (select count(*) from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = any (v_kerak)) = cardinality(v_kerak) then
    v_r := public.t2_bux_tannarx_ulushli_v1(p_actor_id, p_kompaniya_id, v_oy, v_oy, true, gen_random_uuid());
  end if;
  v := v || jsonb_build_array(jsonb_build_object('kod', 'TANNARX', 'soni', case when v_r->>'ok' = 'true' then (v_r#>>'{oylar,0,farq_soni}')::int + (v_r#>>'{oylar,0,baza_yoq_soni}')::int end,
    'sabab', case when v_r is null then 'QOIDA_YOQ' else v_r->>'code' end));
  v := v || jsonb_build_array(jsonb_build_object('kod', 'OLDINGI_OY_OCHIQ', 'soni', (select count(distinct date_trunc('month', p.sana)) from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.sana < v_oy
     and not exists (select 1 from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.holat = 'yopiq' and z.oy = date_trunc('month', p.sana)::date))));

  return jsonb_build_object('ok', true, 'versiya', 1, 'generated_at', now(), 'oy', v_oy,
    'holat', coalesce((select z.holat from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.oy = v_oy), 'ochiq'),
    'jurnal_bor', exists (select 1 from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id), 'bandlar', v);
end $fn$;

create or replace function public.t2_kesh_pul_davr_tekshir_v1(p_kompaniya_id bigint, p_actor_id bigint, p_oy date)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ver text; v_r jsonb; v_t0 timestamptz; v_kalit text;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  v_kalit := 'k=' || p_kompaniya_id || '|oy=' || coalesce(to_char(p_oy, 'YYYY-MM'), '');
  v_ver := public._t2_bux_kuchli_versiya_v1(p_kompaniya_id);
  v_r := public._t2_kesh_ol('pul_davr_tekshir', 0, v_kalit, v_ver);
  if v_r is not null then return v_r; end if;
  v_t0 := clock_timestamp();
  v_r := public.t2_bux_davr_tekshir_v1(p_kompaniya_id, p_actor_id, p_oy);
  if v_r->>'ok' = 'true' then
    perform public._t2_kesh_yoz('pul_davr_tekshir', p_kompaniya_id, 0, v_kalit, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  end if;
  return v_r;
end $$;

-- Kesh yangilanishi: jurnal va sozlama triggerlari 20270212004100 da qo'yilgan - faqat yo'q bo'lsa qo'yiladi (rollback ularga tegmaydi).
do $$
declare r record; v_op text; v_ref text;
begin
  for r in select * from (values ('public.t2_bux_provodka'), ('public.t2_bux_sozlama')) v(tbl) loop
    foreach v_op in array array['INSERT', 'UPDATE', 'DELETE'] loop
      if exists (select 1 from pg_trigger t where t.tgrelid = r.tbl::regclass and t.tgname = 't2_hisob_oqim_' || lower(v_op)) then continue; end if;
      v_ref := case v_op when 'INSERT' then 'NEW TABLE AS new_t' when 'DELETE' then 'OLD TABLE AS old_t' else 'OLD TABLE AS old_t NEW TABLE AS new_t' end;
      execute format('create trigger %I after %s on %s referencing %s for each statement execute function public._t2_hisob_oqim_komp_tr()', 't2_hisob_oqim_' || lower(v_op), v_op, r.tbl, v_ref);
    end loop;
  end loop;
end $$;

-- ===================================================================== 6. Ruxsatlar
revoke all on function public._t2_sklad_kochirish_qotir(), public._t2_sklad_kochirish_ruxsat(bigint, bigint, boolean), public._t2_sklad_obyekt_zaxira_v1(bigint),
  public._t2_bux_provodkasiz_v1(bigint), public._t2_bux_kuchli_versiya_v1(bigint),
  public.t2_sklad_kochirish_yoz_v1(bigint, bigint, bigint, bigint, date, jsonb, text, uuid), public.t2_sklad_kochirish_bekor_v1(bigint, bigint, bigint, text),
  public.t2_sklad_kochirish_royxat_v1(bigint, bigint, integer), public.t2_pul_uch_foyda_v1(bigint, bigint), public.t2_kesh_pul_uch_foyda_v1(bigint, bigint),
  public.t2_bux_davr_tekshir_v1(bigint, bigint, date), public.t2_kesh_pul_davr_tekshir_v1(bigint, bigint, date) from public, anon, authenticated;
grant execute on function public.t2_sklad_kochirish_yoz_v1(bigint, bigint, bigint, bigint, date, jsonb, text, uuid), public.t2_sklad_kochirish_bekor_v1(bigint, bigint, bigint, text),
  public.t2_sklad_kochirish_royxat_v1(bigint, bigint, integer), public.t2_pul_uch_foyda_v1(bigint, bigint), public.t2_kesh_pul_uch_foyda_v1(bigint, bigint),
  public.t2_bux_davr_tekshir_v1(bigint, bigint, date), public.t2_kesh_pul_davr_tekshir_v1(bigint, bigint, date) to service_role;

comment on function public.t2_pul_uch_foyda_v1(bigint, bigint) is 'Uch foyda (rahbar paneli, Foyda/zarar sahifasi, daftar) qismlari, provodkasiz hujjatlar va omborda turgan material - obyektlar bo''yicha. Mavjud funksiyalardan; null = noma''lum.';
comment on function public.t2_bux_davr_tekshir_v1(bigint, bigint, date) is 'Oyni yopishdan oldingi ro''yxat: nima yozilmagan yoki bog''lanmagan. O''qish; soni null = tekshirib bo''lmadi.';

commit;
