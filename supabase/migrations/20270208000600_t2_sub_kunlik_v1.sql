-- 20270208000600_t2_sub_kunlik_v1  (Quruvchi S6: subpudratchi / brigada KUNLIK fakti -> sub-akt qoralamasi)
-- Muammo: subpudratchi bosh pudratchining smeta qatoriga yoza olmaydi; t2_usta_fakt_qoralama_v1 faqat O'Z kompaniyasining qatoriga yozadi.
-- Yechim (arzon, DB 498/500 MB): YANGI JADVAL YO'Q. Subpudratchining o'z akt qatori (t2_sub_akt_qator) ga nullable `kunlik jsonb`
--   ustuni qo'shiladi: [{sana, hajm, izoh, actor_id, foto_idlar, operation_id, yozildi}]. Yozuv faqat akt qoralama/tuzatish holatida.
--   * t2_sub_kunlik_yoz_v1      — subpudratchi o'z akt qatoriga kunlik yozuv qo'shadi / o'chiradi (operation_id bo'yicha idempotent);
--   * t2_sub_kunlik_royxat_v1   — ikki tomon (sub va bosh pudratchi) o'qiydi;
--   * t2_sub_akt_kunlikdan_v1   — akt qatori hajmini kunlik yig'indisidan to'ldiradi (faqat qoralama/tuzatish; NULL hajm bo'lsa — rad).
--   * _t2_foto_manba_tekshir    — 'sub_kunlik' manbasi (manba_id = t2_sub_akt_qator.id) aniq tekshiriladi (avval umumiy «boshqa» shoxiga tushardi).
-- t2_foto_dalil.manba_turi CHECK — ro'yxat EMAS, regex (^[a-z][a-z0-9_]{1,30}$): 'sub_kunlik' allaqachon o'tadi, constraint O'ZGARMAYDI.
-- Mavjud qayta ishlatiladi: _t2_sub_azo / _t2_sub_rol_ok (rol), _t2_sub_qarshi_gc (faol aloqa), t2_tomon_ruxsat_bor ('sub_ish' grant),
--   _t2_sub_ishlatilgan (hajm chegarasi), t2_audit_yoz. Fakt/F2/pul bu yerda yozilmaydi — qabul hali ham t2_sub_akt_qaror_v1 orqali.
-- NULL = noma'lum: kunlik hajm NULL bo'lishi mumkin (faqat foto/izoh); yig'indida 0 ga aylantirilmaydi.
-- DB hajmi: yozuv ~200 bayt; 1 qator x 31 kun ~ 6 KB (TOAST siqadi); 50 qator/oy ~ 0.3 MB/oy. Ustun qo'shish — metadata (qayta yozish yo'q).
-- Forward-only: BEGIN/COMMIT yo'q. QO'LLANMAYDI — egasi tasdiqlaydi.

-- 1. Shakl tekshiruvi (immutable, CHECK ichida)
create or replace function public._t2_sub_kunlik_shakl_ok(p jsonb) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select p is null or (
    jsonb_typeof(p) = 'array'
    and jsonb_array_length(p) <= 200
    and octet_length(p::text) <= 65536
    and not exists (
      select 1 from jsonb_array_elements(p) e
       where not (
         jsonb_typeof(e) = 'object'
         and coalesce(e->>'sana', '') ~ '^\d{4}-\d{2}-\d{2}$'
         and coalesce(e->>'operation_id', '') ~ '^[0-9a-fA-F-]{36}$'
         and jsonb_typeof(e->'actor_id') = 'number'
         and (e->'hajm' is null or jsonb_typeof(e->'hajm') = 'null' or (jsonb_typeof(e->'hajm') = 'number' and (e->>'hajm')::numeric > 0))
         and (e->'izoh' is null or jsonb_typeof(e->'izoh') = 'null' or (jsonb_typeof(e->'izoh') = 'string' and length(e->>'izoh') <= 500))
         and (e->'foto_idlar' is null or (jsonb_typeof(e->'foto_idlar') = 'array' and jsonb_array_length(e->'foto_idlar') <= 10))
         and not exists (select 1 from jsonb_object_keys(e) k where k not in ('sana', 'hajm', 'izoh', 'actor_id', 'foto_idlar', 'operation_id', 'yozildi'))
       ))
  )
$$;
comment on function public._t2_sub_kunlik_shakl_ok(jsonb) is 'Sub kunlik jsonb shakli: massiv <=200 yozuv, <=64 KB; yozuv: sana, operation_id, actor_id majburiy; hajm > 0 yoki NULL (noma''lum).';

-- 2. Ustun (nullable, default yo'q -> jadval qayta yozilmaydi)
alter table public.t2_sub_akt_qator add column if not exists kunlik jsonb;
comment on column public.t2_sub_akt_qator.kunlik is 'Subpudratchi kunlik fakti: [{sana, hajm, izoh, actor_id, foto_idlar (t2_document_registry id), operation_id, yozildi}]. NULL = kunlik yozilmagan. Faqat t2_sub_kunlik_yoz_v1 yozadi.';
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.t2_sub_akt_qator'::regclass and conname = 't2_sub_akt_qator_kunlik_shakl') then
    alter table public.t2_sub_akt_qator add constraint t2_sub_akt_qator_kunlik_shakl check (public._t2_sub_kunlik_shakl_ok(kunlik));
  end if;
end $$;

-- 3. Foto manbasi: 'sub_kunlik' aniq tekshiruvi (qolgan shoxlar 20261215100000 dagi bilan AYNAN bir xil)
create or replace function public._t2_foto_manba_tekshir(p_kompaniya_id bigint, p_obyekt_id bigint, p_turi text, p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_qator bigint; v_nom text; v_rid bigint; v_rnom text;
begin
  if p_turi = 'umumiy' then
    return jsonb_build_object('ok', true);
  end if;
  if p_id is null then return jsonb_build_object('ok', false, 'code', 'MANBA_ID_KERAK'); end if;
  if p_turi = 'qator' then
    select q.id, coalesce(nullif(btrim(coalesce(q.kod,'') || ' ' || coalesce(q.nom,'')), ''), '#' || q.id) into v_qator, v_nom
      from public.t2_qator q join public.t2_obyekt o on o.id = q.obyekt_id
     where q.id = p_id and q.obyekt_id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id;
  elsif p_turi = 'fakt' then
    select aq.qator_id, '#' || aq.id into v_qator, v_nom
      from public.t2_akt_qator aq
     where aq.id = p_id and aq.obyekt_id = p_obyekt_id and aq.kompaniya_id = p_kompaniya_id;
    if found then
      select coalesce(nullif(btrim(coalesce(q.kod,'') || ' ' || coalesce(q.nom,'')), ''), v_nom) into v_nom from public.t2_qator q where q.id = v_qator;
    end if;
  elsif p_turi = 'aosr' then
    select coalesce(nullif(btrim(coalesce(a.raqam,'') || ' ' || coalesce(a.ish_nomi,'')), ''), '#' || a.id) into v_nom
      from public.t2_aosr a where a.id = p_id and a.obyekt_id = p_obyekt_id and a.kompaniya_id = p_kompaniya_id;
  elsif p_turi in ('predpisaniya', 'murojaat') then
    select m.sarlavha into v_nom from public.t2_tomon_murojaat m
     where m.id = p_id and (m.beruvchi_kompaniya_id = p_kompaniya_id or m.ijrochi_kompaniya_id = p_kompaniya_id)
       and (m.obyekt_id is null or m.obyekt_id = p_obyekt_id);
  elsif p_turi = 'sub_kunlik' then
    -- manba_id = t2_sub_akt_qator.id; akt shu obyektda va kompaniya akt tomonlaridan biri (bosh pudratchi yoki sub)
    select t.qator_id, 'sub akt #' || s.id || ' / qator #' || l.id into v_qator, v_nom
      from public.t2_sub_akt_qator l
      join public.t2_sub_akt s on s.id = l.sub_akt_id
      join public.t2_sub_topshiriq t on t.id = l.topshiriq_id
     where l.id = p_id and s.obyekt_id = p_obyekt_id and (s.kompaniya_id = p_kompaniya_id or s.sub_kompaniya_id = p_kompaniya_id);
  else
    -- boshqa tomon agentlari (texnadzor, usta, loyihachi, sinov...) o'z ob'ektiga ko'rsatgich: obyekt/kompaniya doirasi yetarli.
    return jsonb_build_object('ok', true, 'manba_nom', null);
  end if;
  if not found then return jsonb_build_object('ok', false, 'code', 'MANBA_TOPILMADI'); end if;
  if v_qator is not null then
    with recursive yol as (
      select q.id, q.ota_id, q.tur, q.nom, 0 as d from public.t2_qator q where q.id = v_qator
      union all
      select p.id, p.ota_id, p.tur, p.nom, y.d + 1 from public.t2_qator p join yol y on p.id = y.ota_id where y.d < 30
    )
    select y.id, y.nom into v_rid, v_rnom from yol y where y.tur = 'rz' order by y.d desc limit 1;
  end if;
  return jsonb_build_object('ok', true, 'manba_nom', v_nom, 'razdel_id', v_rid, 'razdel_nom', v_rnom);
end $$;
revoke all on function public._t2_foto_manba_tekshir(bigint, bigint, text, bigint) from public, anon, authenticated;
comment on function public._t2_foto_manba_tekshir(bigint, bigint, text, bigint) is 'versiya: texnik - foto manbasi ko''rsatgichi (qator id bo''yicha tekshiruv va razdel nomi); smeta summasi/hajmi hisoblanmaydi, eski (faol bo''lmagan) qatorga ham foto bog''lanishi mumkin. sub_kunlik: manba_id = t2_sub_akt_qator.id.';

-- 4. SUBPUDRATCHI: kunlik yozuv qo'shish (yoki p_ochir_operation_id bo'yicha o'chirish). Faqat o'z akt qatoriga, akt qoralama/tuzatish,
--    faol aloqa + 'sub_ish' grant, sana akt oyi ichida. Idempotent: shu qatorda shu operation_id bor bo'lsa — qayta.
create or replace function public.t2_sub_kunlik_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_sub_akt_qator_id bigint, p_sana date, p_hajm numeric,
  p_izoh text, p_foto_idlar jsonb, p_operation_id uuid, p_ochir_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  l public.t2_sub_akt_qator; a public.t2_sub_akt; t public.t2_sub_topshiriq; v_gc bigint; v_k jsonb; v_yozuv jsonb; v_jami numeric; v_bad bigint;
  v_foto jsonb;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'fakt');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into l from public.t2_sub_akt_qator where id = p_sub_akt_qator_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt qatori topilmadi'); end if;
  -- akt qulfi: t2_sub_akt_yubor_v1 ham aktni FOR UPDATE oladi -> yuborish bilan poyga yo'q
  select * into a from public.t2_sub_akt where id = l.sub_akt_id and sub_kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt qatori topilmadi'); end if;
  select * into l from public.t2_sub_akt_qator where id = p_sub_akt_qator_id for update;
  v_k := coalesce(l.kunlik, '[]'::jsonb);
  -- idempotentlik (holatdan oldin: qayta yuborilgan so'rov yuborilgan aktda ham 'qayta' oladi)
  if p_ochir_operation_id is null and exists (select 1 from jsonb_array_elements(v_k) e where e->>'operation_id' = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'id', l.id, 'qayta', true, 'soni', jsonb_array_length(v_k));
  end if;
  if a.holat not in ('qoralama', 'tuzatish') then
    return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Yuborilgan yoki qabul qilingan aktga kunlik yozib bo''lmaydi');
  end if;
  v_gc := public._t2_sub_qarshi_gc(a.aloqa_id, p_kompaniya_id);
  if v_gc is null or v_gc <> a.kompaniya_id then return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Faol subpudrat aloqasi topilmadi'); end if;
  if not public.t2_tomon_ruxsat_bor(p_kompaniya_id, a.kompaniya_id, 'sub_ish', 'korish', a.obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ', 'error', 'Bu obyektdagi ishlar sizga ochilmagan');
  end if;
  select * into t from public.t2_sub_topshiriq where id = l.topshiriq_id;
  if t.holat <> 'faol' then return jsonb_build_object('ok', false, 'code', 'TOPSHIRIQ_BEKOR', 'error', 'Topshiriq bekor qilingan'); end if;

  if p_ochir_operation_id is not null then
    if not exists (select 1 from jsonb_array_elements(v_k) e where e->>'operation_id' = p_ochir_operation_id::text) then
      return jsonb_build_object('ok', true, 'id', l.id, 'qayta', true, 'soni', jsonb_array_length(v_k));
    end if;
    select coalesce(jsonb_agg(e order by ord), '[]'::jsonb) into v_k
      from jsonb_array_elements(v_k) with ordinality x(e, ord) where e->>'operation_id' <> p_ochir_operation_id::text;
    update public.t2_sub_akt_qator set kunlik = case when jsonb_array_length(v_k) = 0 then null else v_k end where id = l.id;
    update public.t2_sub_akt set versiya = versiya + 1, yangilandi = now() where id = a.id;
    return jsonb_build_object('ok', true, 'id', l.id, 'ochirildi', true, 'soni', jsonb_array_length(v_k));
  end if;

  if p_sana is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK', 'error', 'Sana kerak'); end if;
  if p_sana < a.oy or p_sana >= (a.oy + interval '1 month')::date or p_sana > current_date + 1 then
    return jsonb_build_object('ok', false, 'code', 'SANA_OYDAN_TASHQARI', 'error', 'Sana akt oyi ichida va kelajakda bo''lmasligi kerak');
  end if;
  if p_hajm is not null and p_hajm <= 0 then return jsonb_build_object('ok', false, 'code', 'HAJM', 'error', 'Hajm musbat bo''lishi kerak (noma''lum bo''lsa — bo''sh)'); end if;
  if p_hajm is null and nullif(btrim(coalesce(p_izoh, '')), '') is null and coalesce(jsonb_array_length(case when jsonb_typeof(p_foto_idlar) = 'array' then p_foto_idlar end), 0) = 0 then
    return jsonb_build_object('ok', false, 'code', 'BOSH', 'error', 'Hajm, izoh yoki foto kerak');
  end if;
  if p_foto_idlar is not null and (jsonb_typeof(p_foto_idlar) <> 'array' or jsonb_array_length(p_foto_idlar) > 10) then
    return jsonb_build_object('ok', false, 'code', 'FOTO_NOTOGRI', 'error', 'foto_idlar — 10 tagacha hujjat id ro''yxati');
  end if;
  -- foto: subpudratchining O'Z saqlangan foto_dalil hujjati (t2_document_registry), kompaniyalararo hujjat ko'chirilmaydi
  if exists (select 1 from jsonb_array_elements(coalesce(p_foto_idlar, '[]'::jsonb)) e
              where jsonb_typeof(e) <> 'number' or (e #>> '{}') !~ '^\d{1,18}$') then
    return jsonb_build_object('ok', false, 'code', 'FOTO_NOTOGRI', 'error', 'foto_idlar — butun sonlar');
  end if;
  select coalesce(jsonb_agg(distinct (e #>> '{}')::bigint), '[]'::jsonb) into v_foto
    from jsonb_array_elements(coalesce(p_foto_idlar, '[]'::jsonb)) e;
  select (x #>> '{}')::bigint into v_bad from jsonb_array_elements(v_foto) x
   where not exists (select 1 from public.t2_document_registry d where d.id = (x #>> '{}')::bigint and d.kompaniya_id = p_kompaniya_id
                      and d.document_type = 'foto_dalil' and d.canonical_storage_status = 'stored'
                      and (d.obyekt_id is null or d.obyekt_id = a.obyekt_id))
   limit 1;
  if v_bad is not null then
    return jsonb_build_object('ok', false, 'code', 'DALIL_BEGONA', 'error', 'Foto fayli sizning kompaniyangizniki emas yoki hali saqlanmagan', 'foto_id', v_bad);
  end if;
  -- chegarasi: kunlik ma'lum hajmlar yig'indisi topshirilgan hajmning qolgan qismidan oshmaydi (NULL hajm hisobga olinmaydi va 0 emas)
  select sum((e->>'hajm')::numeric) into v_jami from jsonb_array_elements(v_k) e where jsonb_typeof(e->'hajm') = 'number';
  if p_hajm is not null and coalesce(v_jami, 0) + p_hajm > t.hajm - public._t2_sub_ishlatilgan(t.id, a.id) + 0.000001 then
    return jsonb_build_object('ok', false, 'code', 'HAJM_ORTIQ', 'error', 'Kunlik yig''indi topshirilgan hajmdan oshadi',
      'topshirilgan', t.hajm, 'boshqa_aktlarda', public._t2_sub_ishlatilgan(t.id, a.id), 'kunlik_jami', v_jami);
  end if;
  if jsonb_array_length(v_k) >= 200 then return jsonb_build_object('ok', false, 'code', 'KUNLIK_TOLDI', 'error', 'Bir qatorda 200 tadan ortiq kunlik yozuv bo''lmaydi'); end if;

  v_yozuv := jsonb_build_object('sana', p_sana, 'hajm', p_hajm, 'izoh', left(nullif(btrim(coalesce(p_izoh, '')), ''), 500),
    'actor_id', p_actor_id, 'foto_idlar', v_foto, 'operation_id', p_operation_id, 'yozildi', now());
  update public.t2_sub_akt_qator set kunlik = v_k || jsonb_build_array(v_yozuv) where id = l.id;
  update public.t2_sub_akt set versiya = versiya + 1, yangilandi = now() where id = a.id;
  return jsonb_build_object('ok', true, 'id', l.id, 'soni', jsonb_array_length(v_k) + 1);
end $$;

-- 5. IKKI TOMON: akt qatorlari bo'yicha kunlik ro'yxat. Sub: o'z akti + faol grant; bosh pudratchi: o'ziga kelgan akt.
--    kunlik_jami: yozuv yo'q yoki birorta hajm NULL bo'lsa — NULL (noma'lum), 0 emas.
create or replace function public.t2_sub_kunlik_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sub_akt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a public.t2_sub_akt; v jsonb;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into a from public.t2_sub_akt where id = p_sub_akt_id and (sub_kompaniya_id = p_kompaniya_id or kompaniya_id = p_kompaniya_id);
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi'); end if;
  if a.sub_kompaniya_id = p_kompaniya_id and not public.t2_tomon_ruxsat_bor(p_kompaniya_id, a.kompaniya_id, 'sub_ish', 'korish', a.obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ', 'error', 'Bu obyektdagi ishlar sizga ochilmagan');
  end if;
  select coalesce(jsonb_agg(r order by (r->>'tartib')::numeric nulls last, (r->>'id')::bigint), '[]'::jsonb) into v from (
    select jsonb_build_object(
      'id', l.id, 'topshiriq_id', l.topshiriq_id, 'tartib', q.tartib, 'kod', q.kod, 'nom', q.nom, 'birlik', q.birlik,
      'topshirilgan_hajm', t.hajm, 'akt_hajm', l.hajm,
      'kunlik', coalesce((select jsonb_agg(e order by e->>'sana', e->>'yozildi') from jsonb_array_elements(l.kunlik) e), '[]'::jsonb),
      'kunlik_soni', coalesce(jsonb_array_length(l.kunlik), 0),
      'kunlik_nomalum_soni', (select count(*) from jsonb_array_elements(coalesce(l.kunlik, '[]'::jsonb)) e where jsonb_typeof(e->'hajm') is distinct from 'number'),
      -- Bosh sessiya qarori 05.12: hajmsiz kun (faqat foto/izoh) aktga qator bo'lib tushmaydi, dalil bo'lib qoladi; jami faqat hajmli kunlar.
      -- Hajmli kun bo'lmasa jami NULL (noma'lum, 0 emas).
      'kunlik_jami', (select sum((e->>'hajm')::numeric) from jsonb_array_elements(coalesce(l.kunlik, '[]'::jsonb)) e where jsonb_typeof(e->'hajm') = 'number')) as r
      from public.t2_sub_akt_qator l
      join public.t2_sub_topshiriq t on t.id = l.topshiriq_id
      join public.t2_qator q on q.id = t.qator_id
     where l.sub_akt_id = a.id) z;
  return jsonb_build_object('ok', true, 'sub_akt_id', a.id, 'holat', a.holat, 'oy', a.oy, 'obyekt_id', a.obyekt_id,
    'tomon', case when a.sub_kompaniya_id = p_kompaniya_id then 'sub' else 'bosh_pudratchi' end, 'qatorlar', v);
end $$;
comment on function public.t2_sub_kunlik_royxat_v1(bigint, bigint, bigint) is 'versiya: tarix - topshirilgan qator nomi/birligi id bo''yicha (topshiriq qator versiyasiga bog''liq emas); smeta narxi/summasi chiqmaydi.';

-- 6. SUBPUDRATCHI: akt qatori hajmini kunlik yig'indisidan to'ldirish (qoralama). Avval HAMMA tekshiriladi, keyin yoziladi.
--    Kunligi yo'q qator o'zgarmaydi. Hajmsiz kun (faqat foto/izoh) butun aktni rad etmaydi: u kun hajmga qo'shilmaydi (0 deb ham olinmaydi),
--    dalil bo'lib qoladi va javobda «N kun hajmsiz, faqat dalil» ogohlantirishi qaytadi. Faqat hajmsiz kunlari bor qator o'zgarmaydi.
--    Deterministik -> qayta chaqiruv bir xil natija.
create or replace function public.t2_sub_akt_kunlikdan_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sub_akt_id bigint, p_qator_idlar bigint[] default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_sub_akt; v_gc bigint; v_bad jsonb; v_out jsonb; v_n integer; v_hajmsiz integer;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'fakt');
  select * into a from public.t2_sub_akt where id = p_sub_akt_id and sub_kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi'); end if;
  if a.holat not in ('qoralama', 'tuzatish') then
    return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Faqat qoralama yoki tuzatishdagi akt hajmini kunlikdan to''ldirish mumkin');
  end if;
  v_gc := public._t2_sub_qarshi_gc(a.aloqa_id, p_kompaniya_id);
  if v_gc is null or v_gc <> a.kompaniya_id then return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Faol subpudrat aloqasi topilmadi'); end if;
  if not public.t2_tomon_ruxsat_bor(p_kompaniya_id, a.kompaniya_id, 'sub_ish', 'korish', a.obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ', 'error', 'Bu obyektdagi ishlar sizga ochilmagan');
  end if;

  drop table if exists _t2_sub_kunlik_h;
  create temp table _t2_sub_kunlik_h on commit drop as
  select l.id, l.topshiriq_id, l.hajm as eski, t.hajm as t_hajm, t.holat as t_holat,
         coalesce(jsonb_array_length(l.kunlik), 0) as soni,
         (select count(*) from jsonb_array_elements(coalesce(l.kunlik, '[]'::jsonb)) e where jsonb_typeof(e->'hajm') is distinct from 'number') as nomalum,
         (select sum((e->>'hajm')::numeric) from jsonb_array_elements(coalesce(l.kunlik, '[]'::jsonb)) e where jsonb_typeof(e->'hajm') = 'number') as jami,
         public._t2_sub_ishlatilgan(t.id, a.id) as ishlatilgan
    from public.t2_sub_akt_qator l join public.t2_sub_topshiriq t on t.id = l.topshiriq_id
   where l.sub_akt_id = a.id and (p_qator_idlar is null or l.id = any (p_qator_idlar));

  if p_qator_idlar is not null and (select count(*) from _t2_sub_kunlik_h) <> (select count(distinct x) from unnest(p_qator_idlar) x) then
    return jsonb_build_object('ok', false, 'code', 'QATOR_BEGONA', 'error', 'Ba''zi qatorlar bu aktga tegishli emas');
  end if;
  select jsonb_agg(jsonb_build_object('id', z.id, 'sabab', z.sabab)) into v_bad from (
    select h.id,
           case when h.t_holat <> 'faol' then 'TOPSHIRIQ_BEKOR'
                when h.soni = 0 and p_qator_idlar is not null then 'KUNLIK_YOQ'
                when h.soni = 0 then null
                when h.jami is null then null   -- faqat hajmsiz kunlar: qator o'zgarmaydi, ogohlantirishda ko'rinadi
                when h.jami <= 0 then 'KUNLIK_HAJM_YOQ'
                when h.jami > h.t_hajm - h.ishlatilgan + 0.000001 then 'HAJM_ORTIQ'
           end as sabab
      from _t2_sub_kunlik_h h) z
   where z.sabab is not null;
  if v_bad is not null then
    return jsonb_build_object('ok', false, 'code', 'QATOR_NOTOGRI', 'error', 'Ba''zi qatorlarni kunlikdan to''ldirib bo''lmaydi', 'qatorlar', v_bad);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'eski_hajm', h.eski, 'yangi_hajm', h.jami) order by h.id), '[]'::jsonb), count(*)
    into v_out, v_n from _t2_sub_kunlik_h h where h.soni > 0 and h.jami is not null;
  update public.t2_sub_akt_qator l set hajm = h.jami from _t2_sub_kunlik_h h where l.id = h.id and h.soni > 0 and h.jami is not null and l.hajm is distinct from h.jami;
  if v_n > 0 then
    update public.t2_sub_akt set versiya = versiya + 1, yangilandi = now() where id = a.id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'sub_akt_kunlikdan', 'sub_akt', a.obyekt_id,
      format('sub_akt_id=%s qatorlar=%s', a.id, v_n), 'actor:' || p_actor_id, null);
  end if;
  select coalesce(sum(h.nomalum), 0) into v_hajmsiz from _t2_sub_kunlik_h h;
  return jsonb_build_object('ok', true, 'id', a.id, 'yangilandi', v_out,
    'hajmsiz_kunlar', v_hajmsiz,
    'ogohlantirish', case when v_hajmsiz > 0 then format('%s kun hajmsiz, faqat dalil', v_hajmsiz) end,
    'faqat_dalil', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'hajmsiz_kun', h.nomalum) order by h.id), '[]'::jsonb) from _t2_sub_kunlik_h h where h.nomalum > 0),
    'kunliksiz', (select coalesce(jsonb_agg(h.id order by h.id), '[]'::jsonb) from _t2_sub_kunlik_h h where h.soni = 0));
end $$;

-- 7. Ruxsatlar: faqat service_role (BFF), yordamchi hech kimga
revoke all on function public._t2_sub_kunlik_shakl_ok(jsonb) from public, anon, authenticated;
do $$ declare fn text; begin
  foreach fn in array array[
    'public.t2_sub_kunlik_yoz_v1(bigint,bigint,bigint,date,numeric,text,jsonb,uuid,uuid)',
    'public.t2_sub_kunlik_royxat_v1(bigint,bigint,bigint)',
    'public.t2_sub_akt_kunlikdan_v1(bigint,bigint,bigint,bigint[])'] loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to service_role', fn);
  end loop;
end $$;
