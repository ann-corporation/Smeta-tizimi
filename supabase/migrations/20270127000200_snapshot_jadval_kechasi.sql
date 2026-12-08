-- Snapshot jadvali (egasi 2026-12-03): har MCP yozuvidan oldin emas — asosiy nusxa kechasi (02:00 Toshkent, mavjud cron),
-- kunduzi bitta (12:00 Toshkent, yangi cron). MCP yozuvi (sabab='mcp_oldi') oxirgi 12 soat ichidagi snapshotni qaytish
-- nuqtasi sifatida oladi; 12 soatda snapshot bo'lmasa (yangi obyekt) — bir marta oladi.
-- O'z begin/commit YO'Q.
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

  -- Dedupe: MCP yozuvlari oldidan — 12 soat ichidagi (kechasi/kunduzi cron) snapshot qaytish nuqtasi.
  if p_sabab = 'mcp_oldi' then
    select s.id into v_id from snapshot.obyekt_snapshot s
     where s.obyekt_id = p_obyekt_id and s.umumiy_xesh is not null
       and s.olingan_vaqt > clock_timestamp() - interval '12 hours'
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

do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 't2-obyekt-snapshot-kunduzi') then
      perform cron.unschedule('t2-obyekt-snapshot-kunduzi');
    end if;
    -- 07:00 UTC = 12:00 Toshkent (tushlik); kechasi 21:00 UTC (02:00) — mavjud 't2-obyekt-snapshot-kunlik'.
    perform cron.schedule('t2-obyekt-snapshot-kunduzi', '0 7 * * *', $$set statement_timeout = '15min'; select snapshot.kunlik()$$);
  end if;
end $cron$;
