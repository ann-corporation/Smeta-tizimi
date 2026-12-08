-- snapshot.ol tezlashtirish (2026-12-03): obyekt 151 (~30k qator) uchun bitta snapshot 12–115 s edi
-- (pg_stat_statements: 113 chaqiruv, o'rtacha 21,7 s, DB vaqtining 58 %).
--
-- 1) Bo'lak «izi» (iz): har 5000 qatorlik bo'lak uchun avval arzon iz hisoblanadi — PK + xmin (+ jadval shakli).
--    Iz oldin ko'rilgan bo'lsa (snapshot.bolak_iz → bolak_mazmun), bo'lak qayta jsonb'ga aylantirilmaydi va xeshlanmaydi.
--    O'zgargan/yangi bo'lakkina to'liq to'planadi. Bo'lak chegaralari va mazmun xeshi ESKI sxema bilan aynan bir xil —
--    qaytar/farq/sovuq (R2) funksiyalari o'zgarmaydi.
--    Xavfsizlik: joriy (yoki undan keyingi) tranzaksiya yozgan qator bor bo'lakda (age(xmin) <= 0) iz ishlatilmaydi va saqlanmaydi.
--    Iz va mazmun bitta SQL buyruqda (bitta snapshot ko'rinishida) olinadi.
-- 2) Dedupe: sabab = 'mcp_oldi' bo'lsa va shu obyektga 10 daqiqa ichida snapshot olingan bo'lsa — yangisi olinmaydi,
--    o'sha id qaytariladi (MCP ketma-ket yozuvlari prodni bo'g'masin).
-- Migratsiyada o'z begin/commit YO'Q (mig_rb.cjs tranzaksiyani o'zi boshqaradi).

create table if not exists snapshot.bolak_iz (
  iz text primary key,
  xesh text not null references snapshot.bolak_mazmun (xesh) on delete cascade,
  jadval text not null,
  yaratildi timestamptz not null default now()
);
create index if not exists bolak_iz_xesh_idx on snapshot.bolak_iz (xesh);
revoke all on snapshot.bolak_iz from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on snapshot.bolak_iz from anon, authenticated'; end if;
end $$;
-- Saqlash siyosati reyestri (TS: functions/_shared/arxiv-siyosat.ts bilan mos bo'lishi shart)
insert into public.t2_arxiv_siyosat (jadval, rejim, saqlash_kun, kalit, kalit_tur, vaqt, shart_ustun, shart_emas, format, tiklash, izoh) values
  ('snapshot.bolak_iz', 'saqlanadi', null, null, null, null, null, null, '-', '-', 'kichik indeks: bo''lak izi -> mazmun xeshi; bolak_mazmun o''chsa cascade bilan o''chadi')
on conflict (jadval) do nothing;

comment on table snapshot.bolak_iz is 'Bo''lak izi (PK+xmin+shakl sha256) → mazmun xeshi; snapshot.ol o''zgarmagan bo''lakni qayta to''plamasligi uchun.';

-- Bo'laklar: iz + (faqat yangi bo'laklar uchun) mazmun. Bitta buyruq — bitta ko'rinish.
create or replace function snapshot._jadval_bolaklar_iz(p_jadval text, p_obyekt_id bigint, p_sh bigint[])
returns table (o_bolak integer, o_soni integer, o_iz text, o_xavfsiz boolean, o_eski_xesh text, o_xesh text, o_qatorlar jsonb)
language plpgsql
stable security definer
set search_path to ''
set "TimeZone" to 'UTC'
set extra_float_digits to '1'
set "IntervalStyle" to 'postgres'
set work_mem to '64MB'
as $function$
declare v_doira text; v_ord text; v_pk text; v_shakl text;
begin
  select r.doira into v_doira from snapshot.jadval_royxat r where r.jadval = p_jadval;
  if v_doira is null then raise exception 'snapshot: jadval % ro''yxatda yo''q', p_jadval; end if;
  select string_agg(format('t.%I', c), ', ' order by o),
         string_agg(format('t.%I::text', c), ' || ''|'' || ' order by o)
    into v_ord, v_pk
    from unnest(snapshot._pk(p_jadval)) with ordinality u(c, o);
  select string_agg(a.attname || ':' || a.atttypid::regtype::text, ',' order by a.attnum) into v_shakl
    from pg_catalog.pg_attribute a
   where a.attrelid = ('public.' || quote_ident(p_jadval))::regclass and a.attnum > 0 and not a.attisdropped;

  return query execute format(
    $q$with z as materialized (
         select t.ctid c, %s k, t.xmin::text x, age(t.xmin) ag, row_number() over (order by %s) - 1 rn
           from public.%I t where %s),
       b as materialized (
         select (rn / 5000)::int bolak, count(*)::int n,
                encode(sha256(convert_to(%L || string_agg(k || '@' || x, ',' order by rn), 'UTF8')), 'hex') iz,
                min(ag) > 0 xavfsiz
           from z group by 1),
       m as materialized (
         select b.*, i.xesh eski from b left join snapshot.bolak_iz i on i.iz = b.iz and b.xavfsiz),
       j as materialized (
         select m.*, case when m.eski is null then
                  (select jsonb_agg(to_jsonb(t) order by z.rn) from z join public.%I t on t.ctid = z.c where z.rn / 5000 = m.bolak)
                end arr
           from m)
     select bolak, n, iz, xavfsiz, eski,
            case when arr is null then eski else encode(sha256(convert_to(%L || ':' || arr::text, 'UTF8')), 'hex') end,
            arr
       from j order by bolak$q$,
    v_pk, v_ord, p_jadval, v_doira, p_jadval || '#' || coalesce(v_shakl, '') || ':', p_jadval, p_jadval)
  using p_obyekt_id, p_sh;
end $function$;

revoke all on function snapshot._jadval_bolaklar_iz(text, bigint, bigint[]) from public;

create or replace function snapshot.ol(p_obyekt_id bigint, p_sabab text default 'qolda'::text, p_izoh text default null::text, p_muallif text default null::text)
returns bigint
language plpgsql
security definer
set search_path to ''
set "TimeZone" to 'UTC'
set extra_float_digits to '1'
set "IntervalStyle" to 'postgres'
set work_mem to '64MB'
as $function$
declare
  v_komp bigint; v_id bigint; v_sh bigint[]; r record; b record;
  v_meta jsonb := '{}'::jsonb; v_bx text[]; v_soni bigint; v_bayt bigint; v_jbayt bigint;
  v_yangi bigint := 0; v_jami bigint := 0; v_umumiy text := ''; v_x text; v_ins integer;
  v_t0 timestamptz := clock_timestamp();
begin
  if p_sabab is null or p_sabab not in ('kunlik', 'mcp_oldi', 'restore_oldi', 'qolda') then
    raise exception 'snapshot.ol: sabab noto''g''ri: % (kunlik|mcp_oldi|restore_oldi|qolda)', p_sabab using errcode = '22023';
  end if;
  select o.kompaniya_id into v_komp from public.t2_obyekt o where o.id = p_obyekt_id;
  if not found then raise exception 'snapshot.ol: obyekt % topilmadi', p_obyekt_id using errcode = 'P0002'; end if;

  perform pg_advisory_xact_lock_shared(hashtext('snapshot.tozala'));
  perform pg_advisory_xact_lock(hashtext('snapshot.obyekt'), p_obyekt_id::integer);

  -- Dedupe: MCP yozuvlari oldidan — 10 daqiqa ichida olingan snapshot qaytish nuqtasi sifatida yetarli.
  if p_sabab = 'mcp_oldi' then
    select s.id into v_id from snapshot.obyekt_snapshot s
     where s.obyekt_id = p_obyekt_id and s.umumiy_xesh is not null
       and s.olingan_vaqt > clock_timestamp() - interval '10 minutes'
     order by s.id desc limit 1;
    if v_id is not null then return v_id; end if;
  end if;

  v_sh := snapshot._shartnomalar(p_obyekt_id);
  insert into snapshot.obyekt_snapshot (kompaniya_id, obyekt_id, sabab, izoh, muallif)
  values (v_komp, p_obyekt_id, p_sabab, p_izoh, p_muallif) returning id into v_id;

  for r in select j.jadval from snapshot.jadval_royxat j order by j.tartib loop
    v_bx := '{}'; v_soni := 0; v_jbayt := 0;
    for b in select * from snapshot._jadval_bolaklar_iz(r.jadval, p_obyekt_id, v_sh) loop
      v_ins := 0;
      if b.o_eski_xesh is null then
        insert into snapshot.bolak_mazmun (xesh, jadval, qator_soni, qatorlar)
        values (b.o_xesh, r.jadval, b.o_soni, b.o_qatorlar) on conflict (xesh) do nothing;
        get diagnostics v_ins = row_count;
        if b.o_xavfsiz then
          insert into snapshot.bolak_iz (iz, xesh, jadval) values (b.o_iz, b.o_xesh, r.jadval) on conflict (iz) do nothing;
        end if;
      end if;
      select coalesce(pg_column_size(m.qatorlar), m.bayt, 0) into v_bayt from snapshot.bolak_mazmun m where m.xesh = b.o_xesh;
      if v_ins > 0 then v_yangi := v_yangi + v_bayt; end if;
      insert into snapshot.obyekt_snapshot_bolak (snapshot_id, jadval, bolak, qator_soni, xesh)
      values (v_id, r.jadval, b.o_bolak, b.o_soni, b.o_xesh);
      v_bx := v_bx || b.o_xesh; v_soni := v_soni + b.o_soni; v_jbayt := v_jbayt + coalesce(v_bayt, 0);
    end loop;
    v_x := snapshot._jadval_xesh(r.jadval, v_bx);
    v_meta := v_meta || jsonb_build_object(r.jadval, jsonb_build_object('soni', v_soni, 'xesh', v_x, 'bayt', v_jbayt));
    v_umumiy := v_umumiy || r.jadval || '=' || v_x || ';';
    v_jami := v_jami + v_jbayt;
  end loop;

  update snapshot.obyekt_snapshot s
     set jadvallar = v_meta,
         umumiy_xesh = encode(sha256(convert_to(v_umumiy, 'UTF8')), 'hex'),
         hajm_bayt = v_jami, yangi_bayt = v_yangi,
         davomiylik_ms = (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer
   where s.id = v_id;
  return v_id;
end $function$;

revoke all on function snapshot.ol(bigint, text, text, text) from public;
grant execute on function snapshot.ol(bigint, text, text, text) to service_role;
