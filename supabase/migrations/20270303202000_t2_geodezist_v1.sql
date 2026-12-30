-- 20270303202000 - GEODEZIST ish joyi v1 (docs/HAR_TOMON.md: «Rol yo'q, ishini prorab yoki PTO kiritadi»).
--
-- NEGA: ijro sxemasi va geodezik aktni faqat document.write egasi (prorab, PTO) yoza olardi, geodezistning o'zi emas. Yana: bu yozuv funksiyalari
--   obyekt doirasini umuman tekshirmaydi (faqat a'zolik + document.write), ya'ni tor rolni shunchaki qo'shib bo'lmaydi.
-- NIMA:
--   * yozuvchilar (ijro_sxema_yoz, ijro_geodez_yoz, ijro_bekor) va ro'yxat endi survey.write ni ham qabul qiladi - FAQAT aniq biriktirilgan obyektda;
--     geodezist faqat O'ZI yozgan hujjatni bekor qiladi va faqat o'zi shu obyektga yuklagan sxema/akt faylini biriktiradi;
--   * t2_aosr_ijro_geodezist_v1 - geodezist ekranining bitta o'qishi: obyektlari, ish navbati manbalari (tab bilan bir xil manba), asboblari, imzochilar, hujjatlar;
--   * t2_aosr_ijro_geodezist_reja_v1 - kalendar reja sanalari (razbivka navbati) PULSIZ.
-- document.write egalari uchun hech narsa o'zgarmaydi (obyekt doirasi ular uchun ilgarigidek tekshirilmaydi - alohida qaror).
-- TARTIB: rol migratsiyasidan (survey.write katalogda, 'geodezist' roli) OLDIN ham, KEYIN ham qo'llash xavfsiz: t2_permission_allowed_v2 katalogda yo'q
--   ruxsatga false qaytaradi, ya'ni rol kelguncha xulq avvalgidek. Biriktirish shu yerda aniq tekshiriladi - _t2_obyekt_doira_ok ro'yxatida rol bo'lmasa ham.
-- PUL YO'Q. Jadval qo'shilmaydi. Prodga QO'LLANMAGAN.
begin;
set local lock_timeout = '3s';

do $$ begin
  if to_regprocedure('public.t2_aosr_ijro_royxat_v1(bigint,bigint,bigint)') is null or to_regclass('public.t2_obyekt_foydalanuvchi_ruxsat') is null then
    raise exception '20270303202000: avval 20270212014200 qo''llanishi kerak';
  end if;
end $$;

-- Kim sifatida ishlayapti: 'hujjat' (document.write - avvalgi egalar) yoki 'geodezist' (survey.write). Ikkalasi ham yo'q - PERMISSION_DENIED (avvalgidek).
-- Roli 'geodezist' bo'lgan a'zo HAR DOIM geodezist: rolga (yoki shaxsan) document.write ham berilgan bo'lsa, obyekt doirasi va «faqat o'ziniki» qoidasi qoladi.
create or replace function public._t2_aosr_ijro_huquq_v1(p_kompaniya_id bigint, p_actor_id bigint) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_hujjat boolean := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write'), false);
begin
  if not v_hujjat and not coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'survey.write'), false) then
    perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
    return null;
  end if;
  if v_hujjat and (public.t2_platforma_superadmin(p_actor_id) or not exists (select 1 from public.t2_azolik a
       where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' and a.rol = 'geodezist')) then return 'hujjat'; end if;
  return 'geodezist';
end $$;

-- Geodezist obyekti: shu kompaniyaniki, unga aniq biriktirilgan (faol) va umumiy doira qoidasi ham ruxsat bergan.
create or replace function public._t2_aosr_ijro_geodezist_obyekt_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id), false)
     and exists (select 1 from public.t2_obyekt_foydalanuvchi_ruxsat r join public.t2_obyekt o on o.id = r.obyekt_id
                  where r.obyekt_id = p_obyekt_id and r.foydalanuvchi_id = p_actor_id and r.holat = 'faol' and o.kompaniya_id = p_kompaniya_id);
$$;

-- Yozish oldidan: null - mumkin; aks holda rad kodi. Geodezist faylni faqat o'zi, shu obyektga, sxema yoki geodezik akt turida yuklagan bo'lsa biriktiradi
-- (aks holda begona hujjat nomini ro'yxat orqali ko'rib bo'lardi).
create or replace function public._t2_aosr_ijro_yozish_rad_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint, p_document_id bigint) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if public._t2_aosr_ijro_huquq_v1(p_kompaniya_id, p_actor_id) = 'hujjat' then return null; end if;
  if not public._t2_aosr_ijro_geodezist_obyekt_v1(p_kompaniya_id, p_actor_id, p_obyekt_id) then return 'OBYEKT_DOIRA'; end if;
  if p_document_id is not null and not exists (select 1 from public.t2_document_registry d
       where d.id = p_document_id and d.kompaniya_id = p_kompaniya_id and d.obyekt_id = p_obyekt_id and d.actor_id = p_actor_id
         and d.document_type in ('ijro_sxema', 'geodezik_akt')) then return 'FAYL_BEGONA'; end if;
  return null;
end $$;

-- Yozuvchilar va ro'yxat: AMALDAGI tanada faqat ruxsat qatori almashadi (qolgan hamma qoida so'zma-so'z qoladi). Kutilgan qator topilmasa - to'xtaydi.
do $do$
declare f record; d text;
  c_yoz constant text := $s$  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$;
  c_yoz_yangi constant text := $s$  v_err := public._t2_aosr_ijro_yozish_rad_v1(p_kompaniya_id, p_actor_id, p_obyekt_id, p_document_id);
  if v_err is not null then return jsonb_build_object('ok', false, 'code', v_err, 'error',
    case v_err when 'OBYEKT_DOIRA' then 'Bu obyektga biriktirilmagansiz' else 'Fayl sizniki emas yoki shu obyektga yuklanmagan' end); end if;$s$;
  c_oqi constant text := $s$  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.read');$s$;
  c_oqi_yangi constant text := $s$  if not coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.read'), false)
     and public._t2_aosr_ijro_huquq_v1(p_kompaniya_id, p_actor_id) = 'geodezist'
     and not public._t2_aosr_ijro_geodezist_obyekt_v1(p_kompaniya_id, p_actor_id, p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA'); end if;$s$;
begin
  for f in select p.oid, p.proname::text as nom from pg_proc p where p.pronamespace = 'public'::regnamespace
              and p.proname in ('t2_aosr_ijro_sxema_yoz_v1', 't2_aosr_ijro_geodez_yoz_v1') loop
    d := pg_get_functiondef(f.oid);
    if position('_t2_aosr_ijro_yozish_rad_v1' in d) > 0 then continue; end if;
    if position(c_yoz in d) = 0 then raise exception 'KUTILMAGAN_TANA: % (ruxsat qatori topilmadi)', f.nom; end if;
    execute replace(d, c_yoz, c_yoz_yangi);
  end loop;
  d := pg_get_functiondef('public.t2_aosr_ijro_royxat_v1(bigint,bigint,bigint)'::regprocedure);
  if position('_t2_aosr_ijro_geodezist_obyekt_v1' in d) = 0 then
    if position(c_oqi in d) = 0 or position($s$jsonb_build_object('id', s.id, $s$ in d) = 0 or position($s$jsonb_build_object('id', g.id, $s$ in d) = 0 then
      raise exception 'KUTILMAGAN_TANA: t2_aosr_ijro_royxat_v1'; end if;
    d := replace(d, c_oqi, c_oqi_yangi);
    -- meniki: hujjatni so'rayotgan odamning o'zi yozganmi (geodezist faqat o'zinikini bekor qiladi).
    d := replace(d, $s$jsonb_build_object('id', s.id, $s$, $s$jsonb_build_object('id', s.id, 'meniki', s.actor_id = p_actor_id, $s$);
    d := replace(d, $s$jsonb_build_object('id', g.id, $s$, $s$jsonb_build_object('id', g.id, 'meniki', g.actor_id = p_actor_id, $s$);
    execute d;
  end if;
end $do$;

-- Bekor (oxirgi ta'rif: 20270212014200): document.write - avvalgidek; geodezist - faqat o'z yozuvi va faqat biriktirilgan obyektda.
create or replace function public.t2_aosr_ijro_bekor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_tur text, p_yozuv_id bigint, p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_natija jsonb; v_sabab text := nullif(btrim(coalesce(p_sabab, '')), ''); v_obyekt bigint; v_egasi bigint; v_huquq text;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  v_huquq := public._t2_aosr_ijro_huquq_v1(p_kompaniya_id, p_actor_id);
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_kompaniya_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  if p_tur is null or p_tur not in ('sxema', 'geodez') then return jsonb_build_object('ok', false, 'code', 'TUR', 'error', 'Tur: sxema | geodez'); end if;
  if v_sabab is null or length(v_sabab) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK', 'error', 'Sabab yozing'); end if;
  if v_huquq = 'geodezist' then
    if p_tur = 'sxema' then
      select s.obyekt_id, s.actor_id into v_obyekt, v_egasi from public.t2_aosr_ijro_sxema s where s.id = p_yozuv_id and s.kompaniya_id = p_kompaniya_id and s.holat = 'faol';
    else
      select g.obyekt_id, g.actor_id into v_obyekt, v_egasi from public.t2_aosr_ijro_geodez g where g.id = p_yozuv_id and g.kompaniya_id = p_kompaniya_id and g.holat = 'faol';
    end if;
    if v_obyekt is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Faol yozuv topilmadi'); end if;
    if not public._t2_aosr_ijro_geodezist_obyekt_v1(p_kompaniya_id, p_actor_id, v_obyekt) then
      return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA', 'error', 'Bu obyektga biriktirilmagansiz'); end if;
    if v_egasi is distinct from p_actor_id then
      return jsonb_build_object('ok', false, 'code', 'BEGONA_YOZUV', 'error', 'Faqat o''zingiz yozgan hujjatni bekor qila olasiz'); end if;
    v_obyekt := null;
  end if;
  if p_tur = 'sxema' then
    update public.t2_aosr_ijro_sxema set holat = 'bekor', bekor_sabab = left(v_sabab, 1000) where id = p_yozuv_id and kompaniya_id = p_kompaniya_id and holat = 'faol' returning obyekt_id into v_obyekt;
  else
    update public.t2_aosr_ijro_geodez set holat = 'bekor', bekor_sabab = left(v_sabab, 1000) where id = p_yozuv_id and kompaniya_id = p_kompaniya_id and holat = 'faol' returning obyekt_id into v_obyekt;
  end if;
  if v_obyekt is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Faol yozuv topilmadi'); end if;
  v_natija := jsonb_build_object('ok', true, 'tur', p_tur, 'id', p_yozuv_id, 'holat', 'bekor');
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'aosr_ijro_bekor_v1', v_natija);
  perform public.t2_audit_yoz(p_kompaniya_id, 'ijro_hujjat_bekor', 'aosr', v_obyekt, format('tur=%s; id=%s; sabab=%s; actor_id=%s', p_tur, p_yozuv_id, left(v_sabab, 200), p_actor_id), 'actor:' || p_actor_id, null);
  return v_natija;
end $$;

-- Geodezist ekrani (o'qish). p_obyekt_id null - obyektlar ro'yxati; bitta obyekti bo'lsa o'sha ochiladi (tanlash so'ralmaydi).
-- Navbat SHU YERDA HISOBLANMAYDI: «Geodezist» tabi o'qiydigan manbalar xom holda beriladi, qoida bitta joyda (lib/quruvchi/sifat.ts geodezistNavbati).
create or replace function public.t2_aosr_ijro_geodezist_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
-- versiya: tarix (fakt hajmi bor ishlar - t2_aosr_coverage; t2_qator dan faqat `tur` id bo'yicha olinadi, hajm/narx o'qilmaydi)
declare v_huquq text; v_obyektlar jsonb; v_ob bigint := p_obyekt_id; v_ijro jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  v_huquq := public._t2_aosr_ijro_huquq_v1(p_kompaniya_id, p_actor_id);
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom) order by o.nom, o.id), '[]'::jsonb) into v_obyektlar
    from public.t2_obyekt o
   where o.kompaniya_id = p_kompaniya_id and coalesce(o.holat, 'faol') not in ('arxiv', 'ochirilgan', 'arxivlangan', 'bekor')
     and case when v_huquq = 'geodezist' then public._t2_aosr_ijro_geodezist_obyekt_v1(p_kompaniya_id, p_actor_id, o.id)
              else coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id), false) end;
  if v_ob is null and jsonb_array_length(v_obyektlar) = 1 then v_ob := (v_obyektlar->0->>'id')::bigint; end if;
  if v_ob is null then return jsonb_build_object('ok', true, 'obyektlar', v_obyektlar, 'obyekt_id', null); end if;
  if not exists (select 1 from jsonb_array_elements(v_obyektlar) x where (x->>'id')::bigint = v_ob) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA', 'error', 'Bu obyektga biriktirilmagansiz'); end if;
  v_ijro := public.t2_aosr_ijro_royxat_v1(p_actor_id, p_kompaniya_id, v_ob);
  if (v_ijro->>'ok') is distinct from 'true' then return v_ijro; end if;
  return jsonb_build_object('ok', true, 'obyektlar', v_obyektlar, 'obyekt_id', v_ob,
    'men', (select u.ism from public.t2_foydalanuvchi u where u.id = p_actor_id),
    'ijro', v_ijro,
    'ishlar', coalesce((select jsonb_agg(jsonb_build_object('qator_id', c.qator_id, 'kod', c.kod, 'nom', c.nom, 'birlik', c.birlik, 'kat', c.kat, 'tur', q.tur,
          'fakt_hajm', c.fakt_hajm, 'yashirin', coalesce(c.yashirin, false), 'akt_bor', coalesce(c.akt_bor, false)) order by c.kod, c.qator_id)
        from public.t2_aosr_coverage c left join public.t2_qator q on q.id = c.qator_id where c.obyekt_id = v_ob), '[]'::jsonb),
    'aosrlar', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'raqam', a.raqam, 'holat', a.holat, 'sana', a.sana, 'ish_nomi', a.ish_nomi, 'izoh', left(a.izoh, 40),
          'qoralama_sabab', a.qoralama_sabab, 'qoralama_belgi', a.qoralama_belgi) order by a.id)
        from public.t2_aosr_reestr_v2 a where a.kompaniya_id = p_kompaniya_id and a.obyekt_id = v_ob and a.holat <> 'bekor'), '[]'::jsonb),
    'bog', coalesce((select jsonb_agg(jsonb_build_object('aosr_id', b.aosr_id, 'qator_id', b.qator_id) order by b.aosr_id, b.qator_id)
        from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id where a.kompaniya_id = p_kompaniya_id and a.obyekt_id = v_ob and a.holat <> 'bekor'), '[]'::jsonb),
    'imzochilar', public._t2_aosr_ijro_imzochilar(v_ob, array['texnadzor', 'pudratchi', 'zakazchik', 'loyihachi']),
    -- Shu odam ishlatgan asboblar (kompaniya bo'yicha), har biri - eng oxirgi qiyoslash muddati bilan.
    'asboblar', coalesce((select jsonb_agg(z.j order by z.sana desc) from (
        select * from (select distinct on (lower(btrim(g.asbob_nom)), coalesce(btrim(g.asbob_raqam), '')) g.sana,
            jsonb_build_object('nom', g.asbob_nom, 'raqam', g.asbob_raqam, 'tekshiruv_sana', g.asbob_tekshiruv_sana, 'amal_gacha', g.asbob_amal_gacha) as j
          from public.t2_aosr_ijro_geodez g where g.kompaniya_id = p_kompaniya_id and g.actor_id = p_actor_id and g.holat = 'faol'
         order by lower(btrim(g.asbob_nom)), coalesce(btrim(g.asbob_raqam), ''), g.asbob_amal_gacha desc, g.sana desc) w order by w.sana desc limit 10) z), '[]'::jsonb),
    -- O'z hujjatini PTO bekor qilgan bo'lsa geodezist sababini ko'rsin (faol ro'yxatda u yo'q).
    'bekorlar', coalesce((select jsonb_agg(z.j order by z.sana desc, z.id desc) from (
        select * from (
          select s.id, s.sana, jsonb_build_object('tur', 'sxema', 'id', s.id, 'nom', s.nom, 'sana', s.sana, 'sabab', s.bekor_sabab) as j
            from public.t2_aosr_ijro_sxema s where s.obyekt_id = v_ob and s.kompaniya_id = p_kompaniya_id and s.actor_id = p_actor_id and s.holat = 'bekor'
          union all
          select g.id, g.sana, jsonb_build_object('tur', g.tur, 'id', g.id, 'nom', g.raqam, 'sana', g.sana, 'sabab', g.bekor_sabab)
            from public.t2_aosr_ijro_geodez g where g.obyekt_id = v_ob and g.kompaniya_id = p_kompaniya_id and g.actor_id = p_actor_id and g.holat = 'bekor') w
         order by w.sana desc, w.id desc limit 10) z), '[]'::jsonb));
end $$;

-- Kalendar reja: /api/grafik bilan bir xil manba, lekin smeta/fakt/F-2/to'lov summalarisiz (razbivka navbatiga faqat sanalar kerak).
create or replace function public.t2_aosr_ijro_geodezist_reja_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if public._t2_aosr_ijro_huquq_v1(p_kompaniya_id, p_actor_id) = 'geodezist' then
    if not public._t2_aosr_ijro_geodezist_obyekt_v1(p_kompaniya_id, p_actor_id, p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA'); end if;
  elsif not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id), false) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA'); end if;
  v := public._t2_grafik_json_v1(p_obyekt_id);
  return jsonb_build_object('ok', true, 'bugun', v->'bugun', 'obyekt', v->'obyekt', 'shartnoma_sana', v->'shartnoma_sana', 'sozlama', v->'sozlama',
    'razdellar', coalesce((select jsonb_agg(x.r - array['summa', 'fakt_summa', 'narxsiz'] order by x.n) from jsonb_array_elements(v->'razdellar') with ordinality as x(r, n)), '[]'::jsonb));
end $$;

do $g$
declare f text;
begin
  foreach f in array array['_t2_aosr_ijro_huquq_v1(bigint,bigint)', '_t2_aosr_ijro_geodezist_obyekt_v1(bigint,bigint,bigint)', '_t2_aosr_ijro_yozish_rad_v1(bigint,bigint,bigint,bigint)',
    't2_aosr_ijro_sxema_yoz_v1(bigint,bigint,bigint,bigint,bigint,bigint,jsonb,uuid)', 't2_aosr_ijro_geodez_yoz_v1(bigint,bigint,bigint,bigint,bigint,bigint,jsonb,uuid)',
    't2_aosr_ijro_bekor_v1(bigint,bigint,text,bigint,text,uuid)', 't2_aosr_ijro_royxat_v1(bigint,bigint,bigint)',
    't2_aosr_ijro_geodezist_v1(bigint,bigint,bigint)', 't2_aosr_ijro_geodezist_reja_v1(bigint,bigint,bigint)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $g$;
comment on function public.t2_aosr_ijro_geodezist_v1(bigint, bigint, bigint) is 'versiya: tarix — fakt hajmi bor ishlar (t2_aosr_coverage), smeta qatoridan faqat turi. Geodezist ekrani, o''qish, pul yo''q; /api/sb orqali GET.';
comment on function public.t2_aosr_ijro_geodezist_reja_v1(bigint, bigint, bigint) is 'Geodezist: kalendar reja sanalari, summalarsiz. stable; /api/sb orqali GET.';

commit;
