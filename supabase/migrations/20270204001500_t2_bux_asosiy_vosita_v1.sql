-- T2-BUXGALTERIYA S8 - Asosiy vositalar (0100/0200) va oylik amortizatsiya. ADR: docs/architecture/ADR_BUXGALTERIYA_DAFTAR.md (PR #855), BUXGALTERIYA_YOL_XARITASI.md §3 S8.
-- DUBLIKAT YASALMAYDI: yagona daftar t2_bux_provodka o'z joyida; bu yerda faqat OS reestri (t2_bux_os) va 3 RPC. Provodka: manba_tur='amortizatsiya', manba_id=OS id.
--   Dt  2010 (obyekt ishlab chiqarishi) | 2510 (umumishlab chiqarish) | 9420 (ma'muriy)  /  Kt 0200 (eskirish; 02xx)  - hisob OS kartasida (T: buxgalter tasdig'i).
-- Qoidalar: summa numeric(18,2) so'm, QQS yo'q (amortizatsiya QQS siz). null != 0: qiymati, muddati yoki foydalanish sanasi noma'lum OS amortizatsiya BERMAYDI
--   (hisobotda «otkazilgan» soni bilan); 2010 ga obyektsiz yozilmaydi. Usul OS bo'yicha: togri_chiziqli (sukut) | kamayuvchi (qoldiq qiymat bo'yicha, koeff/muddat) | yoq (yer, tugallanmagan qurilish).
--   Foydalanishga berilgan oydan KEYINGI oydan boshlanadi; chiqarilgan oyi ham hisoblanadi, keyingisi yo'q (T). Yig'indi ssof qiymat - tugatish qiymati ga tiyinigacha teng.
-- Yurgizish IDEMPOTENT (cron emas, RPC): har chaqiruv jadvaldagi «bo'lishi kerak» summani jurnal sof summasi bilan solishtiradi, faqat DELTA yoziladi (OS tahrirlansa ishorali tuzatish);
--   o'tgan oylar ham kechikkan bo'lsa to'ldiriladi. Yopiq oyga (davr_blok=true) yozilmaydi, o'tkazilgan deb sanaladi (mavjud _t2_bux_sync tamoyili).
-- DB: 1 kichik jadval (qatorlar kam, ≈0,05 MB), 1 unique indeks; trigger yo'q; provodka jadvaliga ustun/indeks qo'shilmaydi.
begin;

create table if not exists public.t2_bux_os (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  inv_raqam text not null check (btrim(inv_raqam) <> '' and length(inv_raqam) <= 60),
  nom text not null check (btrim(nom) <> '' and length(nom) <= 200),
  hisob_kod text not null default '0100' check (hisob_kod ~ '^01[0-9]{2}$'),
  eskirish_kod text not null default '0200' check (eskirish_kod ~ '^02[0-9]{2}$'),
  xarajat_kod text not null default '2010' check (xarajat_kod in ('2010', '2510', '9420')),
  obyekt_id bigint,
  boshlangich_qiymat numeric(18, 2) check (boshlangich_qiymat is null or boshlangich_qiymat > 0),
  qoldiq_qiymat numeric(18, 2) not null default 0 check (qoldiq_qiymat >= 0),
  foydalanish_sanasi date,
  muddat_oy integer check (muddat_oy is null or muddat_oy between 1 and 600),
  usul text not null default 'togri_chiziqli' check (usul in ('togri_chiziqli', 'kamayuvchi', 'yoq')),
  koeff numeric(4, 2) not null default 2 check (koeff >= 1 and koeff <= 3),
  chiqarilgan_sana date,
  izoh text check (izoh is null or length(izoh) <= 300),
  aktor_id bigint,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  check (boshlangich_qiymat is null or qoldiq_qiymat < boshlangich_qiymat),
  check (chiqarilgan_sana is null or foydalanish_sanasi is null or chiqarilgan_sana >= foydalanish_sanasi)
);
comment on table public.t2_bux_os is 'Asosiy vositalar reestri (0100/0200). Qiymat/muddat/sana NULL = noma''lum: amortizatsiya yozilmaydi (0 emas). Amortizatsiya provodkalari t2_bux_provodka da (manba_tur=amortizatsiya, manba_id=id).';
comment on column public.t2_bux_os.xarajat_kod is 'Amortizatsiya Debeti: 2010 (obyekt, obyekt_id majburiy), 2510 (umumishlab chiqarish), 9420 (ma''muriy). T - buxgalter tasdig''i.';
comment on column public.t2_bux_os.usul is 'togri_chiziqli | kamayuvchi (qoldiq qiymatning koeff/muddat qismi) | yoq (amortizatsiya yo''q: yer). Usul va muddat T.';
create unique index if not exists t2_bux_os_inv_uq on public.t2_bux_os(kompaniya_id, lower(btrim(inv_raqam)));
alter table public.t2_bux_os enable row level security;
revoke all on public.t2_bux_os from anon, authenticated;
revoke all on sequence public.t2_bux_os_id_seq from anon, authenticated;

-- ICHKI: bitta OS ning oylik jadvali (oy boshi, summa) p_gacha oyigacha (kiritilgan). Faqat hisoblaydi, yozmaydi.
-- Noma'lum maydon (qiymat/muddat/sana) yoki usul=yoq -> bo'sh jadval. Yig'indi = boshlangich - qoldiq (tiyinigacha): oxirgi oy qoldiqni yutadi.
-- Markaziy amortizatsiya yaxlitlash: round(asos * koeff / muddat, 2). BITTA joyda (HISOB_YADRO_SQL da ro'yxatga olingan, egasi tasdiqladi 2026-12-04).
-- To'g'ri chiziqli: yig'ilgan = _t2_bux_amort_v1(amortizatsiya_summasi, otgan_oy, muddat); kamayuvchi: _t2_bux_amort_v1(qoldiq, koeff, muddat). Null kirish yoki muddat <= 0 -> NULL (0 emas).
create or replace function public._t2_bux_amort_v1(p_asos numeric, p_koeff numeric, p_muddat integer) returns numeric
language sql immutable parallel safe set search_path = public, pg_temp as $$
  select case when p_asos is null or p_koeff is null or p_muddat is null or p_muddat <= 0 then null else round(p_asos * p_koeff / p_muddat, 2) end
$$;
revoke all on function public._t2_bux_amort_v1(numeric, numeric, integer) from public, anon, authenticated;

create or replace function public._t2_bux_os_jadval(p_os public.t2_bux_os, p_gacha date)
returns table(oy date, summa numeric)
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_dep numeric; v_bosh date; v_son date; v_k integer := 0; v_cum numeric := 0; v_prev numeric := 0; v_bal numeric; v_amt numeric; v_oy date;
begin
  if p_os.usul = 'yoq' or p_os.boshlangich_qiymat is null or p_os.muddat_oy is null or p_os.foydalanish_sanasi is null or p_gacha is null then return; end if;
  v_dep := p_os.boshlangich_qiymat - p_os.qoldiq_qiymat;
  if v_dep <= 0 then return; end if;
  v_bosh := (date_trunc('month', p_os.foydalanish_sanasi) + interval '1 month')::date;
  v_son := date_trunc('month', p_gacha)::date;
  if p_os.chiqarilgan_sana is not null then v_son := least(v_son, date_trunc('month', p_os.chiqarilgan_sana)::date); end if;
  v_bal := p_os.boshlangich_qiymat;
  while v_k < p_os.muddat_oy loop
    v_k := v_k + 1;
    v_oy := (v_bosh + make_interval(months => v_k - 1))::date;
    exit when v_oy > v_son;
    if p_os.usul = 'kamayuvchi' then
      if v_k = p_os.muddat_oy then v_amt := v_bal - p_os.qoldiq_qiymat;
      else v_amt := least(public._t2_bux_amort_v1(v_bal, p_os.koeff, p_os.muddat_oy), v_bal - p_os.qoldiq_qiymat); end if;
      v_bal := v_bal - v_amt;
    else
      v_cum := public._t2_bux_amort_v1(v_dep, v_k, p_os.muddat_oy);
      v_amt := v_cum - v_prev; v_prev := v_cum;
    end if;
    if v_amt > 0 then oy := v_oy; summa := v_amt; return next; end if;
  end loop;
end $$;

-- 1. O'QISH: reestr + yig'ilgan eskirish (jurnaldan) + balans qiymati. p_gacha: shu sanagacha jurnal (sukut: bugun). Noma'lum qiymat -> balans NULL.
create or replace function public.t2_bux_os_v1(p_kompaniya_id bigint, p_actor_id bigint, p_gacha date default null, p_limit integer default 500)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_g date; v_n integer; v_q jsonb; v_j jsonb;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  v_g := coalesce(p_gacha, current_date); v_n := least(greatest(coalesce(p_limit, 500), 1), 2000);
  with o as (select * from public.t2_bux_os where kompaniya_id = p_kompaniya_id order by inv_raqam, id limit v_n),
  y as (
    select p.manba_id, sum(p.summa) as yigilgan
      from public.t2_bux_provodka p
     where p.kompaniya_id = p_kompaniya_id and p.manba_tur = 'amortizatsiya' and p.sana <= v_g and p.manba_id in (select id from o)
     group by p.manba_id
  ), r as (
    select o.*, coalesce(y.yigilgan, 0) as yigilgan,
           case when o.boshlangich_qiymat is null then null else o.boshlangich_qiymat - coalesce(y.yigilgan, 0) end as balans_qiymat,
           case when o.boshlangich_qiymat is null then 'qiymat_yoq' when o.foydalanish_sanasi is null then 'sana_yoq' when o.muddat_oy is null and o.usul <> 'yoq' then 'muddat_yoq'
                when o.xarajat_kod = '2010' and o.obyekt_id is null and o.usul <> 'yoq' then 'obyekt_yoq' else null end as muammo
      from o left join y on y.manba_id = o.id
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'inv_raqam', r.inv_raqam, 'nom', r.nom, 'hisob_kod', r.hisob_kod, 'eskirish_kod', r.eskirish_kod, 'xarajat_kod', r.xarajat_kod,
           'obyekt_id', r.obyekt_id, 'boshlangich_qiymat', r.boshlangich_qiymat, 'qoldiq_qiymat', r.qoldiq_qiymat, 'foydalanish_sanasi', r.foydalanish_sanasi, 'muddat_oy', r.muddat_oy,
           'usul', r.usul, 'koeff', r.koeff, 'chiqarilgan_sana', r.chiqarilgan_sana, 'izoh', r.izoh, 'yigilgan', r.yigilgan, 'balans_qiymat', r.balans_qiymat, 'muammo', r.muammo) order by r.inv_raqam, r.id), '[]'::jsonb),
         jsonb_build_object('soni', count(*), 'qiymatsiz', count(*) filter (where r.boshlangich_qiymat is null),
           'boshlangich', sum(r.boshlangich_qiymat), 'yigilgan', sum(r.yigilgan) filter (where r.boshlangich_qiymat is not null), 'balans', sum(r.balans_qiymat),
           'muammoli', count(*) filter (where r.muammo is not null))
    into v_q, v_j from r;
  return jsonb_build_object('ok', true, 'gacha', v_g, 'qatorlar', v_q, 'jami', v_j);
end $$;

-- 2. YOZISH: OS saqlash / chiqarish / o'chirish (idempotent operation_id). saqla: p_os to'liq obyekt (id yo'q = yangi; id bor = to'liq almashtirish).
-- Moliyaviy maydon o'zgarsa keyingi yurgizish o'tgan oylar uchun ishorali tuzatish yozadi (jurnal o'zgarmas). O'chirish faqat amortizatsiyasiz OS uchun.
create or replace function public.t2_bux_os_saqla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_amal text, p_os jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb; v_id bigint; v_res jsonb; v_o public.t2_bux_os%rowtype;
  v_inv text; v_nom text; v_hk text; v_ek text; v_xk text; v_ob bigint; v_q numeric; v_qq numeric; v_fs date; v_mo integer; v_us text; v_kf numeric; v_ch date; v_iz text;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.write');
  if p_amal is null or p_amal not in ('saqla', 'chiqar', 'ochir') or p_os is null or jsonb_typeof(p_os) <> 'object' then return jsonb_build_object('ok', false, 'code', 'OS_AMAL'); end if;
  begin
    v_id := nullif(p_os ->> 'id', '')::bigint;
  exception when others then return jsonb_build_object('ok', false, 'code', 'OS_ID_NOTOGRI'); end;
  if p_amal in ('chiqar', 'ochir') or v_id is not null then
    select * into v_o from public.t2_bux_os where id = v_id and kompaniya_id = p_kompaniya_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'OS_YOQ'); end if;
  end if;
  if p_amal = 'ochir' then
    if exists (select 1 from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.manba_tur = 'amortizatsiya' and p.manba_id = v_id) then
      return jsonb_build_object('ok', false, 'code', 'OS_AMORTIZATSIYA_BOR', 'xabar', 'Amortizatsiya yozilgan OS o''chirilmaydi: chiqarish sanasini belgilang.');
    end if;
    delete from public.t2_bux_os where id = v_id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'bux_os_ochir', 'buxgalteriya', null, format('os=%s', v_id), 'actor:' || p_actor_id, null);
    v_res := jsonb_build_object('ok', true, 'id', v_id, 'ochirildi', true);
  elsif p_amal = 'chiqar' then
    begin v_ch := nullif(p_os ->> 'chiqarilgan_sana', '')::date; exception when others then return jsonb_build_object('ok', false, 'code', 'OS_SANA'); end;
    if v_ch is not null and v_o.foydalanish_sanasi is not null and v_ch < v_o.foydalanish_sanasi then return jsonb_build_object('ok', false, 'code', 'OS_SANA'); end if;
    update public.t2_bux_os set chiqarilgan_sana = v_ch, yangilandi = now(), aktor_id = p_actor_id where id = v_id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'bux_os_chiqar', 'buxgalteriya', v_o.obyekt_id, format('os=%s sana=%s', v_id, coalesce(v_ch::text, 'bekor')), 'actor:' || p_actor_id, null);
    v_res := jsonb_build_object('ok', true, 'id', v_id, 'chiqarilgan_sana', v_ch);
  else
    begin
      v_inv := nullif(btrim(coalesce(p_os ->> 'inv_raqam', '')), ''); v_nom := nullif(btrim(coalesce(p_os ->> 'nom', '')), '');
      v_hk := coalesce(nullif(p_os ->> 'hisob_kod', ''), '0100'); v_ek := coalesce(nullif(p_os ->> 'eskirish_kod', ''), '0200'); v_xk := coalesce(nullif(p_os ->> 'xarajat_kod', ''), '2010');
      v_ob := nullif(p_os ->> 'obyekt_id', '')::bigint; v_q := nullif(p_os ->> 'boshlangich_qiymat', '')::numeric; v_qq := coalesce(nullif(p_os ->> 'qoldiq_qiymat', '')::numeric, 0);
      v_fs := nullif(p_os ->> 'foydalanish_sanasi', '')::date; v_mo := nullif(p_os ->> 'muddat_oy', '')::integer; v_us := coalesce(nullif(p_os ->> 'usul', ''), 'togri_chiziqli');
      v_kf := coalesce(nullif(p_os ->> 'koeff', '')::numeric, 2); v_ch := nullif(p_os ->> 'chiqarilgan_sana', '')::date; v_iz := nullif(left(btrim(coalesce(p_os ->> 'izoh', '')), 300), '');
    exception when others then return jsonb_build_object('ok', false, 'code', 'OS_QIYMAT_NOTOGRI'); end;
    if v_inv is null or v_nom is null then return jsonb_build_object('ok', false, 'code', 'OS_NOM_INV'); end if;
    if v_q is not null and (v_q <= 0 or v_qq < 0 or v_qq >= v_q) then return jsonb_build_object('ok', false, 'code', 'OS_QIYMAT_NOTOGRI'); end if;
    if v_mo is not null and (v_mo < 1 or v_mo > 600) then return jsonb_build_object('ok', false, 'code', 'OS_MUDDAT'); end if;
    if v_us not in ('togri_chiziqli', 'kamayuvchi', 'yoq') or v_xk not in ('2010', '2510', '9420') or v_hk !~ '^01[0-9]{2}$' or v_ek !~ '^02[0-9]{2}$' or v_kf < 1 or v_kf > 3 then return jsonb_build_object('ok', false, 'code', 'OS_USUL_HISOB'); end if;
    if v_ch is not null and v_fs is not null and v_ch < v_fs then return jsonb_build_object('ok', false, 'code', 'OS_SANA'); end if;
    if v_ob is not null and not exists (select 1 from public.t2_obyekt o where o.id = v_ob and o.kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ'); end if;
    if (select count(*) from public.t2_bux_hisob h where h.kompaniya_id = p_kompaniya_id and h.faol and h.kod in (v_hk, v_ek)) <> 2 then return jsonb_build_object('ok', false, 'code', 'HISOB_NOTOGRI'); end if;
    if exists (select 1 from public.t2_bux_os x where x.kompaniya_id = p_kompaniya_id and lower(btrim(x.inv_raqam)) = lower(v_inv) and x.id is distinct from v_id) then return jsonb_build_object('ok', false, 'code', 'OS_INV_TAKROR'); end if;
    if v_id is null then
      insert into public.t2_bux_os(kompaniya_id, inv_raqam, nom, hisob_kod, eskirish_kod, xarajat_kod, obyekt_id, boshlangich_qiymat, qoldiq_qiymat, foydalanish_sanasi, muddat_oy, usul, koeff, chiqarilgan_sana, izoh, aktor_id)
      values (p_kompaniya_id, v_inv, v_nom, v_hk, v_ek, v_xk, v_ob, v_q, v_qq, v_fs, v_mo, v_us, v_kf, v_ch, v_iz, p_actor_id) returning id into v_id;
    else
      update public.t2_bux_os set inv_raqam = v_inv, nom = v_nom, hisob_kod = v_hk, eskirish_kod = v_ek, xarajat_kod = v_xk, obyekt_id = v_ob, boshlangich_qiymat = v_q, qoldiq_qiymat = v_qq,
             foydalanish_sanasi = v_fs, muddat_oy = v_mo, usul = v_us, koeff = v_kf, chiqarilgan_sana = v_ch, izoh = v_iz, yangilandi = now(), aktor_id = p_actor_id where id = v_id;
    end if;
    perform public.t2_audit_yoz(p_kompaniya_id, 'bux_os_saqla', 'buxgalteriya', v_ob, format('os=%s inv=%s', v_id, v_inv), 'actor:' || p_actor_id, null);
    v_res := jsonb_build_object('ok', true, 'id', v_id);
  end if;
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_os_saqla_v1', v_res);
  return v_res;
end $$;

-- 3. YOZISH: oylik amortizatsiya yurgizish (cron EMAS). p_oy oyigacha (kiritilgan) hamma OS uchun «bo'lishi kerak» jadval jurnal bilan solishtiriladi, faqat DELTA yoziladi.
-- p_dry = true: ko'rik (accounting.read), hech narsa yozilmaydi. Yozish: accounting.approve. Ikkinchi marta yurgizish = 0 yangi qator (idempotent).
create or replace function public.t2_bux_amort_yurgiz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_oy date, p_dry boolean, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb; v_oy date; v_oxir date; v_blok boolean; v_dry boolean := coalesce(p_dry, false); v_res jsonb; v_q jsonb; v_d jsonb; v_jami numeric;
  v_yangi integer; v_storno integer; v_otk integer; v_ogoh integer; v_ins integer := 0; v_otkaz jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if not v_dry then
    select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
    if found then return v_prev; end if;
  end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, case when v_dry then 'accounting.read' else 'accounting.approve' end);
  if p_oy is null then return jsonb_build_object('ok', false, 'code', 'AMORT_OY'); end if;
  v_oy := date_trunc('month', p_oy)::date; v_oxir := (v_oy + interval '1 month')::date - 1;
  if v_oy > (date_trunc('month', current_date) + interval '1 month')::date then return jsonb_build_object('ok', false, 'code', 'AMORT_KELAJAK', 'xabar', 'Kelajak oylar uchun amortizatsiya yozilmaydi.'); end if;
  v_blok := coalesce((select s.davr_blok from public.t2_bux_sozlama s where s.kompaniya_id = p_kompaniya_id), true);
  if not v_dry then perform pg_advisory_xact_lock(hashtextextended('t2_bux_amort:' || p_kompaniya_id, 0)); end if;

  with hisob as (select h.kod from public.t2_bux_hisob h where h.kompaniya_id = p_kompaniya_id and h.faol),
  maqsad as (
    select o.id as os_id, j.oy, o.xarajat_kod as dt_kod, o.eskirish_kod as kt_kod, case when o.xarajat_kod = '2010' then o.obyekt_id else null end as obyekt_id, j.summa
      from public.t2_bux_os o
      cross join lateral public._t2_bux_os_jadval(o, v_oxir) j
     where o.kompaniya_id = p_kompaniya_id and (o.xarajat_kod <> '2010' or o.obyekt_id is not null)
       and o.xarajat_kod in (select kod from hisob) and o.eskirish_kod in (select kod from hisob)
  ), joriy as (
    select p.manba_id as os_id, date_trunc('month', p.sana)::date as oy, p.dt_kod, p.kt_kod, p.obyekt_id, sum(p.summa) as summa
      from public.t2_bux_provodka p
     where p.kompaniya_id = p_kompaniya_id and p.manba_tur = 'amortizatsiya' and p.sana <= v_oxir
     group by 1, 2, 3, 4, 5
  ), delta as (
    select coalesce(m.os_id, c.os_id) as os_id, coalesce(m.oy, c.oy) as oy, coalesce(m.dt_kod, c.dt_kod) as dt_kod, coalesce(m.kt_kod, c.kt_kod) as kt_kod,
           coalesce(m.obyekt_id, c.obyekt_id) as obyekt_id, coalesce(m.summa, 0) - coalesce(c.summa, 0) as farq
      from maqsad m full join joriy c on m.os_id = c.os_id and m.oy = c.oy and m.dt_kod = c.dt_kod and m.kt_kod = c.kt_kod and m.obyekt_id is not distinct from c.obyekt_id
     where coalesce(m.summa, 0) <> coalesce(c.summa, 0)
  )
  select coalesce(jsonb_agg(jsonb_build_object('os_id', x.os_id, 'oy', x.oy, 'dt', x.dt_kod, 'kt', x.kt_kod, 'obyekt_id', x.obyekt_id, 'farq', x.farq, 'yopiq', x.yopiq, 'inv_raqam', x.inv_raqam) order by x.oy, x.inv_raqam, x.os_id), '[]'::jsonb)
    into v_d
    from (select d.*, o.inv_raqam,
                 exists (select 1 from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.holat = 'yopiq' and z.oy = d.oy) as yopiq
            from delta d left join public.t2_bux_os o on o.id = d.os_id) x;

  select count(*) filter (where e.farq > 0 and not (v_blok and e.yopiq)), count(*) filter (where e.farq < 0 and not (v_blok and e.yopiq)),
         count(*) filter (where v_blok and e.yopiq), count(*) filter (where not v_blok and e.yopiq), coalesce(sum(e.farq) filter (where not (v_blok and e.yopiq)), 0)
    into v_yangi, v_storno, v_otk, v_ogoh, v_jami
    from jsonb_to_recordset(v_d) as e(farq numeric, yopiq boolean);
  select coalesce(jsonb_agg(z.e order by z.n), '[]'::jsonb) into v_q from (select t.e, t.n from jsonb_array_elements(v_d) with ordinality as t(e, n) order by t.n limit 300) z;

  -- Amortizatsiya BERMAYDIGAN faol OS lar (null != 0): sababi bilan sanaladi.
  select jsonb_build_object('qiymat_yoq', count(*) filter (where o.boshlangich_qiymat is null),
           'sana_yoq', count(*) filter (where o.boshlangich_qiymat is not null and o.foydalanish_sanasi is null),
           'muddat_yoq', count(*) filter (where o.boshlangich_qiymat is not null and o.foydalanish_sanasi is not null and o.muddat_oy is null),
           'obyekt_yoq', count(*) filter (where o.xarajat_kod = '2010' and o.obyekt_id is null and o.boshlangich_qiymat is not null),
           'hisob_yoq', count(*) filter (where not exists (select 1 from public.t2_bux_hisob h where h.kompaniya_id = p_kompaniya_id and h.faol and h.kod = o.xarajat_kod)
                                            or not exists (select 1 from public.t2_bux_hisob h where h.kompaniya_id = p_kompaniya_id and h.faol and h.kod = o.eskirish_kod)))
    into v_otkaz from public.t2_bux_os o where o.kompaniya_id = p_kompaniya_id and o.usul <> 'yoq' and o.chiqarilgan_sana is null;

  if not v_dry then
    insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, obyekt_id, manba_tur, manba_id, qism, tur, izoh, aktor_id)
    select p_kompaniya_id, (e.oy + interval '1 month')::date - 1, e.dt, e.kt, e.farq, e.obyekt_id, 'amortizatsiya', e.os_id, 'asosiy', 'avto', 'Amortizatsiya ' || to_char(e.oy, 'YYYY-MM'), p_actor_id
      from jsonb_to_recordset(v_d) as e(os_id bigint, oy date, dt text, kt text, obyekt_id bigint, farq numeric, yopiq boolean)
     where not (v_blok and e.yopiq);
    get diagnostics v_ins = row_count;
    perform public.t2_audit_yoz(p_kompaniya_id, 'bux_amort_yurgiz', 'buxgalteriya', null, format('oy=%s yangi=%s storno=%s', v_oy, v_yangi, v_storno), 'actor:' || p_actor_id, null);
  end if;
  v_res := jsonb_build_object('ok', true, 'dry', v_dry, 'oy', v_oy, 'yangi', v_yangi, 'storno', v_storno, 'jami', v_jami, 'yopiq_davr_otkazildi', v_otk, 'yopiq_davr_ogohlantirish', v_ogoh,
                              'otkazilgan', v_otkaz, 'qatorlar', v_q, 'yozildi', v_ins);
  if not v_dry then
    insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_amort_yurgiz_v1', v_res);
  end if;
  return v_res;
end $$;

revoke all on function public._t2_bux_os_jadval(public.t2_bux_os, date) from public, anon, authenticated;
revoke all on function public.t2_bux_os_v1(bigint, bigint, date, integer) from public, anon, authenticated;
revoke all on function public.t2_bux_os_saqla_v1(bigint, bigint, text, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.t2_bux_amort_yurgiz_v1(bigint, bigint, date, boolean, uuid) from public, anon, authenticated;
grant execute on function public.t2_bux_os_v1(bigint, bigint, date, integer) to service_role;
grant execute on function public.t2_bux_os_saqla_v1(bigint, bigint, text, jsonb, uuid) to service_role;
grant execute on function public.t2_bux_amort_yurgiz_v1(bigint, bigint, date, boolean, uuid) to service_role;

commit;
