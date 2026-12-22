-- 20270212011300_t2_subpudrat_zanjir_v1 — SUBPUDRAT ZANJIRI, 1-qism: ota bog'i, halqa/chuqurlik qorovuli, «mening zanjirim» o'qish RPC si.
-- Hujjat: docs/SUBPUDRAT_ZANJIR.md (MUNOSABAT_MODELI M5, SUBPUDRATCHI S5). File only: QO'LLANMAYDI (egasi tasdiqlaydi).
-- Depends on: 20261216300000_t2_subpudratchi_v1 (t2_sub_*), 20261218300000 (t2_tomon_ruxsat_bor), ixtiyoriy 20270212001900 (t2_bitim).
--
-- NIMA QO'SHILADI (pulsiz):
--   1. t2_sub_topshiriq.ota_topshiriq_id — bu topshiriq qaysi YUQORI topshiriqning bo'lagi (bosh pudratchi -> sub -> sub-sub).
--      NULL = ildiz (bosh pudratchi o'z smetasidan bergan) — hamma mavjud qatorlar shunday qoladi, xatti-harakat o'zgarmaydi.
--      Qator indeksi: «bitta smeta qatori = bitta faol topshiriq» endi faqat ILDIZ uchun; pastki bo'laklar (ota, sub) bo'yicha yagona.
--   2. Qorovul (trigger): pastga faqat o'zingizga topshirilgan ishni berasiz (qo'shni), qator/obyekt bir xil, halqa yo'q
--      (A -> B -> A ham), chuqurlik <= _t2_sub_zanjir_max_daraja(), bolalar hajmi yig'indisi ota hajmidan oshmaydi, bolasi bor
--      topshiriq bekor qilinmaydi / kamaytirilmaydi / boshqa subga o'tkazilmaydi, ota bog'i keyin o'zgarmaydi.
--   3. Pul qorovuli (fail-closed): 2+ darajadagi sub akti QABUL holatiga o'tmaydi. Sabab: mavjud t2_sub_akt_qaror_v1 qabulda
--      bosh pudratchining smetasiga fakt yozadi va xarajat qo'yadi; oraliq daraja uchun bu ikki marta sanashga olib keladi.
--      Qaror yo'li egasi tasdiqlagandan keyin (docs/SUBPUDRAT_ZANJIR.md §7). Mavjud pul funksiyalari O'ZGARMAYDI.
--   4. t2_bitim.ota_bitim_id qorovuli: halqa va chuqurlik (jadval bo'lsa).
--   5. t2_sub_zanjir_v1(actor, kompaniya, aloqa) — FAQAT O'QISH: aktor kompaniyasi tomon bo'lgan bo'g'inlar, bir qadam yuqori va bir
--      qadam past; narx faqat aktor tomon bo'lgan shartnomada; uchinchi tomon nomi/narxi chiqmaydi. Hajm yig'indisi va farq qatori
--      (farq yashirilmaydi). Pul arifmetikasi yo'q: summa = mavjud formula (qabul qilingan akt qatorlari hajm x narx), yaxlitlanmaydi.
-- Hajm: 1 nullable ustun (metadata-only), 3 qisman indeks (bo'sh), 0 jadval. versiya: tarix — qator nomi id bo'yicha o'qiladi.
set local statement_timeout = '120s';

-- ───────────── 1. Ota bog'i ─────────────
alter table public.t2_sub_topshiriq add column if not exists ota_topshiriq_id bigint references public.t2_sub_topshiriq(id);
comment on column public.t2_sub_topshiriq.ota_topshiriq_id is
  'Yuqori topshiriq (bu topshiriq uning bo''lagi). NULL = ildiz: bosh pudratchi o''z smetasidan bergan. kompaniya_id = ota.sub_kompaniya_id.';
create index if not exists t2_sub_topshiriq_ota_idx on public.t2_sub_topshiriq (ota_topshiriq_id) where ota_topshiriq_id is not null;
create unique index if not exists t2_sub_topshiriq_qator_ildiz_faol_uq on public.t2_sub_topshiriq (qator_id) where holat = 'faol' and ota_topshiriq_id is null;
drop index if exists public.t2_sub_topshiriq_qator_faol_uq;
create unique index if not exists t2_sub_topshiriq_ota_sub_faol_uq on public.t2_sub_topshiriq (ota_topshiriq_id, sub_kompaniya_id)
  where holat = 'faol' and ota_topshiriq_id is not null;

-- ───────────── 2. Yordamchilar ─────────────
-- Eng ko'p subpudrat darajasi (ildiz = 1: bosh pudratchi -> sub). EGASI QARORI kutilmoqda; hozircha 4.
create or replace function public._t2_sub_zanjir_max_daraja() returns integer
language sql immutable set search_path = public, pg_temp as $$ select 4 $$;

-- Topshiriq darajasi: ildiz = 1, uning bolasi = 2, ...
create or replace function public._t2_sub_zanjir_daraja(p_topshiriq_id bigint) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  with recursive up(id, ota, n) as (
    select t.id, t.ota_topshiriq_id, 1 from public.t2_sub_topshiriq t where t.id = p_topshiriq_id
    union all
    select t.id, t.ota_topshiriq_id, up.n + 1 from public.t2_sub_topshiriq t join up on t.id = up.ota where up.n < 50)
  select max(n) from up
$$;

-- Oluvchi kompaniya shu topshiriqni (o'zining YUQORI shartnomasini) ko'radimi.
--   ildiz: mavjud qoida o'zgarishsiz — bosh pudratchi bergan 'sub_ish' granti (t2_tomon_ruxsat_bor).
--   2+ daraja: bo'g'in aloqasi faol VA beruvchi o'zi ham o'z yuqori bo'g'inini ko'radi (zanjir uzilsa pastdagilar ham ko'rmaydi).
create or replace function public._t2_sub_zanjir_yuqori_ochiq(p_kompaniya_id bigint, p_topshiriq_id bigint) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare t public.t2_sub_topshiriq; v_k bigint := p_kompaniya_id; v_id bigint := p_topshiriq_id;
begin
  for i in 1..50 loop
    select * into t from public.t2_sub_topshiriq where id = v_id;
    if not found or t.holat <> 'faol' or t.sub_kompaniya_id <> v_k then return false; end if;
    if t.ota_topshiriq_id is null then
      return coalesce(public.t2_tomon_ruxsat_bor(v_k, t.kompaniya_id, 'sub_ish', 'korish', t.obyekt_id), false);
    end if;
    if not exists (select 1 from public.t2_tomon_aloqa a where a.id = t.aloqa_id and a.holat = 'faol') then return false; end if;
    v_k := t.kompaniya_id; v_id := t.ota_topshiriq_id;
  end loop;
  return false;
end $$;

-- Bitta bo'g'in (aktor tomon bo'lgan shartnoma): hajm, kelishilgan narx, qabul/kutilayotgan hajm, qabul summasi (mavjud formula).
create or replace function public._t2_sub_zanjir_bogin(p_t public.t2_sub_topshiriq, p_kompaniya_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'topshiriq_id', p_t.id, 'aloqa_id', p_t.aloqa_id, 'daraja', public._t2_sub_zanjir_daraja(p_t.id),
    'men', case when p_t.kompaniya_id = p_kompaniya_id then 'beruvchi' else 'oluvchi' end,
    'beruvchi_nom', (select nom from public.t2_kompaniya where id = p_t.kompaniya_id),
    'oluvchi_nom', (select nom from public.t2_kompaniya where id = p_t.sub_kompaniya_id),
    'hajm', p_t.hajm, 'narx', p_t.narx, 'qqs_foiz', p_t.qqs_foiz,
    'qabul_hajm', j.qabul_hajm, 'kutilayotgan_hajm', j.kut_hajm, 'qabul_akt_soni', j.qabul_soni,
    'qabul_summa_qqs_siz', case when j.qabul_qator = 0 then 0 when j.narxsiz > 0 then null else j.qabul_summa end)
  from (
    select coalesce(sum(l.hajm) filter (where s.holat = 'qabul'), 0) as qabul_hajm,
           coalesce(sum(l.hajm) filter (where s.holat = 'yuborilgan'), 0) as kut_hajm,
           count(distinct s.id) filter (where s.holat = 'qabul') as qabul_soni,
           count(*) filter (where s.holat = 'qabul') as qabul_qator,
           count(*) filter (where s.holat = 'qabul' and l.narx is null) as narxsiz,
           sum(l.hajm * l.narx) filter (where s.holat = 'qabul') as qabul_summa
      from public.t2_sub_akt_qator l join public.t2_sub_akt s on s.id = l.sub_akt_id
     where l.topshiriq_id = p_t.id) j
$$;

-- ───────────── 3. Qorovullar ─────────────
create or replace function public._t2_sub_zanjir_qorovul() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare p public.t2_sub_topshiriq; v_bola numeric; v_halqa boolean;
begin
  if tg_op = 'UPDATE' and new.ota_topshiriq_id is distinct from old.ota_topshiriq_id then
    raise exception 'ZANJIR_OTA_OZGARMAYDI: topshiriqning yuqori bog''i keyin o''zgartirilmaydi' using errcode = '23514';
  end if;
  if new.ota_topshiriq_id is not null then
    select * into p from public.t2_sub_topshiriq where id = new.ota_topshiriq_id for update;
    if not found then raise exception 'ZANJIR_OTA_YOQ: yuqori topshiriq topilmadi' using errcode = '23514'; end if;
    if p.sub_kompaniya_id <> new.kompaniya_id then
      raise exception 'ZANJIR_QOSHNI_EMAS: pastga faqat o''zingizga topshirilgan ishni berasiz' using errcode = '23514';
    end if;
    if p.qator_id <> new.qator_id or p.obyekt_id <> new.obyekt_id then
      raise exception 'ZANJIR_QATOR_BOSHQA: pastki bo''lak yuqori topshiriq bilan bir qator va obyektda bo''ladi' using errcode = '23514';
    end if;
    if new.holat = 'faol' and p.holat <> 'faol' then
      raise exception 'ZANJIR_OTA_BEKOR: yuqori topshiriq bekor qilingan' using errcode = '23514';
    end if;
    with recursive up(id, ota, kompaniya_id, n) as (
      select p.id, p.ota_topshiriq_id, p.kompaniya_id, 1
      union all
      select t.id, t.ota_topshiriq_id, t.kompaniya_id, up.n + 1 from public.t2_sub_topshiriq t join up on t.id = up.ota where up.n < 50)
    select coalesce(bool_or(up.id = new.id or up.kompaniya_id = new.sub_kompaniya_id), false) into v_halqa from up;
    if v_halqa then
      raise exception 'ZANJIR_HALQA: kompaniya zanjirda ikki marta bo''la olmaydi' using errcode = '23514';
    end if;
    if public._t2_sub_zanjir_daraja(p.id) + 1 > public._t2_sub_zanjir_max_daraja() then
      raise exception 'ZANJIR_CHUQUR: subpudrat zanjiri % darajadan chuqur bo''lmaydi', public._t2_sub_zanjir_max_daraja() using errcode = '23514';
    end if;
    if new.holat = 'faol' then
      select coalesce(sum(c.hajm), 0) into v_bola from public.t2_sub_topshiriq c
       where c.ota_topshiriq_id = p.id and c.holat = 'faol' and c.id is distinct from new.id;
      if v_bola + new.hajm > p.hajm then
        raise exception 'ZANJIR_HAJM_ORTIQ: pastga berilgan hajm (% + %) yuqori topshiriq hajmidan (%) oshadi', v_bola, new.hajm, p.hajm using errcode = '23514';
      end if;
    end if;
  end if;
  if tg_op = 'UPDATE' and exists (select 1 from public.t2_sub_topshiriq c where c.ota_topshiriq_id = new.id and c.holat = 'faol') then
    if new.holat <> 'faol' or new.sub_kompaniya_id <> old.sub_kompaniya_id or new.qator_id <> old.qator_id or new.obyekt_id <> old.obyekt_id then
      raise exception 'ZANJIR_BOLA_BOR: bu ishning bir qismi pastga berilgan - avval pastki topshiriqlarni yoping' using errcode = '23514';
    end if;
    select coalesce(sum(c.hajm), 0) into v_bola from public.t2_sub_topshiriq c where c.ota_topshiriq_id = new.id and c.holat = 'faol';
    if new.hajm < v_bola then
      raise exception 'ZANJIR_HAJM_PAST: hajm pastga berilgan % dan kam bo''lmaydi', v_bola using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists t2_sub_zanjir_qorovul on public.t2_sub_topshiriq;
create trigger t2_sub_zanjir_qorovul before insert or update on public.t2_sub_topshiriq
  for each row execute function public._t2_sub_zanjir_qorovul();

-- 2+ darajadagi sub akti qabul qilinmaydi (qaror yo'li hali tasdiqlanmagan; xato butun qaror tranzaksiyasini qaytaradi).
create or replace function public._t2_sub_zanjir_qabul_qorovul() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.holat = 'qabul' and old.holat is distinct from 'qabul'
     and exists (select 1 from public.t2_sub_akt_qator l join public.t2_sub_topshiriq t on t.id = l.topshiriq_id
                  where l.sub_akt_id = new.id and t.ota_topshiriq_id is not null) then
    raise exception 'ZANJIR_QABUL_QAROR_KERAK: pastki darajadagi subpudratchi aktini qabul qilish qoidasi hali tasdiqlanmagan' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists t2_sub_zanjir_qabul_qorovul on public.t2_sub_akt;
create trigger t2_sub_zanjir_qabul_qorovul before update of holat on public.t2_sub_akt
  for each row execute function public._t2_sub_zanjir_qabul_qorovul();

-- Bitim daraxti: halqa yo'q, chuqurlik = pudrat (1) + subpudrat darajalari.
create or replace function public._t2_bitim_ota_qorovul() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare v_n integer; v_halqa boolean;
begin
  if new.ota_bitim_id is null or (tg_op = 'UPDATE' and new.ota_bitim_id is not distinct from old.ota_bitim_id) then return new; end if;
  with recursive up(id, ota, n) as (
    select b.id, b.ota_bitim_id, 1 from public.t2_bitim b where b.id = new.ota_bitim_id
    union all
    select b.id, b.ota_bitim_id, up.n + 1 from public.t2_bitim b join up on b.id = up.ota where up.n < 50)
  select max(n), coalesce(bool_or(up.id = new.id), false) into v_n, v_halqa from up;
  if v_halqa then raise exception 'BITIM_HALQA: bitim o''zining avlodiga bog''lanmaydi' using errcode = '23514'; end if;
  if coalesce(v_n, 0) + 1 > public._t2_sub_zanjir_max_daraja() + 1 then
    raise exception 'BITIM_CHUQUR: bitim daraxti juda chuqur' using errcode = '23514';
  end if;
  return new;
end $$;
do $$ begin
  if to_regclass('public.t2_bitim') is not null then
    drop trigger if exists t2_bitim_ota_qorovul on public.t2_bitim;
    create trigger t2_bitim_ota_qorovul before insert or update of ota_bitim_id on public.t2_bitim
      for each row execute function public._t2_bitim_ota_qorovul();
  end if;
end $$;

-- ───────────── 4. RPC: mening zanjirim (bitta aloqa bo'yicha) ─────────────
-- Tugun = aktorning shu qatordagi o'rni: yuqori (aktor OLUVCHI bo'lgan bog'in, ildizda yo'q) + pastki (aktor BERUVCHI bo'lgan bog'inlar).
-- Hisob (hajm, aniq numeric): berilgan = yuqori.hajm; pastga = Σ pastki.hajm; o'zimda = berilgan − pastga;
--   yuqoriga_qabul = yuqori.qabul_hajm (ildizda: aktorning tasdiqlangan F-2 hajmi shu qatorda); pastdan_qabul = Σ pastki.qabul_hajm;
--   farq = yuqoriga_qabul − pastdan_qabul (manfiy = pastdan qabul qilingan, yuqoriga hali o'tmagan). Hech narsa yashirilmaydi.
create or replace function public.t2_sub_zanjir_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aloqa_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  a public.t2_tomon_aloqa; n record; u public.t2_sub_topshiriq; c public.t2_sub_topshiriq; v_u jsonb; v_ochiq boolean; v_past jsonb; v_b jsonb;
  v_pastga numeric; v_pq numeric; v_pk numeric; v_yq numeric; v_ber numeric; v_out jsonb := '[]'::jsonb; v_soni integer := 0;
  v_kod text; v_nom text; v_birlik text;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into a from public.t2_tomon_aloqa where id = p_aloqa_id;
  if not found or (a.taklif_kompaniya_id is distinct from p_kompaniya_id and a.qabul_kompaniya_id is distinct from p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Aloqa topilmadi');
  end if;
  for n in
    select distinct case when t.sub_kompaniya_id = p_kompaniya_id then t.id else t.ota_topshiriq_id end as yuqori_id, t.qator_id, t.obyekt_id
      from public.t2_sub_topshiriq t
     where t.aloqa_id = p_aloqa_id and t.holat = 'faol' and (t.kompaniya_id = p_kompaniya_id or t.sub_kompaniya_id = p_kompaniya_id)
     order by 2, 1 limit 300
  loop
    v_u := null; v_ochiq := false; v_ber := null; v_yq := null;
    if n.yuqori_id is not null then
      select * into u from public.t2_sub_topshiriq where id = n.yuqori_id;
      v_ochiq := found and u.sub_kompaniya_id = p_kompaniya_id and public._t2_sub_zanjir_yuqori_ochiq(p_kompaniya_id, u.id);
      if v_ochiq then
        v_u := public._t2_sub_zanjir_bogin(u, p_kompaniya_id);
        v_ber := u.hajm; v_yq := (v_u->>'qabul_hajm')::numeric;
      end if;
    elsif exists (select 1 from public.t2_obyekt o where o.id = n.obyekt_id and o.kompaniya_id = p_kompaniya_id) then
      v_ochiq := true;
      select coalesce(sum(aq.hajm), 0) into v_yq from public.t2_akt_qator aq join public.t2_akt k on k.id = aq.akt_id
       where aq.qator_id = n.qator_id and k.kompaniya_id = p_kompaniya_id and k.tur = 'f2' and k.holat = 'tasdiqlangan';
    else
      continue;  -- ildiz, lekin obyekt aktorniki emas: ko'rsatilmaydi
    end if;
    v_past := '[]'::jsonb; v_pastga := 0; v_pq := 0; v_pk := 0;
    for c in
      select * from public.t2_sub_topshiriq x
       where x.holat = 'faol' and x.kompaniya_id = p_kompaniya_id
         and ((n.yuqori_id is not null and x.ota_topshiriq_id = n.yuqori_id)
           or (n.yuqori_id is null and x.ota_topshiriq_id is null and x.qator_id = n.qator_id))
       order by x.id
    loop
      v_b := public._t2_sub_zanjir_bogin(c, p_kompaniya_id);
      v_past := v_past || jsonb_build_array(v_b);
      v_pastga := v_pastga + c.hajm; v_pq := v_pq + (v_b->>'qabul_hajm')::numeric; v_pk := v_pk + (v_b->>'kutilayotgan_hajm')::numeric;
    end loop;
    if v_u is null and jsonb_array_length(v_past) = 0 then continue; end if;
    v_soni := v_soni + 1;
    select q.kod, q.nom, q.birlik into v_kod, v_nom, v_birlik from public.t2_qator q where q.id = n.qator_id;
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'qator_id', n.qator_id, 'obyekt_id', n.obyekt_id,
      'obyekt_nom', (select nom from public.t2_obyekt where id = n.obyekt_id),
      'kod', v_kod, 'nom', v_nom, 'birlik', v_birlik,
      'men_daraja', case when n.yuqori_id is null then 0 else public._t2_sub_zanjir_daraja(n.yuqori_id) end,
      'ildiz', n.yuqori_id is null, 'yuqori_yopiq', n.yuqori_id is not null and not v_ochiq,
      'yuqori', v_u, 'pastki', v_past,
      'hisob', jsonb_build_object(
        'berilgan', v_ber, 'pastga', v_pastga, 'ozimda', v_ber - v_pastga,
        'yuqoriga_qabul', v_yq, 'yuqoriga_manba', case when n.yuqori_id is null then 'f2' else 'sub_akt' end,
        'pastdan_qabul', v_pq, 'pastda_kutilmoqda', v_pk, 'farq', v_yq - v_pq)));
  end loop;
  return jsonb_build_object('ok', true, 'aloqa_id', p_aloqa_id, 'max_daraja', public._t2_sub_zanjir_max_daraja(), 'tugunlar', v_out);
end $$;
comment on function public.t2_sub_zanjir_v1(bigint, bigint, bigint) is
  'versiya: tarix - topshirilgan qator nomi/birligi id bo''yicha; smeta narxi chiqmaydi; narx faqat aktor tomon bo''lgan bog''inda.';

-- ───────────── 5. Ruxsatlar: faqat service_role (shlyuz /api/tomon) ─────────────
revoke all on function public._t2_sub_zanjir_max_daraja(), public._t2_sub_zanjir_daraja(bigint), public._t2_sub_zanjir_yuqori_ochiq(bigint, bigint),
  public._t2_sub_zanjir_bogin(public.t2_sub_topshiriq, bigint), public._t2_sub_zanjir_qorovul(), public._t2_sub_zanjir_qabul_qorovul(),
  public._t2_bitim_ota_qorovul() from public, anon, authenticated;
revoke all on function public.t2_sub_zanjir_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_sub_zanjir_v1(bigint, bigint, bigint) to service_role;
