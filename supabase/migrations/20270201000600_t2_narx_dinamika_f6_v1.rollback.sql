-- Rollback: NARX-DINAMIKA-F6. Signal/sozlama/prognoz hosilalari o'chadi; signal/bildirishnoma tarixi (t2_signal, t2_outbox) o'chirilmaydi.
-- Mavjud 2 funksiya F6 dan OLDINGI holatiga qaytariladi.
begin;
drop trigger if exists t2_obyekt_narx_kesh_signal_trg on public.t2_obyekt_narx_kesh;
drop function if exists public._t2_narx_signal_kesh_trg();
drop function if exists public._t2_narx_signal_tekshir_v1(bigint, bigint, date, jsonb);
drop function if exists public.t2_narx_signal_sozlama_v1(bigint, bigint, numeric);
drop function if exists public.t2_narx_davr_v1(bigint, bigint, text, text, integer);
drop table if exists public.t2_narx_signal_sozlama;
create or replace function public.t2_bildirishnoma_tg_navbat_v1(p_limit integer default 50, p_max_urinish integer default 3)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_max integer := least(greatest(coalesce(p_max_urinish, 3), 1), 10);
  v_yangi integer; v_otkaz integer; v_nomalum integer; v jsonb;
begin
  insert into public.t2_bildirishnoma_tg (bildirishnoma_id)
  select b.id from public.t2_bildirishnoma b
   where b.mavzu like 'hujjat.%' and b.oqildi is null and b.yaratildi >= now() - interval '3 days'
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
         'read.document_search','read.material_prices','read.estimate_total','read.task_list','read.approval_queue','read.transport_tekshir')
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
    'read.task_list','Задачи','read.approval_queue','Согласования','read.transport_tekshir','Транспорт',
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
commit;
