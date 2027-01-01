-- 20270304110500 t2_bux_hisobdor_v1 - XODIMGA BERILGAN NAQD PUL (podotchyot): kimga berildi, chek bilan hisobot, qaytim, kimda qancha qoldi (docs/BUX_1C_DAN_KUCHLI.md 7-bo'lim).
-- QO'LLANMAGAN: egasi tasdig'i kerak. Mavjud pul formulasi va kassa orderi funksiyasi O'ZGARMAYDI.
--
-- MUAMMO: kassa orderida xodim ustuni yo'q edi (ismi asos matnida), 4230 hisob rejasida ham yo'q edi: prorabga berilgan pul kimda qolgani hech qayerda ko'rinmasdi.
-- YECHIM:
--   1) t2_bux_kassa_order.kadr_id: orderdagi xodim. Order faqat mavjud t2_bux_kassa_yoz_v1 orqali yoziladi (raqam, qoldiq, takror tekshiruvi o'sha), qarshi hisob - 4230.
--   2) Avans hisoboti (t2_bux_hisobdor_hisobot + t2_bux_hisobdor_chek): har chek bitta qator, yozuvi Dt <...> / Kt 4230.
--   3) Qoldiq = berilgan - qaytargan - hisobot bergan; 4230 jurnal qoldig'i bilan solishtiriladi, farqi sababi bilan chiqadi.
-- IKKI MARTA SANALMAYDI:
--   * obyekt xarajati bitta joyda - t2_xarajat. 'yangi' chek xarajatni MAVJUD t2_xarajat_kirit_v1 bilan yozadi, hisobot esa faqat shu xarajat kreditlagan hisobni yopadi (Dt 6010 / Kt 4230):
--     xarajat ikkinchi marta debetlanmaydi. Oldin yozilgan xarajat yoki ombor kirimi bo'lsa chek shunga bog'lanadi, yangi xarajat ochilmaydi.
--   * material - ombor kirimi orqali, mehnat - oylik va naryad orqali, subpudrat va yetkazib beruvchi - shartnoma to'lovi orqali. Bular hisobotda 'yangi' bo'lib yozilmaydi.
--   * ish haqi avansi (4220, 6710) bu yerga kirmaydi; bu yerdagi pul oylikka kirmaydi.
-- HAL QILINMAGAN QOIDALAR (taxmin qilinmagan, 12-hisobdor-savollari): muddat, oylikdan ushlash, chekdagi QQS, xizmat safari kunlik puli, cheksiz xarajat, xodimning o'zi kiritishi.
-- Ruxsat: o'qish accounting.read, yozish accounting.write (order - kassa orderi qoidasi bilan). Faqat service_role (shlyuz).
begin;
set local lock_timeout = '3s';

do $pre$
begin
  if to_regclass('public.t2_bux_kassa_order') is null or to_regclass('public.t2_kadr_mustaqil') is null or to_regclass('public.t2_ombor_narx_keyin') is null
     or to_regprocedure('public.t2_bux_kassa_yoz_v1(bigint,bigint,text,date,numeric,text,bigint,bigint,bigint,text,uuid,boolean)') is null
     or to_regprocedure('public.t2_xarajat_kirit_v1(bigint,bigint,bigint,bigint,date,text,numeric,text,text,uuid)') is null
     or to_regprocedure('public.t2_xarajat_bekor_v1(bigint,bigint,bigint,integer)') is null
     or to_regprocedure('public._t2_bux_qoida_kafolat(bigint,text)') is null or to_regprocedure('public._t2_bux_manba_analitika(bigint,text,bigint,bigint)') is null then
    raise exception '20270304110500: oldingi migratsiyalar yetishmaydi (20261216230000, 20270204001800, 20270223120000, 20270228140000)';
  end if;
end $pre$;

-- 1. Hisob rejasi: 4230 (BHMS 21: umumxo'jalik xarajatlari uchun berilgan avanslar). 4220 qo'shilgandagi bilan bir xil yo'l: buxgalter tasdig'ini kutadi (tekshirilsin).
insert into public.t2_bux_hisob(kompaniya_id, kod, nom_uz, nom_ru, tur, kontragent_analitika, standart, tekshirilsin)
select z.kompaniya_id, '4230', 'Xodimga xo''jalik xarajati uchun berilgan pul', 'Подотчётные суммы (хозяйственные расходы)', 'aktiv', false, true, true
  from (select distinct kompaniya_id from public.t2_bux_hisob) z
on conflict (kompaniya_id, kod) do nothing;
update public.t2_bux_hisobot_qator set hisoblar = array_append(hisoblar, '4230') where forma = 'balans' and kod = 'A5' and '4310' = any(hisoblar) and not ('4230' = any(hisoblar));
insert into public.t2_bux_shablon(shablon, kalit, dt_kod, kt_kod, qiymat, izoh)
select s.shablon, 'hisobdor.hisob', '4230', null, null, 'Xodimga hisobot sharti bilan berilgan naqd pul hisobi. T - tekshirilsin'
  from (select distinct shablon from public.t2_bux_shablon) s
on conflict (shablon, kalit) do nothing;
do $seed$
declare v_def text; v_old text := E'(''5010'', ''Kassa (so''''m)'',';
begin
  v_def := pg_get_functiondef('public._t2_bux_hisob_seed(bigint)'::regprocedure);
  if v_def like '%BUX_HISOBDOR_4230_V1%' then return; end if;
  if (length(v_def) - length(replace(v_def, v_old, ''))) <> length(v_old) then raise exception 'BUX_HISOBDOR: _t2_bux_hisob_seed kutilgan moslik topilmadi'; end if;
  execute replace(v_def, v_old, E'(''4230'', ''Xodimga xo''''jalik xarajati uchun berilgan pul'', ''Подотчётные суммы (хозяйственные расходы)'', ''aktiv'', false), /* BUX_HISOBDOR_4230_V1 */\n      ' || v_old);
end $seed$;
-- 2. Orderdagi xodim va avans hisoboti
alter table public.t2_bux_kassa_order add column if not exists kadr_id bigint references public.t2_kadr_mustaqil(id);
comment on column public.t2_bux_kassa_order.kadr_id is 'Hisobot sharti bilan pul olgan yoki qaytargan xodim (qarshi hisob hisobdor.hisob, odatda 4230). NULL - xodim ko''rsatilmagan.';
create index if not exists t2_bux_kassa_order_kadr_idx on public.t2_bux_kassa_order (kompaniya_id, kadr_id) where kadr_id is not null;

create table if not exists public.t2_bux_hisobdor_hisobot (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  kadr_id bigint not null references public.t2_kadr_mustaqil(id),
  yil integer not null,
  raqam integer not null check (raqam > 0),
  sana date not null,
  summa numeric(18, 2) not null check (summa > 0),
  izoh text,
  holat text not null default 'faol' check (holat in ('faol', 'bekor')),
  aktor_id bigint,
  yaratildi timestamptz not null default now(),
  bekor_actor_id bigint,
  bekor_vaqt timestamptz,
  unique (kompaniya_id, yil, raqam)
);
create index if not exists t2_bux_hisobdor_hisobot_kadr_idx on public.t2_bux_hisobdor_hisobot (kompaniya_id, kadr_id);
comment on table public.t2_bux_hisobdor_hisobot is 'Avans hisoboti: xodim hisobot sharti bilan olgan pulni nimaga sarflagani. Raqam kompaniya + yil bo''yicha ketma-ket.';
create table if not exists public.t2_bux_hisobdor_chek (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  hisobot_id bigint not null references public.t2_bux_hisobdor_hisobot(id) on delete cascade,
  tur text not null check (tur in ('yangi', 'xarajat', 'ombor', 'hisob')),
  chek_raqam text not null check (length(btrim(chek_raqam)) > 0),
  chek_sana date not null,
  summa numeric(18, 2) not null check (summa > 0),
  dt_kod text not null check (dt_kod ~ '^[0-9]{4}$'),
  obyekt_id bigint references public.t2_obyekt(id),
  kontragent_id bigint,
  shartnoma_id bigint,
  xarajat_id bigint references public.t2_xarajat(id),
  harakat_id bigint references public.t2_sklad_harakat(id),
  provodka_id bigint,
  izoh text
);
create index if not exists t2_bux_hisobdor_chek_hisobot_idx on public.t2_bux_hisobdor_chek (hisobot_id);
create index if not exists t2_bux_hisobdor_chek_xarajat_idx on public.t2_bux_hisobdor_chek (xarajat_id) where xarajat_id is not null;
create index if not exists t2_bux_hisobdor_chek_harakat_idx on public.t2_bux_hisobdor_chek (harakat_id) where harakat_id is not null;
comment on table public.t2_bux_hisobdor_chek is 'Avans hisobotining bitta cheki. yangi - xarajat shu yerda ochildi; xarajat / ombor - oldin yozilgan hujjat yopiladi; hisob - obyektsiz xarajat hisobi. Provodka manba_tur=hisobdor.';
alter table public.t2_bux_hisobdor_hisobot enable row level security;
alter table public.t2_bux_hisobdor_chek enable row level security;
revoke all on public.t2_bux_hisobdor_hisobot, public.t2_bux_hisobdor_chek from public, anon, authenticated, service_role;
revoke all on sequence public.t2_bux_hisobdor_hisobot_id_seq, public.t2_bux_hisobdor_chek_id_seq from public, anon, authenticated;

do $nom$
declare v_def text; v_old text := 'else public._t2_bux_hujjat_nomi_s4asos(p_kompaniya_id, p_tur, p_id) end';
begin
  v_def := pg_get_functiondef('public._t2_bux_hujjat_nomi(bigint,text,bigint)'::regprocedure);
  if v_def like '%bux_hisobdor_v1%' then return; end if;
  if (length(v_def) - length(replace(v_def, v_old, ''))) <> length(v_old) then raise exception 'BUX_HISOBDOR: _t2_bux_hujjat_nomi kutilgan moslik topilmadi'; end if;
  execute replace(v_def, v_old, 'when p_tur = ''hisobdor'' then /* bux_hisobdor_v1 */ (select ''Avans hisoboti №'' || h.raqam || ''/'' || h.yil || '': '' || k.ism_sharif from public.t2_bux_hisobdor_chek c join public.t2_bux_hisobdor_hisobot h on h.id = c.hisobot_id join public.t2_kadr_mustaqil k on k.id = h.kadr_id where c.id = p_id and c.kompaniya_id = p_kompaniya_id)
    ' || v_old);
end $nom$;

-- 3. Ichki: hisob kodi va xodimdagi qoldiq
create or replace function public._t2_bux_hisobdor_kod_v1(p_kompaniya_id bigint) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select m.dt_kod from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'hisobdor.hisob' and m.dt_kod is not null), '4230')
$$;
create or replace function public._t2_bux_hisobdor_qoldiq_v1(p_kompaniya_id bigint, p_kadr_id bigint) returns numeric
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select sum(case when o.tur = 'chiqim' then o.summa else -o.summa end) from public.t2_bux_kassa_order o
                    where o.kompaniya_id = p_kompaniya_id and o.kadr_id = p_kadr_id and o.holat = 'faol' and o.qarshi_hisob = public._t2_bux_hisobdor_kod_v1(p_kompaniya_id)), 0)
       - coalesce((select sum(h.summa) from public.t2_bux_hisobdor_hisobot h where h.kompaniya_id = p_kompaniya_id and h.kadr_id = p_kadr_id and h.holat = 'faol'), 0)
$$;

-- 4. O'qish. Daftarni o'qiy olmaydigan, lekin kassa orderi yozadigan odamga (kassir) faqat xodim, ism va qoldiq.
create or replace function public.t2_bux_hisobdor_v1(p_kompaniya_id bigint, p_actor_id bigint, p_kadr_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare v_h text; v_x jsonb; v_tor boolean := false; v_saldo numeric; v_jami numeric; v_xodimsiz jsonb; v_xs numeric; v_o jsonb; v_r jsonb; v_kh jsonb; v_kl jsonb;
begin
  begin
    perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  exception when insufficient_privilege then
    perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'cash.write'); v_tor := true;
  end;
  v_h := public._t2_bux_hisobdor_kod_v1(p_kompaniya_id);
  with o as (
    select o.kadr_id, sum(o.summa) filter (where o.tur = 'chiqim') as berilgan, sum(o.summa) filter (where o.tur = 'kirim') as qaytgan, max(o.sana) filter (where o.tur = 'chiqim') as oxirgi
      from public.t2_bux_kassa_order o where o.kompaniya_id = p_kompaniya_id and o.kadr_id is not null and o.holat = 'faol' and o.qarshi_hisob = v_h group by 1
  ), h as (
    select h.kadr_id, sum(h.summa) as hisobot from public.t2_bux_hisobdor_hisobot h where h.kompaniya_id = p_kompaniya_id and h.holat = 'faol' group by 1
  ), b as (
    select k.id, k.ism_sharif, k.lavozim, coalesce(k.holat, 'faol') as holat, coalesce(o.berilgan, 0) as berilgan, coalesce(o.qaytgan, 0) as qaytgan, coalesce(h.hisobot, 0) as hisobot, o.oxirgi,
           coalesce(o.berilgan, 0) - coalesce(o.qaytgan, 0) - coalesce(h.hisobot, 0) as qoldiq
      from public.t2_kadr_mustaqil k left join o on o.kadr_id = k.id left join h on h.kadr_id = k.id
     where k.kompaniya_id = p_kompaniya_id and (coalesce(k.holat, 'faol') = 'faol' or o.kadr_id is not null or h.kadr_id is not null)
  )
  select coalesce(jsonb_agg(case when v_tor then jsonb_build_object('kadr_id', b.id, 'ism', b.ism_sharif, 'qoldiq', b.qoldiq)
           else jsonb_build_object('kadr_id', b.id, 'ism', b.ism_sharif, 'lavozim', b.lavozim, 'faol', b.holat = 'faol', 'berilgan', b.berilgan, 'qaytgan', b.qaytgan, 'hisobot', b.hisobot,
                  'qoldiq', b.qoldiq, 'oxirgi_berilgan', b.oxirgi, 'eng_eski', e.sana) end order by abs(b.qoldiq) desc, b.ism_sharif, b.id), '[]'::jsonb),
         coalesce(sum(b.qoldiq), 0)
    into v_x, v_jami
    from b
    -- Eng eski yopilmagan berish sanasi: hisobot va qaytim avval eng eski pulni yopadi.
    left join lateral (
      select min(z.sana) as sana from (
        select o.sana, sum(o.summa) over (order by o.sana, o.id) as yig from public.t2_bux_kassa_order o
         where b.qoldiq > 0 and o.kompaniya_id = p_kompaniya_id and o.kadr_id = b.id and o.holat = 'faol' and o.tur = 'chiqim' and o.qarshi_hisob = v_h) z
       where z.yig > b.berilgan - b.qoldiq) e on true;
  if v_tor then return jsonb_build_object('ok', true, 'hisob', v_h, 'xodimlar', v_x, 'tor', true); end if;

  select coalesce(sum(case when p.dt_kod = v_h then p.summa when p.kt_kod = v_h then -p.summa else 0 end), 0) into v_saldo
    from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and (p.dt_kod = v_h or p.kt_kod = v_h);
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'tur', o.tur, 'raqam', o.raqam, 'yil', o.yil, 'sana', o.sana, 'summa', o.summa, 'asos', o.asos) order by o.sana desc, o.id desc), '[]'::jsonb),
         coalesce(sum(case when o.tur = 'chiqim' then o.summa else -o.summa end), 0) into v_xodimsiz, v_xs
    from public.t2_bux_kassa_order o where o.kompaniya_id = p_kompaniya_id and o.kadr_id is null and o.holat = 'faol' and o.qarshi_hisob = v_h;
  if p_kadr_id is not null then
    select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'tur', o.tur, 'raqam', o.raqam, 'yil', o.yil, 'sana', o.sana, 'summa', o.summa, 'asos', o.asos, 'holat', o.holat) order by o.sana, o.id), '[]'::jsonb) into v_o
      from public.t2_bux_kassa_order o where o.kompaniya_id = p_kompaniya_id and o.kadr_id = p_kadr_id;
    select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'raqam', h.raqam, 'yil', h.yil, 'sana', h.sana, 'summa', h.summa, 'izoh', h.izoh, 'holat', h.holat, 'cheklar',
             (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'tur', c.tur, 'chek_raqam', c.chek_raqam, 'chek_sana', c.chek_sana, 'summa', c.summa, 'dt_kod', c.dt_kod, 'izoh', c.izoh,
                       'obyekt_id', c.obyekt_id, 'obyekt', ob.nom, 'xarajat_id', c.xarajat_id, 'harakat_id', c.harakat_id, 'material', s.nomi,
                       -- Omborga kirim bo'lgan material keyin yetkazib beruvchi qarziga ham yozilgan bo'lsa jurnalda ikki marta turadi.
                       'keyin_qarzga', h.holat = 'faol' and c.tur = 'ombor' and c.shartnoma_id is null and exists (select 1 from public.t2_qarz_asos a where a.kompaniya_id = p_kompaniya_id and a.sklad_harakat_id = c.harakat_id and a.holat = 'faol'),
                       'manba_bekor', h.holat = 'faol' and (x.holat = 'bekor' or s.holat = 'bekor')) order by c.id), '[]'::jsonb)
                from public.t2_bux_hisobdor_chek c left join public.t2_obyekt ob on ob.id = c.obyekt_id left join public.t2_sklad_harakat s on s.id = c.harakat_id left join public.t2_xarajat x on x.id = c.xarajat_id
               where c.hisobot_id = h.id)) order by h.sana desc, h.id desc), '[]'::jsonb) into v_r
      from public.t2_bux_hisobdor_hisobot h where h.kompaniya_id = p_kompaniya_id and h.kadr_id = p_kadr_id;
    -- Hisobotga bog'lash uchun nomzodlar: oxirgi 90 kundagi, hali to'liq yopilmagan ombor kirimi va xarajat.
    select coalesce(jsonb_agg(y.j order by y.sana desc, y.id desc), '[]'::jsonb) into v_kh from (
      select s.id, s.sana, jsonb_build_object('id', s.id, 'sana', s.sana, 'nomi', s.nomi, 'hajm', s.obyomi, 'birlik', s.birligi, 'obyekt', ob.nom, 'postavshik', s.postavshik,
             'summa', public._t2_sklad_summa_v1(s.obyomi, coalesce(nullif(s.narx, 0), kn.narx)), 'qarzda', exists (select 1 from public.t2_qarz_asos a where a.kompaniya_id = p_kompaniya_id and a.sklad_harakat_id = s.id and a.holat = 'faol')) as j
        from public.t2_sklad_harakat s left join public.t2_obyekt ob on ob.id = s.obyekt_id
        left join lateral (select n.narx from public.t2_ombor_narx_keyin n where n.kompaniya_id = s.kompaniya_id and n.harakat_id = s.id) kn on true
       where s.kompaniya_id = p_kompaniya_id and s.operatsiya = 'prixod' and coalesce(s.holat, 'faol') = 'faol' and s.sana >= current_date - 90
         and not exists (select 1 from public.t2_bux_hisobdor_chek c join public.t2_bux_hisobdor_hisobot h on h.id = c.hisobot_id and h.holat = 'faol' where c.harakat_id = s.id)
       order by s.sana desc, s.id desc limit 300) y;
    select coalesce(jsonb_agg(y.j order by y.sana desc, y.id desc), '[]'::jsonb) into v_kl from (
      select x.id, x.sana, jsonb_build_object('id', x.id, 'sana', x.sana, 'kat', x.kat, 'summa', x.summa, 'hujjat', x.hujjat_ref, 'izoh', x.izoh, 'obyekt', ob.nom) as j
        from public.t2_xarajat x left join public.t2_obyekt ob on ob.id = x.obyekt_id
       where x.kompaniya_id = p_kompaniya_id and x.holat = 'faol' and x.summa > 0 and x.kat in ('МАШ', 'ОБ', 'OTK') and x.sana >= current_date - 90
         and not exists (select 1 from public.t2_bux_hisobdor_chek c join public.t2_bux_hisobdor_hisobot h on h.id = c.hisobot_id and h.holat = 'faol' where c.xarajat_id = x.id)
       order by x.sana desc, x.id desc limit 300) y;
  end if;
  return jsonb_build_object('ok', true, 'hisob', v_h, 'tor', false,
    'hisob_bor', exists (select 1 from public.t2_bux_hisob g where g.kompaniya_id = p_kompaniya_id and g.kod = v_h and g.faol),
    'xodimlar', v_x, 'jami', v_jami, 'jurnal', v_saldo, 'xodimsiz', v_xodimsiz, 'xodimsiz_jami', v_xs, 'boshqa_yozuv', v_saldo - v_jami - v_xs,
    'kadr_id', p_kadr_id, 'orderlar', v_o, 'hisobotlar', v_r, 'kirimlar', v_kh, 'xarajatlar', v_kl);
end $fn$;

-- 5. Yozish: order | bogla | hisobot | hisobot_bekor
create or replace function public.t2_bux_hisobdor_yoz_v1(p_kompaniya_id bigint, p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $fn$
declare
  j jsonb := coalesce(p_data, '{}'::jsonb); v_amal text := j ->> 'amal'; v_h text; v_kadr bigint; v_ism text; v_res jsonb; v_prev record; v_q numeric;
  v_sana date; v_summa numeric; v_tur text; o public.t2_bux_kassa_order%rowtype; h public.t2_bux_hisobdor_hisobot%rowtype;
  c jsonb; n integer := 0; v_jami numeric := 0; v_qatorlar jsonb := '[]'::jsonb; v_shubha jsonb := '[]'::jsonb; v_ok text[]; v_dt text; v_kt text; v_kat text; v_ob bigint; v_kid bigint; v_sh bigint;
  v_xid bigint; v_hid bigint; v_cs date; v_cr text; v_qid bigint; v_nomi text; v_narx numeric; v_bor numeric; v_id bigint; v_yil integer; v_raqam integer; v_pid bigint; v_cid bigint; v_xs date;
  x public.t2_xarajat%rowtype; s public.t2_sklad_harakat%rowtype;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if v_amal is null or v_amal not in ('order', 'bogla', 'hisobot', 'hisobot_bekor') then return jsonb_build_object('ok', false, 'code', 'AMAL_NOTOGRI'); end if;
  v_h := public._t2_bux_hisobdor_kod_v1(p_kompaniya_id);

  if v_amal in ('order', 'bogla', 'hisobot') then
    if coalesce(j ->> 'kadr_id', '') !~ '^[1-9][0-9]{0,17}$' then return jsonb_build_object('ok', false, 'code', 'KADR_YOQ'); end if;
    v_kadr := (j ->> 'kadr_id')::bigint;
    select k.ism_sharif into v_ism from public.t2_kadr_mustaqil k where k.id = v_kadr and k.kompaniya_id = p_kompaniya_id;
  end if;

  -- Pul berish / qaytarish: mavjud kassa orderi (ruxsat, raqam, qoldiq, takror tekshiruvi o'sha funksiyada).
  if v_amal = 'order' then
    v_tur := j ->> 'tur';
    if coalesce(j ->> 'summa', '') !~ '^[0-9]{1,15}([.][0-9]{1,2})?$' or coalesce(j ->> 'sana', '') !~ '^\d{4}-\d{2}-\d{2}$' or v_tur is null or v_tur not in ('kirim', 'chiqim') then
      return jsonb_build_object('ok', false, 'code', 'KASSA_MAYDON');
    end if;
    v_summa := (j ->> 'summa')::numeric; v_sana := (j ->> 'sana')::date;
    -- Ruxsatsiz odamga xodim bor-yo'qligi ham aytilmaydi: avval ruxsat.
    begin perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.write');
    exception when insufficient_privilege then perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'cash.write'); end;
    if v_ism is null then return jsonb_build_object('ok', false, 'code', 'KADR_YOQ'); end if;
    perform pg_advisory_xact_lock(hashtextextended('t2_bux_hisobdor:' || p_kompaniya_id, 0));
    if not exists (select 1 from public.t2_onboarding_command_log l where l.operation_id = p_operation_id) then
      v_q := public._t2_bux_hisobdor_qoldiq_v1(p_kompaniya_id, v_kadr);
      if v_tur = 'kirim' and v_summa > v_q and (j ->> 'qaytim_tasdiq') is distinct from 'true' then
        return jsonb_build_object('ok', false, 'code', 'QAYTIM_KOP', 'tasdiq_kerak', true, 'qoldiq', v_q,
          'xabar', format('%s da %s turibdi, qaytarilayotgan summa undan ko''p. To''g''ri bo''lsa, tasdiqlang.', v_ism, v_q));
      end if;
    end if;
    v_res := public.t2_bux_kassa_yoz_v1(p_actor_id, p_kompaniya_id, v_tur, v_sana, v_summa, v_h, null, null, null,
      left(v_ism || coalesce(': ' || nullif(btrim(coalesce(j ->> 'asos', '')), ''), ''), 300), p_operation_id, coalesce((j ->> 'tasdiq') = 'true', false));
    if (v_res ->> 'ok')::boolean is not true then return v_res; end if;
    select * into o from public.t2_bux_kassa_order where id = (v_res ->> 'id')::bigint and kompaniya_id = p_kompaniya_id for update;
    if not found or o.qarshi_hisob <> v_h or (o.kadr_id is not null and o.kadr_id <> v_kadr) then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND'); end if;
    if o.kadr_id is null then update public.t2_bux_kassa_order set kadr_id = v_kadr where id = o.id; end if;
    return v_res || jsonb_build_object('kadr_id', v_kadr, 'xodimda', public._t2_bux_hisobdor_qoldiq_v1(p_kompaniya_id, v_kadr));
  end if;

  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.write');
  select l.actor_id, l.command, l.natija into v_prev from public.t2_onboarding_command_log l where l.operation_id = p_operation_id;
  if found then
    if v_prev.actor_id is distinct from p_actor_id or v_prev.command is distinct from 'bux_hisobdor_yoz_v1' or (v_prev.natija ->> 'kompaniya_id')::bigint is distinct from p_kompaniya_id then
      return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND');
    end if;
    return v_prev.natija || jsonb_build_object('takror', true);
  end if;
  if v_amal <> 'hisobot_bekor' and v_ism is null then return jsonb_build_object('ok', false, 'code', 'KADR_YOQ'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_bux_hisobdor:' || p_kompaniya_id, 0));

  -- Oldin yozilgan, xodimi ko'rsatilmagan orderga xodim qo'yish (yoki noto'g'ri xodimni almashtirish). Jurnal o'zgarmaydi.
  if v_amal = 'bogla' then
    if coalesce(j ->> 'order_id', '') !~ '^[1-9][0-9]{0,17}$' then return jsonb_build_object('ok', false, 'code', 'ORDER_YOQ'); end if;
    select * into o from public.t2_bux_kassa_order where id = (j ->> 'order_id')::bigint and kompaniya_id = p_kompaniya_id for update;
    if not found or o.holat <> 'faol' then return jsonb_build_object('ok', false, 'code', 'ORDER_YOQ'); end if;
    if o.qarshi_hisob <> v_h or o.kontragent_id is not null then return jsonb_build_object('ok', false, 'code', 'ORDER_HISOBDOR_EMAS'); end if;
    update public.t2_bux_kassa_order set kadr_id = v_kadr where id = o.id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'bux_hisobdor_bogla', 'buxgalteriya', null, format('order=%s kadr=%s oldingi=%s', o.id, v_kadr, coalesce(o.kadr_id::text, '-')), 'actor:' || p_actor_id, null);
    v_res := jsonb_build_object('ok', true, 'kompaniya_id', p_kompaniya_id, 'order_id', o.id, 'kadr_id', v_kadr);

  elsif v_amal = 'hisobot_bekor' then
    if coalesce(j ->> 'id', '') !~ '^[1-9][0-9]{0,17}$' then return jsonb_build_object('ok', false, 'code', 'HISOBOT_YOQ'); end if;
    select * into h from public.t2_bux_hisobdor_hisobot where id = (j ->> 'id')::bigint and kompaniya_id = p_kompaniya_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'HISOBOT_YOQ'); end if;
    if h.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'ALLAQACHON_BEKOR'); end if;
    if exists (select 1 from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.holat = 'yopiq' and (z.oy = date_trunc('month', h.sana)::date
                 or z.oy in (select date_trunc('month', x2.sana)::date from public.t2_bux_hisobdor_chek c2 join public.t2_xarajat x2 on x2.id = c2.xarajat_id where c2.hisobot_id = h.id and c2.tur = 'yangi')))
       then return jsonb_build_object('ok', false, 'code', 'DAVR_YOPIQ'); end if;
    insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, kontragent_id, shartnoma_id, obyekt_id, manba_tur, manba_id, qism, tur, storno_id, izoh, aktor_id)
    select p.kompaniya_id, p.sana, p.dt_kod, p.kt_kod, -p.summa, p.kontragent_id, p.shartnoma_id, p.obyekt_id, p.manba_tur, p.manba_id, p.qism, 'storno', p.id, 'Avans hisoboti bekor', p_actor_id
      from public.t2_bux_provodka p join public.t2_bux_hisobdor_chek c2 on c2.hisobot_id = h.id and p.manba_id = c2.id
     where p.kompaniya_id = p_kompaniya_id and p.manba_tur = 'hisobdor' and p.tur = 'qolda' and not exists (select 1 from public.t2_bux_provodka z where z.storno_id = p.id);
    for v_xid in select c2.xarajat_id from public.t2_bux_hisobdor_chek c2 where c2.hisobot_id = h.id and c2.tur = 'yangi' loop
      v_res := public.t2_xarajat_bekor_v1(p_kompaniya_id, p_actor_id, v_xid, null);
      if (v_res ->> 'ok')::boolean is not true then raise exception 'HISOBDOR_XARAJAT_BEKOR: %', v_res; end if;
    end loop;
    update public.t2_bux_hisobdor_hisobot set holat = 'bekor', bekor_actor_id = p_actor_id, bekor_vaqt = now() where id = h.id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'bux_hisobdor_bekor', 'buxgalteriya', null, format('hisobot=%s kadr=%s', h.id, h.kadr_id), 'actor:' || p_actor_id, null);
    v_res := jsonb_build_object('ok', true, 'kompaniya_id', p_kompaniya_id, 'id', h.id, 'xodimda', public._t2_bux_hisobdor_qoldiq_v1(p_kompaniya_id, h.kadr_id));

  else -- hisobot
    if coalesce(j ->> 'sana', '') !~ '^\d{4}-\d{2}-\d{2}$' or jsonb_typeof(j -> 'cheklar') is distinct from 'array' or jsonb_array_length(j -> 'cheklar') not between 1 and 100 then
      return jsonb_build_object('ok', false, 'code', 'HISOBOT_MAYDON');
    end if;
    v_sana := (j ->> 'sana')::date;
    if exists (select 1 from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.holat = 'yopiq' and z.oy = date_trunc('month', v_sana)::date) then return jsonb_build_object('ok', false, 'code', 'DAVR_YOPIQ'); end if;
    if not exists (select 1 from public.t2_bux_hisob g where g.kompaniya_id = p_kompaniya_id and g.kod = v_h and g.faol) then return jsonb_build_object('ok', false, 'code', 'HISOB_NOTOGRI'); end if;
    v_ok := array(select jsonb_array_elements_text(case when jsonb_typeof(j -> 'tasdiq') = 'array' then j -> 'tasdiq' else '[]'::jsonb end));

    for c in select e from jsonb_array_elements(j -> 'cheklar') e loop
      n := n + 1; v_dt := null; v_ob := null; v_kid := null; v_sh := null; v_xid := null; v_hid := null; v_kat := null; v_nomi := null;
      v_cr := left(btrim(coalesce(c ->> 'chek_raqam', '')), 60);
      if v_cr = '' then return jsonb_build_object('ok', false, 'code', 'CHEK_RAQAM', 'qator', n); end if;
      if coalesce(c ->> 'chek_sana', '') !~ '^\d{4}-\d{2}-\d{2}$' or (c ->> 'chek_sana')::date > v_sana then return jsonb_build_object('ok', false, 'code', 'CHEK_SANA', 'qator', n); end if;
      v_cs := (c ->> 'chek_sana')::date;
      if coalesce(c ->> 'summa', '') !~ '^[0-9]{1,15}([.][0-9]{1,2})?$' or (c ->> 'summa')::numeric <= 0 then return jsonb_build_object('ok', false, 'code', 'CHEK_SUMMA', 'qator', n); end if;
      v_summa := (c ->> 'summa')::numeric;
      if c ->> 'obyekt_id' is not null then
        if (c ->> 'obyekt_id') !~ '^[1-9][0-9]{0,17}$' or not exists (select 1 from public.t2_obyekt ob where ob.id = (c ->> 'obyekt_id')::bigint and ob.kompaniya_id = p_kompaniya_id) then
          return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ', 'qator', n); end if;
        v_ob := (c ->> 'obyekt_id')::bigint;
      end if;

      if c ->> 'tur' = 'yangi' then
        -- Obyektning yangi xarajati. Mehnat, material va subpudrat o'z yo'lidan kiradi, aks holda ikki marta sanaladi.
        v_kat := c ->> 'kat';
        if v_kat = 'ЧЕЛ' then return jsonb_build_object('ok', false, 'code', 'MEHNAT_OYLIKDA', 'qator', n); end if;
        if v_kat = 'МАТ' then return jsonb_build_object('ok', false, 'code', 'MATERIAL_OMBORDA', 'qator', n); end if;
        if v_kat = 'SUB' then return jsonb_build_object('ok', false, 'code', 'SUB_SHARTNOMADA', 'qator', n); end if;
        if v_kat is null or v_kat not in ('МАШ', 'ОБ', 'OTK') then return jsonb_build_object('ok', false, 'code', 'KAT_INVALID', 'qator', n); end if;
        if v_ob is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ', 'qator', n); end if;
        if exists (select 1 from public.t2_xarajat x2 where x2.kompaniya_id = p_kompaniya_id and x2.obyekt_id = v_ob and x2.kat = v_kat and x2.summa = v_summa and x2.holat = 'faol' and abs(x2.sana - v_cs) <= 3) then
          v_shubha := v_shubha || jsonb_build_object('kod', 'OXSHASH_XARAJAT', 'qator', n); end if;
      elsif c ->> 'tur' = 'xarajat' then
        if coalesce(c ->> 'xarajat_id', '') !~ '^[1-9][0-9]{0,17}$' then return jsonb_build_object('ok', false, 'code', 'XARAJAT_YOQ', 'qator', n); end if;
        select * into x from public.t2_xarajat x2 where x2.id = (c ->> 'xarajat_id')::bigint and x2.kompaniya_id = p_kompaniya_id and x2.holat = 'faol' for update;
        if not found then return jsonb_build_object('ok', false, 'code', 'XARAJAT_YOQ', 'qator', n); end if;
        if x.kat is null or x.kat not in ('МАШ', 'ОБ', 'OTK') then return jsonb_build_object('ok', false, 'code', case x.kat when 'ЧЕЛ' then 'MEHNAT_OYLIKDA' when 'МАТ' then 'MATERIAL_OMBORDA' when 'SUB' then 'SUB_SHARTNOMADA' else 'KAT_INVALID' end, 'qator', n); end if;
        v_kat := x.kat; v_xid := x.id; v_ob := x.obyekt_id;
        select coalesce(sum(c2.summa), 0) into v_bor from public.t2_bux_hisobdor_chek c2 join public.t2_bux_hisobdor_hisobot h2 on h2.id = c2.hisobot_id and h2.holat = 'faol' where c2.xarajat_id = x.id;
        v_bor := v_bor + coalesce((select sum((q ->> 'summa')::numeric) from jsonb_array_elements(v_qatorlar) q where (q ->> 'xarajat_id')::bigint = x.id), 0);
        if v_bor + v_summa > x.summa then return jsonb_build_object('ok', false, 'code', 'HUJJATDAN_KOP', 'qator', n, 'qolgan', x.summa - v_bor); end if;
      elsif c ->> 'tur' = 'ombor' then
        if coalesce(c ->> 'harakat_id', '') !~ '^[1-9][0-9]{0,17}$' then return jsonb_build_object('ok', false, 'code', 'KIRIM_YOQ', 'qator', n); end if;
        select * into s from public.t2_sklad_harakat s2 where s2.id = (c ->> 'harakat_id')::bigint and s2.kompaniya_id = p_kompaniya_id and s2.operatsiya = 'prixod' and coalesce(s2.holat, 'faol') = 'faol';
        if not found then return jsonb_build_object('ok', false, 'code', 'KIRIM_YOQ', 'qator', n); end if;
        v_hid := s.id; v_ob := s.obyekt_id; v_nomi := s.nomi;
        select coalesce(sum(c2.summa), 0) into v_bor from public.t2_bux_hisobdor_chek c2 join public.t2_bux_hisobdor_hisobot h2 on h2.id = c2.hisobot_id and h2.holat = 'faol' where c2.harakat_id = s.id;
        v_bor := v_bor + coalesce((select sum((q ->> 'summa')::numeric) from jsonb_array_elements(v_qatorlar) q where (q ->> 'harakat_id')::bigint = s.id), 0);
        perform public._t2_bux_qoida_kafolat(p_kompaniya_id, 'xarid.ombor');
        select m.dt_kod, m.kt_kod into v_dt, v_kt from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'xarid.ombor';
        select a.id, a.shartnoma_id into v_qid, v_sh from public.t2_qarz_asos a where a.kompaniya_id = p_kompaniya_id and a.sklad_harakat_id = s.id and a.holat = 'faol' order by a.id limit 1;
        if v_qid is not null then
          -- Kirim yetkazib beruvchi qarziga yozilgan: pul shu qarzni yopadi, material qayta kirim qilinmaydi.
          v_dt := v_kt;
          select coalesce(sum(p.summa), 0) into v_narx from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.manba_tur = 'ombor_kirim' and p.manba_id = v_qid and p.kt_kod = v_kt;
          if v_narx <= 0 then return jsonb_build_object('ok', false, 'code', 'KIRIM_JURNALDA_YOQ', 'qator', n); end if;
          if v_bor + v_summa > v_narx then return jsonb_build_object('ok', false, 'code', 'HUJJATDAN_KOP', 'qator', n, 'qolgan', v_narx - v_bor); end if;
          v_kid := (public._t2_bux_manba_analitika(p_kompaniya_id, 'ombor_kirim', v_qid, v_sh) ->> 'kontragent_id')::bigint;
          -- Shu shartnoma qarzi boshqa yo'l bilan (bank, kassa) allaqachon to'langan bo'lishi mumkin.
          if coalesce((select sum(case when p.kt_kod = v_kt then p.summa else -p.summa end) from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.shartnoma_id = v_sh and (p.kt_kod = v_kt or p.dt_kod = v_kt)), 0) < v_summa then
            v_shubha := v_shubha || jsonb_build_object('kod', 'QARZ_YOPILGAN', 'qator', n); end if;
        else
          v_sh := null;
          select public._t2_sklad_summa_v1(s.obyomi, coalesce(nullif(s.narx, 0), kn.narx)) into v_narx from (select 1) z left join public.t2_ombor_narx_keyin kn on kn.kompaniya_id = p_kompaniya_id and kn.harakat_id = s.id;
          if v_narx is null then v_shubha := v_shubha || jsonb_build_object('kod', 'NARXSIZ_KIRIM', 'qator', n);
          elsif v_bor + v_summa <> v_narx then v_shubha := v_shubha || jsonb_build_object('kod', 'SUMMA_FARQ', 'qator', n, 'kirim', v_narx, 'chek', v_bor + v_summa); end if;
        end if;
      elsif c ->> 'tur' = 'hisob' then
        -- Obyektsiz xarajat (ofis, yo'l haqi). Pul, qarz, ish haqi, ombor va obyekt hisoblari bu yerda yopiq: ularning o'z hujjati bor.
        v_dt := c ->> 'dt_kod';
        if v_dt is null or v_dt = v_h or v_dt !~ '^(25|94)[0-9]{2}$' or not exists (select 1 from public.t2_bux_hisob g where g.kompaniya_id = p_kompaniya_id and g.kod = v_dt and g.faol) then
          return jsonb_build_object('ok', false, 'code', 'HISOB_NOTOGRI', 'qator', n); end if;
        if length(btrim(coalesce(c ->> 'izoh', ''))) < 3 then return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK', 'qator', n); end if;
      else return jsonb_build_object('ok', false, 'code', 'CHEK_TUR', 'qator', n); end if;

      if c ->> 'tur' in ('yangi', 'xarajat') then
        perform public._t2_bux_qoida_kafolat(p_kompaniya_id, 'xarajat.' || case v_kat when 'МАШ' then 'mash' when 'ОБ' then 'ob' else 'otk' end);
        select m.kt_kod into v_dt from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.dt_kod is not null and m.kalit = 'xarajat.' || case v_kat when 'МАШ' then 'mash' when 'ОБ' then 'ob' else 'otk' end;
      end if;
      -- Xarajat jurnalga tushmaydigan tur bo'lsa (qoida o'chirilgan) hisobot 4230 ni yopolmaydi: hisobni buxgalter qoidada belgilaydi.
      if v_dt is null or v_dt = v_h then return jsonb_build_object('ok', false, 'code', 'QOIDA_OCHIRILGAN', 'qator', n); end if;
      if exists (select 1 from public.t2_bux_hisobdor_chek c2 join public.t2_bux_hisobdor_hisobot h2 on h2.id = c2.hisobot_id and h2.holat = 'faol'
                  where c2.kompaniya_id = p_kompaniya_id and lower(c2.chek_raqam) = lower(v_cr) and c2.chek_sana = v_cs and c2.summa = v_summa)
         or exists (select 1 from jsonb_array_elements(v_qatorlar) q where lower(q ->> 'chek_raqam') = lower(v_cr) and q ->> 'chek_sana' = v_cs::text and (q ->> 'summa')::numeric = v_summa) then
        v_shubha := v_shubha || jsonb_build_object('kod', 'TAKROR_CHEK', 'qator', n); end if;
      v_jami := v_jami + v_summa;
      v_qatorlar := v_qatorlar || jsonb_build_object('tur', c ->> 'tur', 'chek_raqam', v_cr, 'chek_sana', v_cs, 'summa', v_summa, 'dt', v_dt, 'kat', v_kat, 'obyekt_id', v_ob, 'kontragent_id', v_kid, 'shartnoma_id', v_sh,
        'xarajat_id', v_xid, 'harakat_id', v_hid, 'izoh', nullif(left(btrim(coalesce(c ->> 'izoh', '')), 300), ''));
    end loop;
    v_q := public._t2_bux_hisobdor_qoldiq_v1(p_kompaniya_id, v_kadr);
    if v_jami > v_q then v_shubha := v_shubha || jsonb_build_object('kod', 'QOLDIQDAN_KOP', 'qoldiq', v_q, 'jami', v_jami); end if;
    if exists (select 1 from jsonb_array_elements(v_shubha) q where not (q ->> 'kod' = any (v_ok))) then return jsonb_build_object('ok', false, 'code', 'SHUBHA', 'shubha', v_shubha); end if;

    v_yil := extract(year from v_sana)::integer;
    select coalesce(max(h2.raqam), 0) + 1 into v_raqam from public.t2_bux_hisobdor_hisobot h2 where h2.kompaniya_id = p_kompaniya_id and h2.yil = v_yil;
    insert into public.t2_bux_hisobdor_hisobot(kompaniya_id, kadr_id, yil, raqam, sana, summa, izoh, aktor_id)
    values (p_kompaniya_id, v_kadr, v_yil, v_raqam, v_sana, v_jami, nullif(left(btrim(coalesce(j ->> 'izoh', '')), 300), ''), p_actor_id) returning id into v_id;
    n := 0;
    for c in select e from jsonb_array_elements(v_qatorlar) e loop
      n := n + 1; v_xid := (c ->> 'xarajat_id')::bigint;
      if c ->> 'tur' = 'yangi' then
        -- Xarajat sanasi - chek sanasi; o'sha oy yopilgan bo'lsa hisobot sanasi (yopiq oy soni o'zgarmaydi).
        v_xs := (c ->> 'chek_sana')::date;
        if exists (select 1 from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.holat = 'yopiq' and z.oy = date_trunc('month', v_xs)::date) then v_xs := v_sana; end if;
        v_res := public.t2_xarajat_kirit_v1(p_kompaniya_id, p_actor_id, (c ->> 'obyekt_id')::bigint, null, v_xs, c ->> 'kat', (c ->> 'summa')::numeric,
          format('Avans hisoboti №%s/%s, chek %s', v_raqam, v_yil, c ->> 'chek_raqam'), c ->> 'izoh', md5('hisobdor:' || p_operation_id || ':' || n)::uuid);
        if (v_res ->> 'ok')::boolean is not true then raise exception 'HISOBDOR_XARAJAT: %', v_res; end if;
        v_xid := (v_res ->> 'xarajat_id')::bigint;
      end if;
      insert into public.t2_bux_hisobdor_chek(kompaniya_id, hisobot_id, tur, chek_raqam, chek_sana, summa, dt_kod, obyekt_id, kontragent_id, shartnoma_id, xarajat_id, harakat_id, izoh)
      values (p_kompaniya_id, v_id, c ->> 'tur', c ->> 'chek_raqam', (c ->> 'chek_sana')::date, (c ->> 'summa')::numeric, c ->> 'dt', (c ->> 'obyekt_id')::bigint, (c ->> 'kontragent_id')::bigint, (c ->> 'shartnoma_id')::bigint,
        v_xid, (c ->> 'harakat_id')::bigint, c ->> 'izoh') returning id into v_cid;
      insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, kontragent_id, shartnoma_id, obyekt_id, manba_tur, manba_id, qism, tur, izoh, aktor_id)
      values (p_kompaniya_id, v_sana, c ->> 'dt', v_h, (c ->> 'summa')::numeric, (c ->> 'kontragent_id')::bigint, (c ->> 'shartnoma_id')::bigint, (c ->> 'obyekt_id')::bigint, 'hisobdor', v_cid, 'asosiy', 'qolda',
        left(format('Avans hisoboti №%s/%s, %s, chek %s', v_raqam, v_yil, v_ism, c ->> 'chek_raqam'), 300), p_actor_id) returning id into v_pid;
      update public.t2_bux_hisobdor_chek set provodka_id = v_pid where id = v_cid;
    end loop;
    perform public.t2_audit_yoz(p_kompaniya_id, 'bux_hisobdor_hisobot', 'buxgalteriya', null, format('hisobot=%s №%s/%s kadr=%s chek=%s', v_id, v_raqam, v_yil, v_kadr, n)
      || case when v_shubha <> '[]'::jsonb then ' tasdiqlangan_shubha=' || (select string_agg(distinct q ->> 'kod', ',') from jsonb_array_elements(v_shubha) q) else '' end, 'actor:' || p_actor_id, null);
    v_res := jsonb_build_object('ok', true, 'kompaniya_id', p_kompaniya_id, 'id', v_id, 'raqam', v_raqam, 'yil', v_yil, 'summa', v_jami, 'xodimda', public._t2_bux_hisobdor_qoldiq_v1(p_kompaniya_id, v_kadr));
  end if;
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_hisobdor_yoz_v1', v_res);
  return v_res;
end $fn$;

revoke all on function public._t2_bux_hisobdor_kod_v1(bigint), public._t2_bux_hisobdor_qoldiq_v1(bigint, bigint), public.t2_bux_hisobdor_v1(bigint, bigint, bigint), public.t2_bux_hisobdor_yoz_v1(bigint, bigint, uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.t2_bux_hisobdor_v1(bigint, bigint, bigint), public.t2_bux_hisobdor_yoz_v1(bigint, bigint, uuid, jsonb) to service_role;
comment on function public.t2_bux_hisobdor_v1(bigint, bigint, bigint) is 'Xodimdagi naqd pul: kimda qancha qolgani, xodimi ko''rsatilmagan orderlar, jurnal bilan solishtirish; p_kadr_id bilan orderlari va avans hisobotlari.';
comment on function public.t2_bux_hisobdor_yoz_v1(bigint, bigint, uuid, jsonb) is 'Xodimga pul berish/qaytarish (mavjud kassa orderi orqali), orderga xodim qo''yish, chek bilan avans hisoboti va uni bekor qilish.';
notify pgrst, 'reload schema';
commit;
