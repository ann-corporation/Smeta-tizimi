-- FON KESH ISHCHISI: bo'sh va takror yurishlarni kamaytirish (egasi: «30 soniya -> 2 daqiqa, o'lchov bilan»).
-- O'lchov SQL (read-only, OLDIN va KEYIN): shu nomdagi .acceptance.sql boshida.
-- 1) cron t2_hisob_kesh_fon: '30 seconds' -> har 2 daqiqada. So'ralgan hisob endi ko'pi bilan taxminan 2 daqiqa kutadi.
-- 2) t2_kesh_fon_ishchi_v1: nomzod yo'q bo'lsa darhol qaytadi (kod xeshisiz); natijasi saqlanmagan (hajm chegarasi) yoki xato bergan
--    versiya 6 soat ichida qayta hisoblanmaydi. Saqlanadigan natija, versiya formulasi va pul mantig'i O'ZGARMAYDI.
-- 3) ALOHIDA BLOK: t2_qator / t2_akt_qator / t2_akt autovacuum analyze 2% (egasi tasdiqlagan).
-- Qaytarish: .rollback.sql

set local lock_timeout = '5s';

-- ================= ALOHIDA BLOK: statistika (autovacuum analyze 2%) =================
alter table public.t2_qator     set (autovacuum_analyze_scale_factor = 0.02);
alter table public.t2_akt_qator set (autovacuum_analyze_scale_factor = 0.02);
alter table public.t2_akt       set (autovacuum_analyze_scale_factor = 0.02);

alter table public.t2_hisob_navbat add column if not exists urinish_versiya text;
comment on column public.t2_hisob_navbat.urinish_versiya is 'Saqlanmagan yoki xato bergan oxirgi versiya (6 soat qayta hisoblanmaydi). NULL = bunday urinish yo''q.';

create or replace function public.t2_kesh_fon_ishchi_v1(p_og_ir_ms integer default 3000, p_byudjet_ms integer default 60000, p_debounce interval default interval '10 minutes')
returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $function$
declare
  v_t0 timestamptz := clock_timestamp(); v_ish jsonb := '[]'::jsonb; v_og_ir boolean := false; v_n integer := 0; v_kod text;
  c record; v_ver text; v_old text; v_r jsonb; v_t1 timestamptz; v_ms integer; v_tanlandi boolean; v_a jsonb;
  v_korildi integer; v_saqlandi boolean;
  c_qayta constant interval := interval '6 hours';   -- natijasi saqlanmagan/xato bergan versiyani qayta sinash oralig'i
begin
  if not pg_try_advisory_xact_lock(hashtextextended('t2_kesh_fon_ishchi', 0)) then return jsonb_build_object('ok', true, 'otkazildi', 'band'); end if;
  delete from public.t2_hisob_navbat where oxirgi_ochilish < now() - interval '14 days' and so_ralgan is null;
  -- bo'sh yurish: nomzod yo'q bo'lsa kod xeshi ham hisoblanmaydi
  if not exists (select 1 from public.t2_hisob_navbat n
                  where n.tur = 'nakopitelniy'
                    and (n.oxirgi_urinish is null or n.oxirgi_urinish < now() - p_debounce)
                    and (n.so_ralgan is not null or n.oxirgi_ochilish > now() - interval '7 days')) then
    return jsonb_build_object('ok', true, 'ishlar', v_ish, 'ms', (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
  end if;
  v_kod := public._t2_hisob_kod_v1();
  loop
    exit when v_og_ir or v_n >= 20 or extract(epoch from clock_timestamp() - v_t0) * 1000 > p_byudjet_ms;
    v_tanlandi := false; v_korildi := 0;
    -- nomzodlar: avval ochiq so'rovlar, keyin so'nggi 7 kunda ochilgan (versiya o'zgarganini tekshiramiz); debounce
    for c in
      select n.* from public.t2_hisob_navbat n
       where n.tur = 'nakopitelniy'
         and (n.oxirgi_urinish is null or n.oxirgi_urinish < now() - p_debounce)
         and (n.so_ralgan is not null or n.oxirgi_ochilish > now() - interval '7 days')
       order by (n.so_ralgan is null), n.so_ralgan, n.oxirgi_ochilish desc
    loop
      exit when v_korildi >= 10;                                           -- eski limit 10 (o'tkazib yuborilganlar sanalmaydi)
      v_ver := public._t2_hisob_versiya_v1(c.kompaniya_id, c.obyekt_id, v_kod, 'oy');
      select k.versiya into v_old from public.t2_hisob_kesh k where k.tur = c.tur and k.obyekt_id = c.obyekt_id and k.kalit = c.kalit;
      if v_old is not distinct from v_ver then
        if c.so_ralgan is not null then update public.t2_hisob_navbat set so_ralgan = null where tur = c.tur and obyekt_id = c.obyekt_id and kalit = c.kalit; end if;
        v_korildi := v_korildi + 1;
        continue;                                                          -- yangi: hisob kerak emas
      end if;
      if c.urinish_versiya is not distinct from v_ver and c.oxirgi_urinish > now() - c_qayta then
        -- shu versiya allaqachon sinalgan (saqlanmadi yoki xato): qayta hisoblash yana shu natijani beradi
        if c.so_ralgan is not null then update public.t2_hisob_navbat set so_ralgan = null where tur = c.tur and obyekt_id = c.obyekt_id and kalit = c.kalit; end if;
        continue;
      end if;
      v_korildi := v_korildi + 1;
      v_tanlandi := true;
      update public.t2_hisob_navbat set oxirgi_urinish = now() where tur = c.tur and obyekt_id = c.obyekt_id and kalit = c.kalit;
      v_a := c.argumentlar; v_t1 := clock_timestamp(); v_r := null;
      begin
        v_r := public.t2_nakopitelniy_v2(c.obyekt_id, c.actor_id, nullif(v_a->>'davr', '')::date, coalesce((v_a->>'limit')::integer, 500),
                                         coalesce((v_a->>'faqat_faol')::boolean, true), coalesce((v_a->>'offset')::integer, 0));
      exception when query_canceled then
        v_r := null;                                                       -- statement_timeout: og'ir deb belgilanadi, keyingi urinish debounce dan keyin
      when others then
        v_r := jsonb_build_object('ok', false, 'code', left(sqlerrm, 200));
      end;
      v_ms := (extract(epoch from clock_timestamp() - v_t1) * 1000)::integer;
      if v_r is null then v_ms := greatest(v_ms, 120000); end if;
      if v_r->>'ok' = 'true' then
        v_saqlandi := public._t2_kesh_yoz(c.tur, c.kompaniya_id, c.obyekt_id, c.kalit, v_ver, v_r, v_ms);
        update public.t2_hisob_navbat set oxirgi_ms = v_ms, oxirgi_hisob = now(), so_ralgan = null,
               oxirgi_xato = case when v_saqlandi then null else 'SAQLANMADI' end, urinish_versiya = case when v_saqlandi then null else v_ver end
         where tur = c.tur and obyekt_id = c.obyekt_id and kalit = c.kalit;
      else
        update public.t2_hisob_navbat set oxirgi_ms = v_ms, so_ralgan = null, oxirgi_xato = coalesce(v_r->>'code', 'TIMEOUT'), urinish_versiya = v_ver where tur = c.tur and obyekt_id = c.obyekt_id and kalit = c.kalit;
      end if;
      v_ish := v_ish || jsonb_build_array(jsonb_build_object('obyekt_id', c.obyekt_id, 'kalit', c.kalit, 'ms', v_ms, 'ok', coalesce(v_r->>'ok' = 'true', false)));
      v_n := v_n + 1;
      if v_ms >= p_og_ir_ms or v_r is null then v_og_ir := true; end if;   -- har ishga tushishda ko'pi bilan BITTA og'ir
      exit;
    end loop;
    exit when not v_tanlandi;
  end loop;
  return jsonb_build_object('ok', true, 'ishlar', v_ish, 'ms', (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
end $function$;

revoke all on function public.t2_kesh_fon_ishchi_v1(integer, integer, interval) from public, anon, authenticated;
grant execute on function public.t2_kesh_fon_ishchi_v1(integer, integer, interval) to service_role;

do $c$ begin
  if to_regclass('cron.job') is not null then
    perform cron.alter_job(jobid, schedule := '*/2 * * * *') from cron.job where jobname = 't2_hisob_kesh_fon';
  end if;
end $c$;
