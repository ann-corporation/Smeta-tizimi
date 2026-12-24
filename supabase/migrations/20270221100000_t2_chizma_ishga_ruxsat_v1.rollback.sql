-- Rollback: 20270221100000_t2_chizma_ishga_ruxsat_v1
-- Funksiyalar 20261214200000 dagi ta'rifga qaytadi. Kutilayotgan ruxsat so'rovlari qaytarib olinadi (aks holda ular oddiy taqdimga aylanardi).
-- Ruxsatdan keyin pudratchiga yetkazilgan taqdimlar saqlanadi (ular oddiy chizma taqdimi).
drop trigger if exists t2_chizma_ruxsat_yetkaz_trg on public.t2_tomon_taqdim;
update public.t2_tomon_taqdim q set holat = 'qaytarilgan', versiya = q.versiya + 1, yangilandi = now()
  from public.t2_chizma_revizya r
 where q.manba_jadval = 't2_chizma_revizya' and q.manba_id = r.id and r.buyurtmachi_aloqa_id = q.aloqa_id and q.holat in ('yuborilgan', 'ko_rilmoqda');
create or replace function public.t2_chizma_chiqar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_revizya_id bigint, p_aloqa_idlar bigint[], p_izoh text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.t2_chizma_revizya; t public.t2_chizma_toplam; d public.t2_document_registry; a public.t2_tomon_aloqa;
  v_idlar bigint[]; v_id bigint; v_qarshi bigint; v_qabul bigint[] := '{}'; v_tq bigint; v_nom text; v_snap jsonb; v_xesh text;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'design.issue');
  select r2.* into r from public.t2_chizma_revizya r2 where r2.id = p_revizya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Revizya topilmadi'); end if;
  select * into t from public.t2_chizma_toplam where id = r.toplam_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Revizya topilmadi'); end if;
  if r.holat <> 'qoralama' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Bu revizya allaqachon chiqarilgan yoki bekor qilingan'); end if;
  if r.revizya >= 1 and length(btrim(coalesce(r.ozgarish_izohi, ''))) = 0 then
    return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK', 'error', 'Nima o''zgarganini yozing - izohsiz yangi revizya chiqarilmaydi');
  end if;
  if exists (select 1 from public.t2_chizma_revizya x where x.toplam_id = t.id and x.holat = 'ruxsat' and x.revizya > r.revizya) then
    return jsonb_build_object('ok', false, 'code', 'ESKIRGAN', 'error', 'Bundan yuqori revizya allaqachon chiqarilgan');
  end if;
  select * into d from public.t2_document_registry where id = r.document_id and kompaniya_id = p_kompaniya_id;
  if not found or d.canonical_storage_status is distinct from 'stored' then
    return jsonb_build_object('ok', false, 'code', 'FAYL_KERAK', 'error', 'Chiqarishdan oldin chizma faylini (PDF/DWG) yuklang');
  end if;
  v_idlar := case when p_aloqa_idlar is null or cardinality(p_aloqa_idlar) = 0 then array[t.aloqa_id] else p_aloqa_idlar end;
  if cardinality(v_idlar) > 10 then return jsonb_build_object('ok', false, 'code', 'KOP', 'error', 'Ko''pi bilan 10 ta qabul qiluvchi'); end if;
  v_nom := 'Chizma ' || t.marka || '-' || t.varaq || ' (' || t.bosqich || '), rev. ' || r.revizya;
  v_snap := jsonb_build_object('tur', 'chizma', 'toplam_id', t.id, 'revizya_id', r.id, 'bosqich', t.bosqich, 'marka', t.marka, 'varaq', t.varaq, 'nom', t.nom,
    'revizya', r.revizya, 'ozgarish_izohi', r.ozgarish_izohi, 'taasir_izoh', r.taasir_izoh, 'document_id', d.id, 'fayl', d.original_filename, 'sha256', d.sha256);
  v_xesh := coalesce(d.sha256, md5(v_snap::text));
  foreach v_id in array v_idlar loop
    select * into a from public.t2_tomon_aloqa where id = v_id;
    if not found or (a.taklif_kompaniya_id <> p_kompaniya_id and a.qabul_kompaniya_id is distinct from p_kompaniya_id) or a.holat <> 'faol' then
      return jsonb_build_object('ok', false, 'code', 'ALOQA', 'error', 'Aloqa topilmadi yoki faol emas: ' || v_id);
    end if;
  end loop;
  update public.t2_chizma_revizya set holat = 'ruxsat', chiqardi_actor_id = p_actor_id, ruxsat_vaqti = now(), versiya = versiya + 1, yangilandi = now() where id = r.id;
  foreach v_id in array v_idlar loop
    select * into a from public.t2_tomon_aloqa where id = v_id;
    v_qarshi := public._t2_tomon_qarshi(a, p_kompaniya_id);
    insert into public.t2_tomon_taqdim (aloqa_id, taqdim_etuvchi_kompaniya_id, qabul_qiluvchi_kompaniya_id, resurs, manba_jadval, manba_id, obyekt_id, nom,
                                        snapshot, snapshot_xesh, taqdim_actor_id, taqdim_izoh)
    values (a.id, p_kompaniya_id, v_qarshi, 'chizma', 't2_chizma_revizya', r.id, t.obyekt_id, v_nom, v_snap, v_xesh, p_actor_id, nullif(btrim(coalesce(p_izoh, '')), ''))
    on conflict do nothing returning id into v_tq;
    v_qabul := v_qabul || v_qarshi;
  end loop;
  perform public._t2_chizma_xabar(p_kompaniya_id, 'chizma.chiqdi', r.id, t.obyekt_id, t.aloqa_id, p_actor_id, v_qabul,
    array['boss', 'admin', 'rahbar', 'director', 'pto', 'prorab', 'inspektor'],
    jsonb_build_object('revizya_id', r.id, 'toplam_id', t.id, 'marka', t.marka, 'varaq', t.varaq, 'revizya', r.revizya));
  perform public.t2_audit_yoz(p_kompaniya_id, 'chizma_chiqdi', 'chizma', null, format('toplam=%s revizya=%s taqdim_aloqa=%s', t.id, r.revizya, v_idlar), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', r.id, 'revizya', r.revizya, 'holat', 'ruxsat', 'qabul_soni', cardinality(v_qabul));
end $$;

create or replace function public.t2_chizma_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select coalesce(jsonb_agg(s.x order by s.x->>'marka', s.x->>'varaq'), '[]'::jsonb) into v from (
    select jsonb_build_object('id', t.id, 'bosqich', t.bosqich, 'marka', t.marka, 'varaq', t.varaq, 'nom', t.nom, 'obyekt_id', t.obyekt_id,
      'obyekt_nom', (select o.nom from public.t2_obyekt o where o.id = t.obyekt_id), 'aloqa_id', t.aloqa_id,
      'egasi', t.kompaniya_id = p_kompaniya_id, 'egasi_nom', (select k.nom from public.t2_kompaniya k where k.id = t.kompaniya_id),
      'boglanish_soni', (select count(*) from public.t2_chizma_boglanish b where b.toplam_id = t.id and b.kompaniya_id = p_kompaniya_id),
      'revizyalar', coalesce((
        select jsonb_agg(jsonb_build_object('id', r.id, 'revizya', r.revizya, 'holat', r.holat, 'ozgarish_izohi', r.ozgarish_izohi, 'taasir_izoh', r.taasir_izoh,
            'document_id', r.document_id, 'fayl', (select dd.original_filename from public.t2_document_registry dd where dd.id = r.document_id),
            'ruxsat_vaqti', r.ruxsat_vaqti, 'taqdim_id', tq.id, 'taqdim_holat', tq.holat, 'qaror_izoh', tq.qaror_izoh, 'qaror_vaqti', tq.qaror_vaqti,
            'taklif_soni', (select count(*) from public.t2_chizma_taklif k where k.revizya_id = r.id),
            'taklif_yangi', (select count(*) from public.t2_chizma_taklif k where k.revizya_id = r.id and k.holat = 'yangi'))
          order by r.revizya)
          from public.t2_chizma_revizya r
          left join lateral (select q.* from public.t2_tomon_taqdim q
                              where q.manba_jadval = 't2_chizma_revizya' and q.manba_id = r.id
                                and (t.kompaniya_id = p_kompaniya_id or q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id)
                              order by q.id desc limit 1) tq on true
         where r.toplam_id = t.id and (t.kompaniya_id = p_kompaniya_id or (tq.id is not null and tq.holat <> 'qaytarilgan'))), '[]'::jsonb)) x
      from public.t2_chizma_toplam t
     where (p_obyekt_id is null or t.obyekt_id = p_obyekt_id)
       and (t.kompaniya_id = p_kompaniya_id or public._t2_chizma_oluvchi(p_kompaniya_id, t.id))
     order by t.marka, t.varaq limit 400) s;
  return jsonb_build_object('ok', true, 'toplamlar', v);
end $$;

create or replace function public.t2_chizma_taklif_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_revizya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare t public.t2_chizma_toplam;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select t2.* into t from public.t2_chizma_toplam t2 join public.t2_chizma_revizya r on r.toplam_id = t2.id where r.id = p_revizya_id;
  if not found or not (t.kompaniya_id = p_kompaniya_id or public._t2_chizma_oluvchi(p_kompaniya_id, t.id)) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Revizya topilmadi');
  end if;
  return jsonb_build_object('ok', true, 'egasi', t.kompaniya_id = p_kompaniya_id, 'obyekt_id', t.obyekt_id, 'takliflar', coalesce((
    select jsonb_agg(jsonb_build_object('id', k.id, 'tur', k.tur, 'nom', k.nom, 'birlik', k.birlik, 'hajm', k.hajm, 'izoh', k.izoh, 'holat', k.holat,
             'pto_izoh', k.pto_izoh, 'ozgarish_id', k.ozgarish_id) order by k.id)
      from public.t2_chizma_taklif k where k.revizya_id = p_revizya_id), '[]'::jsonb));
end $$;

create or replace function public.t2_chizma_qaror_v1(p_actor_id bigint, p_kompaniya_id bigint, p_taqdim_id bigint, p_qaror text, p_izoh text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare q public.t2_tomon_taqdim; v_yangi text; r public.t2_chizma_revizya; t public.t2_chizma_toplam;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if not (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide')) then
    raise exception 'PERMISSION_DENIED' using errcode = '42501';
  end if;
  select * into q from public.t2_tomon_taqdim where id = p_taqdim_id and resurs = 'chizma' and qabul_qiluvchi_kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Taqdim topilmadi'); end if;
  if not exists (select 1 from public.t2_tomon_aloqa where id = q.aloqa_id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'ALOQA_FAOL_EMAS', 'error', 'Aloqa faol emas'); end if;
  v_yangi := case p_qaror when 'korilmoqda' then 'ko_rilmoqda' when 'qabul' then 'qabul' when 'rad' then 'rad' when 'tuzatish' then 'tuzatish' end;
  if v_yangi is null then return jsonb_build_object('ok', false, 'code', 'QAROR_NOTOGRI', 'error', 'qaror: korilmoqda | qabul | rad | tuzatish'); end if;
  if q.holat not in ('yuborilgan', 'ko_rilmoqda') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Bu taqdim bo''yicha qaror allaqachon chiqarilgan'); end if;
  if v_yangi in ('rad', 'tuzatish') and length(btrim(coalesce(p_izoh, ''))) < 3 then
    return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK', 'error', 'Rad etish yoki tuzatish so''rash uchun izoh yozing'); end if;
  update public.t2_tomon_taqdim set holat = v_yangi, versiya = versiya + 1, yangilandi = now(),
         qaror_actor_id = case when v_yangi = 'ko_rilmoqda' then qaror_actor_id else p_actor_id end,
         qaror_vaqti = case when v_yangi = 'ko_rilmoqda' then qaror_vaqti else now() end,
         qaror_izoh = case when v_yangi = 'ko_rilmoqda' then qaror_izoh else nullif(btrim(coalesce(p_izoh, '')), '') end
   where id = q.id;
  if v_yangi <> 'ko_rilmoqda' then
    select * into r from public.t2_chizma_revizya where id = q.manba_id;
    select * into t from public.t2_chizma_toplam where id = r.toplam_id;
    perform public._t2_chizma_xabar(p_kompaniya_id, 'chizma.qaror', r.id, t.obyekt_id, q.aloqa_id, p_actor_id, array[t.kompaniya_id],
      array['boss', 'admin', 'rahbar', 'director', 'loyihachi'],
      jsonb_build_object('revizya_id', r.id, 'marka', t.marka, 'varaq', t.varaq, 'revizya', r.revizya, 'qaror', v_yangi));
  end if;
  return jsonb_build_object('ok', true, 'id', q.id, 'holat', v_yangi);
end $$;

create or replace function public.t2_chizma_taklif_pto_v1(p_actor_id bigint, p_kompaniya_id bigint, p_taklif_id bigint, p_qaror text, p_obyekt_id bigint,
  p_qator_id bigint, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare k public.t2_chizma_taklif; r public.t2_chizma_revizya; t public.t2_chizma_toplam; v_tur text; v_amal text; v_res jsonb; v_qator jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  select * into k from public.t2_chizma_taklif where id = p_taklif_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Taklif topilmadi'); end if;
  select * into r from public.t2_chizma_revizya where id = k.revizya_id;
  select * into t from public.t2_chizma_toplam where id = r.toplam_id;
  if not public._t2_chizma_oluvchi(p_kompaniya_id, t.id) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Taklif topilmadi'); end if;
  if k.holat <> 'yangi' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Bu taklif bo''yicha qaror allaqachon chiqarilgan'); end if;
  if p_qaror = 'rad' then
    if length(btrim(coalesce(p_izoh, ''))) < 3 then return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK', 'error', 'Rad sababini yozing'); end if;
    update public.t2_chizma_taklif set holat = 'rad', pto_kompaniya_id = p_kompaniya_id, pto_actor_id = p_actor_id, pto_vaqti = now(), pto_izoh = btrim(p_izoh) where id = k.id;
    return jsonb_build_object('ok', true, 'id', k.id, 'holat', 'rad');
  elsif p_qaror <> 'ozgarishga' then
    return jsonb_build_object('ok', false, 'code', 'QAROR_NOTOGRI', 'error', 'qaror: ozgarishga | rad');
  end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID', 'error', 'operation_id kerak'); end if;
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT', 'error', 'Obyekt sizning kompaniyangizniki emas'); end if;
  if k.tur <> 'qoshimcha' and p_qator_id is null then
    return jsonb_build_object('ok', false, 'code', 'QATOR_KERAK', 'error', 'Zamena, hajm o''zgarishi yoki olib tashlash uchun smeta qatorini tanlang (smeta normasi birinchi)'); end if;
  v_tur := case k.tur when 'qoshimcha' then 'qoshimcha_ish' when 'zamena' then 'almashtirish' when 'olib_tashlash' then 'olib_tashlash' else 'hajm_ozgarish' end;
  v_amal := case k.tur when 'qoshimcha' then 'qoshish' when 'zamena' then 'almashtirish' when 'olib_tashlash' then 'olib_tashlash' else 'hajm' end;
  v_qator := jsonb_build_object('qator_id', p_qator_id, 'amal', v_amal, 'yangi_nom', case when k.tur in ('qoshimcha', 'zamena') then k.nom end,
    'yangi_hajm', case when k.tur = 'olib_tashlash' then 0 else k.hajm end, 'birlik', k.birlik, 'izoh', k.izoh);
  v_res := public.t2_smeta_ozgarish_yarat_v1(p_obyekt_id, p_actor_id, v_tur, 'Loyiha o''zgarishi: ' || t.marka || '-' || t.varaq || ' rev.' || r.revizya,
    jsonb_build_array(v_qator), null, p_operation_id, null, null, null,
    'Chizma ' || t.marka || '-' || t.varaq || ' (' || t.bosqich || ') revizya ' || r.revizya || '; taklif #' || k.id);
  if coalesce((v_res->>'ok')::boolean, false) is not true then return v_res; end if;
  update public.t2_chizma_taklif set holat = 'ozgarishga', pto_kompaniya_id = p_kompaniya_id, pto_actor_id = p_actor_id, pto_vaqti = now(),
         pto_izoh = nullif(btrim(coalesce(p_izoh, '')), ''), ozgarish_id = (v_res->>'ozgarish_id')::bigint where id = k.id;
  return jsonb_build_object('ok', true, 'id', k.id, 'holat', 'ozgarishga', 'ozgarish_id', (v_res->>'ozgarish_id')::bigint);
end $$;

create or replace function public.t2_loyihachi_bugun_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select jsonb_build_object('ok', true,
    -- loyihachi tomoni
    'qoralama_revizya', (select count(*) from public.t2_chizma_revizya r join public.t2_chizma_toplam t on t.id = r.toplam_id
                          where t.kompaniya_id = p_kompaniya_id and r.holat = 'qoralama'),
    'qaror_kutmoqda', (select count(*) from public.t2_tomon_taqdim q where q.taqdim_etuvchi_kompaniya_id = p_kompaniya_id and q.resurs = 'chizma' and q.holat in ('yuborilgan', 'ko_rilmoqda')),
    'tuzatish_soralgan', (select count(*) from public.t2_tomon_taqdim q where q.taqdim_etuvchi_kompaniya_id = p_kompaniya_id and q.resurs = 'chizma' and q.holat in ('tuzatish', 'rad')),
    'savol_menga', (select count(*) from public.t2_tomon_murojaat m where m.ijrochi_kompaniya_id = p_kompaniya_id and m.turi = 'savol' and m.holat = 'ochiq'),
    'savol_kechikkan', (select count(*) from public.t2_tomon_murojaat m where m.ijrochi_kompaniya_id = p_kompaniya_id and m.turi = 'savol' and m.holat = 'ochiq' and m.muddat < current_date),
    'remark_ochiq', (select count(*) from public.t2_tomon_murojaat m where m.beruvchi_kompaniya_id = p_kompaniya_id and m.turi = 'mualliflik_remark' and m.holat in ('ochiq', 'bajarildi')),
    'remark_yopishga', (select count(*) from public.t2_tomon_murojaat m where m.beruvchi_kompaniya_id = p_kompaniya_id and m.turi = 'mualliflik_remark' and m.holat = 'bajarildi'),
    'remark_kechikkan', (select count(*) from public.t2_tomon_murojaat m where m.beruvchi_kompaniya_id = p_kompaniya_id and m.turi = 'mualliflik_remark' and m.holat = 'ochiq' and m.muddat < current_date),
    'taklif_kutmoqda', (select count(*) from public.t2_chizma_taklif k join public.t2_chizma_revizya r on r.id = k.revizya_id join public.t2_chizma_toplam t on t.id = r.toplam_id
                         where t.kompaniya_id = p_kompaniya_id and k.holat = 'yangi'),
    -- pudratchi / texnadzor tomoni
    'kelgan_yangi', (select count(*) from public.t2_tomon_taqdim q where q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q.resurs = 'chizma' and q.holat = 'yuborilgan'),
    'eskirgan_boglanish', (select count(*) from public.t2_chizma_boglanish b where b.kompaniya_id = p_kompaniya_id and b.revizya < coalesce((
        select max(r.revizya) from public.t2_chizma_revizya r join public.t2_tomon_taqdim q on q.manba_jadval = 't2_chizma_revizya' and q.manba_id = r.id
         where r.toplam_id = b.toplam_id and r.holat = 'ruxsat' and q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q.holat <> 'qaytarilgan'), b.revizya)),
    'taklif_yangi_menga', (select count(*) from public.t2_chizma_taklif k join public.t2_chizma_revizya r on r.id = k.revizya_id
                            where k.holat = 'yangi' and public._t2_chizma_oluvchi(p_kompaniya_id, r.toplam_id))
  ) into v;
  return v;
end $$;

drop function if exists public.t2_chizma_buyurtmachiga_chiqar_v1(bigint,bigint,bigint,bigint[],text,bigint);
drop function if exists public.t2_chizma_buyurtmachi_v1(bigint,bigint,bigint);
drop function if exists public._t2_tomon_chizma_ruxsat_sorov_v1(bigint,bigint,bigint,bigint);
drop function if exists public._t2_tomon_chizma_ruxsat_yetkaz();
drop function if exists public._t2_chizma_revizya_kor(bigint,bigint);
drop function if exists public.t2_chizma_togridan_chiqar_v1(bigint,bigint,bigint,bigint[],text);
drop function if exists public._t2_tomon_chizma_chiqar_v1(bigint,bigint,bigint,bigint[],text);
alter table public.t2_chizma_revizya drop column if exists kutilgan_aloqalar;
alter table public.t2_chizma_revizya drop column if exists buyurtmachi_aloqa_id;
