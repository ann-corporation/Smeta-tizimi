-- BUYURTMACHIGA KUNLIK HISOBOT YETIB BORADI.
-- OLDIN: «Buyurtmachiga kunlik hisobot» faqat pudratchining o'zida saqlanardi, buyurtmachi uni hech qayerda ko'rmasdi.
-- ENDI: (1) rahbar «Tomonlar bilan aloqa»da obyekt bo'yicha «Kunlik hisobot» ko'rinishini ochadi (yangi katalog yozuvi; hech kimga o'zidan o'zi OCHILMAYDI, shablonga qo'shilmagan);
--   (2) prorab saqlangan hisobotni «Buyurtmachiga yuborish» bilan yuboradi; (3) buyurtmachi (yoki uning vakili) faqat YUBORILGAN hisobotni ko'radi.
-- Buyurtmachiga ketadi: ishlar va hajmlar, odam soni va odam-soat (1-, 2-brigada bo'yicha son), texnika turi, reysi va soati, to'xtalish soati, foto soni.
-- KETMAYDI: ishchilarning ismi va kelmaganlik sababi, to'xtalishda kim aybdorligi, material so'rovlari, ichki izoh, narx va QO'LDA YOZILGAN HAR QANDAY MATN: brigada nomi ("Karimov brigadasi"),
--   mashina nomi va raqami, smetada yo'q ishning nomi (ichida telefon yoki summa bo'lishi mumkin). Ish nomi, shifri va birligi faqat asl smeta qatoridan olinadi.
-- Tashqi ko'rinish yuborish paytida yasalib `tashqi` ga muzlatiladi: buyurtmachi aynan nimani olgani o'zgarmaydi. Kimga ketgani `oluvchilar` da: keyin ulangan kompaniya eski hisobotni ko'rmaydi.
-- Shu kompaniyaga faqat ko'rish uchun qo'shilgan tashqi odam (buyurtmachi, kuzatuvchi, pudratchi: hech narsa yozmaydi va hr.read yo'q) ichki hisobot, davomat, brigada va to'xtalishlarni o'qimaydi.
begin;
set local lock_timeout = '3s';

alter table public.t2_maydon_kunlik_hisobot add column if not exists yuborildi timestamptz;
alter table public.t2_maydon_kunlik_hisobot add column if not exists yubordi_actor_id bigint;
alter table public.t2_maydon_kunlik_hisobot add column if not exists oluvchilar bigint[];
alter table public.t2_maydon_kunlik_hisobot add column if not exists tashqi jsonb;
create index if not exists t2_maydon_kunlik_hisobot_yuborilgan_idx on public.t2_maydon_kunlik_hisobot (sana, kompaniya_id, obyekt_id) where yuborildi is not null;

insert into public.t2_tomon_resurs (kalit, nom, nom_ru, guruh, amallar, taqdim_mumkin, faol, tartib, izoh)
values ('kunlik_hisobot', 'Kunlik hisobot (yuborilgani)', U&'\0415\0436\0435\0434\043D\0435\0432\043D\044B\0439 \043E\0442\0447\0451\0442 (\043E\0442\043F\0440\0430\0432\043B\0435\043D\043D\044B\0439)', 'nazorat', array['korish'], false, true, 56,
        'Prorab yuborgan kunlik hisobotlar: ishlar, hajm, odam soni, texnika, to''xtalish soati. Ism, sabab, narx va ichki izoh ko''rinmaydi.')
on conflict (kalit) do update set faol = true, amallar = excluded.amallar, izoh = excluded.izoh;

-- Hisobotni hozir kim ko'ra oladi: [{id, nom}].
create or replace function public._t2_maydon_hisobot_oluvchilar_v1(p_kompaniya_id bigint, p_obyekt_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'nom', k.nom) order by k.nom, k.id), '[]'::jsonb) from public.t2_kompaniya k
   where k.id in (select case when a.taklif_kompaniya_id = p_kompaniya_id then a.qabul_kompaniya_id else a.taklif_kompaniya_id end
                    from public.t2_tomon_aloqa a where a.holat = 'faol' and p_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id))
     and coalesce(public.t2_tomon_ruxsat_bor(k.id, p_kompaniya_id, 'kunlik_hisobot', 'korish', p_obyekt_id), false) $$;

-- Tashqi ko'rinish: faqat son va lug'atdagi yoki asl smetadagi matn. Tanilmagan matn - null (ekran «Smetada yo'q ish» deydi), hajm baribir ko'rinadi.
create or replace function public._t2_maydon_hisobot_tashqi_v1(p_hisobot_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with h as (select x.* from public.t2_maydon_kunlik_hisobot x where x.id = p_hisobot_id),
  -- versiya: texnik - hisobot kunidagi nom keyin almashgan qatorda ham bo'lishi mumkin; pul o'qilmaydi.
  asl as (select q.id, q.kod, q.nom, q.birlik, q.versiya_holat from public.t2_qator q join h on h.obyekt_id = q.obyekt_id where q.tur = 'bl' and not coalesce(q.qoshimcha, false) and q.change_type is null),
  ish as (select x.n, x.e, s.kod, s.nom, s.birlik from h cross join lateral jsonb_array_elements(h.tarkib->'fakt') with ordinality x(e, n)
    left join lateral (select a.* from asl a where a.nom = x.e->>'nom' order by (a.kod is not distinct from x.e->>'kod') desc, (a.versiya_holat = 'faol') desc, a.id limit 1) s on true),
  tex as (select x.n, coalesce((select m.turi from public.t2_tr_mashina m where m.kompaniya_id = h.kompaniya_id and case when x.e->>'raqam' is not null then m.davlat_raqami = x.e->>'raqam' else m.nomi = x.e->>'nom' end order by m.id limit 1), 'boshqa') as tur,
      case when jsonb_typeof(x.e->'reys') = 'number' then x.e->'reys' end as reys, case when jsonb_typeof(x.e->'soat') = 'number' then x.e->'soat' end as soat
    from h cross join lateral jsonb_array_elements(h.tarkib->'texnika') with ordinality x(e, n)),
  odam as (select e->>'brigada' as brigada, (e->>'soat')::numeric as soat from h cross join lateral jsonb_array_elements(h.tarkib->'odamlar') e)
  select jsonb_build_object(
    -- Tabel to'ldirilmagan kun: odam soni noma'lum (null), 0 emas.
    'odam_soni', (select case when count(*) > 0 then count(*) filter (where o.soat > 0) end from odam o),
    'odam_soat', (select sum(o.soat) filter (where o.soat > 0) from odam o),
    'brigadalar', (select coalesce(jsonb_agg(jsonb_build_object('tartib', z.tartib, 'soni', z.soni) order by z.tartib), '[]'::jsonb) from (
        select row_number() over (order by count(*) desc, o.brigada) as tartib, count(*) as soni from odam o where o.soat > 0 and o.brigada is not null group by o.brigada) z),
    'ishlar', (select coalesce(jsonb_agg(jsonb_build_object('kod', i.kod, 'nom', i.nom, 'birlik', coalesce(i.birlik, (select a.birlik from asl a where a.birlik = i.e->>'birlik' limit 1)),
        'hajm', case when jsonb_typeof(i.e->'hajm') = 'number' then i.e->'hajm' end) order by i.n), '[]'::jsonb) from ish i),
    'texnika', (select coalesce(jsonb_agg(jsonb_build_object('tur', t.tur, 'reys', t.reys, 'soat', t.soat) order by t.n), '[]'::jsonb) from tex t),
    'prostoy_soat', (select sum((e->>'soat')::numeric) from jsonb_array_elements(h.tarkib->'prostoy') e),
    'foto_soni', case when jsonb_typeof(h.tarkib->'foto_soni') = 'number' then h.tarkib->'foto_soni' end) from h $$;

create or replace function public.t2_maydon_hisobot_yubor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_hisobot_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; h public.t2_maydon_kunlik_hisobot; v_kim jsonb; v_id bigint[]; v_nom jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  v_prev := public._t2_maydon_takror(p_kompaniya_id, p_operation_id, 'hisobot_yubor');
  if v_prev is not null then return case when (v_prev->>'id')::bigint = p_hisobot_id then v_prev else jsonb_build_object('ok', false, 'code', 'OPERATION_ID_ZIDDIYAT') end; end if;
  select * into h from public.t2_maydon_kunlik_hisobot x where x.id = p_hisobot_id and x.kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, h.obyekt_id), false) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA'); end if;
  if exists (select 1 from public.t2_maydon_kunlik_hisobot x where x.kompaniya_id = h.kompaniya_id and x.obyekt_id = h.obyekt_id and x.sana = h.sana and x.versiya > h.versiya) then
    return jsonb_build_object('ok', false, 'code', 'HISOBOT_ESKI');
  end if;
  v_kim := public._t2_maydon_hisobot_oluvchilar_v1(p_kompaniya_id, h.obyekt_id);
  if jsonb_array_length(v_kim) = 0 then return jsonb_build_object('ok', false, 'code', 'OLUVCHI_YOQ'); end if;
  select array_agg((x->>'id')::bigint order by x->>'nom'), jsonb_agg(x->'nom' order by x->>'nom') into v_id, v_nom from jsonb_array_elements(v_kim) x;
  if h.yuborildi is null or not h.oluvchilar @> v_id then -- birinchi marta yoki yangi oluvchi qo'shilgan
    update public.t2_maydon_kunlik_hisobot set yuborildi = coalesce(yuborildi, now()), yubordi_actor_id = coalesce(yubordi_actor_id, p_actor_id),
        tashqi = coalesce(tashqi, public._t2_maydon_hisobot_tashqi_v1(id)), oluvchilar = (select array_agg(distinct u) from unnest(coalesce(oluvchilar, '{}'::bigint[]) || v_id) u)
      where id = h.id returning * into h;
    perform public.t2_audit_yoz(p_kompaniya_id, 'maydon_hisobot_yuborildi', 'maydon', h.obyekt_id,
      format('hisobot=%s; raqam=%s; versiya=%s; sana=%s; oluvchilar=%s; actor_id=%s', h.id, h.raqam, h.versiya, h.sana, array_to_string(h.oluvchilar, ','), p_actor_id), 'actor:' || p_actor_id, null);
  end if;
  return public._t2_maydon_jurnal(p_kompaniya_id, p_operation_id, 'hisobot_yubor', p_actor_id, jsonb_build_object('ok', true, 'id', h.id, 'yuborildi', h.yuborildi, 'oluvchilar', v_nom));
end $$;

-- Qarshi tomon o'qishi: so'rovda begona obyekt raqami YO'Q - faqat o'z kompaniyasi va oy; nimaga ruxsat borini baza topadi.
create or replace function public.t2_tomon_kunlik_hisobot_v1(p_kompaniya_id bigint, p_actor_id bigint, p_oy text default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; v_dan date;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'object.read');
  if p_oy is not null and p_oy !~ '^\d{4}-(0[1-9]|1[0-2])$' then return jsonb_build_object('ok', false, 'code', 'OY_NOTOGRI'); end if;
  v_dan := coalesce(to_date(p_oy || '-01', 'YYYY-MM-DD'), date_trunc('month', now() at time zone 'Asia/Tashkent')::date);
  with yub as materialized (select x.* from public.t2_maydon_kunlik_hisobot x
      where x.yuborildi is not null and x.sana >= v_dan and x.sana < (v_dan + interval '1 month')::date and x.kompaniya_id <> p_kompaniya_id and p_kompaniya_id = any(x.oluvchilar)),
  -- Yuborilgani yetmaydi: ruxsat hozir ham ochiq bo'lsin.
  ochiq as (select * from (select distinct y.kompaniya_id, y.obyekt_id from yub y) j where coalesce(public.t2_tomon_ruxsat_bor(p_kompaniya_id, j.kompaniya_id, 'kunlik_hisobot', 'korish', j.obyekt_id), false)),
  oxirgi as (select distinct on (y.obyekt_id, y.sana) y.* from yub y join ochiq o on o.kompaniya_id = y.kompaniya_id and o.obyekt_id = y.obyekt_id order by y.obyekt_id, y.sana, y.versiya desc)
  select coalesce(jsonb_agg(h.tashqi || jsonb_build_object('id', h.id, 'obyekt_id', h.obyekt_id, 'obyekt', o.nom, 'beruvchi', k.nom, 'sana', h.sana, 'raqam', h.raqam, 'versiya', h.versiya, 'yuborildi', h.yuborildi)
      order by h.sana desc, o.nom, h.id), '[]'::jsonb)
    into v from oxirgi h join public.t2_obyekt o on o.id = h.obyekt_id join public.t2_kompaniya k on k.id = h.kompaniya_id;
  return jsonb_build_object('ok', true, 'oy', to_char(v_dan, 'YYYY-MM'), 'hisobotlar', v);
end $$;

-- Kompaniyaga faqat ko'rish uchun qo'shilgan tashqi odam: hech qanday yozish huquqi va hr.read yo'q (rollar: buyurtmachi, kuzatuvchi, pudratchi). Rahbar va direktorda hr.read bor.
create or replace function public._t2_maydon_tashqi_odam_v1(p_kompaniya_id bigint, p_actor_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select not public.t2_platforma_superadmin(p_actor_id) and not exists (select 1 from public.t2_azolik a cross join lateral unnest(public.t2_azolik_permissions_v2(a.id)) r(x)
    where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' and (r.x = 'hr.read' or r.x not like '%.read')) $$;

-- Pudratchining o'z ro'yxatida yuborilgan-yuborilmagani ko'rinsin; tashqi odam ichki yozuvlarni o'qimasin.
do $p$
declare d text := pg_get_functiondef('public.t2_maydon_ol_v1(bigint,bigint,text,jsonb)'::regprocedure); l text; b constant text := $l$'fakt.read');$l$;
begin
  if position('/*KHY*/' in d) = 0 then
    foreach l in array array[$l$'versiya', h.versiya, 'yaratildi', h.yaratildi$l$, $l$'tarkib', h.tarkib, 'yaratildi', h.yaratildi$l$] loop
      if (length(d) - length(replace(d, l, ''))) / length(l) <> 1 then raise exception 'KHY langari bitta emas: %', l; end if;
      d := replace(d, l, l || $l$/*KHY*/, 'yuborildi', h.yuborildi/*/KHY*/$l$);
    end loop;
    if (length(d) - length(replace(d, b, ''))) / length(b) <> 1 then raise exception 'KHY langari bitta emas: %', b; end if;
    d := replace(d, b, b || $l$/*KHY*/
  if p_bolim in ('hisobotlar', 'hisobot', 'davomat', 'brigadalar', 'prostoy', 'naryad_imzo') and public._t2_maydon_tashqi_odam_v1(p_kompaniya_id, p_actor_id) then
    return jsonb_build_object('ok', false, 'code', 'ICHKI_YOZUV', 'error', 'Bu yozuvda ishchilar ismi va ichki izohlar bor: uni faqat kompaniyaning o‘z xodimlari ko‘radi.');
  end if;/*/KHY*/$l$);
    execute d;
  end if;
end $p$;

revoke all on function public._t2_maydon_hisobot_tashqi_v1(bigint) from public, anon, authenticated;
revoke all on function public._t2_maydon_tashqi_odam_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public._t2_maydon_hisobot_tashqi_v1(bigint) to service_role;
grant execute on function public._t2_maydon_tashqi_odam_v1(bigint, bigint) to service_role;
revoke all on function public._t2_maydon_hisobot_oluvchilar_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_maydon_hisobot_yubor_v1(bigint, bigint, uuid, bigint) from public, anon, authenticated;
revoke all on function public.t2_tomon_kunlik_hisobot_v1(bigint, bigint, text) from public, anon, authenticated;
grant execute on function public._t2_maydon_hisobot_oluvchilar_v1(bigint, bigint) to service_role;
grant execute on function public.t2_maydon_hisobot_yubor_v1(bigint, bigint, uuid, bigint) to service_role;
grant execute on function public.t2_tomon_kunlik_hisobot_v1(bigint, bigint, text) to service_role;
commit;
