-- Jarvis haftalik hisoboti lug'ati: 8 ta nazorat o'qish vositasi (pul qotgan, zarar, kechikish, material, oy ehtiyoji, ta'minot narxi, imzo, PTO qarzi).
-- Funksiya 20270217120000 asosida: lug'at va yorliqlar to'ldirildi; sig'masa avval ixcham shakl (hech bir signal tushmaydi), keyin qisqartirish.
-- Prodga QO'LLANMAYDI (egasi qarori); faqat fayl. Rollback: 20270218130000_t2_jarvis_haftalik_nazorat_v1.rollback.sql

-- >>> HAFTALIK
create or replace function public.t2_jarvis_haftalik_taklif_v1(p_actor_id bigint, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp set timezone = 'UTC' as $$
declare
  g jsonb; v_id bigint; v_result jsonb; v_rows jsonb; v_evidence jsonb; v_constraint text;
  v_jami int; v_n int; v_tushdi int; v_tanlangan jsonb;
  v_ixcham boolean := false;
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
         'read.document_search','read.material_prices','read.estimate_total','read.task_list','read.approval_queue','read.transport_tekshir','read.work_usage','read.narx_dinamika',
         'read.shartnoma_svod','read.zakazchik_tolov','read.tolov_zanjir','read.forma3_royxat','read.m29_holat','read.aosr_holat','read.kadr_holat','read.token_balans','read.obyekt_pnl','read.yuk_holat',
         'read.pul_qotgan','read.obyekt_zarar','read.kim_kechiktiryapti','read.material_farq','read.oy_kerak','read.taminot_narx','read.imzo_nazorat','read.pto_qarz')
        and c.hodisa = 'xato' and c.kod in ('SOURCE_UNAVAILABLE','NO_ANSWER')))
     group by c.amal, c.hodisa, c.kod having count(distinct c.kompaniya_id) >= 5
  ) select jsonb_agg(jsonb_build_object('amal', e.amal, 'hodisa', e.hodisa, 'kod', e.kod,
      'urinishlar', e.soni::text, 'kompaniya_soni', e.kompaniya_soni::text) order by e.amal, e.hodisa, e.kod) into v_rows from eligible e;
  if v_rows is null then
    return jsonb_build_object('ok', true, 'yaratildi', false, 'sabab', 'NO_ELIGIBLE_FAILURES', 'hafta', v_from, 'gacha', v_to);
  end if;
  -- Hajm chegarasi (mazmun/dalil) faqat umumiy yaratuvchida turadi: u TAKLIF_INVALID desa (hech narsa yozilmaydi),
  -- avval ixcham shaklga o'tiladi, keyin eng kam urinishli signal chiqarib tashlanadi. Yangi o'qish vositasi hisobotni yiqitmaydi.
  v_jami := jsonb_array_length(v_rows);
  v_n := v_jami;
  -- Одно immutable snapshot/week. Люди неизвестны: o=0 не превращается в число пользователей.
  begin
   loop
    v_tushdi := v_jami - v_n;
    select jsonb_agg(k.r order by k.tartib) into v_tanlangan from (
      select x.r, x.tartib from jsonb_array_elements(v_rows) with ordinality as x(r, tartib)
       order by (x.r->>'urinishlar')::numeric desc, (x.r->>'kompaniya_soni')::numeric desc, x.tartib limit v_n) k;
  -- Existing review UI renders dalil.guruh: expose actual counts, not an empty evidence label.
  select jsonb_agg(jsonb_build_object('guruh', coalesce(jsonb_build_object(
    'read.object_search','Поиск объекта','read.estimate_row','Поиск работы','read.estimate_price','Цены сметы',
    'read.norm_reference','Нормативы','read.catalog_price','Каталог цен','read.f2_register','Реестр Ф2',
    'read.cumulative','Накопительная','read.discrepancy','Сличительная','read.warehouse_balance','Остатки склада',
    'read.document_search','Поиск документов','read.material_prices','Сравнение цен','read.estimate_total','Стоимость сметы',
    'read.task_list','Задачи','read.approval_queue','Согласования','read.transport_tekshir','Транспорт','read.work_usage','Использование работ','read.narx_dinamika','Динамика цен',
    'read.shartnoma_svod','Свод договоров','read.zakazchik_tolov','Оплаты заказчика','read.tolov_zanjir','Цепочка оплат','read.forma3_royxat','Реестр Ф3','read.m29_holat','Статус М-29','read.aosr_holat','Статус АОСР','read.kadr_holat','Кадры','read.token_balans','Баланс токенов','read.obyekt_pnl','Прибыль объекта','read.yuk_holat','Статус грузов',
    'read.pul_qotgan','Застрявшие деньги','read.obyekt_zarar','Убыточные объекты','read.kim_kechiktiryapti','Задержки','read.material_farq','Материалы: смета и факт','read.oy_kerak','Потребность месяца','read.taminot_narx','Контроль цен снабжения','read.imzo_nazorat','Контроль подписей','read.pto_qarz','Долг ПТО',
    'feedback_bad','Отрицательная оценка','feedback_unclear','Неясный ответ')->>(r->>'amal'), r->>'amal') || ': ' ||
    case r->>'kod' when 'NO_ANSWER' then 'нет ответа' when 'SOURCE_UNAVAILABLE' then case when v_ixcham then 'недоступен' else 'источник недоступен' end
      else case when v_ixcham then 'оценка' else 'оценка пользователя' end end ||
    ' · ' || (r->>'urinishlar') || case when v_ixcham then '' else ' попыток' end ||
    ' · ' || (r->>'kompaniya_soni') || case when v_ixcham then '' else ' компаний' end) order by x.tartib) into v_evidence from jsonb_array_elements(v_tanlangan) with ordinality as x(r, tartib);
    if v_tushdi > 0 then
      v_evidence := v_evidence || jsonb_build_array(jsonb_build_object('guruh',
        'Не вошло из-за ограничения размера: ' || v_tushdi::text || ' сигналов'));
    end if;
    v_result := public.t2_agent_taklif_yarat_v1(p_actor_id, null, 'rivojlanish', 'global', 'platform_orchestrator',
    'Jarvis: недельный отчёт ' || v_from::text,
    jsonb_build_object('manba', 'jarvis_compact_v1', 'operation_id', p_operation_id, 'jarvis_hafta', v_from, 'gacha', v_to,
      'vaqt_mintaqa', current_setting('TimeZone'), 'k_min', 5, 'odam_soni', null, 'signallar', case when not v_ixcham then v_tanlangan else (
        -- Ixcham shakl: hodisa amaldan ma'lum, k_min ga teng kompaniya soni va bo'sh kod yozilmaydi.
        select jsonb_agg(x.r - 'hodisa'
          - (case when x.r->>'kompaniya_soni' = '5' then 'kompaniya_soni' else '' end)
          - (case when x.r->>'kod' = '' then 'kod' else '' end) order by x.tartib)
          from jsonb_array_elements(v_tanlangan) with ordinality as x(r, tartib)) end,
      'maqsad', 'Проверить повторяющиеся отказы и случаи отсутствия ответа Jarvis.',
      'tavsif', 'Период UTC: ' || v_from::text || ' — ' || (v_to-1)::text || '. Только счётчики попыток. Число людей неизвестно. Изменения требуют рассмотрения.'
        || case when v_ixcham then ' Краткий вид: доказательство — «попытки · компании»; сигнал без kompaniya_soni — 5 компаний; read.* — ошибка, feedback — пропуск.' else '' end
        || case when v_tushdi > 0 then ' Из-за ограничения размера не вошло сигналов: ' || v_tushdi::text || ' (с наименьшим числом попыток).' else '' end,
      'xavf', 'orta', 'qabul_mezonlari', jsonb_build_array('Сохранить tenant/permission и NULL != 0.',
        'До изменения поведения проверить источник и eval.', 'Никаких автоматических записей, merge или deploy.'))
        || case when v_tushdi > 0 then jsonb_build_object('tushirilgan_signallar', v_tushdi::text) else '{}'::jsonb end,
      v_evidence, null);
    exit when v_result->>'code' is distinct from 'TAKLIF_INVALID' or (v_ixcham and v_n <= 1);
    -- Avval hammasi ixcham shaklda qayta beriladi; shunda ham sig'masa, eng kam urinishlisi chiqariladi.
    if v_ixcham then v_n := v_n - 1; else v_ixcham := true; end if;
   end loop;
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
