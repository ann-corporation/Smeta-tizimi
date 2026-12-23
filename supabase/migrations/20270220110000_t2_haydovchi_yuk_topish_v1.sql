-- 20270220110000_t2_haydovchi_yuk_topish_v1
-- Haydovchi yo'li (docs/HAYDOVCHI_YOLI.md): begona haydovchi yukni topgach ikki narsani ko'rmasdi — yuk egasi kimligi va o'z taklifining taqdiri.
-- A qism — uchta YANGI funksiya (narx, komissiya, qabul qoidalari o'zgarmaydi). B qism — ikki tomonlama yulduzcha baho (mavjud t2_yb_baho kengayadi):
--  1) t2_yb_p5_yuk_egalari_v1  — ko'rinib turgan yuklarning egasi: kompaniya nomi, STIR tasdig'i, yakunlangan reyslar soni, haydovchilar bahosi. Rekvizit, telefon, smeta BERILMAYDI.
--  2) t2_yb_p5_takliflarim_v1  — haydovchining oxirgi takliflari va natijasi (rad, boshqa haydovchi olgan, qarshi narx ham). Faqat o'ziniki.
--  3) t2_yb_p5_taklif_javob_v1 — yuk egasining qarshi narxini qabul qilish yoki o'z taklifini qaytarib olish. Ish mavjud t2_yb_taklif_ber_v1 da;
--     bu yerda faqat P2 dagi ikki to'siq (o'z yuki, navbat boshqada) qabuldan oldin qo'llanadi.
-- Tashqi foydalanuvchi: kompaniya a'zoligi talab qilinmaydi; faqat o'z tashuvchi profili orqali. Faqat service_role.

-- ───────────── B. Ikki tomonlama baho: jadval va ichki qoidalar ─────────────
-- Qoidalar (docs/HAYDOVCHI_YOLI.md «Baholash»): faqat reys tomonlari; tugagan reys yoki QARSHI tomon bekor qilgan reys; tugaganidan 14 kun ichida; reysga tomonidan bitta;
-- 1 soat tahrir (qarshi tomon baholagan zahoti yopiladi); ikkalasi baholaguncha yoki 14 kun o'tguncha hech kimga ko'rinmaydi va o'rtachaga kirmaydi;
-- 1–3 yulduzga sabab shart; o'z kompaniyasi reysi baholanmaydi; moderator sababi bilan bekor qiladi. Bahoning OQIBATI (chegara, tartib) bu yerda YO'Q — egasi qarori.
alter table public.t2_yb_baho
  add column if not exists sabablar text[] not null default '{}',
  add column if not exists kimga_id bigint references public.t2_foydalanuvchi(id),
  add column if not exists kimga_kompaniya_id bigint references public.t2_kompaniya(id) on delete set null,
  add column if not exists ochilish_vaqt timestamptz,
  add column if not exists tahrir_vaqt timestamptz,
  add column if not exists bekor_vaqt timestamptz,
  add column if not exists bekor_kim bigint references public.t2_foydalanuvchi(id),
  add column if not exists bekor_sabab text;
-- kimga_id — baho olgan ODAMNING hisobi: ikki hisob birlashtirilsa baho ham ko'chadi. Eski baholar (ochilish_vaqt null) avvalgidek ochiq.
update public.t2_yb_baho h set
  kimga_id = case when h.kimdan_turi = 'ega' then coalesce((to_jsonb(b) ->> 'haydovchi_id')::bigint, t.foydalanuvchi_id) else y.yaratuvchi_id end,
  kimga_kompaniya_id = case when h.kimdan_turi = 'ega' then t.kompaniya_id else y.kompaniya_id end
from public.t2_yb_bron b join public.t2_yb_tashuvchi t on t.id = b.tashuvchi_id join public.t2_yb_yuk y on y.id = b.yuk_id
where b.id = h.bron_id and h.kimga_id is null;
create index if not exists t2_yb_baho_kimga_idx on public.t2_yb_baho (kimga_id) where bekor_vaqt is null;

create or replace function public._t2_yb_baho_ochiqmi(p_h public.t2_yb_baho) returns boolean
language sql stable set search_path = public, pg_temp as $$
  select p_h.bekor_vaqt is null and (p_h.ochilish_vaqt is null or p_h.ochilish_vaqt <= now())
$$;

create or replace function public._t2_yb_baho_sababi(p_tomon text, p_kalit text) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select case p_tomon
    when 'ega' then p_kalit = any (array['vaqtida', 'ehtiyotkor', 'muomalasi_yaxshi', 'kech_keldi', 'yukka_zarar', 'muomala', 'aloqasiz', 'shartni_buzdi'])
    when 'tashuvchi' then p_kalit = any (array['tez_yukladi', 'tolov_vaqtida', 'muomalasi_yaxshi', 'uzoq_kutdirdi', 'manzil_xato', 'yuk_boshqacha', 'tolov_kechikdi', 'muomala', 'aloqasiz'])
    else false end
$$;

-- Reys qachon tugagan: yetkazilgan yoki bekor qilingan vaqt. Tugamagan — null.
create or replace function public._t2_yb_reys_tugadi(p_b public.t2_yb_bron) returns timestamptz
language sql stable security definer set search_path = public, pg_temp as $$
  select case when p_b.holat in ('yetkazildi', 'yopildi') then coalesce(p_b.yetkazildi_vaqt, p_b.yaratildi)
    when p_b.holat = 'bekor' then coalesce((select max(h.yaratildi) from public.t2_yb_hodisa h where h.bron_id = p_b.id and h.tur in ('bron_bekor', 'bekor', 'nizo_egaga')), p_b.yaratildi) end
$$;

-- Aktor shu reysning qaysi tomoni: 'ega' | 'tashuvchi' | 'ikkalasi' (o'z yuki — baholanmaydi) | null (begona)
create or replace function public._t2_yb_baho_tomon(p_b public.t2_yb_bron, p_actor bigint) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare t public.t2_yb_tashuvchi; y public.t2_yb_yuk; v_t boolean; v_e boolean;
begin
  select * into t from public.t2_yb_tashuvchi where id = p_b.tashuvchi_id;
  select * into y from public.t2_yb_yuk where id = p_b.yuk_id;
  v_t := coalesce(public._t2_yb_p2_bron_ruxsat(p_b, p_actor), false) or coalesce(public._t2_yb_tashuvchi_ruxsat(t, p_actor), false);
  v_e := coalesce(public.t2_permission_allowed_v2(y.kompaniya_id, p_actor, 'procurement.write'), false);
  return case when v_t and v_e then 'ikkalasi' when v_t then 'tashuvchi' when v_e then 'ega' end;
end $$;

-- Tashuvchi kartasidagi o'rtacha: faqat OCHIQ baholar. Yo'q bo'lsa null (0 emas).
create or replace function public._t2_yb_reyting_hisobla(p_tashuvchi bigint) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.t2_yb_tashuvchi t set reyting_soni = x.soni, reyting_ortacha = round(x.ort, 2)
  from (select count(h.id)::integer as soni, avg(h.ball) as ort from public.t2_yb_baho h join public.t2_yb_bron b on b.id = h.bron_id
        where b.tashuvchi_id = p_tashuvchi and h.kimdan_turi = 'ega' and public._t2_yb_baho_ochiqmi(h)) x
  where t.id = p_tashuvchi and (t.reyting_soni, t.reyting_ortacha) is distinct from (x.soni, round(x.ort, 2))
$$;

-- Bitta yozish joyi: eski t2_yb_yuk_baho_v1 / t2_yb_tashuvchi_baho_v1 ham shu qoidalardan o'tadi (imzo va eski kodlar saqlangan).
create or replace function public._t2_yb_baho_yoz(p_bron_id bigint, p_tomon text, p_actor bigint, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare b public.t2_yb_bron; y public.t2_yb_yuk; t public.t2_yb_tashuvchi; h public.t2_yb_baho; v_ball numeric := public._t2_yb_son(p_data, 'ball');
  v_izoh text := public._t2_yb_matn(p_data, 'izoh', 1000); v_sabab text[]; v_tugadi timestamptz; v_ochilish timestamptz; v_bor boolean; v_kimga bigint;
begin
  select * into b from public.t2_yb_bron where id = p_bron_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  v_tugadi := public._t2_yb_reys_tugadi(b);
  if v_tugadi is null then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', b.holat); end if;
  -- Bekor qilingan reysda faqat bekor QILMAGAN tomon baholaydi.
  if b.holat = 'bekor' and (b.bekor_kim is null or b.bekor_kim = p_tomon) then return jsonb_build_object('ok', false, 'code', 'BAHO_AYBDOR'); end if;
  select * into y from public.t2_yb_yuk where id = b.yuk_id;
  select * into t from public.t2_yb_tashuvchi where id = b.tashuvchi_id;
  v_kimga := case when p_tomon = 'ega' then coalesce(b.haydovchi_id, t.foydalanuvchi_id) else y.yaratuvchi_id end;
  if v_kimga is not distinct from p_actor or t.kompaniya_id = y.kompaniya_id or t.foydalanuvchi_id = y.yaratuvchi_id
     or exists (select 1 from public.t2_azolik a where a.kompaniya_id = y.kompaniya_id and a.holat = 'faol' and a.foydalanuvchi_id in (t.foydalanuvchi_id, b.haydovchi_id)) then
    return jsonb_build_object('ok', false, 'code', 'OZ_BAHO');
  end if;
  if v_ball is null or v_ball not in (1, 2, 3, 4, 5) then return jsonb_build_object('ok', false, 'code', 'BALL_NOTOGRI'); end if;
  select coalesce(array_agg(distinct s), '{}') into v_sabab from unnest(string_to_array(coalesce(p_data ->> 'sabablar', ''), ',')) s where btrim(s) <> '';
  if cardinality(v_sabab) > 5 or exists (select 1 from unnest(v_sabab) s where not public._t2_yb_baho_sababi(p_tomon, s)) then return jsonb_build_object('ok', false, 'code', 'SABAB_NOTOGRI'); end if;
  if v_ball <= 3 and cardinality(v_sabab) = 0 and v_izoh is null then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;

  select * into h from public.t2_yb_baho where bron_id = b.id and kimdan_turi = p_tomon;
  v_bor := found;
  if v_bor then
    if (p_data ->> 'tahrir') is distinct from 'true' then return jsonb_build_object('ok', false, 'code', 'BAHO_BERILGAN'); end if;
    if h.bekor_vaqt is not null or h.yaratildi < now() - interval '1 hour' or public._t2_yb_baho_ochiqmi(h) then return jsonb_build_object('ok', false, 'code', 'BAHO_QOTGAN'); end if;
    update public.t2_yb_baho set ball = v_ball, sabablar = v_sabab, izoh = v_izoh, tahrir_vaqt = now() where id = h.id;
  else
    if v_tugadi < now() - interval '14 days' then return jsonb_build_object('ok', false, 'code', 'BAHO_MUDDATI'); end if;
    -- Bekor reysda qarshi baho bo'lmaydi (qasos yo'q): tahrir oynasi tugagach ochiladi. Oddiy reysda — ikkalasi baholaganda yoki 14 kundan keyin.
    v_ochilish := case when b.holat = 'bekor' then now() + interval '1 hour' else v_tugadi + interval '14 days' end;
    insert into public.t2_yb_baho (bron_id, kimdan_turi, kimdan_id, ball, izoh, sabablar, kimga_id, kimga_kompaniya_id, ochilish_vaqt)
      values (b.id, p_tomon, p_actor, v_ball, v_izoh, v_sabab, v_kimga, case when p_tomon = 'ega' then t.kompaniya_id else y.kompaniya_id end, v_ochilish);
    if (select count(*) from public.t2_yb_baho where bron_id = b.id) = 2 then update public.t2_yb_baho set ochilish_vaqt = now() where bron_id = b.id and ochilish_vaqt > now(); end if;
  end if;
  perform public._t2_yb_reyting_hisobla(b.tashuvchi_id);
  -- Yulduz soni jurnalga YOZILMAYDI: jurnalni yuk egasi ko'radi, ochilmagan baho u yerdan bilinib qolardi.
  perform public._t2_yb_hodisa(b.yuk_id, b.id, case when v_bor then 'baho_tahrir' else 'baho' end, p_actor, jsonb_build_object('tomon', p_tomon));
  return jsonb_build_object('ok', true, 'bron_id', b.id);
end $$;

-- ───────────── A. Haydovchi yuk topishi ─────────────
create or replace function public.t2_yb_p5_yuk_egalari_v1(p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare tsh public.t2_yb_tashuvchi; v_ids bigint[];
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id and holat = 'faol';
  if not found then return jsonb_build_object('ok', false, 'code', 'YB_TASHUVCHI_YOQ'); end if;
  if jsonb_typeof(p_data -> 'yuk_ids') is distinct from 'array' then return jsonb_build_object('ok', false, 'code', 'ROYXAT_NOTOGRI'); end if;
  select coalesce(array_agg(z.v::bigint), '{}'::bigint[]) into v_ids
    from (select x.v from jsonb_array_elements_text(p_data -> 'yuk_ids') x(v) where x.v ~ '^[0-9]{1,15}$' limit 100) z;
  return jsonb_build_object('ok', true, 'egalar', coalesce((
    select jsonb_agg(jsonb_build_object('yuk_id', y.id, 'nom', to_jsonb(k) ->> 'nom',
        'stir_tasdiqlangan', (to_jsonb(k) ->> 'stir_holat') is not distinct from 'tasdiqlangan',
        'yakunlangan', s.soni, 'reyting', r.ortacha, 'reyting_soni', r.soni) order by y.id)
    from public.t2_yb_yuk y join public.t2_kompaniya k on k.id = y.kompaniya_id
    cross join lateral (select count(*) as soni from public.t2_yb_bron b join public.t2_yb_yuk z on z.id = b.yuk_id where z.kompaniya_id = y.kompaniya_id and b.holat = 'yopildi') s
    cross join lateral (select round(avg(h.ball), 1) as ortacha, count(h.id) as soni from public.t2_yb_baho h join public.t2_yb_bron b on b.id = h.bron_id join public.t2_yb_yuk z on z.id = b.yuk_id
        where z.kompaniya_id = y.kompaniya_id and h.kimdan_turi = 'tashuvchi' and public._t2_yb_baho_ochiqmi(h)) r
    where y.id = any (v_ids) and (
      -- hammaga e'lon qilingan va hozir boshqa haydovchining navbatida bo'lmagan yuk (yaqin ro'yxati bilan bir xil shart) ...
      (y.holat in ('elon', 'takliflar') and (y.sana_gacha is null or y.sana_gacha >= current_date)
        and not exists (select 1 from public.t2_yb_navbat n where n.yuk_id = y.id and n.holat = 'faol'))
      -- ... yoki shu haydovchining o'z taklifi, reysi yoki unga yuborilgan navbat taklifi bor
      or exists (select 1 from public.t2_yb_taklif t where t.yuk_id = y.id and t.tashuvchi_id = tsh.id)
      or exists (select 1 from public.t2_yb_navbat_taklif q where q.yuk_id = y.id and q.tashuvchi_id = tsh.id))), '[]'::jsonb));
end $$;

create or replace function public.t2_yb_p5_takliflarim_v1(p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare tsh public.t2_yb_tashuvchi;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id;
  if not found then return jsonb_build_object('ok', true, 'takliflar', '[]'::jsonb); end if;
  return jsonb_build_object('ok', true, 'takliflar', coalesce((select jsonb_agg(to_jsonb(z) order by z.id desc) from (
    select t.id, t.yuk_id, y.nom as yuk, y.a_nom, y.b_nom, t.narx_qqs_siz,
      (select m.narx_qqs_siz from public.t2_yb_taklif m where m.yuk_id = t.yuk_id and m.tashuvchi_id = tsh.id and m.kimdan = 'tashuvchi' order by m.id desc limit 1) as mening_narxim,
      case
        when t.holat = 'qabul' then case when exists (select 1 from public.t2_yb_bron b where b.taklif_id = t.id and b.holat = 'bekor') then 'reys_bekor' else 'qabul' end
        when t.holat = 'qaytarildi' then 'qaytarildi'
        when y.holat = 'bekor' then 'yuk_bekor'
        when y.holat = 'muddat_tugadi' or (y.holat in ('elon', 'takliflar') and y.sana_gacha < current_date) then 'muddat'
        when y.holat not in ('elon', 'takliflar') then 'boshqasi'
        when t.holat = 'faol' and t.kimdan = 'ega' then 'qarshi'
        when t.holat = 'faol' then 'kutilmoqda'
        else 'rad' end as natija, t.yaratildi
    from (select distinct on (x.yuk_id) x.* from public.t2_yb_taklif x where x.tashuvchi_id = tsh.id and x.yaratildi > now() - interval '30 days' order by x.yuk_id, x.id desc) t
    join public.t2_yb_yuk y on y.id = t.yuk_id order by t.id desc limit 30) z), '[]'::jsonb));
end $$;

create or replace function public.t2_yb_p5_taklif_javob_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare tsh public.t2_yb_tashuvchi; y public.t2_yb_yuk; v_harakat text := public._t2_yb_matn(p_data, 'harakat', 20); v_tid bigint := public._t2_yb_son(p_data, 'taklif_id')::bigint;
begin
  -- 'taklif' va 'bron' bu yerdan o'tmaydi: ular t2_yb_p2_qabul_v1 orqali, narx rejimi va navbat tekshiruvi bilan.
  if v_harakat is null or v_harakat not in ('qabul', 'qaytar') then return jsonb_build_object('ok', false, 'code', 'HARAKAT_NOTOGRI'); end if;
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id and holat = 'faol';
  if not found then return jsonb_build_object('ok', false, 'code', 'YB_TASHUVCHI_YOQ'); end if;
  -- Yuk mijozdan emas, o'z taklifidan olinadi: begona taklif raqami bilan yuk borligi ham bilinmaydi.
  select z.* into y from public.t2_yb_taklif t join public.t2_yb_yuk z on z.id = t.yuk_id where t.id = v_tid and t.tashuvchi_id = tsh.id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TAKLIF_TOPILMADI'); end if;
  if v_harakat = 'qabul' then
    if y.yaratuvchi_id = p_actor_id or tsh.kompaniya_id = y.kompaniya_id
       or exists (select 1 from public.t2_azolik a where a.kompaniya_id = y.kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol') then
      return jsonb_build_object('ok', false, 'code', 'OZ_YUKI');
    end if;
    perform public._t2_yb_p3_navbat_sur(y.id);
    if exists (select 1 from public.t2_yb_navbat n where n.yuk_id = y.id and n.holat = 'faol')
       and not exists (select 1 from public.t2_yb_navbat_taklif q where q.yuk_id = y.id and q.tashuvchi_id = tsh.id and q.holat = 'yuborildi' and q.muddat > now()) then
      return jsonb_build_object('ok', false, 'code', 'NAVBAT_BOSHQADA');
    end if;
  end if;
  return public.t2_yb_taklif_ber_v1(p_actor_id, p_operation_id, jsonb_build_object('yuk_id', y.id, 'taklif_id', v_tid, 'harakat', v_harakat, 'tashuvchi_id', tsh.id));
end $$;

-- ───────────── B. Baho: tashqi funksiyalar ─────────────
-- Tomon serverda aniqlanadi (mijoz aytmaydi). Haydovchi, firma dispetcheri va yuk egasi — bitta yo'l.
create or replace function public.t2_yb_p5_baho_ber_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare b public.t2_yb_bron; v_t jsonb; v_r jsonb; v_tomon text;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'p5_baho'); if v_t is not null then return v_t; end if;
  select * into b from public.t2_yb_bron where id = public._t2_yb_son(p_data, 'bron_id')::bigint;
  if found then v_tomon := public._t2_yb_baho_tomon(b, p_actor_id); end if;
  if v_tomon is null then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  if v_tomon = 'ikkalasi' then return jsonb_build_object('ok', false, 'code', 'OZ_BAHO'); end if;
  v_r := public._t2_yb_baho_yoz(b.id, v_tomon, p_actor_id, p_data - 'izoh');
  if (v_r ->> 'ok')::boolean then return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'p5_baho', v_r); end if;
  return v_r;
end $$;

-- Baholash kutayotgan reyslar (ikki tomon uchun), va MENING bahom: o'rtacha, reyslar soni, sabablar jamlangan holda. Kim nima degani BERILMAYDI;
-- sabablar faqat kamida 3 ta ochiq bahodan keyin (bitta-ikkita bahodan kim yozgani bilinib qoladi).
create or replace function public.t2_yb_p5_baho_ol_v1(p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare tsh public.t2_yb_tashuvchi; v_k bigint[]; v_kut jsonb; v_men jsonb; v_kom jsonb;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id;
  select coalesce(array_agg(distinct a.kompaniya_id), '{}') into v_k from public.t2_azolik a where a.foydalanuvchi_id = p_actor_id and a.holat = 'faol';
  select coalesce(jsonb_agg(jsonb_build_object('bron_id', z.id, 'tomon', z.tomon, 'yuk', z.yuk, 'a_nom', z.a_nom, 'b_nom', z.b_nom, 'kim', z.kim, 'bekor', z.bekor, 'tugadi', z.tugadi,
      'berilgan', case when z.baho_id is null then null else jsonb_build_object('ball', z.ball, 'sabablar', to_jsonb(z.sabablar)) end) order by z.tugadi desc), '[]'::jsonb) into v_kut
  from (
    select b.id, o.tomon, y.nom as yuk, y.a_nom, y.b_nom, b.holat = 'bekor' as bekor, g.tugadi, h.id as baho_id, h.ball, h.sabablar,
      case when o.tomon = 'ega' then coalesce((select f.ism from public.t2_foydalanuvchi f where f.id = b.haydovchi_id), t.ism) else (select k.nom from public.t2_kompaniya k where k.id = y.kompaniya_id) end as kim
    from public.t2_yb_bron b join public.t2_yb_yuk y on y.id = b.yuk_id join public.t2_yb_tashuvchi t on t.id = b.tashuvchi_id
    cross join lateral (select public._t2_yb_baho_tomon(b, p_actor_id) as tomon) o
    cross join lateral (select public._t2_yb_reys_tugadi(b) as tugadi) g
    left join public.t2_yb_baho h on h.bron_id = b.id and h.kimdan_turi = o.tomon
    where (y.kompaniya_id = any (v_k) or b.tashuvchi_id = tsh.id or b.haydovchi_id = p_actor_id) and b.holat in ('yetkazildi', 'yopildi', 'bekor') and b.yaratildi > now() - interval '60 days'
      and o.tomon in ('ega', 'tashuvchi') and g.tugadi > now() - interval '14 days' and (b.holat <> 'bekor' or b.bekor_kim <> o.tomon)
      and t.kompaniya_id is distinct from y.kompaniya_id
      and not exists (select 1 from public.t2_azolik a where a.kompaniya_id = y.kompaniya_id and a.holat = 'faol' and a.foydalanuvchi_id in (t.foydalanuvchi_id, b.haydovchi_id))
      and (h.id is null or (h.bekor_vaqt is null and h.yaratildi > now() - interval '1 hour' and not public._t2_yb_baho_ochiqmi(h)))
    order by g.tugadi desc limit 20) z;
  if tsh.id is not null then
    select jsonb_build_object('ortacha', round(avg(h.ball), 1), 'baholar', count(h.id),
        'reyslar', (select count(*) from public.t2_yb_bron b where b.tashuvchi_id = tsh.id and b.holat in ('yetkazildi', 'yopildi')),
        'sabablar', case when count(h.id) >= 3 then public._t2_yb_sabab_jami(array_agg(h.id)) else '[]'::jsonb end) into v_men
      from public.t2_yb_baho h join public.t2_yb_bron b on b.id = h.bron_id where b.tashuvchi_id = tsh.id and h.kimdan_turi = 'ega' and public._t2_yb_baho_ochiqmi(h);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('kompaniya_id', c.id, 'nom', c.nom, 'ortacha', c.ortacha, 'baholar', c.soni, 'reyslar', c.reyslar, 'sabablar', c.sabablar) order by c.id), '[]'::jsonb) into v_kom
  from (select k.id, k.nom, round(avg(h.ball), 1) as ortacha, count(h.id) as soni,
      (select count(*) from public.t2_yb_bron b join public.t2_yb_yuk y on y.id = b.yuk_id where y.kompaniya_id = k.id and b.holat in ('yetkazildi', 'yopildi')) as reyslar,
      case when count(h.id) >= 3 then public._t2_yb_sabab_jami(array_agg(h.id)) else '[]'::jsonb end as sabablar
    from public.t2_kompaniya k join public.t2_yb_yuk y on y.kompaniya_id = k.id join public.t2_yb_bron b on b.yuk_id = y.id
    join public.t2_yb_baho h on h.bron_id = b.id and h.kimdan_turi = 'tashuvchi' and public._t2_yb_baho_ochiqmi(h)
    where k.id = any (v_k) and public.t2_permission_allowed_v2(k.id, p_actor_id, 'procurement.read') group by k.id, k.nom) c;
  return jsonb_build_object('ok', true, 'kutilmoqda', v_kut, 'mening', v_men, 'kompaniyalar', v_kom);
end $$;

create or replace function public._t2_yb_sabab_jami(p_ids bigint[]) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('kalit', z.s, 'soni', z.n) order by z.n desc, z.s), '[]'::jsonb)
  from (select s, count(*) as n from public.t2_yb_baho h cross join lateral unnest(h.sabablar) s where h.id = any (p_ids) group by s) z
$$;

-- Moderator (QURAI): past baholar ro'yxati va sababi bilan bekor qilish. Baho o'chirilmaydi — belgilanadi va jurnalga yoziladi.
create or replace function public.t2_yb_p5_baho_nazorat_v1(p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  return jsonb_build_object('ok', true, 'baholar', coalesce((select jsonb_agg(to_jsonb(z) order by z.id desc) from (
    select h.id, h.bron_id, h.kimdan_turi as tomon, h.ball, h.sabablar, h.yaratildi, h.bekor_vaqt, h.bekor_sabab, k.nom as kompaniya, t.ism as tashuvchi
    from public.t2_yb_baho h join public.t2_yb_bron b on b.id = h.bron_id join public.t2_yb_yuk y on y.id = b.yuk_id join public.t2_kompaniya k on k.id = y.kompaniya_id
    join public.t2_yb_tashuvchi t on t.id = b.tashuvchi_id where h.ball <= 3 order by h.id desc limit 50) z), '[]'::jsonb));
end $$;

create or replace function public.t2_yb_p5_baho_bekor_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; h public.t2_yb_baho; b public.t2_yb_bron; v_sabab text := public._t2_yb_matn(p_data, 'sabab', 1000);
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'p5_baho_bekor'); if v_t is not null then return v_t; end if;
  if v_sabab is null or length(v_sabab) < 5 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  select * into h from public.t2_yb_baho where id = public._t2_yb_son(p_data, 'baho_id')::bigint for update;
  if not found or h.bekor_vaqt is not null then return jsonb_build_object('ok', false, 'code', 'BAHO_TOPILMADI'); end if;
  update public.t2_yb_baho set bekor_vaqt = now(), bekor_kim = p_actor_id, bekor_sabab = v_sabab where id = h.id;
  select * into b from public.t2_yb_bron where id = h.bron_id;
  perform public._t2_yb_reyting_hisobla(b.tashuvchi_id);
  -- Jurnalni yuk egasi ham ko'radi: sabab matni bu yerga yozilmaydi (t2_yb_baho.bekor_sabab da turadi).
  perform public._t2_yb_hodisa(b.yuk_id, b.id, 'baho_bekor', p_actor_id, jsonb_build_object('baho_id', h.id));
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'p5_baho_bekor', jsonb_build_object('ok', true, 'baho_id', h.id));
end $$;

-- Kunlik ish (mavjud cron t2-yb-muddat-kunlik): tanasi o'sha, oxiriga bitta qadam qo'shildi.
create or replace function public.t2_yb_muddat_v1()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_m integer; v_y integer := 0; r record; v_soat numeric := coalesce((public._t2_yb_param('tasdiq_soat') #>> '{}')::numeric, 48);
begin
  update public.t2_yb_taklif set holat = 'eskirdi' where holat = 'faol' and yuk_id in (select id from public.t2_yb_yuk where holat in ('elon', 'takliflar') and sana_gacha < current_date);
  with u as (update public.t2_yb_yuk set holat = 'muddat_tugadi', versiya = versiya + 1, yangilandi = now() where holat in ('elon', 'takliflar') and sana_gacha < current_date returning id)
  select count(*) into v_m from u;
  for r in select y.id from public.t2_yb_yuk y join public.t2_yb_bron b on b.yuk_id = y.id and b.holat = 'yetkazildi'
           where y.holat = 'yetkazildi' and b.yetkazildi_vaqt < now() - make_interval(secs => v_soat * 3600) loop
    if (public._t2_yb_yop(r.id, null, null, 'avto_tasdiq') ->> 'ok')::boolean then v_y := v_y + 1; end if;
  end loop;
  -- 14 kunlik yopiq muddati tugagan baholar shu kundan o'rtachaga kiradi (faqat tegishli tashuvchilar).
  perform public._t2_yb_reyting_hisobla(z.tashuvchi_id) from (select distinct b.tashuvchi_id from public.t2_yb_baho h join public.t2_yb_bron b on b.id = h.bron_id
    where h.kimdan_turi = 'ega' and h.ochilish_vaqt between now() - interval '3 days' and now()) z;
  return jsonb_build_object('ok', true, 'muddat_tugadi', v_m, 'avto_yopildi', v_y);
end $$;

-- Yuk kartasi (egasi): tanasi o'sha, bitta o'zgarish — 'baho' faqat O'Z bahosi. Qarshi tomon bahosi (yulduz, izoh) reys bo'yicha ko'rsatilmaydi: u faqat o'rtachaga kiradi.
create or replace function public.t2_yb_ol_v1(p_kompaniya_id bigint, p_actor_id bigint, p_bolim text, p_filtr jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_res jsonb; v_id bigint; v_lim integer := least(greatest(coalesce(public._t2_yb_son(p_filtr, 'limit')::integer, 50), 1), 100); v_holat text := public._t2_yb_matn(p_filtr, 'holat', 20);
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.read');
  if p_bolim = 'sozlama' then
    return jsonb_build_object('ok', true, 'bolim', 'sozlama', 'parametrlar',
      (select coalesce(jsonb_object_agg(kalit, qiymat), '{}'::jsonb) from public.t2_yb_sozlama where kalit not in ('komissiya_foiz', 'tasdiq_soat')),
      'komissiya_foiz', public._t2_yb_param('komissiya_foiz'));
  elsif p_bolim = 'yuklarim' then
    select jsonb_build_object('ok', true, 'bolim', 'yuklarim', 'yuklar', coalesce(jsonb_agg(to_jsonb(z) order by z.id desc), '[]'::jsonb)) into v_res
    from (select y.id, y.nom, y.yuk_turi, y.a_nom, y.b_nom, y.masofa_km, y.tonna, y.hajm_m3, y.sana_dan, y.sana_gacha, y.tolov_shakli, y.escrow, y.narx_taklif_qqs_siz,
            y.narx_tavsiya_qqs_siz, y.qqs_foiz, y.holat, y.versiya, y.yaratildi,
            (select count(*) from public.t2_yb_taklif t where t.yuk_id = y.id and t.holat = 'faol' and t.kimdan = 'tashuvchi') as faol_takliflar
          from public.t2_yb_yuk y where y.kompaniya_id = p_kompaniya_id and (v_holat is null or y.holat = v_holat) order by y.id desc limit v_lim) z;
    return v_res;
  elsif p_bolim = 'yuk' then
    v_id := public._t2_yb_son(p_filtr, 'id')::bigint;
    if not exists (select 1 from public.t2_yb_yuk where id = v_id and kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); end if;
    select jsonb_build_object('ok', true, 'bolim', 'yuk',
      'yuk', to_jsonb(y),
      'takliflar', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'kimdan', t.kimdan, 'raund', t.raund, 'narx_qqs_siz', t.narx_qqs_siz, 'qqs_foiz', t.qqs_foiz, 'izoh', t.izoh,
            'holat', t.holat, 'yaratildi', t.yaratildi, 'tashuvchi_id', t.tashuvchi_id, 'tashuvchi', s.ism, 'tur', s.tur, 'daraja', s.daraja, 'reyting', s.reyting_ortacha, 'reyting_soni', s.reyting_soni,
            'mashina', jsonb_build_object('raqam', m.davlat_raqami, 'turi', m.turi, 'yuk_t', m.yuk_t)) order by t.id)
          from public.t2_yb_taklif t join public.t2_yb_tashuvchi s on s.id = t.tashuvchi_id left join public.t2_yb_mashina m on m.id = t.mashina_id where t.yuk_id = y.id), '[]'::jsonb),
      'bron', (select jsonb_build_object('id', b.id, 'holat', b.holat, 'narx_qqs_siz', b.narx_qqs_siz, 'qqs_foiz', b.qqs_foiz, 'tolov_shakli', b.tolov_shakli, 'qabul_kod', b.qabul_kod,
            'tashuvchi', s.ism, 'telefon', s.telefon, 'daraja', s.daraja, 'mashina', m.davlat_raqami, 'yuklandi_vaqt', b.yuklandi_vaqt, 'yetkazildi_vaqt', b.yetkazildi_vaqt, 'bekor_sabab', b.bekor_sabab)
          from public.t2_yb_bron b join public.t2_yb_tashuvchi s on s.id = b.tashuvchi_id join public.t2_yb_mashina m on m.id = b.mashina_id where b.yuk_id = y.id and b.holat <> 'bekor' order by b.id desc limit 1),
      'dalil', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'tur', d.tur, 'r2_kalit', d.r2_kalit, 'document_id', d.document_id, 'sha256', d.sha256, 'yaratildi', d.yaratildi) order by d.id)
          from public.t2_yb_dalil d join public.t2_yb_bron b on b.id = d.bron_id where b.yuk_id = y.id), '[]'::jsonb),
      'tolov', (select jsonb_build_object('id', p.id, 'holat', p.holat, 'summa_qqs_siz', p.summa_qqs_siz, 'summa_jami', p.summa_jami, 'komissiya_foiz', p.komissiya_foiz, 'komissiya_summa', p.komissiya_summa,
            'tashuvchiga_summa', p.tashuvchiga_summa, 'provider', p.provider) from public.t2_yb_tolov p where p.yuk_id = y.id order by p.id desc limit 1),
      'baho', coalesce((select jsonb_agg(jsonb_build_object('kimdan_turi', h.kimdan_turi, 'ball', h.ball, 'izoh', h.izoh)) from public.t2_yb_baho h join public.t2_yb_bron b on b.id = h.bron_id where b.yuk_id = y.id and h.kimdan_turi = 'ega'), '[]'::jsonb),
      'nizo', (select jsonb_build_object('id', n.id, 'holat', n.holat, 'sabab', n.sabab, 'qaror', n.qaror) from public.t2_yb_nizo n join public.t2_yb_bron b on b.id = n.bron_id where b.yuk_id = y.id order by n.id desc limit 1),
      'hodisalar', coalesce((select jsonb_agg(jsonb_build_object('tur', e.tur, 'meta', e.meta, 'yaratildi', e.yaratildi) order by e.id desc) from (select * from public.t2_yb_hodisa where yuk_id = y.id order by id desc limit 50) e), '[]'::jsonb))
    into v_res from public.t2_yb_yuk y where y.id = v_id and y.kompaniya_id = p_kompaniya_id;
    return v_res;
  end if;
  return jsonb_build_object('ok', false, 'code', 'BOLIM_INVALID');
end $$;

do $grant$ declare f text; begin
  foreach f in array array['public.t2_yb_p5_yuk_egalari_v1(bigint,jsonb)', 'public.t2_yb_p5_takliflarim_v1(bigint)', 'public.t2_yb_p5_taklif_javob_v1(bigint,uuid,jsonb)',
    'public.t2_yb_p5_baho_ber_v1(bigint,uuid,jsonb)',
    'public.t2_yb_p5_baho_ol_v1(bigint)',
    'public.t2_yb_p5_baho_nazorat_v1(bigint)',
    'public.t2_yb_p5_baho_bekor_v1(bigint,uuid,jsonb)',
    'public._t2_yb_baho_ochiqmi(public.t2_yb_baho)',
    'public._t2_yb_baho_sababi(text,text)',
    'public._t2_yb_reys_tugadi(public.t2_yb_bron)',
    'public._t2_yb_baho_tomon(public.t2_yb_bron,bigint)',
    'public._t2_yb_reyting_hisobla(bigint)',
    'public._t2_yb_sabab_jami(bigint[])',
    'public._t2_yb_baho_yoz(bigint,text,bigint,jsonb)',
    'public.t2_yb_muddat_v1()',
    'public.t2_yb_ol_v1(bigint,bigint,text,jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $grant$;
