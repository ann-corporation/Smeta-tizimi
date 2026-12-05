-- 20270208001200_t2_forma3_akt_bog_v1
-- QO'LLANMAYDI (egasi tasdiqlaydi). Agent prodga yozmaydi va migratsiyani qo'llamaydi.
-- Egasi qarori (boss sessiya, 2026-12-05): sotuv F3 (t2_forma3.manba='sotuv') ↔ F-2 akt bog'i (t2_forma3_akt) bo'lishi kerak —
-- shunda saqlanma/avans zachyoti (PR #897) har akt bo'yicha hisoblanadi. Prodda 30 faol sotuv F3 ning birortasi bog'lanmagan.
--  a) YANGI sotuv F3 (t2_sverka_import_v1) — aniq F2 to'plami berilmasa — shartnoma + davr bo'yicha tasdiqlangan F2 aktlarga
--     AVTO-bog'lanadi (mavjud _t2_forma3_f2_bog; boshqa faol sotuv F3 dagi akt tegilmaydi). Parallel bog'lash mantiqi yo'q.
--     (manba='f2' F3 — t2_forma3_yarat_v1 — aktlarni p_akt_ids bilan allaqachon bog'laydi; o'zgarmadi.)
--  b) MAVJUD F3: t2_forma3_akt_taklif_v1 — faqat o'qiydi (shartnoma + davr + summa mosligi + sabab). Avto-yozish YO'Q.
--     Tasdiq = mavjud t2_forma3_f2_bog_v1 ga bitta chaqiruv (u operation_id ni allaqachon talab qiladi, idempotent — o'zgarmadi).
--  c) _t2_forma3_akt_ulush_v1(forma3_id): F3 summasi akt ustamali summasiga proporsional (tiyinda; qoldiq — OXIRGI aktga);
--     biror akt ustamalisi NULL/narxsiz → ulush NULL + sabab (0 emas). Mavjud _t2_f2_ustamali ishlatiladi.
-- Faqat funksiyalar: jadval/ustun o'zgarmaydi. Grants: service_role (qo'shnilardek). versiya: tarix (t2_qator o'qilmaydi).
-- Rollback: 20270208001200_t2_forma3_akt_bog_v1.rollback.sql (t2_sverka_import_v1 ning avvalgi tanasi aynan tiklanadi).

begin;
set local lock_timeout = '3s';

/* ICHKI: sotuv F3 uchun F-2 akt nomzodlari. Tenant: faqat p_kompaniya_id F3 si va shu kompaniya aktlari.
   Shart: akt shu shartnomaniki (mavjud _t2_akt_shartnoma_f2mi), bekor emas, BOSHQA faol sotuv F3 da emas.
   sabab: 'davr' (akt oyi F3 davri ichida) | 'oldingi_oy' (davr boshidan oldingi oy — faqat taklif, avto-bog'lanmaydi). */
create or replace function public._t2_forma3_akt_nomzod_v1(p_kompaniya_id bigint, p_forma3_id bigint)
returns table (akt_id bigint, raqam text, oy date, sana date, holat text, obyekt_id bigint, hujjat_jami numeric,
               sabab text, shu_f3_da boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select a.id, a.raqam, a.oy, a.sana, a.holat, a.obyekt_id, a.hujjat_jami,
         case when a.oy >= date_trunc('month', f.davr_boshi)::date and a.oy <= f.davr_oxiri then 'davr' else 'oldingi_oy' end,
         exists (select 1 from public.t2_forma3_akt x where x.forma3_id = f.id and x.akt_id = a.id)
    from public.t2_forma3 f
    join public.t2_akt a on a.kompaniya_id = f.kompaniya_id
   where f.id = p_forma3_id and f.kompaniya_id = p_kompaniya_id and f.manba = 'sotuv' and f.holat <> 'bekor' and f.shartnoma_id is not null
     and public._t2_akt_shartnoma_f2mi(p_kompaniya_id, f.shartnoma_id, a.id)
     and ((a.oy >= date_trunc('month', f.davr_boshi)::date and a.oy <= f.davr_oxiri)
          or (a.oy >= (date_trunc('month', f.davr_boshi) - interval '1 month')::date and a.oy < date_trunc('month', f.davr_boshi)::date))
     and not exists (select 1 from public.t2_forma3_akt fa join public.t2_forma3 g on g.id = fa.forma3_id
                      where fa.akt_id = a.id and g.id <> f.id and g.manba = 'sotuv' and g.holat <> 'bekor')
$$;

/* ICHKI: YANGI sotuv F3 ni avto-bog'lash. Faqat sabab='davr' va holat='tasdiqlangan' aktlar; bog'lash — mavjud _t2_forma3_f2_bog
   (yangi parallel mantiq yo'q). F3 da bog' allaqachon bor bo'lsa tegmaydi (operator to'plami ustidan yozilmaydi). */
create or replace function public._t2_forma3_akt_avto_bog_v1(p_kompaniya_id bigint, p_forma3_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ids bigint[]; v_res jsonb;
begin
  if exists (select 1 from public.t2_forma3_akt where forma3_id = p_forma3_id) then
    return jsonb_build_object('ok', true, 'soni', 0, 'sabab', 'ALLAQACHON_BOGLANGAN');
  end if;
  select array_agg(n.akt_id order by n.oy, coalesce(n.sana, n.oy), n.akt_id) into v_ids
    from public._t2_forma3_akt_nomzod_v1(p_kompaniya_id, p_forma3_id) n
   where n.sabab = 'davr' and n.holat = 'tasdiqlangan';
  if v_ids is null then return jsonb_build_object('ok', true, 'soni', 0, 'sabab', 'NOMZOD_YOQ'); end if;
  v_res := public._t2_forma3_f2_bog(p_kompaniya_id, p_forma3_id, v_ids, '{}'::bigint[]);
  return v_res || jsonb_build_object('avto', true, 'akt_ids', to_jsonb(v_ids));
end $$;

/* ICHKI (barqaror, #897 ishlatadi): sotuv F3 summasini bog'langan F-2 aktlarga PROPORSIONAL bo'lish.
   Vazn = akt ustamali summasi (mavjud _t2_f2_ustamali, NDS siz); bo'lish tiyinda; qoldiq tiyin — OXIRGI aktga
   (tartib: oy, sana, id). NULL = noma'lum: biror aktning ustamalisi noma'lum (narxsiz qator yoki NULL) / sotuv_summa NULL /
   vaznlar yig'indisi 0 → ulush NULL + sabab (hech qachon 0 emas). Bekor akt hisobga olinmaydi.
   Natija: {ok, forma3_id, sotuv_summa, sabab|null, aktlar:[{akt_id, ustamali, ulush}], ulush_jami}. */
create or replace function public._t2_forma3_akt_ulush_v1(p_forma3_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare f public.t2_forma3%rowtype; r record; v_ids bigint[] := '{}'; v_u numeric[] := '{}'; v_nomalum bigint[] := '{}';
  v_n integer; v_w numeric := 0; v_t numeric; v_acc numeric := 0; v_s numeric; v_k integer; v_out jsonb := '[]'::jsonb; v_sabab text;
begin
  select * into f from public.t2_forma3 where id = p_forma3_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'F3_NOT_FOUND'); end if;
  for r in
    select a.id, public._t2_f2_ustamali(f.kompaniya_id, f.shartnoma_id, array[a.id]) as u
      from public.t2_forma3_akt fa
      join public.t2_akt a on a.id = fa.akt_id and a.kompaniya_id = f.kompaniya_id
     where fa.forma3_id = f.id and a.holat <> 'bekor'
     order by a.oy, coalesce(a.sana, a.oy), a.id
  loop
    v_ids := v_ids || r.id;
    if coalesce((r.u->>'narxsiz_qator')::integer, 0) > 0 or r.u->>'ustamali' is null then
      v_u := v_u || null::numeric; v_nomalum := v_nomalum || r.id;
    else
      v_u := v_u || (r.u->>'ustamali')::numeric;
      v_w := v_w + (r.u->>'ustamali')::numeric * 100;
    end if;
  end loop;
  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n = 0 then v_sabab := 'AKT_YOQ';
  elsif f.sotuv_summa is null then v_sabab := 'SOTUV_SUMMA_NOMALUM';
  elsif array_length(v_nomalum, 1) is not null then v_sabab := 'USTAMALI_NOMALUM';
  elsif v_w <= 0 then v_sabab := 'USTAMALI_NOL';
  end if;
  v_t := f.sotuv_summa * 100;
  for v_k in 1 .. v_n loop
    if v_sabab is not null then
      v_s := null;
    elsif v_k = v_n then
      v_s := v_t - v_acc;                                   -- qoldiq tiyin — oxirgi aktga
    else
      v_s := floor(v_t * (v_u[v_k] * 100) / v_w);
      v_acc := v_acc + v_s;
    end if;
    v_out := v_out || jsonb_build_array(jsonb_build_object('akt_id', v_ids[v_k], 'ustamali', v_u[v_k],
                                                           'ulush', case when v_s is null then null else v_s / 100 end));
  end loop;
  return jsonb_build_object('ok', true, 'forma3_id', f.id, 'sotuv_summa', f.sotuv_summa, 'sabab', v_sabab,
    'nomalum_akt_ids', case when array_length(v_nomalum, 1) is null then null else to_jsonb(v_nomalum) end,
    'aktlar', v_out,
    'ulush_jami', case when v_sabab is null then f.sotuv_summa end);
end $$;

/* O'QISH (faqat taklif, YOZMAYDI): mavjud sotuv F3 uchun F-2 akt nomzodlari — shartnoma + davr + summa mosligi + sabab.
   Tasdiqlash — mavjud t2_forma3_f2_bog_v1 (operation_id, idempotent) ga BITTA chaqiruv: natijadagi tasdiq.akt_ids bilan.
   summa_mos: akt F2 «ВСЕГО» (ustamali+NDS) = sotuv_summa tiyingacha (NULL = noma'lum). */
create or replace function public.t2_forma3_akt_taklif_v1(p_actor_id bigint, p_kompaniya_id bigint, p_forma3_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare f public.t2_forma3%rowtype; v_bog bigint[]; v_nom jsonb; v_davr bigint[]; v_mos bigint[]; v_tav bigint[]; v_tsabab text;
  v_guruh numeric; v_guruh_nomalum boolean;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  select * into f from public.t2_forma3 where id = p_forma3_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'F3_NOT_FOUND'); end if;
  if f.manba <> 'sotuv' then return jsonb_build_object('ok', false, 'code', 'F3_F2_DAN'); end if;
  if f.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'F3_BEKOR'); end if;
  if f.shartnoma_id is null then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_YOQ'); end if;
  select coalesce(array_agg(akt_id order by akt_id), '{}') into v_bog from public.t2_forma3_akt where forma3_id = f.id;

  with c as materialized (
    select n.akt_id, n.sabab, n.oy, m.mos, (u.x#>>'{podval,vsego}')::numeric as vsego,
           jsonb_build_object('akt_id', n.akt_id, 'raqam', n.raqam, 'oy', n.oy, 'sana', n.sana, 'holat', n.holat, 'obyekt_id', n.obyekt_id,
             'hujjat_jami', n.hujjat_jami, 'sabab', n.sabab, 'boglangan', n.shu_f3_da,
             'ustamali', u.x->'ustamali', 'vsego', u.x#>'{podval,vsego}', 'narxsiz_qator', u.x->'narxsiz_qator', 'summa_mos', m.mos) as j
      from public._t2_forma3_akt_nomzod_v1(p_kompaniya_id, f.id) n
      cross join lateral (select public._t2_f2_ustamali(p_kompaniya_id, f.shartnoma_id, array[n.akt_id]) as x) u
      cross join lateral (select case when f.sotuv_summa is null or coalesce((u.x->>'narxsiz_qator')::integer, 0) > 0 or u.x#>>'{podval,vsego}' is null then null
                                      else (u.x#>>'{podval,vsego}')::numeric = f.sotuv_summa end as mos) m
     order by (n.sabab = 'davr') desc, n.oy, n.akt_id
     limit 100)
  select coalesce(jsonb_agg(j order by (mos is true) desc, (sabab = 'davr') desc, oy, akt_id), '[]'::jsonb),
         coalesce(array_agg(akt_id order by akt_id) filter (where sabab = 'davr'), '{}'),
         coalesce(array_agg(akt_id order by akt_id) filter (where mos is true), '{}'),
         sum(vsego) filter (where sabab = 'davr'),
         coalesce(bool_or(vsego is null) filter (where sabab = 'davr'), false)
    into v_nom, v_davr, v_mos, v_guruh, v_guruh_nomalum from c;

  if cardinality(v_davr) > 0 and not v_guruh_nomalum and f.sotuv_summa is not null and v_guruh = f.sotuv_summa then
    v_tav := v_davr; v_tsabab := 'davr_guruh_summa_aniq';
  elsif cardinality(v_mos) = 1 then
    v_tav := v_mos; v_tsabab := 'bitta_akt_summa_aniq';
  elsif cardinality(v_davr) > 0 then
    v_tav := v_davr; v_tsabab := 'davr_shartnoma';
  else
    v_tav := '{}'; v_tsabab := 'NOMZOD_YOQ';
  end if;

  return jsonb_build_object('ok', true, 'forma3_id', f.id, 'shartnoma_id', f.shartnoma_id, 'sotuv_summa', f.sotuv_summa,
    'davr_boshi', f.davr_boshi, 'davr_oxiri', f.davr_oxiri, 'boglangan_akt_ids', to_jsonb(v_bog),
    'nomzodlar', v_nom, 'tavsiya_akt_ids', to_jsonb(v_tav), 'tavsiya_sabab', v_tsabab,
    'tasdiq', jsonb_build_object('rpc', 't2_forma3_f2_bog_v1', 'operation_id', 'majburiy (uuid, mijoz yaratadi)',
      'akt_ids', to_jsonb(coalesce((select array_agg(distinct x order by x) from unnest(v_bog || v_tav) x), '{}'::bigint[])),
      'izoh', 'Mavjud bog'' to''plamni ALMASHTIRADI: akt_ids = hozirgi bog''lar + tavsiya.'));
end $$;

/* t2_sverka_import_v1: faqat sotuv F3 yaratilgandan keyingi avto-bog' qo'shildi; qolgan tana avvalgidek. */
create or replace function public.t2_sverka_import_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qatorlar jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_res jsonb; v_e jsonb; v_i integer := 0; v_natija jsonb := '[]'::jsonb; v_tur text; v_sh public.t2_shartnoma%rowtype;
  v_sana date; v_summa numeric; v_raqam text; v_op uuid; v_id bigint; v_obyekt bigint; v_r jsonb; v_holat text; v_qosh jsonb;
  v_yangi integer := 0; v_takror integer := 0; v_xato integer := 0; v_kim text := 'actor:' || p_actor_id; v_akt bigint[]; v_reestr bigint[];
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.write');
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) = 0 or jsonb_array_length(p_qatorlar) > 200 then
    return jsonb_build_object('ok', false, 'code', 'QATORLAR_INVALID', 'xabar', 'Partiyada 1–200 qator bo''lishi kerak.');
  end if;
  perform public.t2_manba_belgila('import');

  for v_e in select * from jsonb_array_elements(p_qatorlar) loop
    v_i := v_i + 1; v_id := null; v_qosh := '{}'::jsonb;
    begin
      v_tur := v_e->>'tur';
      v_sana := nullif(v_e->>'sana', '')::date;
      v_summa := round(nullif(v_e->>'summa', '')::numeric, 2);
      v_raqam := nullif(btrim(coalesce(v_e->>'raqam', '')), '');
      v_op := nullif(v_e->>'operation_id', '')::uuid;
      v_obyekt := nullif(v_e->>'obyekt_id', '')::bigint;
      if v_tur not in ('tolov', 'avans', 'qaytarim', 'sotuv') then raise exception 'TUR_INVALID'; end if;
      if v_sana is null or v_summa is null or v_summa <= 0 or v_op is null then raise exception 'QATOR_MAYDON'; end if;
      select * into v_sh from public.t2_shartnoma where id = nullif(v_e->>'shartnoma_id', '')::bigint and kompaniya_id = p_kompaniya_id and holat <> 'bekor';
      if not found then raise exception 'SHARTNOMA_NOT_FOUND'; end if;

      if v_tur = 'sotuv' then
        select id into v_id from public.t2_forma3 where operation_id = v_op;
        if v_id is null then
          select id into v_id from public.t2_forma3 where shartnoma_id = v_sh.id and manba = 'sotuv' and holat <> 'bekor'
             and sotuv_sana = v_sana and coalesce(raqam, '') = coalesce(v_raqam, '') and sotuv_summa = v_summa limit 1;
        end if;
        if v_id is not null then
          v_holat := 'takror';
        else
          v_holat := coalesce(nullif(v_e->>'f3_holat', ''), 'tayyor');
          if v_holat not in ('qoralama', 'tayyor', 'imzolangan') then v_holat := 'tayyor'; end if;
          insert into public.t2_forma3(kompaniya_id, loyiha_id, obyekt_id, shartnoma_id, raqam, davr_boshi, davr_oxiri, holat, izoh,
                                       operation_id, actor_id, manba, sotuv_summa, sotuv_sana, nds_foiz)
          values (p_kompaniya_id, v_sh.loyiha_id, null, v_sh.id, v_raqam, coalesce(nullif(v_e->>'davr_boshi', '')::date, v_sana), v_sana, v_holat,
                  nullif(left(coalesce(v_e->>'izoh', ''), 500), ''), v_op, p_actor_id, 'sotuv', v_summa, v_sana, coalesce(nullif(v_e->>'nds_foiz', '')::numeric, 12))
          returning id into v_id;
          v_holat := 'yangi';
        end if;
        -- F2 to'plami: faqat F3 da hali bog' yo'q bo'lsa (operator qo'lda tuzgan to'plam ustidan yozilmaydi)
        if (jsonb_typeof(v_e->'f2_akt_ids') = 'array' or jsonb_typeof(v_e->'f2_reestr_ids') = 'array')
           and not exists (select 1 from public.t2_forma3_akt where forma3_id = v_id)
           and not exists (select 1 from public.t2_f2_reestr_jami where forma3_id = v_id) then
          v_akt := null; v_reestr := null;
          if jsonb_typeof(v_e->'f2_akt_ids') = 'array' then select array_agg((x)::bigint) into v_akt from jsonb_array_elements_text(v_e->'f2_akt_ids') x; end if;
          if jsonb_typeof(v_e->'f2_reestr_ids') = 'array' then select array_agg((x)::bigint) into v_reestr from jsonb_array_elements_text(v_e->'f2_reestr_ids') x; end if;
          if v_akt is not null or v_reestr is not null then
            v_qosh := jsonb_build_object('f2_bog', public._t2_forma3_f2_bog(p_kompaniya_id, v_id, v_akt, v_reestr));
          end if;
        end if;
        -- 20270208001200: YANGI Продажа F3 + aniq F2 to'plami berilmagan → shartnoma+davr bo'yicha tasdiqlangan F2 aktlarga avto-bog'lash
        -- (mavjud _t2_forma3_f2_bog orqali; boshqa faol sotuv F3 dagi akt tegilmaydi). Aniq to'plam (hatto bo'sh massiv) — operator niyati, avto yo'q.
        if v_holat = 'yangi' and not (coalesce(jsonb_typeof(v_e->'f2_akt_ids'), '') = 'array' or coalesce(jsonb_typeof(v_e->'f2_reestr_ids'), '') = 'array') then
          v_qosh := v_qosh || jsonb_build_object('f2_avto_bog', public._t2_forma3_akt_avto_bog_v1(p_kompaniya_id, v_id));
        end if;
      else
        if v_obyekt is not null and not exists (select 1 from public.t2_shartnoma_bog b where b.shartnoma_id = v_sh.id and b.obyekt_id = v_obyekt and b.holat = 'faol') then
          raise exception 'OBYEKT_SHARTNOMADA_YOQ';
        end if;
        select id into v_id from public.t2_tolov where operation_id = v_op;
        if v_id is null and v_raqam is not null then
          select id into v_id from public.t2_tolov where shartnoma_id = v_sh.id and holat <> 'bekor' and sana = v_sana
             and hujjat_raqam = v_raqam and summa = v_summa and tur = v_tur limit 1;
        end if;
        if v_id is not null then
          v_holat := 'takror';
        else
          insert into public.t2_tolov(kompaniya_id, shartnoma_id, obyekt_id, sana, summa, tur, izoh, operation_id, kim, hujjat_raqam, manba)
          values (p_kompaniya_id, v_sh.id, v_obyekt, v_sana, v_summa, v_tur, nullif(left(coalesce(v_e->>'izoh', ''), 500), ''), v_op, v_kim, v_raqam, 'sverka_1c')
          returning id into v_id;
          v_holat := 'yangi';
          if jsonb_typeof(v_e->'taqsimot') = 'array' and jsonb_array_length(v_e->'taqsimot') > 0 then
            v_qosh := jsonb_build_object('taqsimot', public._t2_tolov_taqsimot_yoz(p_kompaniya_id, v_id, v_e->'taqsimot', v_kim));
          end if;
        end if;
      end if;
      if v_holat = 'yangi' then v_yangi := v_yangi + 1; else v_takror := v_takror + 1; end if;
      v_natija := v_natija || jsonb_build_array(jsonb_build_object('i', v_i, 'tur', v_tur, 'holat', v_holat, 'id', v_id) || v_qosh);
    exception when others then
      v_xato := v_xato + 1;
      v_natija := v_natija || jsonb_build_array(jsonb_build_object('i', v_i, 'tur', v_tur, 'holat', 'xato', 'code', left(sqlerrm, 200)));
    end;
  end loop;

  perform public.t2_audit_yoz(p_kompaniya_id, 'sverka_import_v1', 'nakopitelniy_svod', null,
    format('qator=%s yangi=%s takror=%s xato=%s', v_i, v_yangi, v_takror, v_xato), v_kim, null);
  v_res := jsonb_build_object('ok', true, 'yangi', v_yangi, 'takror', v_takror, 'xato', v_xato, 'natija', v_natija);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'sverka_import_v1', v_res);
  return v_res;
end $$;

revoke all on function public._t2_forma3_akt_nomzod_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public._t2_forma3_akt_avto_bog_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public._t2_forma3_akt_ulush_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_forma3_akt_taklif_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public._t2_forma3_akt_nomzod_v1(bigint, bigint) to service_role;
grant execute on function public._t2_forma3_akt_avto_bog_v1(bigint, bigint) to service_role;
grant execute on function public._t2_forma3_akt_ulush_v1(bigint) to service_role;
grant execute on function public.t2_forma3_akt_taklif_v1(bigint, bigint, bigint) to service_role;

comment on function public.t2_sverka_import_v1(bigint, bigint, jsonb, uuid) is
  'Sverka importi (20270208001200: yangi sotuv F3 — aniq F2 to''plami yo''q bo''lsa shartnoma+davr bo''yicha tasdiqlangan F2 aktlarga avto-bog''lash). versiya: tarix.';

commit;
