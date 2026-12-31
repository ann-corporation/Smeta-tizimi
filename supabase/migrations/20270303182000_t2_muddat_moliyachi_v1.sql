-- 20270303182000 - OBYEKT MUDDATI VA FOTOSI BUYURTMACHIGA + BANK/INVESTOR KO'RINISHI.
-- 1) t2_shartnoma.tugash_sana (nullable, backfill YO'Q): ishning tugash sanasi. Avto-grafikdan taxmin qilinmaydi - faqat odam kiritadi.
-- 2) Buyurtmachi uyi va obyekt sahifasi javobiga 'muddat' va 'foto' kalitlari (eski kalitlar o'zgarmaydi). Har biri o'z ruxsati bilan: 'shartnoma_xulosa' / 'foto'.
-- 3) t2_moliyachi_korinish_v1: bank, investor, sug'urta uchun faqat o'qiladigan ko'rinish. Yangi hisob YO'Q, faqat rahbar ochgan ko'rsatkichlar; ochilmagani alohida aytiladi.
-- 4) Pul huquqi (narx.read / financial.read) yo'q a'zo buyurtmachi uyi va obyekt sahifasida ham summa olmaydi: hujjat soni, raqami va sanasi qoladi.
-- SAQLASH BAHOSI: 1 ta nullable date ustun (~0-4 B/qator), backfill yo'q. versiya: texnik (t2_qator o'qilmaydi)
begin;
set local lock_timeout = '3s';

do $chk$
declare f text;
begin
  foreach f in array array['public._t2_vakil_obyektlar_v1(bigint,bigint,jsonb)',
    'public._t2_tomon_moliyachi_mi_v1(bigint,bigint)',
    'public.t2_foto_dalil_royxat_v1(bigint,bigint,bigint,bigint,text,bigint,date,date,integer,bigint)'] loop
    if to_regprocedure(f) is null then raise exception 'MUDDAT-MOLIYACHI: % topilmadi', f; end if;
  end loop;
end $chk$;

alter table public.t2_shartnoma add column if not exists tugash_sana date;
comment on column public.t2_shartnoma.tugash_sana is 'Shartnoma bo''yicha ishning tugash sanasi (amaldagi, DS bilan uzaytirilsa yangilanadi; tarixi auditda). NULL = kiritilmagan (noma''lum).';

-- Obyekt qatorlariga 'muddat' (shartnoma tugash sanasi) va 'foto' (soni, oxirgi 4 ta hujjat id) qo'shadi - har biri o'z ruxsati bilan.
-- muddat: 'shartnoma_xulosa' ochilmagan -> NULL; ochilgan, lekin sana kiritilmagan -> tugash NULL (noma'lum). foto: 'foto' ochilmagan -> NULL; ochilgan, rasm yo'q -> soni 0.
create or replace function public._t2_tomon_obyekt_boyit_v1(p_kompaniya_id bigint, p_qatorlar jsonb)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $fn$
  select coalesce(jsonb_agg(z.e || jsonb_build_object(
      'muddat', case when public.t2_tomon_ruxsat_bor(p_kompaniya_id, o.kompaniya_id, 'shartnoma_xulosa', 'korish', o.id) then (
          select jsonb_build_object('boshlanish', s.sana, 'tugash', s.tugash_sana, 'qolgan_kun', s.tugash_sana - current_date)
            from public.t2_shartnoma s join public.t2_shartnoma_bog b on b.shartnoma_id = s.id and b.holat = 'faol'
           where b.obyekt_id = o.id and s.holat = 'faol' order by s.asosiy desc nulls last, s.id limit 1) end,
      'foto', case when public.t2_tomon_ruxsat_bor(p_kompaniya_id, o.kompaniya_id, 'foto', 'korish', o.id) then jsonb_build_object(
          'soni', (select count(*) from public.t2_foto_dalil f where f.kompaniya_id = o.kompaniya_id and f.obyekt_id = o.id and f.holat = 'faol'),
          'oxirgi_sana', (select max(f.sana) from public.t2_foto_dalil f where f.kompaniya_id = o.kompaniya_id and f.obyekt_id = o.id and f.holat = 'faol'),
          'hujjatlar', coalesce((select jsonb_agg(y.document_id order by y.sana desc, y.id desc) from (
              select f.id, f.document_id, f.sana from public.t2_foto_dalil f
               where f.kompaniya_id = o.kompaniya_id and f.obyekt_id = o.id and f.holat = 'faol' order by f.sana desc, f.id desc limit 4) y), '[]'::jsonb)) end
    ) order by z.n), '[]'::jsonb)
    from jsonb_array_elements(coalesce(p_qatorlar, '[]'::jsonb)) with ordinality z(e, n)
    left join public.t2_obyekt o on o.id = (z.e->>'obyekt_id')::bigint
$fn$;

-- Obyektdan faqat sanab o'tilgan kalitlar (allow-list). Obyekt emas -> NULL.
create or replace function public._t2_json_tanla_v1(p jsonb, p_kalitlar text[])
returns jsonb language sql immutable security definer set search_path = public, pg_temp as $fn$
  select case when jsonb_typeof(p) = 'object' then coalesce((select jsonb_object_agg(k.key, k.value) from jsonb_each(p) k where k.key = any (p_kalitlar)), '{}'::jsonb) end
$fn$;

-- Pul huquqi yo'q a'zoga: SON faqat kaliti pul emasligi ma'lum bo'lsa o'tadi (id, soni, kun, navbat), qolgan har son NULL. Yangi pul kaliti qo'shilsa ham o'zi yopiq bo'ladi.
create or replace function public._t2_pulsiz_json_v1(p jsonb, p_kalit text)
returns jsonb language plpgsql immutable security definer set search_path = public, pg_temp as $fn$
begin
  return case jsonb_typeof(p)
    when 'object' then coalesce((select jsonb_object_agg(k.key, public._t2_pulsiz_json_v1(k.value, k.key)) from jsonb_each(p) k), '{}'::jsonb)
    when 'array' then coalesce((select jsonb_agg(public._t2_pulsiz_json_v1(e.v, p_kalit) order by e.n) from jsonb_array_elements(p) with ordinality e(v, n)), '[]'::jsonb)
    when 'number' then case when p_kalit ~ '(^|_)(id|soni|kun|taqdim|murojaat|qator|hujjatlar)$' then p else 'null'::jsonb end
    else p end;
end $fn$;

-- Bank/investor/sug'urta aloqasidagi obyekt qatorlari: ALLOW-LIST. Ustama tarkibi (podval, ustamasiz), qarz va ichki navbat berilmaydi; a'zoda pul huquqi bo'lmasa summalar ham yo'q.
-- Boshqa tomonlarning qatori o'zgarmaydi, faqat pul huquqi yo'q a'zoga (kuzatuvchi) undagi hamma summa NULL.
create or replace function public._t2_moliyachi_qirq_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qatorlar jsonb)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $fn$
  select coalesce(jsonb_agg(case when not public._t2_tomon_moliyachi_mi_v1(p_kompaniya_id, (z.e->>'aloqa_id')::bigint) then case when p.pul then z.e else public._t2_pulsiz_json_v1(z.e, '') end else (
      select jsonb_object_agg(k.key, case
          when k.key in ('aloqa_id', 'qarshi_kompaniya_id', 'qarshi_nom', 'qarshi_rol', 'obyekt_id', 'obyekt_nom', 'shartnoma_id', 'shartnoma_raqam', 'muddat', 'foto') then k.value
          when k.key = 'kutayotgan_taqdim' then '0'::jsonb
          when k.key = 'shartnoma_summa' and p.pul then k.value
          when k.key in ('smeta', 'fakt') and p.pul then public._t2_json_tanla_v1(k.value, array['ustamali', 'qqs_bilan', 'qator_soni', 'narxsiz_soni'])
          when k.key in ('f3', 'tolangan') then public._t2_json_tanla_v1(k.value, array['soni', 'oxirgi_sana'] || case when p.pul then array['summa'] else '{}'::text[] end)
          when k.key = 'shartnoma' then public._t2_json_tanla_v1(k.value, array['raqam', 'nom', 'sana'] || case when p.pul then array['summa_bez_nds', 'jami_nds_bilan'] else '{}'::text[] end)
          when k.key = 'f2' then public._t2_json_tanla_v1(k.value, array['soni', 'oxirgi_oy'] || case when p.pul then array['qqs_bilan', 'ustamali'] else '{}'::text[] end)
            || case when k.value ? 'royxat' then jsonb_build_object('jami', null, 'royxat', (
                 select coalesce(jsonb_agg(public._t2_json_tanla_v1(r.v, array['akt_id', 'raqam', 'oy', 'holat']) || jsonb_build_object('jami', null, 'ustama',
                          case when p.pul then public._t2_json_tanla_v1(r.v->'ustama', array['ustamali', 'narxsiz_qator']) end) order by r.n), '[]'::jsonb)
                   from jsonb_array_elements(case when jsonb_typeof(k.value->'royxat') = 'array' then k.value->'royxat' else '[]'::jsonb end) with ordinality r(v, n))) else '{}'::jsonb end
            || case when p.pul and k.value ? 'ustama_jami' then jsonb_build_object('ustama_jami', public._t2_json_tanla_v1(k.value->'ustama_jami', array['ustamali', 'narxsiz_qator'])) else '{}'::jsonb end
          end)
        from jsonb_each(z.e) k) end order by z.n), '[]'::jsonb)
    from jsonb_array_elements(coalesce(p_qatorlar, '[]'::jsonb)) with ordinality z(e, n)
    cross join (select public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id) as pul) p
    -- Bir kompaniya bilan ikki aloqa (bank va buyurtmachi): obyekt faqat uni ochgan aloqa qatorida qoladi, boshqa rol bilan to'liq ko'rinib ketmaydi.
   where not public._t2_tomon_boshqa_aloqada_v1((z.e->>'aloqa_id')::bigint, p_kompaniya_id, (z.e->>'obyekt_id')::bigint)
$fn$;

create or replace function public.t2_shartnoma_muddat_ol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_shartnoma_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare s public.t2_shartnoma;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'project.read') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read')) then
    raise exception 'SHARTNOMA_MUDDAT_RUXSAT: project.read yoki financial.read kerak' using errcode = '42501';
  end if;
  select * into s from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Shartnoma topilmadi'); end if;
  return jsonb_build_object('ok', true, 'shartnoma_id', s.id, 'boshlanish', s.sana, 'tugash', s.tugash_sana, 'qolgan_kun', s.tugash_sana - current_date,
    'yoza_oladi', public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'project.write') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.write'));
end $fn$;

-- Shartnoma tugash sanasi (NULL = noma'lum). p_eski - ekranda ko'ringan qiymat: orada boshqa odam o'zgartirgan bo'lsa ESKIRGAN. p_asos - nima asosida (masalan DS raqami), auditga yoziladi.
create or replace function public.t2_shartnoma_muddat_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_shartnoma_id bigint, p_eski date, p_yangi date, p_asos text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $fn$
declare s public.t2_shartnoma; v_prev public.t2_onboarding_command_log; v_res jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED', 'error', 'operation_id majburiy'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'project.write') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.write')) then
    raise exception 'SHARTNOMA_MUDDAT_RUXSAT: project.write yoki financial.write kerak' using errcode = '42501';
  end if;
  select * into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then
    if v_prev.actor_id is distinct from p_actor_id or v_prev.command <> 'shartnoma_muddat' then return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT'); end if;
    return v_prev.natija || '{"takror":true}'::jsonb;
  end if;
  select * into s from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Shartnoma topilmadi'); end if;
  if s.tugash_sana is distinct from p_eski then return jsonb_build_object('ok', false, 'code', 'ESKIRGAN', 'error', 'Muddat shu orada o''zgargan - yangilab qayta urinib ko''ring', 'tugash', s.tugash_sana); end if;
  if p_yangi is not null and (p_yangi < coalesce(s.sana, date '2000-01-01') or p_yangi > date '2100-01-01') then
    return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI', 'error', 'Tugash sanasi shartnoma sanasidan oldin bo''lolmaydi');
  end if;
  if s.tugash_sana is not null and s.tugash_sana is distinct from p_yangi and length(btrim(coalesce(p_asos, ''))) < 3 then
    return jsonb_build_object('ok', false, 'code', 'ASOS_KERAK', 'error', 'Muddat o''zgarishiga asos yozing (masalan, qo''shimcha kelishuv raqami)');
  end if;
  if s.tugash_sana is distinct from p_yangi then
    update public.t2_shartnoma set tugash_sana = p_yangi, versiya = versiya + 1, yangilandi = now() where id = s.id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'shartnoma_muddat', 'shartnoma', null,
      format('shartnoma=%s eski=%s yangi=%s asos=%s', s.id, coalesce(s.tugash_sana::text, '-'), coalesce(p_yangi::text, '-'), left(coalesce(nullif(btrim(p_asos), ''), '-'), 200)), 'actor:' || p_actor_id, null);
  end if;
  v_res := jsonb_build_object('ok', true, 'shartnoma_id', s.id, 'boshlanish', s.sana, 'tugash', p_yangi, 'qolgan_kun', p_yangi - current_date);
  insert into public.t2_onboarding_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'shartnoma_muddat', v_res);
  return v_res;
end $fn$;

-- Bank / investor / sug'urta ko'rinishi: FAQAT o'qish. Raqamlar yangi hisoblanmaydi - buyurtmachi uyi (t2_zakazchik_bugun_v1) dagi grant bo'yicha qirqilgan qiymatlar,
-- ustiga faqat ruxsat etilgan kalitlar (allow-list) o'tadi. Ochilmagan ko'rsatkich NULL va 'ruxsat' da false. A'zoning o'zida pul ko'rish huquqi bo'lmasa summalar NULL.
create or replace function public.t2_moliyachi_korinish_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare v jsonb; v_pul boolean; v_ob jsonb; v_al jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select coalesce(jsonb_agg(jsonb_build_object('aloqa_id', a.id, 'rol', public._t2_tomon_rolim_v1(p_kompaniya_id, a.id), 'qarshi_kompaniya_id', c.id, 'qarshi_nom', c.nom,
             'obyekt_soni', (select count(*) from public.t2_obyekt o where o.kompaniya_id = c.id and o.holat = 'faol' and public.t2_tomon_ruxsat_bor(p_kompaniya_id, c.id, 'obyekt_holat', 'korish', o.id))
           ) order by c.nom, a.id), '[]'::jsonb) into v_al
    from public.t2_tomon_aloqa a join public.t2_kompaniya c on c.id = public._t2_tomon_qarshi(a, p_kompaniya_id)
   where a.holat = 'faol' and p_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) and public._t2_tomon_moliyachi_mi_v1(p_kompaniya_id, a.id);
  if v_al = '[]'::jsonb then return jsonb_build_object('ok', true, 'sana', current_date, 'pul_korinadi', false, 'aloqalar', v_al, 'obyektlar', '[]'::jsonb); end if;
  v_pul := public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id);
  v := public.t2_zakazchik_bugun_v1(p_actor_id, p_kompaniya_id);
  select coalesce(jsonb_agg(jsonb_build_object(
      'aloqa_id', x->'aloqa_id', 'qarshi_nom', x->'qarshi_nom', 'obyekt_id', x->'obyekt_id', 'obyekt_nom', x->'obyekt_nom',
      'ruxsat', r.ruxsat,
      'shartnoma_raqam', case when (r.ruxsat->>'shartnoma_xulosa')::boolean then x->'shartnoma_raqam' end,
      'shartnoma_summa', case when v_pul then x->'shartnoma_summa' end,
      'smeta', case when v_pul and jsonb_typeof(x->'smeta') = 'object' then jsonb_build_object('qqs_bilan', x->'smeta'->'qqs_bilan', 'narxsiz_soni', x->'smeta'->'narxsiz_soni') end,
      'fakt', case when v_pul and jsonb_typeof(x->'fakt') = 'object' then jsonb_build_object('qqs_bilan', x->'fakt'->'qqs_bilan', 'narxsiz_soni', x->'fakt'->'narxsiz_soni') end,
      'f2', case when jsonb_typeof(x->'f2') = 'object' then jsonb_build_object('soni', x->'f2'->'soni', 'oxirgi_oy', x->'f2'->'oxirgi_oy', 'qqs_bilan', case when v_pul then x->'f2'->'qqs_bilan' end) end,
      'f3', case when jsonb_typeof(x->'f3') = 'object' then jsonb_build_object('soni', x->'f3'->'soni', 'oxirgi_sana', x->'f3'->'oxirgi_sana', 'summa', case when v_pul then x->'f3'->'summa' end) end,
      'tolangan', case when jsonb_typeof(x->'tolangan') = 'object' then jsonb_build_object('soni', x->'tolangan'->'soni', 'oxirgi_sana', x->'tolangan'->'oxirgi_sana', 'summa', case when v_pul then x->'tolangan'->'summa' end) end,
      'muddat', x->'muddat', 'foto', x->'foto') order by n), '[]'::jsonb) into v_ob
    from jsonb_array_elements(v->'obyektlar') with ordinality z(x, n)
    cross join lateral (select jsonb_object_agg(k, public.t2_tomon_ruxsat_bor(p_kompaniya_id, (x->>'qarshi_kompaniya_id')::bigint, k, 'korish', (x->>'obyekt_id')::bigint)) as ruxsat
                          from unnest(array['obyekt_holat', 'shartnoma_xulosa', 'fakt', 'f2', 'tolov_holati', 'foto', 'grafik']) k) r
   where public._t2_tomon_moliyachi_mi_v1(p_kompaniya_id, (x->>'aloqa_id')::bigint);
  return jsonb_build_object('ok', true, 'sana', current_date, 'pul_korinadi', v_pul, 'aloqalar', v_al, 'obyektlar', v_ob);
end $fn$;

do $mig$
declare d text; x record; n integer;
begin
  for x in select * from (values
    (1, 'public.t2_zakazchik_bugun_v1(bigint,bigint)', $q$_t2_tomon_obyekt_boyit_v1$q$, null, 1, $q$  return v || jsonb_build_object('obyektlar', v_out);$q$,
      $q$  return v || jsonb_build_object('obyektlar', public._t2_moliyachi_qirq_v1(p_actor_id, p_kompaniya_id, public._t2_tomon_obyekt_boyit_v1(p_kompaniya_id, v_out)), 'pul_korinadi', public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id));$q$),
    (2, 'public.t2_zakazchik_obyektlar_v2(bigint,bigint,bigint,boolean)', $q$_t2_tomon_obyekt_boyit_v1$q$, null, 1, $q$  return v_out || public._t2_vakil_obyektlar_v1(p_kompaniya_id, p_obyekt_id, v_out);$q$,
      $q$  v_out := public._t2_moliyachi_qirq_v1(p_actor_id, p_kompaniya_id, v_out) || public._t2_vakil_obyektlar_v1(p_kompaniya_id, p_obyekt_id, v_out);
  return case when p_obyekt_id is null then v_out else public._t2_tomon_obyekt_boyit_v1(p_kompaniya_id, v_out) end;  -- ro'yxatda qo'shimcha so'rovsiz$q$)
  ) as v(tartib, imzo, belgi, orniga, soni, eski, yangi) order by tartib loop
    d := pg_get_functiondef(x.imzo::regprocedure);
    continue when position(x.belgi in d) > 0;
    -- orniga: shu himoyani boshqa migratsiya o'z matni bilan qo'ygan (belgimiz yo'q, shuning uchun rollback ham unga tegmaydi).
    continue when position(x.orniga in d) > 0;
    n := (length(d) - length(replace(d, x.eski, ''))) / length(x.eski);
    if n <> x.soni then
      raise exception 'MUDDAT-MOLIYACHI: % drift (%) - kutilgan satr % marta, topildi %', x.imzo, x.belgi, x.soni, n;
    end if;
    execute replace(d, x.eski, x.yangi);
  end loop;
end $mig$;

revoke all on function public._t2_tomon_obyekt_boyit_v1(bigint,jsonb) from public, anon, authenticated;
revoke all on function public._t2_json_tanla_v1(jsonb,text[]) from public, anon, authenticated;
revoke all on function public._t2_pulsiz_json_v1(jsonb,text) from public, anon, authenticated;
revoke all on function public._t2_moliyachi_qirq_v1(bigint,bigint,jsonb) from public, anon, authenticated;
revoke all on function public.t2_shartnoma_muddat_ol_v1(bigint,bigint,bigint) from public, anon, authenticated;
revoke all on function public.t2_shartnoma_muddat_yoz_v1(bigint,bigint,bigint,date,date,text,uuid) from public, anon, authenticated;
revoke all on function public.t2_moliyachi_korinish_v1(bigint,bigint) from public, anon, authenticated;
grant execute on function public._t2_tomon_obyekt_boyit_v1(bigint,jsonb) to service_role;
grant execute on function public._t2_json_tanla_v1(jsonb,text[]) to service_role;
grant execute on function public._t2_pulsiz_json_v1(jsonb,text) to service_role;
grant execute on function public._t2_moliyachi_qirq_v1(bigint,bigint,jsonb) to service_role;
grant execute on function public.t2_shartnoma_muddat_ol_v1(bigint,bigint,bigint) to service_role;
grant execute on function public.t2_shartnoma_muddat_yoz_v1(bigint,bigint,bigint,date,date,text,uuid) to service_role;
grant execute on function public.t2_moliyachi_korinish_v1(bigint,bigint) to service_role;

notify pgrst, 'reload schema';
commit;
