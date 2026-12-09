-- KESH FON HISOB (2026-12-09, egasi tasdiqlagan dizayn): og'ir keshli hisob foydalanuvchi so'rovi ICHIDA hisoblanmaydi.
-- Muammo: t2_kesh_nakopitelniy_v1 katta obyektda (153, kompaniya 123) kesh yo'qligida ~35 s -> authenticator 30 s statement_timeout va Cloudflare
-- chegarasidan oshadi -> 502, natija saqlanmaydi, har ochilishda qayta hisob (disk IO yonadi).
--
-- Yechim:
--  1) Fon hisob: pg_cron (postgres, 30 s cheklovsiz) eskirgan/yo'q og'ir yozuvlarni qayta hisoblaydi. Har ishga tushishda: advisory try-lock (qoplanmaydi),
--     BITTA og'ir (>= 3 s) yozuv, statement_timeout 120 s, vaqt byudjeti 60 s; bir yozuv 10 daqiqada ko'pi bilan 1 marta (debounce).
--     Navbat: t2_hisob_navbat (so'rov yozuvi so'rov tranzaksiyasi bilan commit bo'ladi - wrapper og'ir hisobni ichkarida qilmaydi) + versiyasi
--     o'zgargan (mavjud _t2_hisob_versiya_v1) kuzatilayotgan yozuvlar.
--  2) So'rov yo'lida stale-while-revalidate (faqat PostgREST/authenticator yoki t2.kesh_rejim='fon'): yangi yozuv -> o'sha JSON (o'zgarishsiz);
--     eskirgan -> eskisi + {eskirgan:true, hisoblangan_vaqt} va navbatga; umuman yo'q -> {ok:true, hisoblanmoqda:true} va navbatga.
--     Kesh ichkarida hisob FAQAT ma'lum arzon (oxirgi hisob < 3 s) bo'lsa. To'g'ridan-to'g'ri postgres ulanish (MCP, cron, SQL) - eski xatti-harakat (aniq).
--  3) Tasdiqlangan F-2 puli (t2_kesh_akt_summa_v1, t2_kesh_akt_reestr_v1) O'ZGARMAYDI: har doim aniq, ichkarida (~30 ms).
-- Asl funksiyalar (t2_nakopitelniy_v2 va boshqalar) va pul mantig'i tegilmaydi; faqat t2_kesh_nakopitelniy_v1 o'rami almashadi.
-- Qamrov: hozircha faqat tur='nakopitelniy' (o'lchangan og'ir). Boshqa turlar uchun ishchi kengaytiriladi (tur -> asl funksiya shoxi).
-- Qo'llashdan oldin: egasi ruxsati (jadval + cron).

-- ---------- 1) navbat / ro'yxat ----------
create table if not exists public.t2_hisob_navbat (
  tur              text   not null,
  obyekt_id        bigint not null,
  kalit            text   not null default '',
  kompaniya_id     bigint not null,
  actor_id         bigint not null,
  argumentlar      jsonb  not null default '{}'::jsonb,   -- asl funksiya argumentlari: davr, limit, faqat_faol, offset
  oxirgi_ms        integer,                                -- oxirgi hisob davomiyligi (ms); og'ir bo'lsa >= 3000; NULL = noma'lum
  oxirgi_hisob     timestamptz,                            -- oxirgi MUVAFFAQIYATLI hisob tugagan vaqt
  oxirgi_urinish   timestamptz,                            -- oxirgi urinish boshlangan vaqt (debounce)
  so_ralgan        timestamptz,                            -- ochiq so'rov (NULL = yo'q)
  oxirgi_ochilish  timestamptz not null default now(),
  oxirgi_xato      text,
  primary key (tur, obyekt_id, kalit)
);
create index if not exists t2_hisob_navbat_ochilish_ix on public.t2_hisob_navbat (oxirgi_ochilish);
alter table public.t2_hisob_navbat enable row level security;
revoke all on table public.t2_hisob_navbat from public, anon, authenticated;
comment on table public.t2_hisob_navbat is 'Fon hisob navbati va og''ir yozuvlar ro''yxati (kesh yangilash). So''rov yo''li hisoblamaydi, faqat shu yerga yozadi; hisobni pg_cron ishchisi qiladi.';

-- Ma'lum davomiylik: navbat (fon/aniq hisob) yoki kesh qatori. NULL = noma'lum.
create or replace function public._t2_kesh_ms_v1(p_tur text, p_obyekt bigint, p_kalit text)
returns integer language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select coalesce(
    (select n.oxirgi_ms from public.t2_hisob_navbat n where n.tur = p_tur and n.obyekt_id = coalesce(p_obyekt, 0) and n.kalit = coalesce(p_kalit, '')),
    (select k.ms from public.t2_hisob_kesh k where k.tur = p_tur and k.obyekt_id = coalesce(p_obyekt, 0) and k.kalit = coalesce(p_kalit, '')))
$$;

-- So'rovni navbatga yozish (yozish faqat o'zgarsa: ochiq so'rov bo'lsa 5 daqiqagacha qayta yozilmaydi). p_og_ir: hisob vaqtida uzilgan - og'ir deb belgilanadi.
create or replace function public._t2_hisob_navbatga_v1(p_tur text, p_komp bigint, p_obyekt bigint, p_kalit text, p_actor bigint, p_args jsonb, p_og_ir boolean default false)
returns void language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $$
begin
  if current_setting('transaction_read_only') = 'on' then return; end if;
  insert into public.t2_hisob_navbat as t (tur, obyekt_id, kalit, kompaniya_id, actor_id, argumentlar, so_ralgan, oxirgi_ochilish, oxirgi_ms)
  values (p_tur, coalesce(p_obyekt, 0), coalesce(p_kalit, ''), p_komp, p_actor, coalesce(p_args, '{}'::jsonb), now(), now(), case when p_og_ir then 30000 end)
  on conflict (tur, obyekt_id, kalit) do update
    set so_ralgan = coalesce(t.so_ralgan, now()), actor_id = excluded.actor_id, argumentlar = excluded.argumentlar, oxirgi_ochilish = now(),
        oxirgi_ms = case when p_og_ir then greatest(coalesce(t.oxirgi_ms, 0), 30000) else t.oxirgi_ms end
  where t.so_ralgan is null or t.oxirgi_ochilish < now() - interval '5 minutes' or p_og_ir;
end $$;

-- Mijoz uchun (service_role): so'rov uzilgach (timeout/502) ATOMAR alohida chaqiruv bilan navbatga yozadi va og'ir deb belgilaydi.
create or replace function public.t2_kesh_navbatga_v1(p_obyekt_id bigint, p_actor_id bigint, p_args jsonb default '{}'::jsonb, p_og_ir boolean default true)
returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $$
declare v_komp bigint; v_kalit text; v_a jsonb := coalesce(p_args, '{}'::jsonb);
begin
  select kompaniya_id into v_komp from public.t2_obyekt where id = p_obyekt_id;
  if v_komp is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);
  v_kalit := format('d=%s|l=%s|f=%s|o=%s', coalesce(v_a->>'davr', ''), coalesce(v_a->>'limit', ''), coalesce(v_a->>'faqat_faol', ''), coalesce(v_a->>'offset', ''));
  perform public._t2_hisob_navbatga_v1('nakopitelniy', v_komp, p_obyekt_id, v_kalit, p_actor_id, v_a, coalesce(p_og_ir, true));
  return jsonb_build_object('ok', true);
end $$;

-- ---------- 2) nakopitelniy o'rami: stale-while-revalidate ----------
-- Rejim: GUC t2.kesh_rejim ('fon' | 'aniq'); bo'sh bo'lsa session_user='authenticator' (PostgREST, 30 s cheklov) -> 'fon', aks holda 'aniq' (eski xatti-harakat).
create or replace function public.t2_kesh_nakopitelniy_v1(p_obyekt_id bigint, p_actor_id bigint, p_davr date default null::date, p_limit integer default 500, p_faqat_faol boolean default true, p_offset integer default 0)
 returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_komp bigint; v_kalit text; v_ver text; v_r jsonb; v_t0 timestamptz; v_rejim text; v_ms integer; v_old record; v_args jsonb;
begin
  select kompaniya_id into v_komp from public.t2_obyekt where id = p_obyekt_id;
  if v_komp is null then return public.t2_nakopitelniy_v2(p_obyekt_id, p_actor_id, p_davr, p_limit, p_faqat_faol, p_offset); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);      -- ruxsat HAR DOIM keshdan oldin
  v_kalit := format('d=%s|l=%s|f=%s|o=%s', coalesce(p_davr::text, ''), coalesce(p_limit::text, ''), coalesce(p_faqat_faol::text, ''), coalesce(p_offset::text, ''));
  v_ver := public._t2_hisob_versiya_v1(v_komp, p_obyekt_id, public._t2_hisob_kod_v1(), 'oy');
  v_r := public._t2_kesh_ol('nakopitelniy', p_obyekt_id, v_kalit, v_ver);
  if v_r is not null then return v_r; end if;                              -- yangi: o'zgarishsiz JSON

  v_rejim := coalesce(nullif(current_setting('t2.kesh_rejim', true), ''), case when session_user = 'authenticator' then 'fon' else 'aniq' end);
  v_ms := public._t2_kesh_ms_v1('nakopitelniy', p_obyekt_id, v_kalit);
  if v_rejim <> 'fon' or (v_ms is not null and v_ms < 3000) then
    v_t0 := clock_timestamp();                                            -- aniq yoki ma'lum arzon: ichkarida (eski yo'l)
    v_r := public.t2_nakopitelniy_v2(p_obyekt_id, p_actor_id, p_davr, p_limit, p_faqat_faol, p_offset);
    if v_r->>'ok' = 'true' then
      perform public._t2_kesh_yoz('nakopitelniy', v_komp, p_obyekt_id, v_kalit, v_ver, v_r, (extract(epoch from clock_timestamp() - v_t0) * 1000)::integer);
    end if;
    return v_r;
  end if;

  -- fon: hisoblamaymiz, navbatga yozamiz (so'rov tranzaksiyasi bilan commit bo'ladi)
  v_args := jsonb_build_object('davr', p_davr, 'limit', p_limit, 'faqat_faol', p_faqat_faol, 'offset', p_offset);
  perform public._t2_hisob_navbatga_v1('nakopitelniy', v_komp, p_obyekt_id, v_kalit, p_actor_id, v_args);
  select k.natija, k.hisoblandi into v_old from public.t2_hisob_kesh k where k.tur = 'nakopitelniy' and k.obyekt_id = p_obyekt_id and k.kalit = v_kalit;
  if v_old.natija is not null and jsonb_typeof(v_old.natija) = 'object' then
    return v_old.natija || jsonb_build_object('eskirgan', true, 'hisoblangan_vaqt', v_old.hisoblandi);
  end if;
  return jsonb_build_object('ok', true, 'hisoblanmoqda', true, 'qayta_urinish_soniya', 30);
end $function$;

-- ---------- 3) fon ishchi ----------
create or replace function public.t2_kesh_fon_ishchi_v1(p_og_ir_ms integer default 3000, p_byudjet_ms integer default 60000, p_debounce interval default interval '10 minutes')
returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $function$
declare
  v_t0 timestamptz := clock_timestamp(); v_ish jsonb := '[]'::jsonb; v_og_ir boolean := false; v_n integer := 0; v_kod text;
  c record; v_ver text; v_old text; v_r jsonb; v_t1 timestamptz; v_ms integer; v_tanlandi boolean; v_a jsonb;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('t2_kesh_fon_ishchi', 0)) then return jsonb_build_object('ok', true, 'otkazildi', 'band'); end if;
  delete from public.t2_hisob_navbat where oxirgi_ochilish < now() - interval '14 days' and so_ralgan is null;
  v_kod := public._t2_hisob_kod_v1();
  loop
    exit when v_og_ir or v_n >= 20 or extract(epoch from clock_timestamp() - v_t0) * 1000 > p_byudjet_ms;
    v_tanlandi := false;
    -- nomzodlar: avval ochiq so'rovlar, keyin so'nggi 7 kunda ochilgan (versiya o'zgarganini tekshiramiz); debounce
    for c in
      select n.* from public.t2_hisob_navbat n
       where n.tur = 'nakopitelniy'
         and (n.oxirgi_urinish is null or n.oxirgi_urinish < now() - p_debounce)
         and (n.so_ralgan is not null or n.oxirgi_ochilish > now() - interval '7 days')
       order by (n.so_ralgan is null), n.so_ralgan, n.oxirgi_ochilish desc
       limit 10
    loop
      v_ver := public._t2_hisob_versiya_v1(c.kompaniya_id, c.obyekt_id, v_kod, 'oy');
      select k.versiya into v_old from public.t2_hisob_kesh k where k.tur = c.tur and k.obyekt_id = c.obyekt_id and k.kalit = c.kalit;
      if v_old is not distinct from v_ver then
        if c.so_ralgan is not null then update public.t2_hisob_navbat set so_ralgan = null where tur = c.tur and obyekt_id = c.obyekt_id and kalit = c.kalit; end if;
        continue;                                                          -- yangi: hisob kerak emas
      end if;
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
        perform public._t2_kesh_yoz(c.tur, c.kompaniya_id, c.obyekt_id, c.kalit, v_ver, v_r, v_ms);
        update public.t2_hisob_navbat set oxirgi_ms = v_ms, oxirgi_hisob = now(), so_ralgan = null, oxirgi_xato = null where tur = c.tur and obyekt_id = c.obyekt_id and kalit = c.kalit;
      else
        update public.t2_hisob_navbat set oxirgi_ms = v_ms, so_ralgan = null, oxirgi_xato = coalesce(v_r->>'code', 'TIMEOUT') where tur = c.tur and obyekt_id = c.obyekt_id and kalit = c.kalit;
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

revoke all on function public._t2_kesh_ms_v1(text, bigint, text), public._t2_hisob_navbatga_v1(text, bigint, bigint, text, bigint, jsonb, boolean),
  public.t2_kesh_navbatga_v1(bigint, bigint, jsonb, boolean), public.t2_kesh_fon_ishchi_v1(integer, integer, interval) from public, anon, authenticated;
grant execute on function public.t2_kesh_navbatga_v1(bigint, bigint, jsonb, boolean) to service_role;
grant execute on function public.t2_kesh_fon_ishchi_v1(integer, integer, interval) to service_role;

comment on function public.t2_kesh_fon_ishchi_v1(integer, integer, interval) is 'pg_cron ishchisi: navbatdagi/eskirgan og''ir kesh yozuvini fonda qayta hisoblaydi (1 og''ir, 60 s byudjet, advisory lock, 10 daqiqa debounce).';

do $c$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 't2_hisob_kesh_fon') then perform cron.unschedule('t2_hisob_kesh_fon'); end if;
    begin
      perform cron.schedule('t2_hisob_kesh_fon', '30 seconds', $$set local statement_timeout = '120s'; select public.t2_kesh_fon_ishchi_v1()$$);
    exception when others then
      perform cron.schedule('t2_hisob_kesh_fon', '* * * * *', $$set local statement_timeout = '120s'; select public.t2_kesh_fon_ishchi_v1()$$);
    end;
  end if;
end $c$;
