-- NARX-DINAMIKA-F6 (docs/architecture/NARX_DINAMIKASI.md §5, §8 F6): Jarvis/MCP o'qish yo'li, signal, prognoz uchun baza qismi.
-- Faqat FAYL: prodga QO'LLANMAYDI (egasi qarori; DB 491/500 MB). Faqat ADDITIV + 2 ta `create or replace` (quyida). Yangi cron YO'Q.
-- Bog'liqlik: F1 (t2_narx_davr, t2_narx_kuzatuv_yoz_v1), F4 (t2_obyekt_narx_kesh, t2_narx_dinamika_v1), signal dvigateli (t2_signal_emit),
-- outbox (t2_outbox_yoz), hujjat eslatma (t2_bildirishnoma_tg_navbat_v1), Jarvis haftalik (t2_jarvis_haftalik_taklif_v1).
--
-- 1. t2_narx_signal_sozlama — kompaniya sozlamasi «katta narx sakrashi» chegarasi (foiz). BOSHLANG'ICH QIYMAT YO'Q (NULL = signal O'CHIQ):
--    chegara egasi qarori (doc §9 Q5) — kodga/migratsiyaga hech qanday son yozilmagan. Yozish: t2_narx_signal_sozlama_v1 (boss/admin/director).
-- 2. Signal: t2_obyekt_narx_kesh yozilganda (kesh yangilanganda) AFTER-trigger — chegara berilgan kompaniyada, FAQAT bugungi (Toshkent)
--    hisob sanasi uchun, qoldiq hajmi bor resurslarning |farq_foiz| >= chegara bo'lsa: t2_signal_emit (ilova ichida) + t2_outbox_yoz
--    ('narx.sakrash' -> t2_bildirishnoma -> Telegram navbati; yangi kanal YO'Q). Dedupe: resurs + oy bo'yicha BITTA signal (operation_id =
--    md5(kompaniya|obyekt|kalit|oy)), yopilgan/rad etilgan signal qayta ochilmaydi. Bir yangilashda <= 5 resurs. Xato kesh yangilanishini BUZMAYDI.
-- 3. t2_narx_davr_v1 — prognoz uchun oylik agregatlar (F1 t2_narx_davr dan, hudud bo'yicha n-vaznli o'rtacha); hisob/prognoz kodda (TS), bazada emas.
-- 4. `create or replace` (mavjud funksiyalar, o'zgarish — faqat ko'rsatilgan joy):
--    t2_bildirishnoma_tg_navbat_v1 — Telegram navbatiga 'narx.%' mavzulari ham qo'shildi (avval faqat 'hujjat.%');
--    t2_jarvis_haftalik_taklif_v1 — haftalik lug'atga 'read.narx_dinamika' (va allaqachon registrda bo'lgan, lekin lug'atda yo'q 'read.work_usage') qo'shildi (frontend tool-registry bilan mosligi: supabase/tests/jarvis-weekly-pglite.mjs).
-- Migratsiyada o'z begin/commit YO'Q (siblinglar kabi; ijrochi tranzaksiyada qo'llaydi).

-- ── 1. Sozlama ──
create table if not exists public.t2_narx_signal_sozlama (
  kompaniya_id bigint primary key references public.t2_kompaniya(id) on delete cascade,
  katta_sakrash_foiz numeric check (katta_sakrash_foiz is null or (katta_sakrash_foiz > 0 and katta_sakrash_foiz <= 1000)),
  yangilagan_actor_id bigint,
  yangilandi timestamptz not null default now()
);
alter table public.t2_narx_signal_sozlama enable row level security;
revoke all on public.t2_narx_signal_sozlama from public, anon, authenticated;
grant select on public.t2_narx_signal_sozlama to service_role;

create or replace function public.t2_narx_signal_sozlama_v1(p_kompaniya_id bigint, p_actor_id bigint, p_foiz numeric default null)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp
as $function$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id
                    and a.holat = 'faol' and a.rol in ('boss', 'admin', 'director')) then
    return jsonb_build_object('ok', false, 'code', 'WRITE_ROLE_REQUIRED');
  end if;
  if p_foiz is not null and (p_foiz <= 0 or p_foiz > 1000) then return jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
  insert into public.t2_narx_signal_sozlama as s (kompaniya_id, katta_sakrash_foiz, yangilagan_actor_id, yangilandi)
  values (p_kompaniya_id, p_foiz, p_actor_id, now())
  on conflict (kompaniya_id) do update set katta_sakrash_foiz = excluded.katta_sakrash_foiz,
    yangilagan_actor_id = excluded.yangilagan_actor_id, yangilandi = excluded.yangilandi;
  perform public.t2_audit_yoz(p_kompaniya_id, 'narx_signal_sozlama', 'narx_signal_sozlama', p_kompaniya_id,
    pg_catalog.format('katta_sakrash_foiz=%s', coalesce(p_foiz::text, 'o''chiq')), 'actor:' || p_actor_id::text, null);
  return jsonb_build_object('ok', true, 'katta_sakrash_foiz', p_foiz, 'yoqilgan', p_foiz is not null);
end $function$;

-- ── 2. Signal ──
create or replace function public._t2_narx_signal_tekshir_v1(p_obyekt_id bigint, p_kompaniya_id bigint, p_hisob_sana date, p_paket jsonb)
returns integer language plpgsql volatile security definer set search_path = public, pg_temp
as $function$
declare
  v_foiz numeric; v_r record; v_n integer := 0; v_op uuid; v_oy text; v_nom text;
begin
  select s.katta_sakrash_foiz into v_foiz from public.t2_narx_signal_sozlama s where s.kompaniya_id = p_kompaniya_id;
  if v_foiz is null then return 0; end if;                                    -- chegara berilmagan => signal O'CHIQ (sukut)
  if p_hisob_sana is distinct from (now() at time zone 'Asia/Tashkent')::date then return 0; end if;   -- tarixiy sana signal bermaydi
  v_oy := to_char(p_hisob_sana, 'YYYY-MM');
  for v_r in
    select e->>'kalit' as kalit, e->>'nom' as nom, e->>'kod' as kod, (e->>'farq_foiz')::numeric as farq_foiz,
           (e->>'qoldiq_farq')::numeric as qoldiq_farq, e->>'manba' as manba, e->>'ishonch' as ishonch
      from jsonb_array_elements(coalesce(p_paket->'resurslar', '[]'::jsonb)) e
     where jsonb_typeof(e->'farq_foiz') = 'number' and abs((e->>'farq_foiz')::numeric) >= v_foiz
       and coalesce((e->>'qoldiq_hajm')::numeric, 0) > 0 and e->>'kalit' is not null and e->>'kalit' <> '?'
     order by abs((e->>'qoldiq_farq')::numeric) desc, e->>'kalit'
     limit 5
  loop
    v_op := md5(p_kompaniya_id::text || ':' || p_obyekt_id::text || ':' || v_r.kalit || ':' || v_oy || ':narx_sakrash')::uuid;
    if exists (select 1 from public.t2_signal g where g.kompaniya_id = p_kompaniya_id and g.operation_id = v_op) then continue; end if;   -- resurs+oy: bitta
    v_nom := left(coalesce(v_r.nom, v_r.kod, v_r.kalit), 120);
    perform public.t2_signal_emit(p_kompaniya_id, 'obyekt', p_obyekt_id::text, 'narx_sakrash', 'warning',
      pg_catalog.format('Narx keskin o''zgardi: %s (%s%%)', v_nom, to_char(round(v_r.farq_foiz, 1), 'FM999990.0')),
      'narx_dinamika', v_op, v_r.kalit,
      jsonb_build_object('kalit', v_r.kalit, 'nom', v_nom, 'farq_foiz', v_r.farq_foiz, 'qoldiq_farq', v_r.qoldiq_farq, 'chegara_foiz', v_foiz,
                         'manba', v_r.manba, 'ishonch', v_r.ishonch, 'hisob_sana', p_hisob_sana, 'yonalish', case when v_r.farq_foiz > 0 then 'oshdi' else 'tushdi' end),
      null);
    perform public.t2_outbox_yoz(p_kompaniya_id, 'narx.sakrash', 't2_obyekt_narx_kesh', p_obyekt_id,
      jsonb_build_object('nom', v_nom, 'foiz', round(v_r.farq_foiz, 1), 'obyekt_id', p_obyekt_id),
      null, v_op, p_obyekt_id, null, array[p_kompaniya_id], '{}'::bigint[]);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $function$;

create or replace function public._t2_narx_signal_kesh_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $function$
begin
  begin
    perform public._t2_narx_signal_tekshir_v1(new.obyekt_id, new.kompaniya_id, new.hisob_sana, new.paket);
  exception when others then
    raise warning 'T2_NARX_SIGNAL: obyekt % signal tekshiruvi bajarilmadi: %', new.obyekt_id, sqlerrm;   -- kesh yangilanishi BUZILMAYDI
  end;
  return null;
end $function$;
drop trigger if exists t2_obyekt_narx_kesh_signal_trg on public.t2_obyekt_narx_kesh;
create trigger t2_obyekt_narx_kesh_signal_trg after insert or update of paket on public.t2_obyekt_narx_kesh
  for each row execute function public._t2_narx_signal_kesh_trg();

-- ── 3. Prognoz uchun oylik agregatlar (faqat o'qish; tenant + a'zolik) ──
create or replace function public.t2_narx_davr_v1(p_kompaniya_id bigint, p_actor_id bigint, p_kalit text, p_birlik text default null, p_oy_soni integer default 24)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp
as $function$
declare v_bir text := coalesce(public.t2_resurs_birlik_kalit(p_birlik), ''); v_lim integer := least(greatest(coalesce(p_oy_soni, 24), 1), 60); v_rows jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if p_kalit is null or p_kalit !~ '^[kn]:.+' then return jsonb_build_object('ok', false, 'code', 'KALIT_REQUIRED'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('oy', z.oy, 'n', z.n, 'ortacha_narx', z.ort, 'min_narx', z.mn, 'max_narx', z.mx) order by z.oy), '[]'::jsonb)
    into v_rows
    from (select d.oy, sum(d.n)::integer as n, sum(d.ortacha_narx * d.n) / sum(d.n) as ort, min(d.min_narx) as mn, max(d.max_narx) as mx
            from public.t2_narx_davr d
           where d.kompaniya_id = p_kompaniya_id and d.kalit = p_kalit and d.birlik_key = v_bir
           group by d.oy order by d.oy desc limit v_lim) z;
  return jsonb_build_object('ok', true, 'kalit', p_kalit, 'birlik_key', v_bir, 'oylar', v_rows);
end $function$;

-- ── Huquqlar ──
revoke all on function public.t2_narx_signal_sozlama_v1(bigint, bigint, numeric) from public, anon, authenticated;
revoke all on function public._t2_narx_signal_tekshir_v1(bigint, bigint, date, jsonb) from public, anon, authenticated;
revoke all on function public._t2_narx_signal_kesh_trg() from public, anon, authenticated;
revoke all on function public.t2_narx_davr_v1(bigint, bigint, text, text, integer) from public, anon, authenticated;
grant execute on function public.t2_narx_signal_sozlama_v1(bigint, bigint, numeric) to service_role;
grant execute on function public.t2_narx_davr_v1(bigint, bigint, text, text, integer) to service_role;
comment on function public.t2_narx_signal_sozlama_v1(bigint, bigint, numeric) is 'versiya: texnik. Narx signali chegarasi (NULL = o''chiq); boss/admin/director.';
comment on function public._t2_narx_signal_tekshir_v1(bigint, bigint, date, jsonb) is 'versiya: texnik. Kesh paketidan katta narx sakrashi signali (chegara berilganda).';
comment on function public.t2_narx_davr_v1(bigint, bigint, text, text, integer) is 'versiya: texnik. Resurs oylik narx agregatlari (prognoz uchun).';

-- ── 4. Mavjud funksiyalar (create or replace; o'zgarish: 'narx.%' mavzu / 'read.narx_dinamika' lug'ati) ──
-- >>> NAVBAT
create or replace function public.t2_bildirishnoma_tg_navbat_v1(p_limit integer default 50, p_max_urinish integer default 3)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_max integer := least(greatest(coalesce(p_max_urinish, 3), 1), 10);
  v_yangi integer; v_otkaz integer; v_nomalum integer; v jsonb;
begin
  insert into public.t2_bildirishnoma_tg (bildirishnoma_id)
  select b.id from public.t2_bildirishnoma b
   where (b.mavzu like 'hujjat.%' or b.mavzu like 'narx.%') and b.oqildi is null and b.yaratildi >= now() - interval '3 days'
  on conflict (bildirishnoma_id) do nothing;
  get diagnostics v_yangi = row_count;

  -- Ilovada o'qilgan yoki kompaniyadan chiqqan odamga endi Telegram kerak emas.
  update public.t2_bildirishnoma_tg g set holat = 'otkazildi', oxirgi_xato = 'OQILGAN_YOKI_AZO_EMAS', yangilandi = now()
    from public.t2_bildirishnoma b
   where b.id = g.bildirishnoma_id and g.holat in ('navbat', 'xato')
     and (b.oqildi is not null or (b.kompaniya_id is not null and not exists (
           select 1 from public.t2_azolik a where a.foydalanuvchi_id = b.foydalanuvchi_id and a.kompaniya_id = b.kompaniya_id and a.holat = 'faol')));
  get diagnostics v_otkaz = row_count;

  update public.t2_bildirishnoma_tg set holat = 'nomalum', oxirgi_xato = 'NATIJA_KELMADI', yangilandi = now()
   where holat = 'yuborilmoqda' and yangilandi < now() - interval '30 minutes';
  get diagnostics v_nomalum = row_count;

  with tanlov as (
    select g.bildirishnoma_id from public.t2_bildirishnoma_tg g
     where g.holat in ('navbat', 'xato') and g.urinish < v_max
     order by g.bildirishnoma_id
     limit v_lim
     for update skip locked
  ), olindi as (
    update public.t2_bildirishnoma_tg g set holat = 'yuborilmoqda', urinish = g.urinish + 1, yangilandi = now()
      from tanlov t where g.bildirishnoma_id = t.bildirishnoma_id
    returning g.bildirishnoma_id, g.urinish
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'foydalanuvchi_id', b.foydalanuvchi_id, 'mavzu', b.mavzu,
                                               'parametrlar', b.parametrlar, 'urinish', o.urinish) order by b.id), '[]'::jsonb)
    into v
    from olindi o join public.t2_bildirishnoma b on b.id = o.bildirishnoma_id;

  return jsonb_build_object('ok', true, 'qatorlar', v, 'navbatga', v_yangi, 'otkazildi', v_otkaz, 'nomalum', v_nomalum);
end $$;
-- <<< NAVBAT

-- >>> HAFTALIK
create or replace function public.t2_jarvis_haftalik_taklif_v1(p_actor_id bigint, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp set timezone = 'UTC' as $$
declare
  g jsonb; v_id bigint; v_result jsonb; v_rows jsonb; v_evidence jsonb; v_constraint text;
  v_to date := date_trunc('week', current_date)::date;
  v_from date := date_trunc('week', current_date)::date - 7;
begin
  g := public.t2_agent_scope_guard_v1(p_actor_id, null);
  if g->>'ok' is distinct from 'true' then return coalesce(g, '{"ok":false,"code":"AUTH_REQUIRED"}'::jsonb); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_REQUIRED'); end if;
  if not pg_try_advisory_xact_lock(hashtext('t2_jarvis_weekly_operation'), hashtext(p_operation_id::text)) then
    return jsonb_build_object('ok', false, 'code', 'WEEKLY_BUSY');
  end if;
  if exists (select 1 from public.t2_agent_taklif t where t.mazmun->>'manba' = 'jarvis_compact_v1'
      and t.mazmun->>'operation_id' = p_operation_id::text and t.mazmun->>'jarvis_hafta' <> v_from::text) then
    return jsonb_build_object('ok', false, 'code', 'OPERATION_REUSE');
  end if;
  if not pg_try_advisory_xact_lock(hashtext('t2_jarvis_haftalik_v1'), hashtext(v_from::text)) then
    return jsonb_build_object('ok', false, 'code', 'WEEKLY_BUSY');
  end if;
  select t.id into v_id from public.t2_agent_taklif t
   where t.tur = 'rivojlanish' and t.doira = 'global'
     and t.mazmun->>'manba' = 'jarvis_compact_v1' and t.mazmun->>'jarvis_hafta' = v_from::text
   order by t.id limit 1;
  if v_id is not null then
    return jsonb_build_object('ok', true, 'taklif_id', v_id::text, 'yaratildi', false, 'hafta', v_from, 'gacha', v_to);
  end if;
  with counters as (
    select f.kompaniya_id, f.amal, f.hodisa, f.kod, f.soni from public.t2_friksiya f
     where f.kun >= v_from and f.kun < v_to and f.sahifa = 'jarvis'
    union all
    select h.kompaniya_id, h.amal, h.hodisa, h.kod, h.soni from public.t2_friksiya_hafta h
     where h.hafta = v_from and h.sahifa = 'jarvis'
  ), eligible as (
    select c.amal, c.hodisa, c.kod, sum(c.soni) as soni, count(distinct c.kompaniya_id) as kompaniya_soni
      from counters c join public.t2_tajriba_sozlama s on s.kompaniya_id = c.kompaniya_id and s.oqish and s.hissa
     where c.soni > 0 and (
       (c.amal in ('feedback_bad','feedback_unclear') and c.hodisa = 'tashlandi' and c.kod = '') or
       (c.amal in ('read.object_search','read.estimate_row','read.estimate_price','read.norm_reference',
         'read.catalog_price','read.f2_register','read.cumulative','read.discrepancy','read.warehouse_balance',
         'read.document_search','read.material_prices','read.estimate_total','read.task_list','read.approval_queue','read.transport_tekshir','read.work_usage','read.narx_dinamika')
        and c.hodisa = 'xato' and c.kod in ('SOURCE_UNAVAILABLE','NO_ANSWER')))
     group by c.amal, c.hodisa, c.kod having count(distinct c.kompaniya_id) >= 5
  ) select jsonb_agg(jsonb_build_object('amal', e.amal, 'hodisa', e.hodisa, 'kod', e.kod,
      'urinishlar', e.soni::text, 'kompaniya_soni', e.kompaniya_soni::text) order by e.amal, e.hodisa, e.kod) into v_rows from eligible e;
  if v_rows is null then
    return jsonb_build_object('ok', true, 'yaratildi', false, 'sabab', 'NO_ELIGIBLE_FAILURES', 'hafta', v_from, 'gacha', v_to);
  end if;
  -- Existing review UI renders dalil.guruh: expose actual counts, not an empty evidence label.
  select jsonb_agg(jsonb_build_object('guruh', coalesce(jsonb_build_object(
    'read.object_search','Поиск объекта','read.estimate_row','Поиск работы','read.estimate_price','Цены сметы',
    'read.norm_reference','Нормативы','read.catalog_price','Каталог цен','read.f2_register','Реестр Ф2',
    'read.cumulative','Накопительная','read.discrepancy','Сличительная','read.warehouse_balance','Остатки склада',
    'read.document_search','Поиск документов','read.material_prices','Сравнение цен','read.estimate_total','Стоимость сметы',
    'read.task_list','Задачи','read.approval_queue','Согласования','read.transport_tekshir','Транспорт','read.work_usage','Использование работ','read.narx_dinamika','Динамика цен',
    'feedback_bad','Отрицательная оценка','feedback_unclear','Неясный ответ')->>(r->>'amal'), r->>'amal') || ': ' ||
    case r->>'kod' when 'NO_ANSWER' then 'нет ответа' when 'SOURCE_UNAVAILABLE' then 'источник недоступен' else 'оценка пользователя' end ||
    ' · ' || (r->>'urinishlar') || ' попыток · ' || (r->>'kompaniya_soni') || ' компаний')) into v_evidence from jsonb_array_elements(v_rows) r;
  -- Одно immutable snapshot/week. Люди неизвестны: o=0 не превращается в число пользователей.
  begin
    v_result := public.t2_agent_taklif_yarat_v1(p_actor_id, null, 'rivojlanish', 'global', 'platform_orchestrator',
    'Jarvis: недельный отчёт ' || v_from::text,
    jsonb_build_object('manba', 'jarvis_compact_v1', 'operation_id', p_operation_id, 'jarvis_hafta', v_from, 'gacha', v_to,
      'vaqt_mintaqa', current_setting('TimeZone'), 'k_min', 5, 'odam_soni', null, 'signallar', v_rows,
      'maqsad', 'Проверить повторяющиеся отказы и случаи отсутствия ответа Jarvis.',
      'tavsif', 'Период UTC: ' || v_from::text || ' — ' || (v_to-1)::text || '. Только счётчики попыток. Число людей неизвестно. Изменения требуют рассмотрения.',
      'xavf', 'orta', 'qabul_mezonlari', jsonb_build_array('Сохранить tenant/permission и NULL != 0.',
        'До изменения поведения проверить источник и eval.', 'Никаких автоматических записей, merge или deploy.')),
      v_evidence, null);
  exception when unique_violation then
    get stacked diagnostics v_constraint = CONSTRAINT_NAME;
    if v_constraint <> 't2_agent_jarvis_week_uq' then raise; end if;
    select t.id into v_id from public.t2_agent_taklif t where t.tur = 'rivojlanish' and t.doira = 'global'
      and t.mazmun->>'manba' = 'jarvis_compact_v1' and t.mazmun->>'jarvis_hafta' = v_from::text;
    if v_id is null then raise; end if;
    return jsonb_build_object('ok', true, 'taklif_id', v_id::text, 'yaratildi', false, 'hafta', v_from, 'gacha', v_to);
  end;
  if v_result->>'ok' is distinct from 'true' then return v_result; end if;
  return jsonb_build_object('ok', true, 'taklif_id', v_result->>'id', 'yaratildi', true, 'hafta', v_from, 'gacha', v_to);
end $$;
revoke all on function public.t2_jarvis_haftalik_taklif_v1(bigint, uuid) from public, anon, authenticated;
grant execute on function public.t2_jarvis_haftalik_taklif_v1(bigint, uuid) to service_role;
-- <<< HAFTALIK
