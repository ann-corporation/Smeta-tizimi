-- Suhbatdagi hujjat kartasi (F-2, АОСР, zayavka): faqat O'QISH. Suhbat xabarida faqat havola (jadval + id) turadi;
-- nomi, jonli holati va keyingi amali HAR KO'RUVCHINING o'z huquqi bo'yicha shu yerdan olinadi. Huquq qoidasi yangi emas:
-- QR holati bilan bitta manba - _t2_nashr_korish_v1 (kompaniya a'zosi + modul ruxsati + obyekt doirasi; boshqa tomon - yo'l qadami, taqdim, shartnoma buyurtmachisi yoki grant).
-- Ochilmaydigan, begona va mavjud bo'lmagan yozuv BIR XIL javob oladi ({ochiq:false}), summa hech qachon qaytmaydi. Yozuv yo'q, jadval o'zgarmaydi.

-- Bitta havola -> yozuvning yengil holati (qator xeshlari hisoblanmaydi). holat qoidasi _t2_nashr_manba_holat_v1 bilan bir xil (testda solishtiriladi).
create or replace function public._t2_suhbat_hujjat_holat_v1(p_jadval text, p_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case p_jadval
    when 't2_akt' then (select jsonb_build_object('kompaniya_id', a.kompaniya_id, 'obyekt_id', a.obyekt_id, 'shartnoma_id', a.shartnoma_id,
        'holat', case when a.lifecycle_status = 'superseded' then 'almashtirilgan' when a.holat = 'bekor' or a.lifecycle_status = 'cancelled' then 'bekor'
                      when a.holat = 'tasdiqlangan' then 'amalda' else 'qoralama' end,
        'ichki_holat', a.lifecycle_status, 'raqam', nullif(btrim(a.raqam), ''), 'oy', a.oy, 'sana', null, 'nom', null)
      from public.t2_akt a where a.id = p_id and a.tur = 'f2')
    when 't2_aosr' then (select jsonb_build_object('kompaniya_id', o.kompaniya_id, 'obyekt_id', o.obyekt_id, 'shartnoma_id', null,
        'holat', case o.holat when 'bekor' then 'bekor' when 'yangi' then 'qoralama' else 'amalda' end,
        'ichki_holat', o.holat, 'raqam', nullif(btrim(o.raqam), ''), 'oy', null, 'sana', o.sana, 'nom', left(nullif(btrim(o.ish_nomi), ''), 160))
      from public.t2_aosr o where o.id = p_id)
    when 't2_erp_taminot' then (select jsonb_build_object('kompaniya_id', z.kompaniya_id, 'obyekt_id', z.obyekt_id, 'shartnoma_id', null,
        'holat', case when z.status = 'cancelled' then 'bekor' when z.status in ('draft', 'submitted') then 'qoralama' else 'amalda' end,
        'ichki_holat', z.status, 'raqam', null, 'oy', null, 'sana', z.required_date, 'nom', left(nullif(btrim(z.item_text), ''), 160))
      from public.t2_erp_taminot z where z.id = p_id)
  end
$$;

-- Ko'ruvchi uchun karta; huquq yo'q bo'lsa null.
create or replace function public._t2_suhbat_hujjat_karta_v1(p_actor bigint, p_jadval text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m jsonb; n public.t2_nashr; k jsonb; v_egasi boolean; v_kt bigint; v_rol text; v_amal jsonb; v_ochish jsonb; v_bog bigint; v_token text; r record;
begin
  if p_actor is null or p_id is null or p_id <= 0 then return null; end if;
  m := public._t2_suhbat_hujjat_holat_v1(p_jadval, p_id);
  if m is null or m->>'kompaniya_id' is null then return null; end if;
  n.kompaniya_id := (m->>'kompaniya_id')::bigint; n.obyekt_id := (m->>'obyekt_id')::bigint;

  if p_jadval = 't2_erp_taminot' then          -- ichki hujjat: boshqa tomonga ochilmaydi
    if not exists (select 1 from public.t2_azolik z join public.t2_foydalanuvchi u on u.id = z.foydalanuvchi_id and u.holat = 'faol'
                    where z.kompaniya_id = n.kompaniya_id and z.foydalanuvchi_id = p_actor and z.holat = 'faol')
       or not coalesce(public.t2_permission_allowed_v2(n.kompaniya_id, p_actor, 'procurement.read'), false)
       or not coalesce(public._t2_obyekt_doira_ok(p_actor, n.kompaniya_id, n.obyekt_id), false) then return null; end if;
    v_egasi := true; v_kt := n.kompaniya_id;
  else
    if p_jadval = 't2_akt' then                -- bir martalik kod bilan kirgan texnadzor
      select g.id, y.token into v_bog, v_token from public.t2_f2_tekshiruv_bog g join public.t2_nashr y on y.id = g.nashr_id and y.kompaniya_id = n.kompaniya_id
       where g.akt_id = p_id order by g.id desc limit 1;
    end if;
    k := public._t2_nashr_korish_v1(p_actor, n, p_jadval, p_id, m, v_bog);
    if k->>'daraja' is distinct from 'tomon' then return null; end if;
    v_egasi := coalesce((k->>'egasi')::boolean, false); v_kt := (k->>'kompaniya_id')::bigint;
  end if;
  select a.rol into v_rol from public.t2_azolik a where a.kompaniya_id = v_kt and a.foydalanuvchi_id = p_actor and a.holat = 'faol';

  -- Shu odamdan kutilayotgan bitta amal (tartibi va shartlari t2_nashr_holat_v1 dagi kabi); qaror mavjud sahifada chiqariladi
  if p_jadval <> 't2_erp_taminot' then
    select h.id, h.holat into r from public.t2_hujjat_zanjir h
     where h.kompaniya_id = n.kompaniya_id and h.manba_jadval = p_jadval and h.manba_id = p_id and h.holat <> 'bekor'
       and (v_egasi or exists (select 1 from public.t2_hujjat_zanjir_qadam q where q.zanjir_id = h.id and q.kompaniya_id = v_kt)) order by h.id desc limit 1;
    if found then
      if not v_egasi then v_ochish := jsonb_build_object('kalit', 'zanjir', 'id', r.id); end if;
      if r.holat = 'jarayonda' and v_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto', 'buyurtmachi', 'inspektor')
         and exists (select 1 from public.t2_hujjat_zanjir_qadam q where q.zanjir_id = r.id and q.holat = 'navbat' and q.kompaniya_id = v_kt) then
        v_amal := jsonb_build_object('kalit', 'zanjir_qaror', 'id', r.id);
      end if;
    end if;
    if not v_egasi and v_kt is not null then
      select t.id, t.holat into r from public.t2_tomon_taqdim t join public.t2_tomon_aloqa l on l.id = t.aloqa_id and l.holat = 'faol'
       where t.manba_jadval = p_jadval and t.manba_id = p_id and t.taqdim_etuvchi_kompaniya_id = n.kompaniya_id
         and t.qabul_qiluvchi_kompaniya_id = v_kt and t.holat <> 'qaytarilgan' order by t.id desc limit 1;
      if found then
        v_ochish := jsonb_build_object('kalit', 'taqdim', 'id', r.id);
        if v_amal is null and r.holat in ('yuborilgan', 'ko_rilmoqda') and v_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto', 'buyurtmachi', 'inspektor') then
          v_amal := jsonb_build_object('kalit', 'taqdim_qaror', 'id', r.id);
        end if;
      end if;
    end if;
  end if;
  if v_bog is not null and not v_egasi and public._t2_f2_tekshiruv_rol_v1(p_actor, v_bog) = 'tekshiruvchi' then
    v_ochish := coalesce(v_ochish, jsonb_build_object('kalit', 'tekshiruv', 'token', v_token));
    if v_amal is null and m->>'holat' in ('amalda', 'qoralama')
       and not exists (select 1 from public.t2_f2_tekshiruv t where t.bog_id = v_bog and t.tekshiruvchi_id = p_actor and t.holat <> 'qoralama') then
      v_amal := jsonb_build_object('kalit', 'f2_tekshir', 'token', v_token);
    end if;
  end if;
  if v_amal is null and v_egasi then
    if p_jadval = 't2_akt' then
      if m->>'ichki_holat' in ('draft', 'rejected') and public.t2_permission_allowed_v2(n.kompaniya_id, p_actor, 'f2.prepare') then v_amal := '{"kalit":"f2_yakunla"}'::jsonb;
      elsif m->>'ichki_holat' in ('submitted', 'checked') and public.t2_permission_allowed_v2(n.kompaniya_id, p_actor, 'f2.approve') then v_amal := '{"kalit":"f2_tasdiqla"}'::jsonb; end if;
    elsif p_jadval = 't2_aosr' and m->>'holat' = 'qoralama' and public.t2_permission_allowed_v2(n.kompaniya_id, p_actor, 'document.write') then v_amal := '{"kalit":"aosr_yakunla"}'::jsonb;
    elsif p_jadval = 't2_erp_taminot' and m->>'ichki_holat' = 'submitted' and public.t2_permission_allowed_v2(n.kompaniya_id, p_actor, 'procurement.approve') then v_amal := '{"kalit":"zayavka_tasdiqla"}'::jsonb; end if;
  end if;

  return jsonb_build_object('jadval', p_jadval, 'id', p_id, 'ochiq', true, 'egasi', v_egasi, 'kompaniya_id', n.kompaniya_id,
    'kompaniya', (select c.nom from public.t2_kompaniya c where c.id = n.kompaniya_id),
    'obyekt_id', case when v_egasi then n.obyekt_id end, 'obyekt', (select o.nom from public.t2_obyekt o where o.id = n.obyekt_id),
    'raqam', m->'raqam', 'nom', m->'nom', 'oy', m->'oy', 'sana', m->'sana', 'holat', m->'holat', 'ichki_holat', m->'ichki_holat', 'amal', v_amal, 'ochish', v_ochish);
end $$;

-- Ko'rinib turgan kartalar bir so'rovda (50 tagacha). p_havolalar: [{"jadval":"t2_akt","id":1}, ...]
create or replace function public.t2_suhbat_hujjat_karta_v1(p_actor_id bigint, p_havolalar jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb := '[]'::jsonb; x record;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi u where u.id = p_actor_id and u.holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  if jsonb_typeof(p_havolalar) is distinct from 'array' or jsonb_array_length(p_havolalar) not between 1 and 50 then return jsonb_build_object('ok', false, 'code', 'NOTOGRI_SOROV'); end if;
  for x in select distinct e->>'jadval' as j, case when e->>'id' ~ '^[1-9][0-9]{0,15}$' then (e->>'id')::bigint end as i from jsonb_array_elements(p_havolalar) e loop
    if x.j is null or x.i is null or x.j not in ('t2_akt', 't2_aosr', 't2_erp_taminot') then return jsonb_build_object('ok', false, 'code', 'NOTOGRI_SOROV'); end if;
    v := v || jsonb_build_array(coalesce(public._t2_suhbat_hujjat_karta_v1(p_actor_id, x.j, x.i), jsonb_build_object('jadval', x.j, 'id', x.i, 'ochiq', false)));
  end loop;
  return jsonb_build_object('ok', true, 'kartalar', v);
end $$;

-- Biriktirish uchun tanlov: aktorning O'Z kompaniyasidagi so'nggi hujjatlar (raqami/nomi/obyekti bo'yicha qidiruv). Ko'ra olmaydigani chiqmaydi.
create or replace function public.t2_suhbat_hujjat_tanla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_jadval text, p_soz text default null, p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_soz text := lower(btrim(left(coalesce(p_soz, ''), 60))); v_n integer := least(greatest(coalesce(p_limit, 20), 1), 30); v_ids bigint[]; v jsonb; v_perm text;
begin
  v_perm := case p_jadval when 't2_akt' then 'f2.read' when 't2_aosr' then 'document.read' when 't2_erp_taminot' then 'procurement.read' end;
  if v_perm is null then return jsonb_build_object('ok', false, 'code', 'NOTOGRI_SOROV'); end if;
  if p_actor_id is null or p_kompaniya_id is null
     or not exists (select 1 from public.t2_azolik z join public.t2_foydalanuvchi u on u.id = z.foydalanuvchi_id and u.holat = 'faol'
                     where z.kompaniya_id = p_kompaniya_id and z.foydalanuvchi_id = p_actor_id and z.holat = 'faol')
     or not coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, v_perm), false) then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  -- Avval ko'rinadigan obyektlar (qatorlar emas), keyin eng yangi N ta yozuv
  with ob as (select o.id, lower(o.nom) as nom from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)),
  h as (
    select a.id, lower(coalesce(a.raqam, '')) as matn, ob.nom from public.t2_akt a join ob on ob.id = a.obyekt_id
      where p_jadval = 't2_akt' and a.kompaniya_id = p_kompaniya_id and a.tur = 'f2' and a.holat <> 'bekor'
    union all
    select a.id, lower(coalesce(a.raqam, '') || ' ' || coalesce(a.ish_nomi, '')), ob.nom from public.t2_aosr a join ob on ob.id = a.obyekt_id
      where p_jadval = 't2_aosr' and a.kompaniya_id = p_kompaniya_id and a.holat <> 'bekor'
    union all
    select a.id, lower(coalesce(a.item_text, '')), ob.nom from public.t2_erp_taminot a join ob on ob.id = a.obyekt_id
      where p_jadval = 't2_erp_taminot' and a.kompaniya_id = p_kompaniya_id and a.status not in ('cancelled', 'closed'))
  select array_agg(t.id order by t.id desc) into v_ids from (select h.id from h where v_soz = '' or position(v_soz in h.matn) > 0 or position(v_soz in h.nom) > 0 order by h.id desc limit v_n) t;
  select coalesce(jsonb_agg(c.k order by c.o), '[]'::jsonb) into v
    from (select public._t2_suhbat_hujjat_karta_v1(p_actor_id, p_jadval, i.id) as k, i.o from unnest(v_ids) with ordinality i(id, o)) c where c.k is not null;
  return jsonb_build_object('ok', true, 'royxat', v);
end $$;

revoke all on function public._t2_suhbat_hujjat_holat_v1(text, bigint) from public, anon, authenticated, service_role;
revoke all on function public._t2_suhbat_hujjat_karta_v1(bigint, text, bigint) from public, anon, authenticated, service_role;
revoke all on function public.t2_suhbat_hujjat_karta_v1(bigint, jsonb) from public, anon, authenticated;
revoke all on function public.t2_suhbat_hujjat_tanla_v1(bigint, bigint, text, text, integer) from public, anon, authenticated;
grant execute on function public.t2_suhbat_hujjat_karta_v1(bigint, jsonb) to service_role;
grant execute on function public.t2_suhbat_hujjat_tanla_v1(bigint, bigint, text, text, integer) to service_role;
comment on function public.t2_suhbat_hujjat_karta_v1(bigint, jsonb) is 'Suhbatdagi hujjat kartalari: nomi, holati, keyingi amal - ko''ruvchi huquqi bo''yicha. versiya: texnik';
comment on function public.t2_suhbat_hujjat_tanla_v1(bigint, bigint, text, text, integer) is 'Suhbatga biriktirish uchun hujjat tanlash (o''z kompaniyasi). versiya: texnik';
