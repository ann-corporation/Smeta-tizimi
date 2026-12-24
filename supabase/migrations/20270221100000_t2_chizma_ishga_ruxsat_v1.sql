-- 20270221100000 - CHIZMA: BUYURTMACHI TASDIG'I BILAN ISHGA RUXSAT («В производство работ»).
-- Loyihachi revizyani avval FAQAT buyurtmachiga yuboradi; pudratchi(lar)ga taqdim buyurtmachi «ishga ruxsat» berganda avtomatik yaratiladi.
-- Ko'rinish qoidasi o'zgarmaydi: taqdim yo'q = revizya ham, fayl ham yo'q. Shu sabab pudratchi tasdiqdan oldin hech qaysi yo'ldan ko'rmaydi.
--
-- Qayta ishlatiladi (yangi jadval, ruxsat nomi va rol kengaytmasi YO'Q):
--   * buyurtmachiga yuborish - mavjud t2_chizma_chiqar_v1 (bitta aloqa bilan);
--   * buyurtmachi qarori - mavjud t2_tomon_qaror_v1 (taqdimlarni hal qiladigan yo'l); kim va qachon - taqdimning qaror_* maydonlari (o'zgarmas) + t2_tomon_hodisa;
--   * pudratchiga yetkazish - t2_tomon_taqdim (tomonlar domeni trigger funksiyasi), tasdiqlangan snapshot va sha256 ayni nusxa;
--   * eskirgan belgisi - mavjud revizya raqami (yangi tasdiqlangan revizya pudratchida joriy bo'ladi).
-- t2_chizma_revizya ga ikki ingichka ustun: kimga so'ralgan va tasdiqdan keyin kimga yetkaziladi.
-- Faqat additiv. Rollback: *.rollback.sql. Acceptance: *.acceptance.sql.

alter table public.t2_chizma_revizya add column if not exists buyurtmachi_aloqa_id bigint references public.t2_tomon_aloqa(id);
alter table public.t2_chizma_revizya add column if not exists kutilgan_aloqalar bigint[];

-- 1. Kim buyurtmachi: loyihachining faol aloqalari ichida qarshi tomon roli buyurtmachi/zakazchik.
--    bogliq = shu obyektga aloqasi bor (obyekt egasi, obyekt egasi loyihachi, yoki obyekt egasi unga ko'rinish/taqdim bergan).
create or replace function public.t2_chizma_buyurtmachi_v1(p_actor_id bigint, p_kompaniya_id bigint, p_toplam_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare t public.t2_chizma_toplam; v_egasi bigint;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into t from public.t2_chizma_toplam where id = p_toplam_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Chizma varag''i topilmadi'); end if;
  select o.kompaniya_id into v_egasi from public.t2_obyekt o where o.id = t.obyekt_id;
  return jsonb_build_object('ok', true, 'buyurtmachilar', coalesce((
    select jsonb_agg(jsonb_build_object('aloqa_id', x.aloqa_id, 'nom', (select k.nom from public.t2_kompaniya k where k.id = x.komp),
             'bogliq', coalesce(x.komp = v_egasi or v_egasi = p_kompaniya_id
                         or public.t2_tomon_ruxsat_bor(x.komp, v_egasi, 'obyekt_holat', 'korish', t.obyekt_id)
                         or public.t2_tomon_ruxsat_bor(x.komp, v_egasi, 'f2', 'korish', t.obyekt_id)
                         or exists (select 1 from public.t2_tomon_taqdim q where q.qabul_qiluvchi_kompaniya_id = x.komp
                                     and q.taqdim_etuvchi_kompaniya_id = v_egasi and q.obyekt_id = t.obyekt_id), false)) order by x.aloqa_id)
      from (select a.id as aloqa_id, public._t2_tomon_qarshi(a, p_kompaniya_id) as komp
              from public.t2_tomon_aloqa a
             where a.holat = 'faol' and (a.taklif_kompaniya_id = p_kompaniya_id or a.qabul_kompaniya_id = p_kompaniya_id)
               and lower(case when a.taklif_kompaniya_id = p_kompaniya_id then a.qabul_rol else a.taklif_rol end) in ('buyurtmachi', 'zakazchik')) x
     where x.komp is not null), '[]'::jsonb));
end $$;

-- 2. Chiqarish yadrosi: 20261214200000 dagi t2_chizma_chiqar_v1 ning aynan o'zi (faqat nomi boshqa). Holat, izoh, fayl, eskirganlik
--    tekshiruvlari va taqdim shu yerda. Ichki yordamchi: shlyuz chaqirmaydi.
create or replace function public._t2_tomon_chizma_chiqar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_revizya_id bigint, p_aloqa_idlar bigint[], p_izoh text)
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

-- 2a. Server sukuti: qaysi mijoz chaqirmasin (sayt, Windows, Android, yordamchi), obyektga aloqasi bor buyurtmachi bo'lsa va
--     undan boshqa qabul qiluvchi (pudratchi) tanlangan bo'lsa - avval buyurtmachiga. Aks holda avvalgi yo'l.
create or replace function public.t2_chizma_chiqar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_revizya_id bigint, p_aloqa_idlar bigint[], p_izoh text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_toplam bigint; v_aloqa bigint; v_idlar bigint[]; v_buyurtmachi bigint;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'design.issue');
  select c.id, c.aloqa_id into v_toplam, v_aloqa from public.t2_chizma_revizya r join public.t2_chizma_toplam c on c.id = r.toplam_id
   where r.id = p_revizya_id and c.kompaniya_id = p_kompaniya_id;
  if found then
    v_idlar := coalesce(nullif(p_aloqa_idlar, '{}'::bigint[]), array[v_aloqa]);
    select (x ->> 'aloqa_id')::bigint into v_buyurtmachi
      from jsonb_array_elements(public.t2_chizma_buyurtmachi_v1(p_actor_id, p_kompaniya_id, v_toplam) -> 'buyurtmachilar') x
     where (x ->> 'bogliq')::boolean
     order by ((x ->> 'aloqa_id')::bigint = any (v_idlar)) desc, (x ->> 'aloqa_id')::bigint limit 1;
    if v_buyurtmachi is not null and exists (
         select 1 from public.t2_tomon_aloqa a, public.t2_tomon_aloqa b
          where a.id = any (v_idlar) and b.id = v_buyurtmachi
            and public._t2_tomon_qarshi(a, p_kompaniya_id) is distinct from public._t2_tomon_qarshi(b, p_kompaniya_id)) then
      return public.t2_chizma_buyurtmachiga_chiqar_v1(p_actor_id, p_kompaniya_id, p_revizya_id, v_idlar, p_izoh, v_buyurtmachi);
    end if;
  end if;
  return public._t2_tomon_chizma_chiqar_v1(p_actor_id, p_kompaniya_id, p_revizya_id, p_aloqa_idlar, p_izoh);
end $$;

-- 2b. Ongli «to'g'ridan-to'g'ri» tanlov: faqat saytdagi «Buyurtmachi tasdig'i bilan» tugmasi O'CHIQ holati. Kim qilgani auditda.
create or replace function public.t2_chizma_togridan_chiqar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_revizya_id bigint, p_aloqa_idlar bigint[], p_izoh text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_res jsonb;
begin
  v_res := public._t2_tomon_chizma_chiqar_v1(p_actor_id, p_kompaniya_id, p_revizya_id, p_aloqa_idlar, p_izoh);
  if coalesce((v_res ->> 'ok')::boolean, false) then
    perform public.t2_audit_yoz(p_kompaniya_id, 'chizma_togridan_chiqdi', 'chizma', null,
      format('revizya=%s buyurtmachi_tasdigisiz=true', p_revizya_id), 'actor:' || p_actor_id, null);
  end if;
  return v_res;
end $$;

-- 2c. Buyurtmachi orqali chiqarish. p_buyurtmachi_aloqa_id bo'sh bo'lsa - server sukuti (2a).
create or replace function public.t2_chizma_buyurtmachiga_chiqar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_revizya_id bigint, p_aloqa_idlar bigint[],
  p_izoh text, p_buyurtmachi_aloqa_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare b public.t2_tomon_aloqa; a public.t2_tomon_aloqa; r public.t2_chizma_revizya; t public.t2_chizma_toplam;
  v_buyurtmachi bigint; v_id bigint; v_pudratchi bigint[] := '{}'; v_res jsonb;
begin
  if p_buyurtmachi_aloqa_id is null then
    return public.t2_chizma_chiqar_v1(p_actor_id, p_kompaniya_id, p_revizya_id, p_aloqa_idlar, p_izoh);
  end if;
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'design.issue');
  select r2.* into r from public.t2_chizma_revizya r2 where r2.id = p_revizya_id for update;
  if found then select * into t from public.t2_chizma_toplam where id = r.toplam_id and kompaniya_id = p_kompaniya_id; end if;
  if t.id is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Revizya topilmadi'); end if;

  select * into b from public.t2_tomon_aloqa where id = p_buyurtmachi_aloqa_id;
  if not found or (b.taklif_kompaniya_id <> p_kompaniya_id and b.qabul_kompaniya_id is distinct from p_kompaniya_id) or b.holat <> 'faol'
     or lower(case when b.taklif_kompaniya_id = p_kompaniya_id then b.qabul_rol else b.taklif_rol end) not in ('buyurtmachi', 'zakazchik') then
    return jsonb_build_object('ok', false, 'code', 'BUYURTMACHI', 'error', 'Faol buyurtmachi aloqasi topilmadi');
  end if;
  v_buyurtmachi := public._t2_tomon_qarshi(b, p_kompaniya_id);

  foreach v_id in array coalesce(nullif(p_aloqa_idlar, '{}'::bigint[]), array[t.aloqa_id]) loop
    select * into a from public.t2_tomon_aloqa where id = v_id;
    if not found or (a.taklif_kompaniya_id <> p_kompaniya_id and a.qabul_kompaniya_id is distinct from p_kompaniya_id) or a.holat <> 'faol' then
      return jsonb_build_object('ok', false, 'code', 'ALOQA', 'error', 'Aloqa topilmadi yoki faol emas: ' || v_id);
    end if;
    if public._t2_tomon_qarshi(a, p_kompaniya_id) is distinct from v_buyurtmachi and not (a.id = any (v_pudratchi)) then v_pudratchi := v_pudratchi || a.id; end if;
  end loop;
  if cardinality(v_pudratchi) = 0 then
    return jsonb_build_object('ok', false, 'code', 'PUDRATCHI_KERAK', 'error', 'Tasdiqdan keyin kimga yetkazilishini tanlang (pudratchi)');
  end if;
  if cardinality(v_pudratchi) > 10 then return jsonb_build_object('ok', false, 'code', 'KOP', 'error', 'Ko''pi bilan 10 ta qabul qiluvchi'); end if;

  -- Barcha mavjud tekshiruvlar (holat, izoh, fayl, eskirganlik) va buyurtmachiga taqdim - chiqarish yadrosida.
  v_res := public._t2_tomon_chizma_chiqar_v1(p_actor_id, p_kompaniya_id, p_revizya_id, array[b.id], p_izoh);
  if coalesce((v_res ->> 'ok')::boolean, false) is not true then return v_res; end if;
  update public.t2_chizma_revizya set buyurtmachi_aloqa_id = b.id, kutilgan_aloqalar = v_pudratchi where id = r.id;
  perform public._t2_tomon_chizma_ruxsat_sorov_v1(r.id, b.id, p_kompaniya_id, p_actor_id);
  return v_res || jsonb_build_object('ruxsat_kutilmoqda', true, 'buyurtmachida', true,
    'buyurtmachi_nom', (select k.nom from public.t2_kompaniya k where k.id = v_buyurtmachi));
end $$;

-- 3. Tomonlar domeni: buyurtmachi taqdimini «ruxsat so'ralgan» deb belgilaydi va eski kutilayotgan so'rovlarni qaytarib oladi.
--    snapshot_xesh va sha256 o'zgarmaydi: belgi faqat ko'rinish uchun.
create or replace function public._t2_tomon_chizma_ruxsat_sorov_v1(p_revizya_id bigint, p_aloqa_id bigint, p_kompaniya_id bigint, p_actor_id bigint)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.t2_chizma_revizya; q public.t2_tomon_taqdim;
begin
  select * into r from public.t2_chizma_revizya where id = p_revizya_id;
  for q in select x.* from public.t2_tomon_taqdim x join public.t2_chizma_revizya e on e.id = x.manba_id
            where x.manba_jadval = 't2_chizma_revizya' and x.holat in ('yuborilgan', 'ko_rilmoqda') and e.toplam_id = r.toplam_id
              and e.revizya < r.revizya and e.buyurtmachi_aloqa_id = x.aloqa_id loop
    update public.t2_tomon_taqdim set holat = 'qaytarilgan', versiya = versiya + 1, yangilandi = now() where id = q.id;
    perform public._t2_tomon_hodisa_yoz(q.aloqa_id, q.id, p_kompaniya_id, p_actor_id, 'qaytarish', 'Yangi revizya yuborildi', '{}'::jsonb);
  end loop;
  select * into q from public.t2_tomon_taqdim where manba_jadval = 't2_chizma_revizya' and manba_id = p_revizya_id and aloqa_id = p_aloqa_id order by id desc limit 1;
  if not found then raise exception 'CHIZMA_RUXSAT: buyurtmachi taqdimi yaratilmadi' using errcode = 'P0001'; end if;
  update public.t2_tomon_taqdim set snapshot = snapshot || jsonb_build_object('ruxsat_kerak', true) where id = q.id;
  perform public._t2_tomon_hodisa_yoz(q.aloqa_id, q.id, p_kompaniya_id, p_actor_id, 'taqdim', q.taqdim_izoh, jsonb_build_object('ruxsat_kerak', true));
end $$;

-- 4. Buyurtmachi «ishga ruxsat» berdi -> tanlangan pudratchilarga aynan tasdiqlangan snapshot yetkaziladi (har qanday qaror yo'lidan).
create or replace function public._t2_tomon_chizma_ruxsat_yetkaz() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.t2_chizma_revizya; a public.t2_tomon_aloqa; v_id bigint; v_tq bigint; v_qarshi bigint; v_nom text; v_sha text; v_snap jsonb; v_soni integer := 0;
begin
  select * into r from public.t2_chizma_revizya where id = new.manba_id;
  if not found or r.buyurtmachi_aloqa_id is distinct from new.aloqa_id or r.holat <> 'ruxsat' then return new; end if;
  select d.sha256 into v_sha from public.t2_document_registry d where d.id = r.document_id;
  if v_sha is distinct from (new.snapshot ->> 'sha256') then
    raise exception 'CHIZMA_FAYL_OZGARGAN: tasdiqlangan fayl yuborilgan nusxaga mos emas' using errcode = '23514';
  end if;
  select k.nom into v_nom from public.t2_kompaniya k where k.id = new.qabul_qiluvchi_kompaniya_id;
  v_snap := (new.snapshot - 'ruxsat_kerak') || jsonb_build_object('ishga_ruxsat', jsonb_build_object(
    'kompaniya_nom', v_nom, 'kim', (select f.ism from public.t2_foydalanuvchi f where f.id = new.qaror_actor_id),
    'vaqt', new.qaror_vaqti, 'taqdim_id', new.id));
  foreach v_id in array coalesce(r.kutilgan_aloqalar, '{}'::bigint[]) loop
    select * into a from public.t2_tomon_aloqa where id = v_id;
    continue when not found or a.holat <> 'faol';
    v_qarshi := public._t2_tomon_qarshi(a, new.taqdim_etuvchi_kompaniya_id);
    continue when v_qarshi is null or v_qarshi = new.qabul_qiluvchi_kompaniya_id;
    v_tq := null;
    insert into public.t2_tomon_taqdim (aloqa_id, taqdim_etuvchi_kompaniya_id, qabul_qiluvchi_kompaniya_id, resurs, manba_jadval, manba_id, obyekt_id, nom,
                                        snapshot, snapshot_xesh, taqdim_actor_id, taqdim_izoh)
    values (a.id, new.taqdim_etuvchi_kompaniya_id, v_qarshi, 'chizma', 't2_chizma_revizya', r.id, new.obyekt_id, new.nom,
            v_snap, new.snapshot_xesh, new.taqdim_actor_id, new.taqdim_izoh)
    on conflict do nothing returning id into v_tq;
    continue when v_tq is null;
    v_soni := v_soni + 1;
    perform public._t2_tomon_hodisa_yoz(a.id, v_tq, new.taqdim_etuvchi_kompaniya_id, new.qaror_actor_id, 'taqdim', 'Ishga ruxsat: ' || coalesce(v_nom, '?'),
      jsonb_build_object('ishga_ruxsat', true, 'ruxsat_taqdim_id', new.id, 'vaqt', new.qaror_vaqti));
  end loop;
  perform public.t2_audit_yoz(new.taqdim_etuvchi_kompaniya_id, 'chizma_ishga_ruxsat', 'chizma', null,
    format('revizya=%s buyurtmachi_taqdim=%s pudratchi_soni=%s', r.id, new.id, v_soni), 'actor:' || new.qaror_actor_id, null);
  return new;
end $$;
drop trigger if exists t2_chizma_ruxsat_yetkaz_trg on public.t2_tomon_taqdim;
create trigger t2_chizma_ruxsat_yetkaz_trg after update of holat on public.t2_tomon_taqdim for each row
  when (new.resurs = 'chizma' and new.holat = 'qabul' and old.holat is distinct from new.holat)
  execute function public._t2_tomon_chizma_ruxsat_yetkaz();

-- 5. Ruxsat so'rovi bo'yicha qaror chizma yo'lidan kelsa ham - taqdimlar yo'lining o'zi (rol, texnik nazorat, hodisa).
create or replace function public.t2_chizma_qaror_v1(p_actor_id bigint, p_kompaniya_id bigint, p_taqdim_id bigint, p_qaror text, p_izoh text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare q public.t2_tomon_taqdim; v_yangi text; r public.t2_chizma_revizya; t public.t2_chizma_toplam;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if exists (select 1 from public.t2_tomon_taqdim x join public.t2_chizma_revizya e on e.id = x.manba_id and e.buyurtmachi_aloqa_id = x.aloqa_id
              where x.id = p_taqdim_id and x.resurs = 'chizma' and x.qabul_qiluvchi_kompaniya_id = p_kompaniya_id) then
    return public.t2_tomon_qaror_v1(p_actor_id, p_kompaniya_id, p_taqdim_id, p_qaror, p_izoh);
  end if;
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

-- 6. Revizya darajasida ko'rish: ruxsat so'ralgan yoki hali chiqarilmagan revizyaning mazmuni (takliflar) faqat egasi va taqdim olganga.
create or replace function public._t2_chizma_revizya_kor(p_kompaniya_id bigint, p_revizya_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((
    select t.kompaniya_id = p_kompaniya_id
        or exists (select 1 from public.t2_tomon_taqdim q join public.t2_tomon_aloqa a on a.id = q.aloqa_id and a.holat = 'faol'
                    where q.manba_jadval = 't2_chizma_revizya' and q.manba_id = r.id and q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q.holat <> 'qaytarilgan')
        or (r.holat <> 'qoralama' and r.buyurtmachi_aloqa_id is null and public._t2_chizma_oluvchi(p_kompaniya_id, t.id))
      from public.t2_chizma_revizya r join public.t2_chizma_toplam t on t.id = r.toplam_id where r.id = p_revizya_id), false)
$$;

create or replace function public.t2_chizma_taklif_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_revizya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare t public.t2_chizma_toplam;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select t2.* into t from public.t2_chizma_toplam t2 join public.t2_chizma_revizya r on r.toplam_id = t2.id where r.id = p_revizya_id;
  if not found or not public._t2_chizma_revizya_kor(p_kompaniya_id, p_revizya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Revizya topilmadi');
  end if;
  return jsonb_build_object('ok', true, 'egasi', t.kompaniya_id = p_kompaniya_id, 'obyekt_id', t.obyekt_id, 'takliflar', coalesce((
    select jsonb_agg(jsonb_build_object('id', k.id, 'tur', k.tur, 'nom', k.nom, 'birlik', k.birlik, 'hajm', k.hajm, 'izoh', k.izoh, 'holat', k.holat,
             'pto_izoh', k.pto_izoh, 'ozgarish_id', k.ozgarish_id) order by k.id)
      from public.t2_chizma_taklif k where k.revizya_id = p_revizya_id), '[]'::jsonb));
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
  if not (public._t2_chizma_oluvchi(p_kompaniya_id, t.id) and public._t2_chizma_revizya_kor(p_kompaniya_id, r.id)) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Taklif topilmadi'); end if;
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

-- 7. «Bugun»: faqat taklif_yangi_menga revizya darajasidagi ko'rishga o'tadi.
create or replace function public.t2_loyihachi_bugun_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select jsonb_build_object('ok', true,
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
    'kelgan_yangi', (select count(*) from public.t2_tomon_taqdim q where q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q.resurs = 'chizma' and q.holat = 'yuborilgan'),
    'eskirgan_boglanish', (select count(*) from public.t2_chizma_boglanish b where b.kompaniya_id = p_kompaniya_id and b.revizya < coalesce((
        select max(r.revizya) from public.t2_chizma_revizya r join public.t2_tomon_taqdim q on q.manba_jadval = 't2_chizma_revizya' and q.manba_id = r.id
         where r.toplam_id = b.toplam_id and r.holat = 'ruxsat' and q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q.holat <> 'qaytarilgan'), b.revizya)),
    'taklif_yangi_menga', (select count(*) from public.t2_chizma_taklif k join public.t2_chizma_revizya r on r.id = k.revizya_id
                            where k.holat = 'yangi' and public._t2_chizma_oluvchi(p_kompaniya_id, r.toplam_id) and public._t2_chizma_revizya_kor(p_kompaniya_id, r.id))
  ) into v;
  return v;
end $$;

-- 8. Reyestr: avvalgi maydonlar + qabul qiluvchiga «ruxsat_kerak»/«ishga_ruxsat», egasiga zanjir (buyurtmachi -> ruxsat -> pudratchi).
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
            'taklif_yangi', (select count(*) from public.t2_chizma_taklif k where k.revizya_id = r.id and k.holat = 'yangi'),
            'ruxsat_kerak', case when t.kompaniya_id <> p_kompaniya_id then coalesce((tq.snapshot ->> 'ruxsat_kerak')::boolean, false) else false end,
            'ishga_ruxsat', case when t.kompaniya_id <> p_kompaniya_id then tq.snapshot -> 'ishga_ruxsat' end,
            'zanjir', case when t.kompaniya_id = p_kompaniya_id and r.buyurtmachi_aloqa_id is not null then (
               select jsonb_build_object('buyurtmachi_nom', (select k.nom from public.t2_kompaniya k where k.id = bq.qabul_qiluvchi_kompaniya_id),
                  'holat', bq.holat, 'vaqt', bq.qaror_vaqti, 'kim', (select f.ism from public.t2_foydalanuvchi f where f.id = bq.qaror_actor_id), 'izoh', bq.qaror_izoh,
                  'pudratchilar', coalesce((select jsonb_agg(jsonb_build_object('nom', (select k.nom from public.t2_kompaniya k where k.id = public._t2_tomon_qarshi(a, p_kompaniya_id)),
                        'holat', (select q.holat from public.t2_tomon_taqdim q where q.manba_jadval = 't2_chizma_revizya' and q.manba_id = r.id and q.aloqa_id = a.id order by q.id desc limit 1)) order by a.id)
                      from public.t2_tomon_aloqa a where a.id = any (r.kutilgan_aloqalar)), '[]'::jsonb))
                 from public.t2_tomon_taqdim bq where bq.manba_jadval = 't2_chizma_revizya' and bq.manba_id = r.id and bq.aloqa_id = r.buyurtmachi_aloqa_id
                order by bq.id desc limit 1) end)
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

-- 9. Ruxsatlar: faqat service_role (shlyuz functions/api/loyihachi.ts).
do $g$
declare f text;
begin
  foreach f in array array[
    't2_chizma_buyurtmachi_v1(bigint,bigint,bigint)', 't2_chizma_buyurtmachiga_chiqar_v1(bigint,bigint,bigint,bigint[],text,bigint)',
    '_t2_tomon_chizma_ruxsat_sorov_v1(bigint,bigint,bigint,bigint)', '_t2_tomon_chizma_ruxsat_yetkaz()', '_t2_chizma_revizya_kor(bigint,bigint)',
    '_t2_tomon_chizma_chiqar_v1(bigint,bigint,bigint,bigint[],text)', 't2_chizma_togridan_chiqar_v1(bigint,bigint,bigint,bigint[],text)', 't2_chizma_chiqar_v1(bigint,bigint,bigint,bigint[],text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $g$;
