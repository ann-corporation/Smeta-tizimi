-- Yozuvchi RPC larda qiymat tekshiruvi (jonli sinov topilmalari): narx/summa/miqdor, laboratoriya o'lchovlari, faylsiz chizma revizyasi.
-- Faqat yozish tekshiruvi qo'shiladi (va laboratoriya tafsilotiga yosh_kun_hisob kaliti). Saqlangan qatorlar, pul hisobi, ruxsat va
-- tenant tekshiruvlari O'ZGARMAYDI. Funksiya tanalari oxirgi ta'rifdan aynan ko'chirilgan; grantlar create or replace bilan saqlanadi.
begin;

-- Matndan sana (noto'g'ri sana -> NULL, xato emas).
create or replace function public._t2_lab_sana(p text) returns date
language plpgsql stable set search_path = public, pg_temp as $$
begin
  if p is null or p !~ '^\d{4}-\d{2}-\d{2}$' then return null; end if;
  return p::date;
exception when others then return null;
end $$;

-- Sinov o'lchovlarini tekshirish. NULL = muammo yo'q; aks holda tayyor xato javobi {ok:false, code, maydon, error}.
-- Chegaralar normativ emas — faqat «jismonan bunday bo'lmaydi» (kiritish xatosi) darajasi.
-- Qabul qoidasi: faqat shubhasiz tengsizlik (o'lchangan qiymat talabni qanoatlantirmasa «mos» bo'lmaydi). GOST 18105 statistik baholash kiritilmagan.
create or replace function public._t2_lab_olchov_tekshir(p_turi text, p_natija text, p_maydon jsonb, p_protokol_sana date) returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare r record; v numeric; t numeric; v_matn text; v_quyma date;
begin
  for r in select * from (values
      ('beton_kub', 'olchangan_mpa', 0::numeric, 200::numeric, false), ('beton_kub', 'talab_mpa', 0, 200, false),
      ('beton_kub', 'yosh_kun', 0, 36500, false), ('beton_kub', 'namuna_soni', 0, 1000, false),
      ('grunt_zichlik', 'olchangan_k', 0, 1.5, false), ('grunt_zichlik', 'talab_k', 0, 1.5, false), ('grunt_zichlik', 'qalinlik_sm', 0, 10000, false),
      ('gidravlik', 'sinov_bosimi_mpa', 0, 1000, false), ('gidravlik', 'ushlab_turish_min', 0, 100000, false),
      ('gidravlik', 'bosim_pasayishi_mpa', 0, 1000, true), ('gidravlik', 'ruxsat_pasayish_mpa', 0, 1000, true),
      ('elektr', 'megger_kuchlanish_v', 0, 100000, false), ('elektr', 'izolyatsiya_mom', 0, 10000000, true),
      ('elektr', 'talab_izolyatsiya_mom', 0, 10000000, false), ('elektr', 'kontur_om', 0, 10000000, true)
    ) as c(turi, kalit, past, yuqori, nol_mumkin) where c.turi = p_turi
  loop
    v_matn := nullif(btrim(coalesce(p_maydon->>r.kalit, '')), '');
    continue when v_matn is null;
    v := replace(v_matn, ',', '.')::numeric;
    if v > r.yuqori or v < r.past or (v = r.past and not r.nol_mumkin) then
      return jsonb_build_object('ok', false, 'code', 'LAB_QIYMAT', 'maydon', r.kalit,
        'error', 'Qiymat noto''g''ri (' || r.kalit || '): ' || case when r.nol_mumkin then '0 dan ' else '0 dan katta, ko''pi bilan ' end || r.yuqori || case when r.nol_mumkin then ' gacha' else '' end);
    end if;
  end loop;

  if p_natija = 'mos' then
    for r in select * from (values
        ('beton_kub', 'olchangan_mpa', 'talab_mpa', false), ('grunt_zichlik', 'olchangan_k', 'talab_k', false),
        ('gidravlik', 'bosim_pasayishi_mpa', 'ruxsat_pasayish_mpa', true), ('elektr', 'izolyatsiya_mom', 'talab_izolyatsiya_mom', false)
      ) as c(turi, olchov, talab, oshmasin) where c.turi = p_turi
    loop
      v := replace(nullif(btrim(coalesce(p_maydon->>r.olchov, '')), ''), ',', '.')::numeric;
      t := replace(nullif(btrim(coalesce(p_maydon->>r.talab, '')), ''), ',', '.')::numeric;
      if (r.oshmasin and v > t) or (not r.oshmasin and v < t) then
        return jsonb_build_object('ok', false, 'code', 'LAB_NATIJA_ZID', 'maydon', r.olchov,
          'error', '«Mos» deb bo''lmaydi: o''lchangan ' || v || ', talab ' || t || '. Natija «mos emas» bo''lishi kerak');
      end if;
    end loop;
  end if;

  if p_turi = 'beton_kub' and nullif(p_maydon->>'quyma_sana', '') is not null then
    v_quyma := public._t2_lab_sana(p_maydon->>'quyma_sana');
    if v_quyma is null then
      return jsonb_build_object('ok', false, 'code', 'LAB_SANA', 'maydon', 'quyma_sana', 'error', 'Quyma sanasi noto''g''ri');
    end if;
    if v_quyma > coalesce(p_protokol_sana, current_date + 1) then
      return jsonb_build_object('ok', false, 'code', 'LAB_SANA', 'maydon', 'protokol_sana', 'error', 'Sinov (protokol) sanasi quyma sanasidan oldin bo''lmaydi');
    end if;
    -- Sinov protokoldan keyin bo'lmaydi: yosh (kun) protokol sanasi - quyma sanasidan katta bo'lolmaydi.
    v := replace(nullif(btrim(coalesce(p_maydon->>'yosh_kun', '')), ''), ',', '.')::numeric;
    if v > p_protokol_sana - v_quyma then
      return jsonb_build_object('ok', false, 'code', 'LAB_YOSH', 'maydon', 'yosh_kun',
        'error', 'Yosh ' || v || ' kun bo''lolmaydi: quyma sanasidan protokol sanasigacha ' || (p_protokol_sana - v_quyma) || ' kun');
    end if;
  end if;
  return null;
end $$;

-- Eski birja taklifi (t2_birja_taklif_ber tanasi migratsiyalarda yo'q): narx 0 dan katta bo'lsin. Narxsiz (NULL) — avvalgidek.
create or replace function public._t2_birja_taklif_narx_qorovul() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' then
    if new.narx is not distinct from old.narx then return new; end if;   -- eski qatorlarga tegilmaydi
  end if;
  if new.narx <= 0 or new.narx > 1000000000000 then
    raise exception 'NARX_NOTOGRI: narx 0 dan katta bo''lishi kerak' using errcode = '23514';
  end if;
  return new;
end $$;

revoke all on function public._t2_lab_sana(text), public._t2_lab_olchov_tekshir(text, text, jsonb, date), public._t2_birja_taklif_narx_qorovul()
  from public, anon, authenticated;
grant execute on function public._t2_lab_sana(text), public._t2_lab_olchov_tekshir(text, text, jsonb, date) to service_role;

drop trigger if exists t2_birja_taklif_narx_qorovul on public.t2_birja_taklif;
create trigger t2_birja_taklif_narx_qorovul before insert or update of narx on public.t2_birja_taklif
  for each row execute function public._t2_birja_taklif_narx_qorovul();

create or replace function public.t2_narx_manba_yoz_v1(p_kompaniya_id bigint, p_malumot jsonb, p_qatorlar jsonb default null, p_rejim text default 'almashtir',
  p_id bigint default null, p_kutilgan_versiya integer default null, p_operation_id uuid default null, p_kim text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_qator bigint;
begin
  if p_kompaniya_id is null then return jsonb_build_object('ok', false, 'error', 'kompaniya_id majburiy'); end if;
  -- Manfiy yoki me'yordan tashqari narx yozilmaydi. 0 — ongli nol (domen qoidasi), bo'sh/son emas — avvalgidek «noma'lum».
  if jsonb_typeof(p_qatorlar) = 'array' then
    select x.n into v_qator from jsonb_array_elements(p_qatorlar) with ordinality as x(q, n)
     where case when (x.q ->> 'narx') ~ '^-?[0-9]+(\.[0-9]+)?$' then (x.q ->> 'narx')::numeric not between 0 and 1000000000000 else false end
     order by x.n limit 1;
    if found then
      return jsonb_build_object('ok', false, 'code', 'NARX_NOTOGRI', 'maydon', 'narx', 'qator', v_qator,
        'error', v_qator || '-qatordagi narx noto''g''ri: manfiy yoki juda katta bo''lmasligi kerak');
    end if;
  end if;
  return public._t2_narx_manba_yoz(p_kompaniya_id, p_malumot, p_qatorlar, p_rejim, p_id, p_kutilgan_versiya, p_operation_id, p_kim);
end $$;

create or replace function public.t2_tender_taklif_ber_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_rfq_id bigint, p_qatorlar jsonb, p_izoh text, p_shart jsonb default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_rfq public.t2_birja_rfq; v_old public.t2_birja_taklif; v_q jsonb; v_id bigint; v_tid bigint; v_qs bigint[] := '{}'; v_n integer;
  v_yet numeric; v_qqs numeric; v_shart jsonb := coalesce(p_shart, '{}'::jsonb); v_narx1 numeric; v_say integer;
begin
  perform public._t2_yet_azo(p_actor_id, p_kompaniya_id, 'taklif');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  select * into v_old from public.t2_birja_taklif where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'takror', true, 'id', v_old.id, 'versiya', v_old.versiya); end if;
  select * into v_rfq from public.t2_birja_rfq where id = p_rfq_id for update;
  if not found or not public._t2_tender_korinadi(p_rfq_id, p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if v_rfq.kompaniya_id = p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'OZI'); end if;
  if v_rfq.holat not in ('elon', 'ochiq') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', v_rfq.holat); end if;
  if v_rfq.muddat is not null and v_rfq.muddat <= now() then return jsonb_build_object('ok', false, 'code', 'MUDDAT_OTGAN'); end if;
  if jsonb_typeof(v_shart) <> 'object' then return jsonb_build_object('ok', false, 'code', 'SHART_NOTOGRI'); end if;
  if coalesce(v_shart->>'yetkazish_narx', '') <> '' then
    if v_shart->>'yetkazish_narx' !~ '^[0-9]+(\.[0-9]+)?$' then return jsonb_build_object('ok', false, 'code', 'YETKAZISH_NARX'); end if;
    v_yet := (v_shart->>'yetkazish_narx')::numeric;
    if v_yet > 1000000000000 then return jsonb_build_object('ok', false, 'code', 'YETKAZISH_NARX', 'maydon', 'yetkazish_narx'); end if;
  end if;
  if coalesce(v_shart->>'qqs_foiz', '') <> '' then
    if v_shart->>'qqs_foiz' !~ '^[0-9]+(\.[0-9]+)?$' or (v_shart->>'qqs_foiz')::numeric > 100 then return jsonb_build_object('ok', false, 'code', 'QQS_NOTOGRI'); end if;
    v_qqs := (v_shart->>'qqs_foiz')::numeric;
  end if;
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) not between 1 and 200 then return jsonb_build_object('ok', false, 'code', 'QATORLAR_NOTOGRI'); end if;
  for v_q in select * from jsonb_array_elements(p_qatorlar) loop
    if jsonb_typeof(v_q) <> 'object' or coalesce(v_q->>'rfq_qator_id', '') !~ '^[0-9]+$' then return jsonb_build_object('ok', false, 'code', 'QATORLAR_NOTOGRI'); end if;
    if coalesce(v_q->>'narx', '') !~ '^[0-9]+(\.[0-9]+)?$' then return jsonb_build_object('ok', false, 'code', 'QATOR_NARX', 'maydon', 'narx'); end if;   -- narxsiz qator yozilmaydi (NULL ≠ 0)
    if (v_q->>'narx')::numeric not between 0.005 and 1000000000000 then return jsonb_build_object('ok', false, 'code', 'QATOR_NARX', 'maydon', 'narx'); end if;
    if coalesce(v_q->>'muddat_kun', '') <> '' and (v_q->>'muddat_kun' !~ '^[0-9]{1,4}$' or (v_q->>'muddat_kun')::integer > 3650) then return jsonb_build_object('ok', false, 'code', 'QATOR_MUDDAT'); end if;
    if coalesce(v_q->>'mavjud_miqdor', '') <> '' and (v_q->>'mavjud_miqdor' !~ '^[0-9]+(\.[0-9]+)?$' or (v_q->>'mavjud_miqdor')::numeric <= 0) then return jsonb_build_object('ok', false, 'code', 'QATOR_MIQDOR'); end if;
    if coalesce(v_q->>'mavjud_miqdor', '') <> '' and (v_q->>'mavjud_miqdor')::numeric > 1000000000000 then return jsonb_build_object('ok', false, 'code', 'QATOR_MIQDOR', 'maydon', 'mavjud_miqdor'); end if;
    if (v_q->>'rfq_qator_id')::bigint = any (v_qs) then return jsonb_build_object('ok', false, 'code', 'QATOR_TAKROR'); end if;
    if not exists (select 1 from public.t2_birja_rfq_qator q where q.id = (v_q->>'rfq_qator_id')::bigint and q.rfq_id = v_rfq.id) then return jsonb_build_object('ok', false, 'code', 'QATOR_BEGONA'); end if;
    v_qs := v_qs || (v_q->>'rfq_qator_id')::bigint;
  end loop;
  -- Oldingi faol taklifni almashtirish (g'olib bo'lgan qatori bo'lsa o'zgartirib bo'lmaydi)
  select * into v_old from public.t2_birja_taklif where rfq_id = v_rfq.id and kompaniya_id = p_kompaniya_id and holat in ('berildi', 'faol') for update;
  if found then
    if exists (select 1 from public.t2_birja_rfq_qator q join public.t2_birja_taklif_qator tq on tq.id = q.golib_taklif_qator_id where tq.taklif_id = v_old.id) then
      return jsonb_build_object('ok', false, 'code', 'TAKLIF_GOLIB'); end if;
    update public.t2_birja_taklif set holat = 'qaytarib_olindi', versiya = versiya + 1, yangilandi = now() where id = v_old.id;
  end if;
  select count(*) into v_say from public.t2_birja_rfq_qator where rfq_id = v_rfq.id;
  if v_say = 1 then v_narx1 := (p_qatorlar->0->>'narx')::numeric; end if;   -- bir qatorli RFQ: eski UI uchun yagona narx
  insert into public.t2_birja_taklif (rfq_id, kompaniya_id, narx, izoh, holat, operation_id, kim, yetkazish_narx, qqs_foiz, yaratdi_actor_id)
  values (v_rfq.id, p_kompaniya_id, v_narx1, left(nullif(btrim(coalesce(p_izoh, '')), ''), 2000), 'berildi', p_operation_id, p_actor_id::text, v_yet, v_qqs, p_actor_id)
  returning id into v_tid;
  for v_q in select * from jsonb_array_elements(p_qatorlar) loop
    insert into public.t2_birja_taklif_qator (kompaniya_id, taklif_id, rfq_qator_id, narx, muddat_kun, mavjud_miqdor, izoh)
    values (p_kompaniya_id, v_tid, (v_q->>'rfq_qator_id')::bigint, (v_q->>'narx')::numeric, nullif(v_q->>'muddat_kun', '')::integer,
            nullif(v_q->>'mavjud_miqdor', '')::numeric, nullif(left(v_q->>'izoh', 500), ''));
  end loop;
  perform public._t2_yet_hodisa(p_kompaniya_id, 'tender.taklif', 't2_birja_taklif', v_tid, jsonb_build_object('rfq_id', v_rfq.id, 'holat', 'berildi', 'qator_soni', jsonb_array_length(p_qatorlar)),
            p_actor_id, p_operation_id, v_rfq.obyekt_id, public._t2_yet_aloqa_faol(p_kompaniya_id, v_rfq.kompaniya_id), array[v_rfq.kompaniya_id]);
  return jsonb_build_object('ok', true, 'id', v_tid, 'versiya', 1);
end $$;

create or replace function public.t2_tr_tarif_saqla_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; v_id bigint := public._t2_tr_son(p_data, 'id')::bigint; v_ver integer := public._t2_tr_son(p_data, 'versiya')::integer; v_n integer;
  v_maydon text;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'logistics.dispatch');
  v_t := public._t2_tr_takror(p_kompaniya_id, p_operation_id, 'tarif'); if v_t is not null then return v_t; end if;
  if public._t2_tr_matn(p_data, 'nom', 200) is null then return jsonb_build_object('ok', false, 'code', 'NOM_REQUIRED'); end if;
  -- Manfiy yoki me'yordan tashqari tarif: maydon nomi bilan rad (0 — ruxsat, jadval cheklovi bilan bir xil).
  select k into v_maydon from unnest(array['km_narx', 'tonna_km_narx', 'soat_narx', 'reys_narx', 'minimal_summa']) as u(k)
   where public._t2_tr_son(p_data, k) not between 0 and 1000000000000 limit 1;
  if v_maydon is not null then
    return jsonb_build_object('ok', false, 'code', 'TARIF_SON_NOTOGRI', 'maydon', v_maydon, 'error', 'Tarif qiymati noto''g''ri: manfiy yoki juda katta bo''lmasligi kerak');
  end if;
  if v_id is null then
    insert into public.t2_tr_tarif (kompaniya_id, nom, zona, mashina_turi, km_narx, tonna_km_narx, soat_narx, reys_narx, minimal_summa, marja_foiz, qqs_foiz, qqs_kiritilgan, holat)
    values (p_kompaniya_id, public._t2_tr_matn(p_data, 'nom', 200), public._t2_tr_matn(p_data, 'zona', 100), public._t2_tr_matn(p_data, 'mashina_turi', 30),
      public._t2_tr_son(p_data, 'km_narx'), public._t2_tr_son(p_data, 'tonna_km_narx'), public._t2_tr_son(p_data, 'soat_narx'), public._t2_tr_son(p_data, 'reys_narx'),
      public._t2_tr_son(p_data, 'minimal_summa'), public._t2_tr_son(p_data, 'marja_foiz'), coalesce(public._t2_tr_son(p_data, 'qqs_foiz'), 12),
      coalesce((p_data ->> 'qqs_kiritilgan')::boolean, false), coalesce(public._t2_tr_matn(p_data, 'holat', 10), 'faol')) returning id into v_id; v_ver := 1;
  else
    update public.t2_tr_tarif set nom = public._t2_tr_matn(p_data, 'nom', 200), zona = public._t2_tr_matn(p_data, 'zona', 100), mashina_turi = public._t2_tr_matn(p_data, 'mashina_turi', 30),
      km_narx = public._t2_tr_son(p_data, 'km_narx'), tonna_km_narx = public._t2_tr_son(p_data, 'tonna_km_narx'), soat_narx = public._t2_tr_son(p_data, 'soat_narx'),
      reys_narx = public._t2_tr_son(p_data, 'reys_narx'), minimal_summa = public._t2_tr_son(p_data, 'minimal_summa'), marja_foiz = public._t2_tr_son(p_data, 'marja_foiz'),
      qqs_foiz = coalesce(public._t2_tr_son(p_data, 'qqs_foiz'), qqs_foiz), qqs_kiritilgan = coalesce((p_data ->> 'qqs_kiritilgan')::boolean, qqs_kiritilgan),
      holat = coalesce(public._t2_tr_matn(p_data, 'holat', 10), holat), versiya = versiya + 1, yangilandi = now()
    where id = v_id and kompaniya_id = p_kompaniya_id and versiya = v_ver;
    get diagnostics v_n = row_count;
    if v_n = 0 then return jsonb_build_object('ok', false, 'code', 'VERSION_CONFLICT'); end if;
    v_ver := v_ver + 1;
  end if;
  return public._t2_tr_saqla_op(p_kompaniya_id, p_operation_id, 'tarif', jsonb_build_object('ok', true, 'id', v_id, 'versiya', v_ver));
end $$;

create or replace function public.t2_chizma_revizya_yarat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_toplam_id bigint, p_document_id bigint,
  p_ozgarish_izohi text, p_taasir_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare t public.t2_chizma_toplam; v_n integer; v_id bigint; v_old public.t2_chizma_revizya;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'design.write');
  select * into t from public.t2_chizma_toplam where id = p_toplam_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Chizma varag''i topilmadi'); end if;
  if p_operation_id is not null then
    select * into v_old from public.t2_chizma_revizya where toplam_id = t.id and operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'id', v_old.id, 'revizya', v_old.revizya, 'qayta', true); end if;
  end if;
  if p_document_id is null then
    return jsonb_build_object('ok', false, 'code', 'FAYL_KERAK', 'maydon', 'document_id', 'error', 'Revizya uchun chizma faylini biriktiring');
  end if;
  if p_document_id is not null and not exists (select 1 from public.t2_document_registry d
        where d.id = p_document_id and d.kompaniya_id = p_kompaniya_id and d.canonical_storage_status = 'stored') then
    return jsonb_build_object('ok', false, 'code', 'FAYL', 'error', 'Fayl sizning kompaniyangizniki emas yoki hali to''liq saqlanmagan');
  end if;
  select coalesce(max(revizya), -1) + 1 into v_n from public.t2_chizma_revizya where toplam_id = t.id;
  insert into public.t2_chizma_revizya (toplam_id, revizya, document_id, ozgarish_izohi, taasir_izoh, yaratdi_actor_id, operation_id)
  values (t.id, v_n, p_document_id, nullif(btrim(coalesce(p_ozgarish_izohi, '')), ''), nullif(btrim(coalesce(p_taasir_izoh, '')), ''), p_actor_id, p_operation_id)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'revizya', v_n, 'qayta', false);
end $$;

create or replace function public.t2_lab_protokol_yoz_v1(
  p_kompaniya_id bigint, p_obyekt_id bigint, p_malumot jsonb,
  p_id bigint default null, p_kutilgan_versiya integer default null,
  p_operation_id uuid default null, p_kim text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_komp bigint; v_bordagi integer; v_id bigint; m jsonb := coalesce(p_malumot, '{}'::jsonb);
  v_lab bigint;
begin
  select kompaniya_id into v_komp from t2_obyekt where id = p_obyekt_id;
  if v_komp is null or v_komp <> p_kompaniya_id then
    return jsonb_build_object('ok', false, 'error', 'Obyekt bu kompaniyaga tegishli emas');
  end if;
  if m ? 'laboratoriya_id' and m->>'laboratoriya_id' is not null then
    select id into v_lab from t2_kontragent
     where id = (m->>'laboratoriya_id')::bigint and kompaniya_id = p_kompaniya_id
       and mavqe = 'laboratoriya' and holat = 'faol';
    if v_lab is null then
      return jsonb_build_object('ok', false, 'error', 'Laboratoriya topilmadi (kontragentlar ro''yxatida "laboratoriya" roli bilan bo''lishi shart)');
    end if;
  end if;
  if m ? 'sinov_turi' and (m->>'sinov_turi') not in ('beton', 'grunt', 'armatura', 'payvand', 'gidravlik', 'elektr', 'material', 'boshqa') then
    return jsonb_build_object('ok', false, 'error', 'sinov_turi noto''g''ri');
  end if;
  if m ? 'natija' and (m->>'natija') not in ('mos', 'mos_emas', 'kutilmoqda') then
    return jsonb_build_object('ok', false, 'error', 'natija noto''g''ri');
  end if;

  -- Hajm > 0, summa manfiy emas (0 — ongli nol). Son bo'lmagan matn avvalgidek pastdagi «Son noto'g'ri» javobini beradi.
  if (m->>'hajm')::numeric not between 0.000001 and 1000000000000 then
    return jsonb_build_object('ok', false, 'code', 'MIQDOR_NOTOGRI', 'maydon', 'hajm', 'error', 'Hajm 0 dan katta bo''lishi kerak');
  end if;
  if (m->>'summa')::numeric not between 0 and 1000000000000 then
    return jsonb_build_object('ok', false, 'code', 'NARX_NOTOGRI', 'maydon', 'summa', 'error', 'Summa manfiy yoki juda katta bo''lmasligi kerak');
  end if;

  if p_id is not null then
    select versiya into v_bordagi from t2_lab_protokol
     where id = p_id and obyekt_id = p_obyekt_id and holat <> 'bekor' for update;
    if v_bordagi is null then
      return jsonb_build_object('ok', false, 'error', 'Protokol topilmadi');
    end if;
    if p_kutilgan_versiya is null or p_kutilgan_versiya <> v_bordagi then
      return jsonb_build_object('ok', false, 'sabab', 'versiya',
        'bordagi_versiya', v_bordagi, 'siz_yuborgan', p_kutilgan_versiya);
    end if;
    if m ? 'raqam' and coalesce(trim(m->>'raqam'), '') = '' then
      return jsonb_build_object('ok', false, 'error', 'Protokol raqami bo''sh bo''lmasin');
    end if;
    update t2_lab_protokol set
      laboratoriya_id  = case when m ? 'laboratoriya_id' then v_lab else laboratoriya_id end,
      raqam            = case when m ? 'raqam' then trim(m->>'raqam') else raqam end,
      sana             = case when m ? 'sana' then (m->>'sana')::date else sana end,
      sinov_turi       = case when m ? 'sinov_turi' then m->>'sinov_turi' else sinov_turi end,
      konstruksiya     = case when m ? 'konstruksiya' then m->>'konstruksiya' else konstruksiya end,
      marka            = case when m ? 'marka' then m->>'marka' else marka end,
      hajm             = case when m ? 'hajm' then (m->>'hajm')::numeric else hajm end,
      birlik           = case when m ? 'birlik' then m->>'birlik' else birlik end,
      natija           = case when m ? 'natija' then m->>'natija' else natija end,
      invoys_raqam     = case when m ? 'invoys_raqam' then m->>'invoys_raqam' else invoys_raqam end,
      invoys_sana      = case when m ? 'invoys_sana' then (m->>'invoys_sana')::date else invoys_sana end,
      summa            = case when m ? 'summa' then (m->>'summa')::numeric else summa end,
      fayl_document_id = case when m ? 'fayl_document_id' then m->>'fayl_document_id' else fayl_document_id end,
      izoh             = case when m ? 'izoh' then m->>'izoh' else izoh end,
      versiya = versiya + 1, yangilandi = now()
    where id = p_id;
    return jsonb_build_object('ok', true, 'id', p_id, 'versiya', v_bordagi + 1, 'takror', false);
  end if;

  if p_operation_id is null then
    return jsonb_build_object('ok', false, 'error', 'operation_id majburiy');
  end if;
  select id into v_id from t2_lab_protokol where operation_id = p_operation_id;
  if v_id is not null then
    return jsonb_build_object('ok', true, 'id', v_id, 'takror', true);
  end if;
  if coalesce(trim(m->>'raqam'), '') = '' then
    return jsonb_build_object('ok', false, 'error', 'Protokol raqami majburiy');
  end if;

  insert into t2_lab_protokol (kompaniya_id, obyekt_id, laboratoriya_id, raqam, sana, sinov_turi,
    konstruksiya, marka, hajm, birlik, natija, invoys_raqam, invoys_sana, summa, fayl_document_id,
    izoh, operation_id, kim)
  values (v_komp, p_obyekt_id, v_lab, trim(m->>'raqam'), (m->>'sana')::date,
    coalesce(m->>'sinov_turi', 'beton'), m->>'konstruksiya', m->>'marka', (m->>'hajm')::numeric,
    m->>'birlik', coalesce(m->>'natija', 'kutilmoqda'), m->>'invoys_raqam', (m->>'invoys_sana')::date,
    (m->>'summa')::numeric, m->>'fayl_document_id', m->>'izoh', p_operation_id, p_kim)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'versiya', 1, 'takror', false);
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'Bu laboratoriyaning shu raqamli protokoli allaqachon bor');
  when invalid_datetime_format or datetime_field_overflow then
    return jsonb_build_object('ok', false, 'error', 'Sana noto''g''ri');
  when invalid_text_representation then
    return jsonb_build_object('ok', false, 'error', 'Son noto''g''ri (hajm/summa)');
end;
$$;

create or replace function public.t2_lab_sorov_natija_v1(p_actor_id bigint, p_kompaniya_id bigint, p_murojaat_id bigint, p_kutilgan_versiya integer, p_malumot jsonb, p_document_ids bigint[])
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.t2_lab_sinov_sorov; m public.t2_tomon_murojaat; tt public.t2_lab_sinov_turi; mm jsonb := coalesce(p_malumot, '{}'::jsonb);
  v_natija text := mm->>'natija'; v_raqam text := nullif(btrim(coalesce(mm->>'protokol_raqam', '')), ''); v_sana date; v_inv date; v_summa numeric; v_xul text := nullif(btrim(coalesce(mm->>'xulosa', '')), '');
  v_maydon jsonb := coalesce(mm->'maydon', '{}'::jsonb); v_err text; v_muddat date; v_fayl bigint; v_son integer; v_lab public.t2_kompaniya; v_kontr bigint; v_prot bigint; v_pred bigint; v_qarz bigint;
  v_sh bigint; v_sh_son integer; v_qarz_holat text := 'summa_yoq'; v_javob text; v_asl public.t2_lab_sinov_sorov;
  v_tekshiruv jsonb;
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'natija');
  select * into s from public.t2_lab_sinov_sorov where murojaat_id = p_murojaat_id and lab_kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'So‘rov topilmadi'); end if;
  select * into m from public.t2_tomon_murojaat where id = s.murojaat_id for update;
  if not exists (select 1 from public.t2_tomon_aloqa where id = m.aloqa_id and holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'ALOQA_FAOL_EMAS', 'error', 'Aloqa faol emas'); end if;
  if m.holat not in ('ochiq','bajarildi') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'So‘rov yopilgan yoki bekor qilingan'); end if;
  if p_kutilgan_versiya is distinct from s.versiya then return jsonb_build_object('ok', false, 'code', 'VERSIYA', 'sabab', 'versiya', 'bordagi_versiya', s.versiya, 'error', 'So‘rov boshqa joyda o‘zgargan - qayta yuklang'); end if;
  if v_natija not in ('mos','mos_emas','nomalum') then return jsonb_build_object('ok', false, 'code', 'NATIJA', 'error', 'Natija: mos | mos emas | noma‘lum'); end if;
  if v_raqam is null then return jsonb_build_object('ok', false, 'code', 'RAQAM_KERAK', 'error', 'Protokol raqamini kiriting'); end if;
  if v_natija in ('mos_emas','nomalum') and (v_xul is null or length(v_xul) < 3) then return jsonb_build_object('ok', false, 'code', 'XULOSA_KERAK', 'error', '«Mos emas» yoki «noma‘lum» uchun xulosa yozing'); end if;
  begin
    v_sana := nullif(mm->>'protokol_sana', '')::date; v_inv := nullif(mm->>'invoys_sana', '')::date; v_muddat := nullif(mm->>'bartaraf_muddati', '')::date;
    v_summa := nullif(replace(coalesce(mm->>'summa', ''), ',', '.'), '')::numeric;
  exception when others then return jsonb_build_object('ok', false, 'code', 'FORMAT', 'error', 'Sana yoki summa formati noto‘g‘ri'); end;
  if v_natija = 'nomalum' then v_maydon := '{}'::jsonb; v_err := null;   -- noma'lum natijada o'lchov maydonlari saqlanmaydi (hech qachon «mos» hisoblanmaydi)
  else v_err := public._t2_lab_maydon_tekshir(s.sinov_turi, v_maydon); end if;
  if v_err is not null then return jsonb_build_object('ok', false, 'code', 'MAYDON', 'error', v_err); end if;
  if v_summa is not null and v_summa not between 0 and 1000000000000 then
    return jsonb_build_object('ok', false, 'code', 'NARX_NOTOGRI', 'maydon', 'summa', 'error', 'Summa manfiy yoki juda katta bo''lmasligi kerak');
  end if;
  if v_natija <> 'nomalum' then
    v_tekshiruv := public._t2_lab_olchov_tekshir(s.sinov_turi, v_natija, v_maydon, v_sana);
    if v_tekshiruv is not null then return v_tekshiruv; end if;
  end if;
  if length(v_maydon::text) > 8192 then return jsonb_build_object('ok', false, 'code', 'MAYDON', 'error', 'Maydonlar juda katta'); end if;
  v_son := public._t2_tomon_dalil_biriktir(m, p_kompaniya_id, p_actor_id, p_document_ids);
  v_fayl := coalesce(p_document_ids[1], s.fayl_document_id);
  if v_fayl is null then return jsonb_build_object('ok', false, 'code', 'FAYL_KERAK', 'error', 'Protokol faylini (PDF/skan) biriktiring'); end if;
  select * into tt from public.t2_lab_sinov_turi where kalit = s.sinov_turi;
  select * into v_lab from public.t2_kompaniya where id = p_kompaniya_id;

  -- Pudratchi kompaniyasidagi laboratoriya kontragenti (aloqadagi kompaniya bo'yicha; yo'q bo'lsa yaratiladi)
  select id into v_kontr from public.t2_kontragent where kompaniya_id = s.kompaniya_id and mavqe = 'laboratoriya' and holat = 'faol'
     and (tomon_kompaniya_id = p_kompaniya_id or (v_lab.inn is not null and inn = v_lab.inn)) order by (tomon_kompaniya_id = p_kompaniya_id) desc nulls last, id limit 1;
  if v_kontr is null then
    insert into public.t2_kontragent (kompaniya_id, nom, inn, mavqe, tomon_kompaniya_id) values (s.kompaniya_id, v_lab.nom, v_lab.inn, 'laboratoriya', p_kompaniya_id) returning id into v_kontr;
  end if;

  -- Ko'zgu protokol (pudratchi tenanti): АОСР va reestr shundan o'qiydi
  begin
    if s.mirror_protokol_id is null then
      insert into public.t2_lab_protokol (kompaniya_id, obyekt_id, laboratoriya_id, raqam, sana, sinov_turi, konstruksiya, marka, natija, invoys_raqam, invoys_sana, summa, fayl_document_id, izoh, kim)
      values (s.kompaniya_id, s.obyekt_id, v_kontr, v_raqam, v_sana, tt.mirror_turi, s.konstruksiya, left(coalesce(v_maydon->>'marka_sinf', ''), 100), v_natija,
              nullif(mm->>'invoys_raqam', ''), v_inv, v_summa, v_fayl::text, left('Sinov so‘rovi #' || s.murojaat_id || ': ' || tt.nom || coalesce('. ' || v_xul, ''), 1000), 'laboratoriya:' || p_actor_id)
      returning id into v_prot;
    else
      v_prot := s.mirror_protokol_id;
      update public.t2_lab_protokol set laboratoriya_id = v_kontr, raqam = v_raqam, sana = v_sana, natija = v_natija, marka = left(coalesce(v_maydon->>'marka_sinf', ''), 100),
        invoys_raqam = nullif(mm->>'invoys_raqam', ''), invoys_sana = v_inv, summa = v_summa, fayl_document_id = v_fayl::text,
        izoh = left('Sinov so‘rovi #' || s.murojaat_id || ': ' || tt.nom || coalesce('. ' || v_xul, ''), 1000), versiya = versiya + 1, yangilandi = now()
       where id = v_prot;
    end if;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'RAQAM_BAND', 'error', 'Bu raqamli protokol shu obyektda allaqachon bor');
  end;
  delete from public.t2_lab_protokol_bog where protokol_id = v_prot;
  if s.aosr_id is not null then insert into public.t2_lab_protokol_bog (kompaniya_id, protokol_id, aosr_id) values (s.kompaniya_id, v_prot, s.aosr_id); end if;
  if s.qator_id is not null then insert into public.t2_lab_protokol_bog (kompaniya_id, protokol_id, qator_id) values (s.kompaniya_id, v_prot, s.qator_id); end if;

  -- Predpisaniya (mos emas) / avtomat yopish (mos)
  v_pred := s.predpisaniya_id;
  if v_natija in ('mos_emas','nomalum') then
    if v_pred is null then
      insert into public.t2_tomon_murojaat (aloqa_id, turi, beruvchi_kompaniya_id, ijrochi_kompaniya_id, obyekt_id, joy, sarlavha, matn, muhimlik, muddat, beruvchi_actor_id, aosr_id)
      values (m.aloqa_id, 'predpisaniya', p_kompaniya_id, s.kompaniya_id, s.obyekt_id, m.joy, left('Sinov natijasi ' || case when v_natija = 'mos_emas' then 'mos emas' else 'noma‘lum' end || ': ' || tt.nom || ' № ' || v_raqam, 200),
              left(v_xul || E'\nSinov so‘rovi #' || s.murojaat_id || '. Qayta sinov so‘rang.', 4000), 'yuqori', coalesce(v_muddat, current_date + 7), p_actor_id, s.aosr_id)
      returning id into v_pred;
      insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn, meta)
      values (m.aloqa_id, v_pred, p_kompaniya_id, p_actor_id, 'murojaat', 'Sinov ' || case when v_natija = 'mos_emas' then 'mos emas' else 'noma‘lum' end || ': ' || tt.nom, jsonb_build_object('turi', 'predpisaniya', 'sorov_id', s.murojaat_id));
    else
      update public.t2_tomon_murojaat set muddat = coalesce(v_muddat, muddat), matn = left(v_xul || E'\nSinov so‘rovi #' || s.murojaat_id || '. Qayta sinov so‘rang.', 4000), yangilandi = now()
       where id = v_pred and holat = 'ochiq';
    end if;
  elsif v_pred is not null then
    update public.t2_tomon_murojaat set holat = 'bekor', yopildi_actor_id = p_actor_id, yopildi_vaqti = now(), yopish_izoh = 'Natija tuzatildi: mos', versiya = versiya + 1, yangilandi = now()
     where id = v_pred and holat in ('ochiq','bajarildi');
    insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn) values (m.aloqa_id, v_pred, p_kompaniya_id, p_actor_id, 'murojaat_bekor', 'Natija tuzatildi: mos');
  end if;
  if v_natija = 'mos' and s.asl_sorov_id is not null then
    -- Qayta sinov «mos»: butun qayta sinov zanjiridagi (asl, uning asli, ...) ochiq predpisaniyalar yopiladi.
    with recursive yuqori(id) as (
      select s.asl_sorov_id
      union all
      select x.asl_sorov_id from public.t2_lab_sinov_sorov x join yuqori y on x.murojaat_id = y.id where x.asl_sorov_id is not null),
    yopilgan as (
      update public.t2_tomon_murojaat set holat = 'yopildi', yopildi_actor_id = p_actor_id, yopildi_vaqti = now(),
             yopish_izoh = 'Qayta sinov mos (so‘rov #' || s.murojaat_id || ')', versiya = versiya + 1, yangilandi = now()
       where id in (select ls.predpisaniya_id from yuqori y join public.t2_lab_sinov_sorov ls on ls.murojaat_id = y.id where ls.predpisaniya_id is not null)
         and holat in ('ochiq','bajarildi')
      returning id)
    insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn)
    select m.aloqa_id, c.id, p_kompaniya_id, p_actor_id, 'murojaat_yopildi', 'Qayta sinov mos' from yopilgan c;
  end if;

  -- Laboratoriya hisobi -> pudratchi qarzdorligi (faqat shartnoma aniq bitta bo'lsa)
  if v_summa is not null then
    select count(*), min(sh.id) into v_sh_son, v_sh from public.t2_shartnoma sh
     where sh.kompaniya_id = s.kompaniya_id and sh.asosiy = false and sh.holat = 'faol'
       and exists (select 1 from public.t2_shartnoma_tomon st where st.shartnoma_id = sh.id and (st.tomon_kompaniya_id = p_kompaniya_id or st.kontragent_id = v_kontr));
    if v_sh_son = 1 then
      if s.qarz_asos_id is null then
        insert into public.t2_qarz_asos (kompaniya_id, shartnoma_id, tur, hujjat_raqam, sana, nomi, summa, izoh, kim)
        values (s.kompaniya_id, v_sh, 'bajarilgan_ish', coalesce(nullif(mm->>'invoys_raqam', ''), v_raqam), coalesce(v_inv, v_sana), left('Laboratoriya sinovi: ' || tt.nom || ' № ' || v_raqam, 300), v_summa,
                'Sinov so‘rovi #' || s.murojaat_id || ' (summa QQS bilan)', 'laboratoriya:' || p_actor_id) returning id into v_qarz;
      else
        v_qarz := s.qarz_asos_id;
        update public.t2_qarz_asos set summa = v_summa, hujjat_raqam = coalesce(nullif(mm->>'invoys_raqam', ''), v_raqam), sana = coalesce(v_inv, v_sana), versiya = versiya + 1, yangilandi = now() where id = v_qarz;
      end if;
      v_qarz_holat := 'yozildi';
    else
      v_qarz := s.qarz_asos_id;
      v_qarz_holat := case when v_sh_son = 0 then 'shartnoma_yoq' else 'shartnoma_noaniq' end;
    end if;
  else v_qarz := s.qarz_asos_id; end if;

  update public.t2_lab_sinov_sorov set natija = v_natija, protokol_raqam = v_raqam, protokol_sana = v_sana, maydon = v_maydon, xulosa = v_xul, summa = v_summa,
    invoys_raqam = nullif(mm->>'invoys_raqam', ''), invoys_sana = v_inv, fayl_document_id = v_fayl, mirror_protokol_id = v_prot, predpisaniya_id = v_pred, qarz_asos_id = v_qarz,
    versiya = versiya + 1, yangilandi = now()
   where murojaat_id = s.murojaat_id;
  v_javob := 'Protokol № ' || v_raqam || ': ' || case v_natija when 'mos' then 'mos' when 'nomalum' then 'NOMA‘LUM (mos hisoblanmaydi)' else 'MOS EMAS' end || coalesce('. ' || v_xul, '');
  update public.t2_tomon_murojaat set holat = 'bajarildi', javob_actor_id = p_actor_id, javob_vaqti = now(), javob_matn = left(v_javob, 4000), versiya = versiya + 1, yangilandi = now() where id = m.id;
  insert into public.t2_tomon_hodisa (aloqa_id, murojaat_id, kompaniya_id, actor_id, tur, matn, meta)
  values (m.aloqa_id, m.id, p_kompaniya_id, p_actor_id, 'murojaat_javob', left(v_javob, 4000), jsonb_build_object('natija', v_natija, 'dalil_soni', v_son));
  return jsonb_build_object('ok', true, 'id', m.id, 'natija', v_natija, 'predpisaniya_id', v_pred, 'qarz', v_qarz_holat, 'versiya', s.versiya + 1);
end $$;

create or replace function public.t2_lab_sorov_tafsilot_v1(p_actor_id bigint, p_kompaniya_id bigint, p_murojaat_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s public.t2_lab_sinov_sorov; m public.t2_tomon_murojaat; t public.t2_lab_sinov_turi;
begin
  perform public._t2_lab_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into s from public.t2_lab_sinov_sorov where murojaat_id = p_murojaat_id and (kompaniya_id = p_kompaniya_id or lab_kompaniya_id = p_kompaniya_id);
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'So‘rov topilmadi'); end if;
  select * into m from public.t2_tomon_murojaat where id = s.murojaat_id;
  select * into t from public.t2_lab_sinov_turi where kalit = s.sinov_turi;
  return jsonb_build_object('ok', true,
    'sorov', jsonb_build_object('id', m.id, 'sinov_turi', s.sinov_turi, 'sinov_nom', t.nom, 'standart', t.standart, 'maydonlar', t.maydonlar, 'holat', m.holat,
      'natija', s.natija, 'matn', m.matn, 'joy', m.joy, 'muddat', m.muddat, 'konstruksiya', s.konstruksiya, 'namuna_soni', s.namuna_soni, 'majburiy', s.majburiy,
      'asl_sorov_id', s.asl_sorov_id, 'obyekt_nom', (select o.nom from public.t2_obyekt o where o.id = s.obyekt_id),
      'aosr_id', s.aosr_id, 'aosr_raqam', (select a.raqam from public.t2_aosr a where a.id = s.aosr_id), 'qator_id', s.qator_id,
      'protokol_raqam', s.protokol_raqam, 'protokol_sana', s.protokol_sana, 'natija_maydon', s.maydon,
      'yosh_kun_hisob', s.protokol_sana - public._t2_lab_sana(s.maydon->>'quyma_sana'), 'xulosa', s.xulosa,
      'summa', s.summa, 'invoys_raqam', s.invoys_raqam, 'invoys_sana', s.invoys_sana, 'fayl_document_id', s.fayl_document_id,
      'predpisaniya_id', s.predpisaniya_id, 'qarz_yozildi', s.qarz_asos_id is not null, 'versiya', s.versiya,
      'men_laboratoriyaman', s.lab_kompaniya_id = p_kompaniya_id,
      'beruvchi_nom', (select nom from public.t2_kompaniya where id = s.kompaniya_id), 'lab_nom', (select nom from public.t2_kompaniya where id = s.lab_kompaniya_id)),
    'hujjatlar', coalesce((select jsonb_agg(jsonb_build_object('document_id', h.document_id, 'fayl', d.original_filename, 'mime', d.mime_type, 'olcham', d.size_bytes) order by h.id)
        from public.t2_tomon_murojaat_hujjat h join public.t2_document_registry d on d.id = h.document_id where h.murojaat_id = m.id), '[]'::jsonb));
end $$;

commit;
