-- 20270219130000 - EKOTIZIM: doirali taklif + «Mendan nima kutilyapti» + hujjat yo'li (docs/EKOTIZIM.md). QO'LLANMAYDI (egasi tasdiqlaydi).
-- Yangi JADVAL YO'Q. Mavjud mexanizmlar ulanadi: t2_tomon_aloqa.kutilgan_grantlar, t2_tomon_grant_shablon, t2_tomon_grant, t2_tomon_vakolat,
-- t2_tomon_taqdim, t2_nazorat_qaror, t2_tomon_hodisa (muloqot), t2_outbox (bildirishnoma), t2_kutilmoqda_v1 (yagona ro'yxat).
-- Yopiladigan uzilishlar:
--   1. Taklif havolasi doirasiz edi: qabul qilgan tomon bo'sh kabinetga tushardi. Endi taklif aniq obyekt(lar) yoki BITTA shartnomaga beriladi;
--      nimani ko'rishi rol shablonidan (server) olinadi - mijoz resurs ro'yxatini yubormaydi, shuning uchun kengaytira olmaydi.
--      Buyurtmachi texnadzorni taklif qilsa - o'ziga ochilgan obyektlar bo'yicha VAKOLAT (texnik qaror) beriladi, grant emas.
--   2. Texnadzor (vakil) navbati ro'yxatda ko'rinmasdi; buyurtmachiga esa hali navbati kelmagan hujjat ko'rsatilardi.
--   3. Tuzatishga qaytgan hujjat va to'lov xabari quruvchining ro'yxatida yo'q edi.
--   4. Hujjat qayerda turgani (yuborildi -> texnik nazorat -> buyurtmachi -> to'lov) bir joyda ko'rinmasdi.
-- Xavfsizlik:
--   * doira ikki marta tekshiriladi: yozishda va qabulda (obyekt hali ham taklif qilganniki va faolmi, resurs ochiqmi);
--   * begona obyekt/shartnoma - bitta umumiy kod DOIRA_BEGONA (borligi oshkor qilinmaydi);
--   * summa faqat narx.read yoki financial.read bor a'zoga (_t2_tomon_pul_korinadi): ro'yxat, yo'l, taqdimlar, taqdim tafsiloti (snapshot ichidagi jami ham);
--   * vakil texnik qarorini endi faqat qaror roli yoki quality.decide chiqaradi (avval vakil kompaniyaning istalgan a'zosi, kuzatuvchi ham chiqara olardi).
-- Pul arifmetikasi yo'q; summa faqat manbadan uzatiladi. DB hajmi: 0 jadval, 4 katalog qatori. t2_qator/t2_akt_qator bu yerda yangi o'qilmaydi.
begin;
set local lock_timeout = '3s';

-- ───────── 0. Rol shabloni: buyurtmachi va loyihachi uchun yetishmagan qatorlar (katalog, kompaniya ma'lumoti emas) ─────────
insert into public.t2_tomon_grant_shablon (aloqa_turi, qabul_rol, resurs, amallar, tartib) values
  ('shartnoma', 'buyurtmachi', 'aosr',         '{korish,izoh,qaror}', 35),
  ('shartnoma', 'buyurtmachi', 'hujjat',       '{korish}', 36),
  ('loyiha',    'loyihachi',   'obyekt_holat', '{korish}', 10),
  ('loyiha',    'loyihachi',   'aosr',         '{korish,izoh,qaror}', 20)
on conflict (aloqa_turi, qabul_rol, resurs) do nothing;

-- ───────── 1. Umumiy yordamchilar ─────────
-- Pul ko'rinishi: bitta qoida, bitta joy.
create or replace function public._t2_tomon_pul_korinadi(p_actor_id bigint, p_kompaniya_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'narx.read')
               or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read'), false)
$$;

-- Erkin rol matni -> aloqada ishlatiladigan kalit (web filtrlari shu qiymatlarni kutadi: zakazchik, texnadzor, taminotchi, pudratchi ...).
create or replace function public._t2_tomon_aloqa_rol_kalit(p_rol text)
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select case k when 'buyurtmachi' then 'zakazchik' when 'yetkazuvchi' then 'taminotchi' when 'bosh_pudratchi' then 'pudratchi' else k end
    from (select public._t2_yonalish_munosabat_kalit_v1(p_rol) as k) z
$$;

-- Rol shabloni: shu rolga ochiladigan resurslar (faqat faol resurs va resurs ruxsat etgan amallar).
create or replace function public._t2_tomon_rol_resurslari(p_rol text)
returns table (resurs text, amallar text[], nom text, nom_ru text, tartib integer)
language sql stable security definer set search_path = public, pg_temp as $$
  select r.kalit, (select array_agg(x order by x) from unnest(s.amallar) x where x = any (r.amallar)), r.nom, r.nom_ru, s.tartib
    from public.t2_tomon_grant_shablon s
    join public.t2_tomon_resurs r on r.kalit = s.resurs and r.faol
   where s.faol and s.qabul_rol = public._t2_yonalish_munosabat_kalit_v1(p_rol) and s.amallar && r.amallar
$$;

-- Buyurtmachiga (aloqa orqali) ochilgan begona obyektlar - texnadzorga vakolat berish uchun.
create or replace function public._t2_tomon_ochilgan_obyektlar(p_kompaniya_id bigint)
returns table (obyekt_id bigint, nom text, ega_nom text)
language sql stable security definer set search_path = public, pg_temp as $$
  select distinct o.id, o.nom, k.nom
    from public.t2_tomon_grant g
    join public.t2_tomon_aloqa a on a.id = g.aloqa_id and a.holat = 'faol'
    join public.t2_obyekt o on o.kompaniya_id = g.beruvchi_kompaniya_id and o.holat = 'faol'
     and (g.obyekt_id = o.id or (g.loyiha_id is not null and o.loyiha_id = g.loyiha_id)
          or (g.shartnoma_id is not null and exists (select 1 from public.t2_shartnoma_bog b where b.obyekt_id = o.id and b.shartnoma_id = g.shartnoma_id and b.holat = 'faol')))
    join public.t2_kompaniya k on k.id = o.kompaniya_id
   where g.holat = 'faol' and g.oluvchi_kompaniya_id = p_kompaniya_id and g.resurs = 'obyekt_holat'
     and public._t2_tomon_ruxsat_togri(p_kompaniya_id, o.kompaniya_id, 'obyekt_holat', 'korish', o.id)
$$;

-- Doira tuzish va tekshirish. Qaytadi: {ok:true, doira:[...]} yoki {ok:false, code}.
-- Element: {obyekt_id|shartnoma_id, resurs, amallar} (grant) yoki {obyekt_id, vakolat:true} (buyurtmachi -> texnadzor).
create or replace function public._t2_tomon_doira_tuz(p_actor_id bigint, p_kompaniya_id bigint, p_rol text, p_obyekt_idlar bigint[], p_shartnoma_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_kalit text := public._t2_yonalish_munosabat_kalit_v1(p_rol); v_ids bigint[]; v_ob bigint; v_ega bigint; v_res jsonb; v_out jsonb := '[]'::jsonb;
begin
  select array_agg(distinct x) into v_ids from unnest(coalesce(p_obyekt_idlar, '{}'::bigint[])) x where x is not null;
  if v_kalit is null then return jsonb_build_object('ok', false, 'code', 'ROL_NOMALUM', 'error', 'Tomon roli ro''yxatda yo''q'); end if;
  if (v_ids is not null) = (p_shartnoma_id is not null) then
    return jsonb_build_object('ok', false, 'code', 'DOIRA_KERAK', 'error', 'Obyekt(lar) yoki bitta shartnoma tanlang');
  end if;
  if cardinality(v_ids) > 50 then return jsonb_build_object('ok', false, 'code', 'DOIRA_KOP', 'error', 'Bir taklifda ko''pi bilan 50 ta obyekt'); end if;
  select jsonb_agg(jsonb_build_object('resurs', s.resurs, 'amallar', to_jsonb(s.amallar)) order by s.tartib, s.resurs) into v_res
    from (select distinct on (z.resurs) z.* from public._t2_tomon_rol_resurslari(p_rol) z order by z.resurs, z.tartib) s;

  if p_shartnoma_id is not null then
    if v_res is null then return jsonb_build_object('ok', false, 'code', 'ROLGA_DOIRA_YOQ', 'error', 'Bu rolga obyekt ochilmaydi'); end if;
    if not exists (select 1 from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_kompaniya_id) then
      return jsonb_build_object('ok', false, 'code', 'DOIRA_BEGONA', 'error', 'Tanlangan obyekt yoki shartnoma sizga tegishli emas');
    end if;
    select jsonb_agg(e || jsonb_build_object('shartnoma_id', p_shartnoma_id)) into v_out from jsonb_array_elements(v_res) e;
    return jsonb_build_object('ok', true, 'doira', v_out);
  end if;

  foreach v_ob in array v_ids loop
    select o.kompaniya_id into v_ega from public.t2_obyekt o where o.id = v_ob and o.holat = 'faol';
    if v_ega = p_kompaniya_id and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, v_ob) then
      if v_res is null then return jsonb_build_object('ok', false, 'code', 'ROLGA_DOIRA_YOQ', 'error', 'Bu rolga obyekt ochilmaydi'); end if;
      select v_out || jsonb_agg(e || jsonb_build_object('obyekt_id', v_ob)) into v_out from jsonb_array_elements(v_res) e;
    elsif v_ega is not null and v_ega <> p_kompaniya_id and v_kalit in ('texnadzor', 'inspeksiya')
          and public._t2_tomon_ruxsat_togri(p_kompaniya_id, v_ega, 'obyekt_holat', 'korish', v_ob) then
      v_out := v_out || jsonb_build_array(jsonb_build_object('obyekt_id', v_ob, 'vakolat', true));
    else
      return jsonb_build_object('ok', false, 'code', 'DOIRA_BEGONA', 'error', 'Tanlangan obyekt yoki shartnoma sizga tegishli emas');
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'doira', v_out);
end $$;

-- Doirani faol aloqaga qo'llash (grant / vakolat). Har element QAYTA tekshiriladi; yaroqsizi jimgina tashlanmaydi - soni qaytadi.
create or replace function public._t2_tomon_doira_qollash(p_aloqa_id bigint, p_beruvchi bigint, p_doira jsonb, p_actor_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_tomon_aloqa; e jsonb; v_oluvchi bigint; v_ob bigint; v_sh bigint; v_ega bigint; v_amal text[]; v_res text[]; v_n integer; v_id bigint; v_son integer := 0; v_tash integer := 0;
begin
  select * into a from public.t2_tomon_aloqa where id = p_aloqa_id;
  if not found or a.holat <> 'faol' then return jsonb_build_object('qollandi', 0, 'tashlandi', 0); end if;
  v_oluvchi := public._t2_tomon_qarshi(a, p_beruvchi);
  if v_oluvchi is null then return jsonb_build_object('qollandi', 0, 'tashlandi', 0); end if;
  for e in select * from jsonb_array_elements(case when jsonb_typeof(p_doira) = 'array' then p_doira else '[]'::jsonb end) loop
    v_ob := nullif(e->>'obyekt_id', '')::bigint; v_sh := nullif(e->>'shartnoma_id', '')::bigint; v_n := 0; v_id := null;
    if coalesce((e->>'vakolat')::boolean, false) then
      select o.kompaniya_id into v_ega from public.t2_obyekt o where o.id = v_ob and o.holat = 'faol';
      select array_agg(x) into v_res from unnest(array['obyekt_holat', 'f2', 'aosr', 'hujjat', 'fakt']) x
       where v_ega is not null and v_ega <> p_beruvchi and public._t2_tomon_ruxsat_togri(p_beruvchi, v_ega, x, 'korish', v_ob);
      if v_res is not null and v_ega <> v_oluvchi then
        insert into public.t2_tomon_vakolat (beruvchi_kompaniya_id, vakil_kompaniya_id, aloqa_id, obyekt_id, resurslar, amallar, berdi_actor_id)
        values (p_beruvchi, v_oluvchi, a.id, v_ob, v_res, array['korish', 'texnik_qaror'], p_actor_id)
        on conflict (aloqa_id, obyekt_id) where holat = 'faol' do nothing returning id into v_id;
        v_n := 1;
        if v_id is not null then
          perform public.t2_audit_yoz(p_beruvchi, 'vakolat_ber', 'nazorat', v_ob, format('vakil=%s resurs=%s (taklif doirasi)', v_oluvchi, v_res), 'actor:' || p_actor_id, null);
          perform public.t2_outbox_yoz(p_beruvchi, 'nazorat.vakolat', 't2_tomon_vakolat', v_id, jsonb_build_object('obyekt_id', v_ob, 'vakolat_id', v_id), p_actor_id, null, v_ob, a.id, array[v_oluvchi, v_ega], '{}'::bigint[]);
        end if;
      end if;
    else
      select array_agg(x) into v_amal from public.t2_tomon_resurs r, unnest(r.amallar) x
       where r.kalit = e->>'resurs' and r.faol and x in (select jsonb_array_elements_text(e->'amallar'));
      if v_amal is not null
         and ((v_ob is not null and v_sh is null and exists (select 1 from public.t2_obyekt o where o.id = v_ob and o.kompaniya_id = p_beruvchi and o.holat = 'faol'))
           or (v_sh is not null and v_ob is null and exists (select 1 from public.t2_shartnoma s where s.id = v_sh and s.kompaniya_id = p_beruvchi))) then
        insert into public.t2_tomon_grant (aloqa_id, beruvchi_kompaniya_id, oluvchi_kompaniya_id, resurs, amallar, obyekt_id, shartnoma_id, berdi_actor_id)
        values (a.id, p_beruvchi, v_oluvchi, e->>'resurs', v_amal, v_ob, v_sh, p_actor_id)
        on conflict do nothing returning id into v_id;
        v_n := 1;
        if v_id is not null then
          perform public._t2_tomon_hodisa_yoz(a.id, null, p_beruvchi, p_actor_id, 'grant', null,
            jsonb_build_object('grant_id', v_id, 'resurs', e->>'resurs', 'amallar', v_amal, 'obyekt_id', v_ob, 'shartnoma_id', v_sh, 'taklif_doirasi', true));
        end if;
      end if;
    end if;
    if v_n = 1 then v_son := v_son + 1; else v_tash := v_tash + 1; end if;
  end loop;
  return jsonb_build_object('qollandi', v_son, 'tashlandi', v_tash);
end $$;

-- Doira odam tilida (qabul ekrani): faqat nomlar, ichki id yo'q.
create or replace function public._t2_tomon_doira_koruv(p_doira jsonb)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select case when jsonb_typeof(p_doira) = 'array' and jsonb_array_length(p_doira) > 0 then jsonb_build_object(
    'obyektlar', coalesce((select jsonb_agg(o.nom order by o.nom) from public.t2_obyekt o where o.id in (select (e->>'obyekt_id')::bigint from jsonb_array_elements(p_doira) e where e->>'obyekt_id' is not null)), '[]'::jsonb),
    'shartnoma', (select coalesce(nullif(btrim(s.raqam), ''), s.nom) from public.t2_shartnoma s where s.id = (select (e->>'shartnoma_id')::bigint from jsonb_array_elements(p_doira) e where e->>'shartnoma_id' is not null limit 1)),
    'resurslar', coalesce((select jsonb_agg(jsonb_build_object('kalit', r.kalit, 'nom', r.nom, 'nom_ru', r.nom_ru) order by r.tartib) from public.t2_tomon_resurs r where r.kalit in (select e->>'resurs' from jsonb_array_elements(p_doira) e)), '[]'::jsonb),
    'vakolat', exists (select 1 from jsonb_array_elements(p_doira) e where (e->>'vakolat')::boolean)) end
$$;

-- ───────── 2. Taklif oynasi: nimani tanlash mumkin ─────────
create or replace function public.t2_tomon_doira_variant_v1(p_actor_id bigint, p_kompaniya_id bigint, p_rol text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_kalit text;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  v_kalit := public._t2_yonalish_munosabat_kalit_v1(p_rol);
  if v_kalit is null then return jsonb_build_object('ok', false, 'code', 'ROL_NOMALUM', 'error', 'Tomon roli ro''yxatda yo''q'); end if;
  return jsonb_build_object('ok', true, 'rol', public._t2_tomon_aloqa_rol_kalit(p_rol),
    'resurslar', coalesce((select jsonb_agg(jsonb_build_object('kalit', z.resurs, 'nom', z.nom, 'nom_ru', z.nom_ru) order by z.tartib, z.resurs)
                             from (select distinct on (y.resurs) y.* from public._t2_tomon_rol_resurslari(p_rol) y order by y.resurs, y.tartib) z), '[]'::jsonb),
    'obyektlar', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom, 'loyiha', l.nom,
                               'shartnoma', (select coalesce(nullif(btrim(s.raqam), ''), s.nom) from public.t2_shartnoma_bog b join public.t2_shartnoma s on s.id = b.shartnoma_id
                                              where b.obyekt_id = o.id and b.holat = 'faol' order by b.id limit 1)) order by l.nom nulls last, o.nom, o.id)
                             from (select * from public.t2_obyekt x where x.kompaniya_id = p_kompaniya_id and x.holat = 'faol' order by x.id desc limit 500) o
                             left join public.t2_loyiha l on l.id = o.loyiha_id
                            where public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)), '[]'::jsonb),
    'ochilgan', case when v_kalit in ('texnadzor', 'inspeksiya')
                     then coalesce((select jsonb_agg(jsonb_build_object('id', z.obyekt_id, 'nom', z.nom, 'ega', z.ega_nom) order by z.ega_nom, z.nom) from public._t2_tomon_ochilgan_obyektlar(p_kompaniya_id) z), '[]'::jsonb)
                     else '[]'::jsonb end,
    'shartnomalar', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'raqam', s.raqam, 'nom', s.nom,
                                 'obyekt_soni', (select count(*) from public.t2_shartnoma_bog b where b.shartnoma_id = s.id and b.holat = 'faol')) order by s.id desc)
                                from (select * from public.t2_shartnoma x where x.kompaniya_id = p_kompaniya_id order by x.id desc limit 200) s), '[]'::jsonb),
    'hamkorlar', coalesce((select jsonb_agg(jsonb_build_object('aloqa_id', a.id, 'nom', k.nom, 'rol', case when a.taklif_kompaniya_id = p_kompaniya_id then a.qabul_rol else a.taklif_rol end) order by k.nom, a.id)
                             from public.t2_tomon_aloqa a join public.t2_kompaniya k on k.id = public._t2_tomon_qarshi(a, p_kompaniya_id)
                            where p_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) and a.holat = 'faol'
                              and public._t2_yonalish_munosabat_kalit_v1(case when a.taklif_kompaniya_id = p_kompaniya_id then a.qabul_rol else a.taklif_rol end) = v_kalit), '[]'::jsonb));
end $$;

-- Aloqa jadvaliga yozuv tomonlar domenining o'zida: taklif qabul qilinguncha doira shu yerda kutadi. Yozilmasa — jim o'tmaydi.
create or replace function public._t2_tomon_doira_kut(p_aloqa_id bigint, p_taklif_kompaniya_id bigint, p_doira jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.t2_tomon_aloqa set kutilgan_grantlar = p_doira where id = p_aloqa_id and taklif_kompaniya_id = p_taklif_kompaniya_id and holat = 'taklif';
  if not found then raise exception 'Taklif topilmadi yoki ochiq emas' using errcode = '55000'; end if;
end $$;

-- ───────── 3. Doirali taklif (v1 ustida: bir martalik havola, muddat, limit, idempotentlik o'zgarmaydi) ─────────
create or replace function public.t2_kompaniya_taklif_yarat_v2(
  p_actor_id bigint, p_kompaniya_id bigint, p_shartnoma_tomon_id bigint, p_inn text, p_nom text,
  p_taklif_rol text, p_qabul_rol text, p_muddat_kun integer, p_kod_xesh text, p_obyekt_idlar bigint[], p_shartnoma_id bigint, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_rol text := nullif(btrim(coalesce(p_qabul_rol, '')), ''); v_d jsonb; v_r jsonb; v_men text;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if v_rol is null and p_shartnoma_tomon_id is not null then
    select t.rol into v_rol from public.t2_shartnoma_tomon t where t.id = p_shartnoma_tomon_id and t.kompaniya_id = p_kompaniya_id;
  end if;
  v_d := public._t2_tomon_doira_tuz(p_actor_id, p_kompaniya_id, v_rol, p_obyekt_idlar, p_shartnoma_id);
  if not (v_d->>'ok')::boolean then return v_d; end if;
  v_men := public._t2_tomon_aloqa_rol_kalit(p_taklif_rol);
  if v_men is null then return jsonb_build_object('ok', false, 'code', 'ROL_NOMALUM', 'error', 'Sizning rolingiz ro''yxatda yo''q'); end if;
  v_r := public.t2_kompaniya_taklif_yarat_v1(p_actor_id, p_kompaniya_id, p_shartnoma_tomon_id, p_inn, p_nom, v_men, public._t2_tomon_aloqa_rol_kalit(v_rol), p_muddat_kun, p_kod_xesh, p_operation_id);
  if coalesce((v_r->>'ok')::boolean, false) and not coalesce((v_r->>'takror')::boolean, false) then
    perform public._t2_tomon_doira_kut((v_r->>'id')::bigint, p_kompaniya_id, v_d->'doira');
    v_r := v_r || jsonb_build_object('doira', public._t2_tomon_doira_koruv(v_d->'doira'));
  end if;
  return v_r;
end $$;

-- Tizimda bor hamkorga yangi obyekt/shartnoma ochish: xuddi shu shablon, yangi taklif kerak emas.
create or replace function public.t2_tomon_doira_ber_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aloqa_id bigint, p_obyekt_idlar bigint[], p_shartnoma_id bigint, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_tomon_aloqa; v_d jsonb; v_n jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into a from public.t2_tomon_aloqa where id = p_aloqa_id for update;
  if not found or (a.taklif_kompaniya_id <> p_kompaniya_id and a.qabul_kompaniya_id is distinct from p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Aloqa topilmadi');
  end if;
  if a.holat <> 'faol' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Aloqa faol emas'); end if;
  v_d := public._t2_tomon_doira_tuz(p_actor_id, p_kompaniya_id, case when a.taklif_kompaniya_id = p_kompaniya_id then a.qabul_rol else a.taklif_rol end, p_obyekt_idlar, p_shartnoma_id);
  if not (v_d->>'ok')::boolean then return v_d; end if;
  -- Takror chaqiruv xavfsiz: faol grant/vakolat bo'lsa yangisi yozilmaydi (unikal indeks).
  v_n := public._t2_tomon_doira_qollash(a.id, p_kompaniya_id, v_d->'doira', p_actor_id);
  return jsonb_build_object('ok', true, 'id', a.id) || v_n;
end $$;

-- ───────── 4. Qabul: doira shu tranzaksiyada qo'llanadi (20270203000700 ta'rifi + oxirgi blok) ─────────
create or replace function public._t2_kompaniya_taklif_ulash(p_aloqa_id bigint, p_qabul_kompaniya_id bigint, p_inn text, p_actor_id bigint)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_tomon_aloqa; v_son integer := 0; v_n integer;
begin
  select * into a from public.t2_tomon_aloqa where id = p_aloqa_id for update;
  if not found then return 0; end if;
  update public.t2_tomon_aloqa
     set qabul_kompaniya_id = p_qabul_kompaniya_id, holat = 'faol', havola_holat = 'qabul', javob_actor_id = p_actor_id, javob_vaqti = now(),
         kod_xesh = null, kod_muddati = null, versiya = versiya + 1, yangilandi = now()
   where id = p_aloqa_id;
  if a.shartnoma_tomon_id is not null then
    update public.t2_shartnoma_tomon set tomon_kompaniya_id = p_qabul_kompaniya_id
     where id = a.shartnoma_tomon_id and kompaniya_id = a.taklif_kompaniya_id and tomon_kompaniya_id is null;
    get diagnostics v_n = row_count; v_son := v_son + v_n;
  end if;
  if p_inn is not null then
    update public.t2_shartnoma_tomon set tomon_kompaniya_id = p_qabul_kompaniya_id
     where kompaniya_id = a.taklif_kompaniya_id and tomon_kompaniya_id is null and inn is not null and btrim(inn) = p_inn;
    get diagnostics v_n = row_count; v_son := v_son + v_n;
  end if;
  update public.t2_kontragent set tomon_kompaniya_id = p_qabul_kompaniya_id
   where kompaniya_id = a.taklif_kompaniya_id and tomon_kompaniya_id is null
     and id in (select kontragent_id from public.t2_shartnoma_tomon where kompaniya_id = a.taklif_kompaniya_id and tomon_kompaniya_id = p_qabul_kompaniya_id and kontragent_id is not null);
  -- Taklif doirasi: taklif qilgan kompaniya nomidan, uning actori bilan (iz: t2_tomon_hodisa 'grant').
  if a.kutilgan_grantlar is not null then
    perform public._t2_tomon_doira_qollash(a.id, a.taklif_kompaniya_id, a.kutilgan_grantlar, a.taklif_actor_id);
    update public.t2_tomon_aloqa set kutilgan_grantlar = null where id = a.id;
  end if;
  return v_son;
end $$;

-- Qabul ekrani: «sizga nima ochiladi» (20270203000700 ta'rifi + 'doira').
create or replace function public.t2_kompaniya_taklif_korish_v1(p_actor_id bigint, p_kod_xesh text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_tomon_aloqa; v_xato integer; v_nom text;
begin
  if p_actor_id is null or p_actor_id <= 0 then return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED'); end if;
  if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and coalesce(holat, 'faol') = 'faol') then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  select count(*) into v_xato from public.t2_tomon_hodisa where actor_id = p_actor_id and tur = 'kod_xato' and vaqt > now() - interval '1 hour';
  if v_xato >= 10 then return jsonb_build_object('ok', false, 'code', 'KOP_XATO', 'error', 'Juda ko''p noto''g''ri urinish — bir soatdan keyin qayta urining'); end if;
  select * into a from public.t2_tomon_aloqa
   where p_kod_xesh ~ '^[0-9a-f]{64}$' and kod_xesh = p_kod_xesh and havola_holat = 'ochiq' and holat = 'taklif' and qabul_kompaniya_id is null and kod_muddati > now();
  if not found then
    perform public._t2_tomon_hodisa_yoz(null, null, null, p_actor_id, 'kod_xato', null);
    return jsonb_build_object('ok', false, 'code', 'TAKLIF_RAD', 'error', 'Havola noto''g''ri, muddati tugagan yoki ishlatilgan');
  end if;
  select nom into v_nom from public.t2_kompaniya where id = a.taklif_kompaniya_id;
  return jsonb_build_object('ok', true, 'taklif', jsonb_build_object(
    'taklif_qiluvchi', v_nom, 'qabul_rol', a.qabul_rol, 'taklif_rol', a.taklif_rol, 'qabul_nom', a.qabul_nom, 'qabul_inn', a.qabul_inn,
    'muddat', a.kod_muddati, 'doira', public._t2_tomon_doira_koruv(a.kutilgan_grantlar),
    'ozi_azo', exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = p_actor_id and z.kompaniya_id = a.taklif_kompaniya_id and z.holat = 'faol')));
end $$;

-- ───────── 5. Navbat: hujjat hozir kimda va men nima qila olaman ─────────
create or replace function public._t2_tomon_navbat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_taqdim_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  q public.t2_tomon_taqdim; v_tomon text; v_rol text; v_qrol text; v_tq text; v_ti text; v_vakil bigint; v_kim bigint; v_qadam text; v_amal text;
  v_mening boolean := false; v_sifat boolean; v_qaror boolean; v_kerak boolean;
begin
  select * into q from public.t2_tomon_taqdim where id = p_taqdim_id;
  if not found then return null; end if;
  if public.t2_platforma_superadmin(p_actor_id) then v_rol := 'superadmin';
  else select a.rol into v_rol from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' limit 1; end if;
  if v_rol is null then return null; end if;
  v_tomon := case when q.taqdim_etuvchi_kompaniya_id = p_kompaniya_id then 'yuboruvchi'
                  when q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id then 'qabul'
                  when public._t2_nazorat_vakil_korish(p_kompaniya_id, q.qabul_qiluvchi_kompaniya_id, q.obyekt_id, q.resurs) then 'vakil' end;
  if v_tomon is null then return null; end if;
  v_qaror := public._t2_tomon_rol_ok(v_rol, 'qaror');
  v_sifat := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide');
  select e.qaror, e.izoh into v_tq, v_ti from public.t2_nazorat_qaror e
   where e.taqdim_id = q.id and e.nazorat_turi in ('buyurtmachi_xodimi', 'vakil') order by e.id desc limit 1;

  if q.holat in ('yuborilgan', 'ko_rilmoqda') then
    select case when a.taklif_kompaniya_id = q.qabul_qiluvchi_kompaniya_id then a.taklif_rol else a.qabul_rol end into v_qrol from public.t2_tomon_aloqa a where a.id = q.aloqa_id and a.holat = 'faol';
    if v_qrol is null then
      v_qadam := 'aloqa_yopiq';
    else
      v_kerak := v_qrol not in ('texnadzor', 'inspeksiya') and public._t2_nazorat_texnik_kerak(q.qabul_qiluvchi_kompaniya_id, q.obyekt_id);
      if v_kerak and v_tq is null then
        v_qadam := 'texnik'; v_amal := 'texnik';
        select v.vakil_kompaniya_id into v_vakil from public.t2_tomon_vakolat v join public.t2_tomon_aloqa a on a.id = v.aloqa_id and a.holat = 'faol'
         where v.holat = 'faol' and v.beruvchi_kompaniya_id = q.qabul_qiluvchi_kompaniya_id and v.obyekt_id = q.obyekt_id and q.resurs = any (v.resurslar)
           and 'texnik_qaror' = any (v.amallar) and public._t2_tomon_ruxsat_togri(q.qabul_qiluvchi_kompaniya_id, q.taqdim_etuvchi_kompaniya_id, q.resurs, 'korish', q.obyekt_id)
         order by (v.vakil_kompaniya_id = p_kompaniya_id) desc, v.id limit 1;
        v_kim := coalesce(v_vakil, q.qabul_qiluvchi_kompaniya_id);
        v_mening := case when v_tomon = 'vakil' then v_vakil = p_kompaniya_id and (v_qaror or v_sifat)
                         when v_tomon = 'qabul' then v_sifat and (
                              exists (select 1 from public.t2_nazorat_tayinlash t where t.kompaniya_id = p_kompaniya_id and t.obyekt_id = q.obyekt_id and t.foydalanuvchi_id = p_actor_id and t.holat = 'faol')
                              or (v_vakil is null and not exists (select 1 from public.t2_nazorat_tayinlash t where t.kompaniya_id = p_kompaniya_id and t.obyekt_id = q.obyekt_id and t.holat = 'faol')))
                         else false end;
      else
        v_qadam := 'yakuniy'; v_amal := 'yakuniy'; v_kim := q.qabul_qiluvchi_kompaniya_id;
        v_mening := v_qaror and (v_tomon = 'qabul' or (v_tomon = 'vakil' and exists (
          select 1 from public.t2_tomon_vakolat v join public.t2_tomon_aloqa a on a.id = v.aloqa_id and a.holat = 'faol'
           where v.holat = 'faol' and v.vakil_kompaniya_id = p_kompaniya_id and v.beruvchi_kompaniya_id = q.qabul_qiluvchi_kompaniya_id and v.obyekt_id = q.obyekt_id
             and q.resurs = any (v.resurslar) and 'qaror' = any (v.amallar))));
      end if;
    end if;
  elsif q.holat = 'tuzatish' and not exists (select 1 from public.t2_tomon_taqdim y where y.aloqa_id = q.aloqa_id and y.manba_jadval = q.manba_jadval and y.manba_id = q.manba_id and y.id > q.id) then
    v_qadam := 'tuzatish'; v_amal := 'tuzat'; v_kim := q.taqdim_etuvchi_kompaniya_id;
    v_mening := v_tomon = 'yuboruvchi' and public._t2_tomon_rol_ok(v_rol, 'taqdim');
  else
    v_qadam := 'tugadi';
  end if;
  return jsonb_build_object('tomon', v_tomon, 'qadam', v_qadam, 'amal', case when v_mening then v_amal end, 'mening_navbatim', coalesce(v_mening, false),
    'kutilmoqda_kompaniya_id', v_kim, 'kutilmoqda_nom', (select k.nom from public.t2_kompaniya k where k.id = v_kim),
    'nomidan_nom', case when v_tomon = 'vakil' then (select k.nom from public.t2_kompaniya k where k.id = q.qabul_qiluvchi_kompaniya_id) end,
    'texnik_qaror', v_tq, 'texnik_izoh', v_ti);
end $$;

-- ───────── 6. Hujjat yo'li: bitta hujjat bosqichlari yoki men yuborgan ochiq hujjatlar ─────────
create or replace function public.t2_tomon_yol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_taqdim_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare q public.t2_tomon_taqdim; n jsonb; v_pul boolean; b jsonb := '[]'::jsonb; v_t record; v_f3 bigint; v_tol text; v_vaqt timestamptz; v_r jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  v_pul := public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id);
  if p_taqdim_id is null then
    select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'nom', z.nom, 'resurs', z.resurs, 'oy', z.oy, 'holat', z.holat, 'obyekt_id', z.obyekt_id, 'taqdim_vaqti', z.taqdim_vaqti,
             'obyekt_nom', (select o.nom from public.t2_obyekt o where o.id = z.obyekt_id), 'summa', case when v_pul then z.summa end, 'navbat', z.nb) order by z.id desc), '[]'::jsonb) into v_r
      from (select t.*, public._t2_tomon_navbat_v1(p_actor_id, p_kompaniya_id, t.id) as nb
              from (select x.* from public.t2_tomon_taqdim x where x.taqdim_etuvchi_kompaniya_id = p_kompaniya_id and x.holat in ('yuborilgan', 'ko_rilmoqda', 'tuzatish') order by x.id desc limit 50) t) z
     where z.nb->>'qadam' <> 'tugadi' and (z.obyekt_id is null or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, z.obyekt_id));
    return jsonb_build_object('ok', true, 'qatorlar', v_r);
  end if;

  n := public._t2_tomon_navbat_v1(p_actor_id, p_kompaniya_id, p_taqdim_id);
  if n is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Hujjat topilmadi'); end if;
  select * into q from public.t2_tomon_taqdim where id = p_taqdim_id;
  if q.ichki_otdi is not null then
    b := b || jsonb_build_array(jsonb_build_object('kalit', 'ichki', 'holat', case when q.ichki_otdi then 'bajarildi' else 'kamchilik' end, 'kompaniya', (select nom from public.t2_kompaniya where id = q.taqdim_etuvchi_kompaniya_id),
      'kim', (select f.ism from public.t2_foydalanuvchi f where f.id = q.ichki_actor_id), 'vaqt', q.ichki_vaqt));
  end if;
  b := b || jsonb_build_array(jsonb_build_object('kalit', 'yuborildi', 'holat', 'bajarildi', 'kompaniya', (select nom from public.t2_kompaniya where id = q.taqdim_etuvchi_kompaniya_id),
    'kim', (select f.ism from public.t2_foydalanuvchi f where f.id = q.taqdim_actor_id), 'vaqt', q.taqdim_vaqti, 'izoh', q.taqdim_izoh));
  select e.qaror, e.izoh, e.vaqt, k.nom, f.ism into v_t from public.t2_nazorat_qaror e join public.t2_kompaniya k on k.id = e.kompaniya_id left join public.t2_foydalanuvchi f on f.id = e.actor_id
   where e.taqdim_id = q.id and e.nazorat_turi in ('buyurtmachi_xodimi', 'vakil') order by e.id desc limit 1;
  if found then
    b := b || jsonb_build_array(jsonb_build_object('kalit', 'texnik', 'holat', case when v_t.qaror = 'qabul' then 'bajarildi' else 'kamchilik' end, 'kompaniya', v_t.nom, 'kim', v_t.ism, 'vaqt', v_t.vaqt, 'izoh', v_t.izoh));
  elsif n->>'qadam' = 'texnik' then
    b := b || jsonb_build_array(jsonb_build_object('kalit', 'texnik', 'holat', 'navbatda', 'kompaniya', n->>'kutilmoqda_nom'));
  end if;
  b := b || jsonb_build_array(jsonb_build_object('kalit', 'yakuniy',
    'holat', case when q.holat = 'qabul' then 'bajarildi' when q.holat = 'rad' then 'rad' when q.holat = 'tuzatish' then 'kamchilik' when q.holat = 'qaytarilgan' then 'qaytarildi' when n->>'qadam' = 'yakuniy' then 'navbatda' else 'kutmoqda' end,
    'kompaniya', (select nom from public.t2_kompaniya where id = q.qabul_qiluvchi_kompaniya_id), 'kim', (select f.ism from public.t2_foydalanuvchi f where f.id = q.qaror_actor_id), 'vaqt', q.qaror_vaqti, 'izoh', q.qaror_izoh));
  -- To'lov: faqat F-2, faqat yuboruvchi yoki 'tolov_holati' ochilgan buyurtmachi. Summa emas - faqat holat.
  if q.resurs = 'f2' and q.manba_jadval = 't2_akt' and q.holat not in ('rad', 'qaytarilgan', 'tuzatish')
     and (n->>'tomon' = 'yuboruvchi' or (n->>'tomon' = 'qabul' and public.t2_tomon_ruxsat_bor(p_kompaniya_id, q.taqdim_etuvchi_kompaniya_id, 'tolov_holati', 'korish', q.obyekt_id))) then
    select coalesce(k.forma3_id, (select fa.forma3_id from public.t2_forma3_akt fa where fa.akt_id = k.id order by fa.forma3_id desc limit 1)) into v_f3 from public.t2_akt k where k.id = q.manba_id;
    if v_f3 is not null then
      select t.holat, coalesce(t.qaror_vaqti, t.yaratildi) into v_tol, v_vaqt from public.t2_tomon_tolov t where t.forma3_id = v_f3 and t.holat in ('xabar', 'tasdiqlangan') order by (t.holat = 'tasdiqlangan') desc, t.id desc limit 1;
    end if;
    b := b || jsonb_build_array(jsonb_build_object('kalit', 'tolov', 'vaqt', v_vaqt,
      'holat', case when v_tol = 'tasdiqlangan' then 'bajarildi' when v_tol = 'xabar' then 'xabar' when q.holat <> 'qabul' then 'kutmoqda' when v_f3 is null then 'forma3_kerak' else 'tolov_kutilmoqda' end));
  end if;
  return jsonb_build_object('ok', true, 'taqdim_id', q.id, 'holat', q.holat, 'navbat', n, 'bosqichlar', b);
end $$;

-- ───────── 7. Texnik qaror: vakil a'zosining roli tekshiriladi + buyurtmachiga «navbat sizda» xabari (20261218300000 ta'rifi asosida) ─────────
create or replace function public.t2_nazorat_qaror_v1(p_actor_id bigint, p_kompaniya_id bigint, p_taqdim_id bigint, p_qaror text, p_izoh text)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare q public.t2_tomon_taqdim; v_tur text; v_nomidan bigint; v_id bigint; v_nom text; v_rol text;
begin
  v_rol := public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into q from public.t2_tomon_taqdim where id = p_taqdim_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if p_qaror is null or p_qaror not in ('qabul', 'tuzatish', 'rad') then return jsonb_build_object('ok', false, 'code', 'QAROR_NOTOGRI'); end if;
  if p_qaror <> 'qabul' and length(btrim(coalesce(p_izoh, ''))) < 3 then return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK'); end if;
  if q.holat not in ('yuborilgan', 'ko_rilmoqda') then return jsonb_build_object('ok', false, 'code', 'HOLAT'); end if;
  if q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id then
    if not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide') then
      raise exception 'NAZORAT_RUXSAT_YOQ: texnik qaror uchun quality.decide kerak' using errcode = '42501';
    end if;
    v_tur := 'buyurtmachi_xodimi'; v_nomidan := p_kompaniya_id;
  elsif exists (select 1 from public.t2_tomon_vakolat v join public.t2_tomon_aloqa a on a.id = v.aloqa_id and a.holat = 'faol'
                 where v.holat = 'faol' and v.vakil_kompaniya_id = p_kompaniya_id and v.beruvchi_kompaniya_id = q.qabul_qiluvchi_kompaniya_id and v.obyekt_id = q.obyekt_id
                   and q.resurs = any (v.resurslar) and v.amallar && array['texnik_qaror', 'qaror'])
        and public._t2_tomon_ruxsat_togri(q.qabul_qiluvchi_kompaniya_id, q.taqdim_etuvchi_kompaniya_id, q.resurs, 'korish', q.obyekt_id) then
    if not (public._t2_tomon_rol_ok(v_rol, 'qaror') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide')) then
      raise exception 'NAZORAT_RUXSAT_YOQ: vakil nomidan texnik qaror uchun qaror roli yoki quality.decide kerak' using errcode = '42501';
    end if;
    v_tur := 'vakil'; v_nomidan := q.qabul_qiluvchi_kompaniya_id;
  else
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI');
  end if;
  insert into public.t2_nazorat_qaror (kompaniya_id, nomidan_kompaniya_id, nazorat_turi, resurs, manba_id, taqdim_id, qaror, izoh, actor_id)
  values (p_kompaniya_id, v_nomidan, v_tur, q.resurs, q.manba_id, q.id, p_qaror, nullif(btrim(coalesce(p_izoh, '')), ''), p_actor_id) returning id into v_id;
  select nom into v_nom from public.t2_kompaniya where id = v_nomidan;
  perform public._t2_tomon_hodisa_yoz(q.aloqa_id, q.id, v_nomidan, p_actor_id, 'izoh', 'Texnik nazorat, ' || coalesce(v_nom, '?') || ': ' || p_qaror || coalesce(' - ' || nullif(btrim(coalesce(p_izoh, '')), ''), ''),
    jsonb_build_object('nazorat', 'texnik', 'qaror', p_qaror, 'nazorat_turi', v_tur));
  -- Vakil qaror qildi: yakuniy navbat buyurtmachida (hodisa pudratchiga ketadi, buyurtmachi esa bilmay qolardi).
  if v_tur = 'vakil' then
    perform public.t2_outbox_yoz(p_kompaniya_id, 'nazorat.texnik_qaror', 't2_tomon_taqdim', q.id, jsonb_build_object('taqdim_id', q.id, 'qaror', p_qaror), p_actor_id, null, q.obyekt_id, null, array[q.qabul_qiluvchi_kompaniya_id], '{}'::bigint[]);
  end if;
  return jsonb_build_object('ok', true, 'id', v_id, 'nazorat_turi', v_tur, 'nomidan_kompaniya_id', v_nomidan);
end $fn$;

-- ───────── 8. «Mendan nima kutilyapti»: 20270206000100 ta'rifi + vakil, navbat, tuzatish, to'lov xabari, summa qoidasi ─────────
create or replace function public.t2_kutilmoqda_v1(
  p_kompaniya_id bigint, p_actor_id bigint, p_limit integer default 50, p_offset integer default 0, p_obyekt_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_off integer := least(greatest(coalesce(p_offset, 0), 0), 500);
  v_rol text; v_qaror boolean; v_dala boolean; v_pul boolean; v_boshqar boolean;
  v_qator jsonb; v_jami integer; v_oqilmagan integer;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.read');
  select a.rol into v_rol from public.t2_azolik a
   where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol';
  v_qaror := public.t2_platforma_superadmin(p_actor_id)
             or coalesce(v_rol in ('superadmin','admin','boss','rahbar','director','pto','buyurtmachi','inspektor'), false);
  v_dala := coalesce(v_rol in ('usta','brigadir','haydovchi'), false);
  v_pul := public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id);
  v_boshqar := public.t2_platforma_superadmin(p_actor_id) or coalesce(public._t2_tomon_rol_ok(v_rol, 'boshqarish'), false);

  with ok as (
    select o.entity_jadval, o.entity_id, array_agg(b.id order by b.id) as idlar
      from (select x.id, x.outbox_id from public.t2_bildirishnoma x
             where x.foydalanuvchi_id = p_actor_id and x.oqildi is null
               and (x.kompaniya_id is null or x.kompaniya_id = p_kompaniya_id)
             order by x.id desc limit 500) b
      join public.t2_outbox o on o.id = b.outbox_id
     group by o.entity_jadval, o.entity_id
  ),
  -- Taqdimlar: menga yuborilgan ochiq + vakolatimdagi ochiq + menga tuzatishga qaytgan. Navbat - bitta joyda hisoblanadi.
  tq as (
    select z.*, public._t2_tomon_navbat_v1(p_actor_id, p_kompaniya_id, z.id) as nb from (
      (select t.id, t.obyekt_id, t.nom, t.resurs, t.holat, t.summa, t.taqdim_vaqti as vaqt, t.taqdim_etuvchi_kompaniya_id as kim_id, 'imzo'::text as tur
         from public.t2_tomon_taqdim t
        where t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and t.holat in ('yuborilgan','ko_rilmoqda')
        order by t.taqdim_vaqti desc limit 100)
      union all
      (select distinct t.id, t.obyekt_id, t.nom, t.resurs, t.holat, t.summa, t.taqdim_vaqti, t.taqdim_etuvchi_kompaniya_id, 'imzo'
         from public.t2_tomon_vakolat v
         join public.t2_tomon_aloqa va on va.id = v.aloqa_id and va.holat = 'faol'
         join public.t2_tomon_taqdim t on t.qabul_qiluvchi_kompaniya_id = v.beruvchi_kompaniya_id and t.obyekt_id = v.obyekt_id and t.resurs = any (v.resurslar)
        where v.vakil_kompaniya_id = p_kompaniya_id and v.holat = 'faol' and t.holat in ('yuborilgan','ko_rilmoqda')
        order by t.taqdim_vaqti desc limit 100)
      union all
      (select t.id, t.obyekt_id, t.nom, t.resurs, t.holat, t.summa, coalesce(t.qaror_vaqti, t.yangilandi), t.qabul_qiluvchi_kompaniya_id, 'javob'
         from public.t2_tomon_taqdim t
        where t.taqdim_etuvchi_kompaniya_id = p_kompaniya_id and t.holat = 'tuzatish'
          and (t.obyekt_id is null or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, t.obyekt_id))
        order by t.id desc limit 100)) z
  ),
  u as (
    (select 'tasdiq'::text as tur, 't2_hujjat_zanjir'::text as manba_jadval, z.id as manba_id, z.obyekt_id,
            left(z.sarlavha, 200) as sarlavha, k.nom as kimdan, s.muddat, 'yuborildi'::text as holat,
            case when v_qaror then '["ochish","tasdiqlash","rad","izoh"]'::jsonb else '["ochish"]'::jsonb end as amallar,
            null::numeric as summa, z.yaratildi as yaratilgan, null::jsonb as nb
       from public.t2_hujjat_zanjir_qadam s
       join public.t2_hujjat_zanjir z on z.id = s.zanjir_id and z.holat = 'jarayonda'
       join public.t2_kompaniya k on k.id = z.kompaniya_id
      where s.kompaniya_id = p_kompaniya_id and s.holat = 'navbat'
        and (z.obyekt_id is null or z.kompaniya_id <> p_kompaniya_id or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, z.obyekt_id))
      order by z.id desc limit 100)
    union all
    (select t.tur, 't2_tomon_taqdim', t.id, t.obyekt_id, left(t.nom, 200), k.nom, null::date,
            case when t.holat = 'yuborilgan' then 'yuborildi' else 'korildi' end,
            case when t.nb->>'amal' in ('texnik','yakuniy') then '["ochish","tasdiqlash","rad","izoh"]'::jsonb else '["ochish"]'::jsonb end,
            case when v_pul then t.summa end, t.vaqt, t.nb || jsonb_build_object('resurs', t.resurs)
       from tq t
       join public.t2_kompaniya k on k.id = t.kim_id
      where (t.nb->>'kutilmoqda_kompaniya_id')::bigint = p_kompaniya_id or (t.nb->>'mening_navbatim')::boolean)
    union all
    (select 'tasdiq', 't2_tomon_tolov', t.id, t.obyekt_id, left(coalesce(nullif(btrim(t.hujjat_raqam), ''), '#' || t.id), 200), k.nom, null::date, 'yuborildi',
            '["ochish","tasdiqlash","rad"]'::jsonb, case when v_pul then t.summa end, t.yaratildi,
            jsonb_build_object('amal', 'tolov', 'qadam', 'tolov', 'mening_navbatim', true, 'sana', t.sana)
       from public.t2_tomon_tolov t
       join public.t2_kompaniya k on k.id = t.tolovchi_kompaniya_id
      where v_boshqar and t.oluvchi_kompaniya_id = p_kompaniya_id and t.holat = 'xabar'
      order by t.id desc limit 100)
    union all
    (select 'javob', 't2_tomon_murojaat', r.id, r.obyekt_id, left(r.sarlavha, 200), k.nom, r.muddat, 'yuborildi',
            '["ochish","javob"]'::jsonb, null::numeric, r.yaratildi, null::jsonb
       from public.t2_tomon_murojaat r
       join public.t2_kompaniya k on k.id = r.beruvchi_kompaniya_id
      where r.ijrochi_kompaniya_id = p_kompaniya_id and r.holat = 'ochiq'
      order by r.id desc limit 100)
    union all
    (select 'javob', 't2_xat', x.id, x.obyekt_id, left(x.mavzu, 200), k.nom, x.javob_muddati,
            case when x.holat = 'olindi' then 'korildi' else 'yuborildi' end,
            '["ochish","javob"]'::jsonb, null::numeric, x.yaratildi, null::jsonb
       from public.t2_xat x
       join public.t2_kompaniya k on k.id = x.kompaniya_id
      where x.qabul_kompaniya_id = p_kompaniya_id and x.holat in ('yuborilgan','olindi')
      order by x.id desc limit 100)
    union all
    (select 'javob', 't2_izoh', i.id, null::bigint, left(i.matn, 200), k.nom, null::date, 'yuborildi',
            '["ochish","izoh"]'::jsonb, null::numeric, i.yaratildi, null::jsonb
       from public.t2_izoh i
       join public.t2_kompaniya k on k.id = i.kompaniya_id
      where i.egasi_kompaniya_id = p_kompaniya_id and i.kompaniya_id <> p_kompaniya_id
        and i.holat = 'faol' and i.aloqa_id is not null and i.yaratildi > now() - interval '90 days'
      order by i.id desc limit 100)
    union all
    (select 'yuklash', 't2_topshiriq', t.id, t.obyekt_id, left(t.sarlavha, 200), k.nom, t.muddat,
            case when t.holat = 'berildi' then 'yuborildi' else 'korildi' end,
            case when t.holat = 'berildi' then '["ochish","qabul"]'::jsonb else '["ochish","yuklash"]'::jsonb end,
            null::numeric, t.yaratildi, null::jsonb
       from public.t2_topshiriq t
       join public.t2_kompaniya k on k.id = t.kompaniya_id
      where t.ijrochi_kompaniya_id = p_kompaniya_id
        and t.holat in ('berildi','qabul_qilindi','bajarilmoqda','qaytarildi')
        and (not v_dala or t.ijrochi_foydalanuvchi_id = p_actor_id)
        and (t.obyekt_id is null or t.kompaniya_id <> p_kompaniya_id or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, t.obyekt_id))
      order by t.id desc limit 100)
    union all
    (select 'tasdiq', 't2_topshiriq', t.id, t.obyekt_id, left(t.sarlavha, 200), k.nom, t.muddat, 'yuborildi',
            case when v_qaror then '["ochish","tasdiqlash"]'::jsonb else '["ochish"]'::jsonb end,
            null::numeric, t.yangilandi, null::jsonb
       from public.t2_topshiriq t
       join public.t2_kompaniya k on k.id = t.ijrochi_kompaniya_id
      where t.kompaniya_id = p_kompaniya_id and t.holat = 'bajarildi' and not v_dala
        and (t.obyekt_id is null or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, t.obyekt_id))
      order by t.id desc limit 100)
  ),
  j as (
    select u.*, ok.idlar,
           row_number() over (order by (u.muddat is null), u.muddat, u.summa desc nulls last, u.yaratilgan desc, u.manba_jadval, u.manba_id, u.tur) as rn,
           count(*) over () as jami, count(ok.idlar) over () as oqilmagan
      from u left join ok on ok.entity_jadval = u.manba_jadval and ok.entity_id = u.manba_id
     where p_obyekt_id is null or u.obyekt_id = p_obyekt_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'tur', j.tur, 'manba_jadval', j.manba_jadval, 'manba_id', j.manba_id, 'obyekt_id', j.obyekt_id,
           'obyekt_nom', (select o.nom from public.t2_obyekt o where o.id = j.obyekt_id),
           'sarlavha', j.sarlavha, 'kimdan', j.kimdan, 'muddat', j.muddat, 'holat', j.holat, 'amallar', j.amallar,
           'summa', j.summa, 'yaratilgan', j.yaratilgan, 'kechikkan', j.muddat is not null and j.muddat < current_date, 'navbat', j.nb,
           'oqilmagan', j.idlar is not null, 'bildirishnoma_idlar', coalesce(to_jsonb(j.idlar), '[]'::jsonb)) order by j.rn), '[]'::jsonb),
         coalesce(max(j.jami), 0), coalesce(max(j.oqilmagan), 0)
    into v_qator, v_jami, v_oqilmagan
    from j where j.rn > v_off and j.rn <= v_off + v_lim;
  return jsonb_build_object('ok', true, 'qatorlar', v_qator, 'jami', v_jami, 'oqilmagan', v_oqilmagan);
end $$;
comment on function public.t2_kutilmoqda_v1(bigint, bigint, integer, integer, bigint)
  is 'versiya: texnik. Mendan nima kutilyapti: faqat o''qish; navbat _t2_tomon_navbat_v1 dan, summa narx.read/financial.read bilan.';

-- ───────── 9. Summa qoidasi mavjud o'qish funksiyalarida (matn bo'yicha yamoq; ta'rif nusxalanmaydi) ─────────
do $p$
declare d text; n text;
begin
  d := pg_get_functiondef('public.t2_tomon_taqdimlar_v1(bigint,bigint,text,text,bigint,integer)'::regprocedure);
  if position('_t2_tomon_pul_korinadi' in d) = 0 then
    n := replace(d, '''summa'', q.summa,', '''summa'', case when (select public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id)) then q.summa end,');
    if n = d then raise exception 'taqdimlar: summa langari topilmadi'; end if;
    execute n;
  end if;
  d := pg_get_functiondef('public.t2_tomon_taqdim_tafsilot_v1(bigint,bigint,bigint)'::regprocedure);
  if position('_t2_tomon_pul_korinadi' in d) = 0 then
    n := replace(d, '''summa'', q.summa,', '''summa'', case when (select public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id)) then q.summa end,');
    if n = d then raise exception 'tafsilot: summa langari topilmadi'; end if;
    d := n;
    n := replace(d, '''snapshot'', q.snapshot,', '''snapshot'', case when (select public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id)) then q.snapshot else q.snapshot - ''hujjat_jami'' end,');
    if n = d then raise exception 'tafsilot: snapshot langari topilmadi'; end if;
    d := n;
    n := replace(d, '''narx'', coalesce(aq.certified_unit_price, aq.narx), ''summa'', coalesce(aq.certified_amount, aq.summa)',
      '''narx'', case when (select public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id)) then coalesce(aq.certified_unit_price, aq.narx) end, ''summa'', case when (select public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id)) then coalesce(aq.certified_amount, aq.summa) end');
    if n = d then raise exception 'tafsilot: qator langari topilmadi'; end if;
    execute n;
  end if;
end $p$;

-- ───────── 10. Huquqlar ─────────
revoke all on function public._t2_tomon_doira_kut(bigint, bigint, jsonb), public._t2_tomon_pul_korinadi(bigint, bigint), public._t2_tomon_aloqa_rol_kalit(text), public._t2_tomon_rol_resurslari(text), public._t2_tomon_ochilgan_obyektlar(bigint),
  public._t2_tomon_doira_tuz(bigint, bigint, text, bigint[], bigint), public._t2_tomon_doira_qollash(bigint, bigint, jsonb, bigint), public._t2_tomon_doira_koruv(jsonb),
  public._t2_tomon_navbat_v1(bigint, bigint, bigint), public._t2_kompaniya_taklif_ulash(bigint, bigint, text, bigint),
  public.t2_tomon_doira_variant_v1(bigint, bigint, text), public.t2_kompaniya_taklif_yarat_v2(bigint, bigint, bigint, text, text, text, text, integer, text, bigint[], bigint, uuid),
  public.t2_tomon_doira_ber_v1(bigint, bigint, bigint, bigint[], bigint, uuid), public.t2_tomon_yol_v1(bigint, bigint, bigint),
  public.t2_kompaniya_taklif_korish_v1(bigint, text), public.t2_nazorat_qaror_v1(bigint, bigint, bigint, text, text), public.t2_kutilmoqda_v1(bigint, bigint, integer, integer, bigint)
  from public, anon, authenticated;
grant execute on function public.t2_tomon_doira_variant_v1(bigint, bigint, text), public.t2_kompaniya_taklif_yarat_v2(bigint, bigint, bigint, text, text, text, text, integer, text, bigint[], bigint, uuid),
  public.t2_tomon_doira_ber_v1(bigint, bigint, bigint, bigint[], bigint, uuid), public.t2_tomon_yol_v1(bigint, bigint, bigint),
  public.t2_kompaniya_taklif_korish_v1(bigint, text), public.t2_nazorat_qaror_v1(bigint, bigint, bigint, text, text), public.t2_kutilmoqda_v1(bigint, bigint, integer, integer, bigint)
  to service_role;
commit;
