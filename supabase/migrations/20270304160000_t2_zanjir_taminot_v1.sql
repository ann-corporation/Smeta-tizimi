-- 20270304160000 - WP-09 TA'MINOT ZANJIRI: F-2 qatori <-> ombor kirimi <-> yetkazuvchi fakturasi <-> shartnoma <-> to'lov.
-- Faqat FAYL (prodga qo'llanmagan). Faqat ADDITIV: 3 ta yangi jadval + yordamchi va RPC funksiyalar. Mavjud funksiya/jadval O'ZGARMAYDI.
--
-- MAVJUD bog'lanishlar QAYTA ISHLATILADI (parallel mexanizm yo'q):
--   * kirim = t2_sklad_harakat (operatsiya='prixod'); faktura raqami = c11_sf_tasdiq (t2_ombor_yozuv_v2 p_sf, «Hujjatdan to'ldirish» ham shu yo'l);
--     narx = QQS siz birlik narxi (NULL = noma'lum); summa FAQAT _t2_sklad_summa_v1 (yadro, HISOB_YADRO_SQL) orqali.
--   * kirim -> shartnoma: t2_qarz_asos.sklad_harakat_id (yetkazib_berish); shartnoma -> to'lov: t2_tolov.shartnoma_id va t2_qarz_asos.tolov_id.
--   * kirim -> obyekt: t2_sklad_harakat.obyekt_id / c11_hedef_obyekt_id / sklad yagona faol t2_sklad_bog obyekti.
--   * faktura yozuvi: t2_faktura (raqam, kontragent, inn) - raqam normallashtirilib solishtiriladi.
-- YANGI (faqat bog' yo'q joyda):
--   t2_zanjir_bog          - qo'lda tasdiqlangan ko'pga-ko'p bog' (hajm va summa bilan): akt_qator|kirim|faktura|shartnoma -> kirim|faktura|shartnoma|tolov.
--   t2_zanjir_kirim_raqam  - raqamsiz kirimga keyin to'ldirilgan faktura raqami (t2_sklad_harakat append-only, UPDATE qilinmaydi).
--   t2_zanjir_faktura_teg  - faktura (yoki bitta kirim qatori) qaysi obyektga tegishli, kim belgilagan; belgisiz faktura obyekt jamiga KIRMAYDI.
-- Ko'rinish: obyekt doirasi (_t2_obyekt_doira_ok) har o'qish va yozishda; kirim narxi va faktura summasi faqat narx.read bilan; shartnoma va
-- to'lov (bog'lash ham) faqat financial.read bilan. Ko'rinmaydigan narx NULL, «ruxsat.narx = false» bilan (noma'lumdan farqlanadi).
-- Pul arifmetikasi YO'Q: yig'indi faqat _t2_sklad_summa_v1 natijalarini qo'shadi; narx farqi frontendda lib/hisob-yadro bilan.
-- Funksiyalar: service_role only, security definer, qat'iy search_path, a'zolik + ruxsat bazada; yozish operation_id bilan idempotent.

-- ───────────── 1. Jadvallar ─────────────
create table if not exists public.t2_zanjir_bog (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  chap_tur text not null,
  chap_id bigint not null,
  ong_tur text not null,
  ong_id bigint not null,
  hajm numeric,
  summa numeric,
  izoh text check (izoh is null or length(izoh) <= 500),
  holat text not null default 'faol' check (holat in ('faol', 'bekor')),
  actor_id bigint not null,
  operation_id uuid not null,
  bekor_actor_id bigint,
  bekor_vaqt timestamptz,
  yaratildi timestamptz not null default now(),
  constraint t2_zanjir_bog_tur_chk check (chap_tur in ('akt_qator', 'kirim', 'faktura', 'shartnoma') and ong_tur in ('kirim', 'faktura', 'shartnoma', 'tolov')),
  constraint t2_zanjir_bog_tartib_chk check (
    array_position(array['akt_qator', 'kirim', 'faktura', 'shartnoma', 'tolov'], chap_tur) < array_position(array['akt_qator', 'kirim', 'faktura', 'shartnoma', 'tolov'], ong_tur)),
  constraint t2_zanjir_bog_hajm_chk check (hajm is null or hajm >= 0),
  constraint t2_zanjir_bog_summa_chk check (summa is null or summa >= 0)
);
create unique index if not exists t2_zanjir_bog_op_uq on public.t2_zanjir_bog (kompaniya_id, operation_id);
create unique index if not exists t2_zanjir_bog_faol_uq on public.t2_zanjir_bog (kompaniya_id, chap_tur, chap_id, ong_tur, ong_id) where holat = 'faol';
create index if not exists t2_zanjir_bog_ong_ix on public.t2_zanjir_bog (kompaniya_id, ong_tur, ong_id) where holat = 'faol';
alter table public.t2_zanjir_bog enable row level security;
revoke all on table public.t2_zanjir_bog from anon, authenticated;

create table if not exists public.t2_zanjir_kirim_raqam (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  kirim_id bigint not null,
  raqam text not null check (length(btrim(raqam)) between 1 and 64),
  holat text not null default 'faol' check (holat in ('faol', 'bekor')),
  actor_id bigint not null,
  operation_id uuid not null,
  yaratildi timestamptz not null default now()
);
create unique index if not exists t2_zanjir_kirim_raqam_op_uq on public.t2_zanjir_kirim_raqam (kompaniya_id, operation_id);
create unique index if not exists t2_zanjir_kirim_raqam_faol_uq on public.t2_zanjir_kirim_raqam (kompaniya_id, kirim_id) where holat = 'faol';
alter table public.t2_zanjir_kirim_raqam enable row level security;
revoke all on table public.t2_zanjir_kirim_raqam from anon, authenticated;

-- kalit: 'kirim:<id>' (bitta faktura qatori) yoki _t2_zanjir_faktura_kalit natijasi ('nom:<kontragent>#<raqam>').
create table if not exists public.t2_zanjir_faktura_teg (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  kalit text not null check (length(kalit) between 3 and 300),
  obyekt_id bigint,
  tegishli boolean not null default true,
  holat text not null default 'faol' check (holat in ('faol', 'bekor')),
  actor_id bigint not null,
  operation_id uuid not null,
  yaratildi timestamptz not null default now(),
  constraint t2_zanjir_faktura_teg_obyekt_chk check ((tegishli and obyekt_id is not null) or (not tegishli and obyekt_id is null))
);
create unique index if not exists t2_zanjir_faktura_teg_op_uq on public.t2_zanjir_faktura_teg (kompaniya_id, operation_id);
create unique index if not exists t2_zanjir_faktura_teg_faol_uq on public.t2_zanjir_faktura_teg (kompaniya_id, kalit) where holat = 'faol';
alter table public.t2_zanjir_faktura_teg enable row level security;
revoke all on table public.t2_zanjir_faktura_teg from anon, authenticated;

-- ───────────── 2. Normallashtirish (frontend lib/zanjir/kalit.ts bilan AYNAN bir xil; pglite paritet testi) ─────────────
-- Faktura raqami: «№ 06», «06», «6» -> «6»; «91\26», «91-26» -> «91/26»; bo'shliq olinadi; raqamli bo'laklardagi boshidagi nollar olinadi.
create or replace function public._t2_zanjir_raqam_norm(p text) returns text
language sql immutable parallel safe set search_path = pg_catalog, pg_temp as $$
  select nullif(btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
    translate(upper(btrim(coalesce(p, ''))), 'абвгдеёжзийклмнопрстуфхцчшщъыьэюяўқғҳ', 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯЎҚҒҲ'),
    '^(№\s*|(N[O°º]?\.?|#)\s*(?=[0-9]))', ''),
    '\s+', '', 'g'),
    '[\\\-–—_]+', '/', 'g'),
    '/+', '/', 'g'),
    '(^|[^0-9])0+([0-9])', '\1\2', 'g'), '/'), '')
$$;

-- Kontragent nomi kaliti: kichik harf (kirill ham, lokalga bog'liq emas), qo'shtirnoq/tutuq belgilari va huquqiy shakl (ООО, MChJ, XK, ...)
-- olinadi, harf/raqam bo'lmagan hamma narsa bitta bo'shliq. Harf to'plami aniq yozilgan ([[:alnum:]] lokalga bog'liq).
create or replace function public._t2_zanjir_nom_kalit(p text) returns text
language sql immutable parallel safe set search_path = pg_catalog, pg_temp as $$
  select nullif(btrim(regexp_replace(regexp_replace(regexp_replace(
    translate(lower(coalesce(p, '')), 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯЎҚҒҲ', 'абвгдеёжзийклмнопрстуфхцчшщъыьэюяўқғҳ'),
    '[«»"''`ʻʼ‘’“”]', '', 'g'),
    '(^|[^0-9a-zа-яёўқғҳ])(ооо|оао|зао|ао|чп|ип|мчж|mchj|xk|llc|ltd|ooo|oao|zao)(?=$|[^0-9a-zа-яёўқғҳ])', '\1', 'g'),
    '[^0-9a-zа-яёўқғҳ]+', ' ', 'g')), '')
$$;

-- Bitta faktura = bitta kalit: kontragent nomi kaliti + normallangan raqam. Raqam yo'q -> NULL (faktura emas, raqamsiz kirim).
create or replace function public._t2_zanjir_faktura_kalit(p_kontragent text, p_raqam text) returns text
language sql immutable parallel safe set search_path = public, pg_temp as $$
  select case when public._t2_zanjir_raqam_norm(p_raqam) is null then null
              else 'nom:' || coalesce(public._t2_zanjir_nom_kalit(p_kontragent), '?') || '#' || public._t2_zanjir_raqam_norm(p_raqam) end
$$;

-- Kirim obyekti (manbasi bilan): qator tegi > faktura tegi > harakat obyekti > yo'naltirilgan obyekt > skladning YAGONA faol obyekti.
-- Teg «tegishli emas» bo'lsa obyekt NULL, manba 'tegishli_emas'. Bir nechta obyektga bog'langan sklad -> NULL (belgisiz).
create or replace function public._t2_zanjir_kirim_obyekt(p_kompaniya_id bigint, p_kirim_id bigint, p_fkalit text,
  p_obyekt_id bigint, p_hedef_id bigint, p_sklad_id bigint)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with t as (
    select g.obyekt_id, g.tegishli, case when g.kalit like 'kirim:%' then 'qator_teg' else 'faktura_teg' end as manba,
           case when g.kalit like 'kirim:%' then 1 else 2 end as n
      from public.t2_zanjir_faktura_teg g
     where g.kompaniya_id = p_kompaniya_id and g.holat = 'faol' and (g.kalit = 'kirim:' || p_kirim_id::text or g.kalit = p_fkalit)
  ), s as (
    select case when count(distinct b.obyekt_id) = 1 then min(b.obyekt_id) end as obyekt_id
      from public.t2_sklad_bog b join public.t2_obyekt o on o.id = b.obyekt_id and o.kompaniya_id = p_kompaniya_id
     where p_sklad_id is not null and b.sklad_id = p_sklad_id and b.holat = 'faol'
  )
  select coalesce(
    (select jsonb_build_object('obyekt_id', case when t.tegishli then t.obyekt_id end, 'manba', case when t.tegishli then t.manba else 'tegishli_emas' end)
       from t order by t.n limit 1),
    case when p_obyekt_id is not null then jsonb_build_object('obyekt_id', p_obyekt_id, 'manba', 'kirim') end,
    case when p_hedef_id is not null then jsonb_build_object('obyekt_id', p_hedef_id, 'manba', 'kirim') end,
    (select jsonb_build_object('obyekt_id', s.obyekt_id, 'manba', 'ombor') from s where s.obyekt_id is not null),
    jsonb_build_object('obyekt_id', null, 'manba', 'belgisiz'))
$$;

-- Kirim faol (storno qilinmagan, o'zi storno emas) va prixod.
create or replace function public._t2_zanjir_kirim_faol(p_kompaniya_id bigint, p_id bigint, p_operatsiya text, p_holat text, p_storno_of bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select p_operatsiya = 'prixod' and coalesce(p_holat, 'faol') = 'faol' and p_storno_of is null
     and not exists (select 1 from public.t2_sklad_harakat x where x.kompaniya_id = p_kompaniya_id and x.c11_storno_of_id = p_id)
$$;

-- Bitta kirim uchun zanjir bo'g'ini: raqam (manbasi), faktura kaliti, faktura yozuvi, shartnoma (manbasi), obyekt (manbasi), summa.
create or replace function public._t2_zanjir_kirim_json(p_kompaniya_id bigint, p_kirim_id bigint, p_narx boolean)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare h public.t2_sklad_harakat; v_raqam text; v_rmanba text; v_kalit text; v_f jsonb; v_sh bigint; v_shm text; v_n integer; v_ob jsonb; v_kont text;
begin
  select * into h from public.t2_sklad_harakat where id = p_kirim_id and kompaniya_id = p_kompaniya_id;
  if not found then return null; end if;
  select r.raqam into v_raqam from public.t2_zanjir_kirim_raqam r where r.kompaniya_id = p_kompaniya_id and r.kirim_id = h.id and r.holat = 'faol';
  if v_raqam is not null then v_rmanba := 'toldirilgan';
  elsif nullif(btrim(coalesce(h.c11_sf_tasdiq, '')), '') is not null then v_raqam := btrim(h.c11_sf_tasdiq); v_rmanba := 'kirim';
  end if;
  v_kont := coalesce(nullif(btrim(coalesce(h.postavshik, '')), ''), (select k.nom from public.t2_kontragent k where k.id = h.c11_kontragent_id and k.kompaniya_id = p_kompaniya_id));
  v_kalit := public._t2_zanjir_faktura_kalit(v_kont, v_raqam);

  -- faktura yozuvi: qo'lda bog' > raqam + kontragent bo'yicha YAGONA t2_faktura (o'ylab topilmaydi)
  select jsonb_build_object('id', f.id, 'raqam', f.raqam, 'sana', f.sana, 'kontragent', f.kontragent, 'inn', f.inn, 'summa', case when p_narx then f.summa end, 'holat', f.holat, 'manba', 'qolda', 'bog_id', b.id)
    into v_f
    from public.t2_zanjir_bog b join public.t2_faktura f on f.id = b.ong_id and f.kompaniya_id = p_kompaniya_id
   where b.kompaniya_id = p_kompaniya_id and b.holat = 'faol' and b.chap_tur = 'kirim' and b.chap_id = h.id and b.ong_tur = 'faktura'
   order by b.id limit 1;
  if v_f is null and v_kalit is not null then
    select count(*)::integer into v_n from public.t2_faktura f
     where f.kompaniya_id = p_kompaniya_id and coalesce(f.holat, '') <> 'bekor' and public._t2_zanjir_faktura_kalit(f.kontragent, f.raqam) = v_kalit;
    if v_n >= 1 then
      select jsonb_build_object('id', f.id, 'raqam', f.raqam, 'sana', f.sana, 'kontragent', f.kontragent, 'inn', f.inn, 'summa', case when p_narx then f.summa end, 'holat', f.holat,
               'manba', 'raqam', 'takror_soni', v_n - 1)
        into v_f from public.t2_faktura f
       where f.kompaniya_id = p_kompaniya_id and coalesce(f.holat, '') <> 'bekor' and public._t2_zanjir_faktura_kalit(f.kontragent, f.raqam) = v_kalit
       order by f.id limit 1;
    end if;
  end if;

  -- shartnoma: qo'lda bog' (kirim yoki uning fakturasi) > qarz asosi (yetkazib berish) > tarafi kontragentga teng YAGONA faol yetkazuvchi shartnomasi
  select b.ong_id into v_sh from public.t2_zanjir_bog b
   where b.kompaniya_id = p_kompaniya_id and b.holat = 'faol' and b.ong_tur = 'shartnoma'
     and ((b.chap_tur = 'kirim' and b.chap_id = h.id) or (b.chap_tur = 'faktura' and v_f is not null and b.chap_id = (v_f ->> 'id')::bigint))
   order by b.id limit 1;
  if v_sh is not null then v_shm := 'qolda';
  else
    select a.shartnoma_id into v_sh from public.t2_qarz_asos a
     where a.kompaniya_id = p_kompaniya_id and a.sklad_harakat_id = h.id and a.holat = 'faol' order by a.id limit 1;
    if v_sh is not null then v_shm := 'qarz_asos';
    elsif v_kont is not null then
      select count(*)::integer into v_n from public.t2_shartnoma s
       where s.kompaniya_id = p_kompaniya_id and s.asosiy = false and s.holat = 'faol'
         and public._t2_zanjir_nom_kalit(s.taraf) = public._t2_zanjir_nom_kalit(v_kont);
      if v_n = 1 then
        select s.id into v_sh from public.t2_shartnoma s
         where s.kompaniya_id = p_kompaniya_id and s.asosiy = false and s.holat = 'faol'
           and public._t2_zanjir_nom_kalit(s.taraf) = public._t2_zanjir_nom_kalit(v_kont);
        v_shm := 'taraf_nomi';
      end if;
    end if;
  end if;

  v_ob := public._t2_zanjir_kirim_obyekt(p_kompaniya_id, h.id, v_kalit, h.obyekt_id, h.c11_hedef_obyekt_id, h.c11_sklad_id);
  return jsonb_build_object('kirim_id', h.id, 'sana', h.sana, 'nomi', h.nomi, 'birligi', h.birligi, 'obyomi', h.obyomi, 'narx', case when p_narx then h.narx end,
    'summa', case when p_narx then public._t2_sklad_summa_v1(h.obyomi, h.narx) end, 'postavshik', v_kont, 'manba', h.manba,
    'faol', public._t2_zanjir_kirim_faol(p_kompaniya_id, h.id, h.operatsiya, h.holat, h.c11_storno_of_id),
    'raqam', v_raqam, 'raqam_manba', v_rmanba, 'faktura_kalit', v_kalit, 'faktura', v_f,
    'shartnoma_id', v_sh, 'shartnoma_manba', v_shm, 'obyekt_id', v_ob -> 'obyekt_id', 'obyekt_manba', v_ob ->> 'manba');
end $$;

-- Aktor ko'ra oladigan kirimmi: kirim obyekti (teg, yo'naltirish yoki ombor bo'yicha) aktor doirasida. Obyekti belgisiz kirim ofis rollariga ko'rinadi.
create or replace function public._t2_zanjir_kirim_doira_ok(p_actor_id bigint, p_kompaniya_id bigint, p_kirim_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((
    select public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, (public._t2_zanjir_kirim_obyekt(p_kompaniya_id, h.id,
             public._t2_zanjir_faktura_kalit(coalesce(nullif(btrim(coalesce(h.postavshik, '')), ''), k.nom),
                                             coalesce(r.raqam, nullif(btrim(coalesce(h.c11_sf_tasdiq, '')), ''))),
             h.obyekt_id, h.c11_hedef_obyekt_id, h.c11_sklad_id) ->> 'obyekt_id')::bigint)
      from public.t2_sklad_harakat h
      left join public.t2_kontragent k on k.id = h.c11_kontragent_id and k.kompaniya_id = p_kompaniya_id
      left join public.t2_zanjir_kirim_raqam r on r.kompaniya_id = p_kompaniya_id and r.kirim_id = h.id and r.holat = 'faol'
     where h.id = p_kirim_id and h.kompaniya_id = p_kompaniya_id), false)
$$;

-- ───────────── 3. O'qish: bitta F-2 qatori zanjiri ─────────────
create or replace function public.t2_zanjir_qator_v1(p_actor_id bigint, p_kompaniya_id bigint, p_akt_qator_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  q record; v_ombor boolean; v_moliya boolean; v_narx boolean; v_kir jsonb := '[]'::jsonb; v_nom jsonb := '[]'::jsonb; v_sh jsonb; v_tol jsonb;
  v_ids bigint[]; v_sh_ids bigint[]; v_fk_ids bigint[]; v_key text;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'f2.read');
  v_ombor := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.read'), false)
          or coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'procurement.read'), false);
  v_moliya := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read'), false);
  v_narx := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'narx.read'), false);

  -- F-2 hujjat qatori va uning smeta qatori (t2_qator: shifr, nom, birlik, kategoriya)
  select aq.id, aq.akt_id, aq.qator_id, aq.hajm, aq.narx, aq.summa, a.obyekt_id, a.raqam as akt_raqam, a.oy, a.holat as akt_holat,
         sq.kod, sq.nom, sq.birlik, sq.kat
    into q
    from public.t2_akt_qator aq
    join public.t2_akt a on a.id = aq.akt_id and a.kompaniya_id = p_kompaniya_id
    left join public.t2_qator sq on sq.id = aq.qator_id
   where aq.id = p_akt_qator_id and aq.kompaniya_id = p_kompaniya_id;
  if not found or not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, q.obyekt_id) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;

  if v_ombor then
    -- qo'lda bog'langan kirimlar (bog' hajmi/summasi bilan)
    select coalesce(jsonb_agg(public._t2_zanjir_kirim_json(p_kompaniya_id, b.ong_id, v_narx)
             || jsonb_build_object('bog_id', b.id, 'bog_hajm', b.hajm, 'bog_summa', b.summa, 'bog_izoh', b.izoh) order by b.id), '[]'::jsonb),
           coalesce(array_agg(b.ong_id), array[]::bigint[])
      into v_kir, v_ids
      from public.t2_zanjir_bog b
     where b.kompaniya_id = p_kompaniya_id and b.holat = 'faol' and b.chap_tur = 'akt_qator' and b.chap_id = q.id and b.ong_tur = 'kirim'
       and exists (select 1 from public.t2_sklad_harakat h where h.id = b.ong_id and h.kompaniya_id = p_kompaniya_id);

    -- nomzodlar: shu obyektdagi (yoki obyekti belgisiz) faol prixodlar, material nomi kaliti F-2 qatori nomiga teng; bog'lanmaganlari
    v_key := public._t2_zanjir_nom_kalit(q.nom);
    if v_key is not null then
      -- obyekt filtri cheklovdan OLDIN: boshqa obyektga ko'p kirgan material nomzodni siqib chiqarmaydi
      select coalesce(jsonb_agg(public._t2_zanjir_kirim_json(p_kompaniya_id, w.id, v_narx) order by w.sana desc, w.id desc), '[]'::jsonb) into v_nom
        from (
          select h.id, h.sana
            from public.t2_sklad_harakat h
            left join public.t2_kontragent k on k.id = h.c11_kontragent_id and k.kompaniya_id = p_kompaniya_id
            left join public.t2_zanjir_kirim_raqam r on r.kompaniya_id = p_kompaniya_id and r.kirim_id = h.id and r.holat = 'faol'
            cross join lateral (select public._t2_zanjir_kirim_obyekt(p_kompaniya_id, h.id,
              public._t2_zanjir_faktura_kalit(coalesce(nullif(btrim(coalesce(h.postavshik, '')), ''), k.nom),
                                              coalesce(r.raqam, nullif(btrim(coalesce(h.c11_sf_tasdiq, '')), ''))),
              h.obyekt_id, h.c11_hedef_obyekt_id, h.c11_sklad_id) as j offset 0) ob
           where h.kompaniya_id = p_kompaniya_id and h.operatsiya = 'prixod'
             and public._t2_zanjir_nom_kalit(h.nomi) = v_key
             and public._t2_zanjir_kirim_faol(p_kompaniya_id, h.id, h.operatsiya, h.holat, h.c11_storno_of_id)
             and not (h.id = any (v_ids))
             and ((ob.j ->> 'obyekt_id' is null and ob.j ->> 'manba' <> 'tegishli_emas')
                  or (ob.j ->> 'obyekt_id')::bigint = q.obyekt_id)
           order by h.sana desc, h.id desc
           limit 20
        ) w;
    end if;
  else
    v_kir := null; v_nom := null;
  end if;

  if v_moliya then
    -- shartnomalar: kirimlardan (har qanday manba) + F-2 qatoriga to'g'ridan-to'g'ri qo'lda bog'langan
    select coalesce(array_agg(distinct x.id), array[]::bigint[]) into v_sh_ids from (
      select (e ->> 'shartnoma_id')::bigint as id from jsonb_array_elements(coalesce(v_kir, '[]'::jsonb)) e where e ->> 'shartnoma_id' is not null
      union all
      select b.ong_id from public.t2_zanjir_bog b where b.kompaniya_id = p_kompaniya_id and b.holat = 'faol' and b.chap_tur = 'akt_qator' and b.chap_id = q.id and b.ong_tur = 'shartnoma'
    ) x where x.id is not null;
    select coalesce(array_agg(distinct (e -> 'faktura' ->> 'id')::bigint), array[]::bigint[]) into v_fk_ids
      from jsonb_array_elements(coalesce(v_kir, '[]'::jsonb)) e where e -> 'faktura' ->> 'id' is not null;

    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'raqam', s.raqam, 'nom', s.nom, 'taraf', s.taraf, 'summa_bez_nds', s.summa_bez_nds, 'holat', s.holat) order by s.id), '[]'::jsonb)
      into v_sh from public.t2_shartnoma s where s.kompaniya_id = p_kompaniya_id and s.id = any (v_sh_ids);

    -- to'lovlar: shartnoma bo'yicha (t2_tolov.shartnoma_id, qarz asosi) + qo'lda bog' (faktura/shartnoma/F-2 qatori -> to'lov)
    select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'shartnoma_id', t.shartnoma_id, 'sana', t.sana, 'summa', t.summa, 'tur', t.tur, 'holat', t.holat,
             'manba', m.manba) order by t.sana nulls last, t.id), '[]'::jsonb)
      into v_tol
      from (
        select x.id, min(x.manba) as manba from (
          select t.id, 'shartnoma'::text as manba from public.t2_tolov t where t.kompaniya_id = p_kompaniya_id and t.shartnoma_id = any (v_sh_ids)
          union all
          select a.tolov_id, 'qarz_asos' from public.t2_qarz_asos a where a.kompaniya_id = p_kompaniya_id and a.holat = 'faol' and a.tur = 'tolov' and a.tolov_id is not null and a.shartnoma_id = any (v_sh_ids)
          union all
          select b.ong_id, 'qolda' from public.t2_zanjir_bog b
           where b.kompaniya_id = p_kompaniya_id and b.holat = 'faol' and b.ong_tur = 'tolov'
             and ((b.chap_tur = 'shartnoma' and b.chap_id = any (v_sh_ids)) or (b.chap_tur = 'faktura' and b.chap_id = any (v_fk_ids))
               or (b.chap_tur = 'kirim' and b.chap_id = any (v_ids)) or (b.chap_tur = 'akt_qator' and b.chap_id = q.id))
        ) x group by x.id
        limit 100
      ) m join public.t2_tolov t on t.id = m.id and t.kompaniya_id = p_kompaniya_id and coalesce(t.holat, '') <> 'bekor';
  else
    v_sh := null; v_tol := null;
  end if;

  return jsonb_build_object('ok', true,
    'qator', jsonb_build_object('akt_qator_id', q.id, 'akt_id', q.akt_id, 'akt_raqam', q.akt_raqam, 'oy', q.oy, 'akt_holat', q.akt_holat, 'obyekt_id', q.obyekt_id,
      'qator_id', q.qator_id, 'kod', q.kod, 'nom', q.nom, 'birlik', q.birlik, 'kat', q.kat, 'hajm', q.hajm, 'narx', q.narx, 'summa', q.summa),
    'ruxsat', jsonb_build_object('ombor', v_ombor, 'moliya', v_moliya, 'narx', v_narx),
    'kirimlar', v_kir, 'nomzodlar', v_nom, 'shartnomalar', v_sh, 'tolovlar', v_tol);
end $$;

comment on function public.t2_zanjir_qator_v1(bigint, bigint, bigint) is
  'Bitta F-2 hujjat qatorining ta''minot zanjiri. Smeta qatori F-2 qatori ko''rsatgan aniq id bo''yicha o''qiladi (F-2 tarixi, faol versiyaga almashtirilmaydi). versiya: tarix';

-- ───────────── 4. O'qish: raqamsiz kirim navbati (T-03) ─────────────
-- Faol prixod, faktura raqami yo'q (kirimda ham, to'ldirilganda ham) va qo'lda fakturaga bog'lanmagan. Summa = yadro summalari yig'indisi;
-- narxsiz qatorlar summaga QO'SHILMAYDI (soni alohida). Hech bir qatorda narx yo'q bo'lsa summa NULL (0 emas).
create or replace function public.t2_zanjir_navbat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint default null, p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 500); v_res jsonb; v_narx boolean; v_obs bigint[];
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'warehouse.read');
  if p_obyekt_id is not null and not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ');
  end if;
  v_narx := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'narx.read'), false);
  select coalesce(array_agg(o.id), array[]::bigint[]) into v_obs from public.t2_obyekt o
   where o.kompaniya_id = p_kompaniya_id and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id);
  with h as (
    select x.id, x.sana, x.nomi, x.birligi, x.obyomi, case when v_narx then x.narx end as narx, x.manba, coalesce(nullif(btrim(coalesce(x.postavshik, '')), ''), k.nom) as postavshik,
           case when v_narx then public._t2_sklad_summa_v1(x.obyomi, x.narx) end as summa,
           public._t2_zanjir_kirim_obyekt(p_kompaniya_id, x.id, null, x.obyekt_id, x.c11_hedef_obyekt_id, x.c11_sklad_id) as ob
      from public.t2_sklad_harakat x
      left join public.t2_kontragent k on k.id = x.c11_kontragent_id and k.kompaniya_id = p_kompaniya_id
     where x.kompaniya_id = p_kompaniya_id and x.operatsiya = 'prixod'
       and public._t2_zanjir_kirim_faol(p_kompaniya_id, x.id, x.operatsiya, x.holat, x.c11_storno_of_id)
       and nullif(btrim(coalesce(x.c11_sf_tasdiq, '')), '') is null
       and not exists (select 1 from public.t2_zanjir_kirim_raqam r where r.kompaniya_id = p_kompaniya_id and r.kirim_id = x.id and r.holat = 'faol')
       and not exists (select 1 from public.t2_zanjir_bog b where b.kompaniya_id = p_kompaniya_id and b.holat = 'faol' and b.chap_tur = 'kirim' and b.chap_id = x.id and b.ong_tur = 'faktura')
  ), f as (
    select h.* from h where case when p_obyekt_id is null then h.ob ->> 'obyekt_id' is null or (h.ob ->> 'obyekt_id')::bigint = any (v_obs)
                               else (h.ob ->> 'obyekt_id')::bigint = p_obyekt_id end
  ), r as (
    select f.*, row_number() over (order by f.summa desc nulls last, f.sana, f.id) as rn from f
  ), m as (
    select coalesce(f.manba, '?') as manba, count(*)::integer as soni, sum(f.summa) as summa, count(*) filter (where f.summa is null)::integer as narxsiz from f group by 1
  )
  select jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'limit', v_lim, 'ruxsat', jsonb_build_object('narx', v_narx),
    'jami', jsonb_build_object('soni', (select count(*) from f)::integer, 'summa', (select sum(f.summa) from f),
                               'narxsiz_soni', (select count(*) from f where f.summa is null)::integer),
    'manbalar', coalesce((select jsonb_agg(jsonb_build_object('manba', m.manba, 'soni', m.soni, 'summa', m.summa, 'narxsiz_soni', m.narxsiz) order by m.soni desc) from m), '[]'::jsonb),
    'qatorlar', coalesce((select jsonb_agg(jsonb_build_object('kirim_id', r.id, 'sana', r.sana, 'nomi', r.nomi, 'birligi', r.birligi, 'obyomi', r.obyomi, 'narx', r.narx,
                 'summa', r.summa, 'postavshik', r.postavshik, 'manba', r.manba, 'obyekt_id', r.ob -> 'obyekt_id', 'obyekt_manba', r.ob ->> 'manba') order by r.rn)
               from r where r.rn <= v_lim), '[]'::jsonb))
    into v_res;
  return v_res;
end $$;

-- ───────────── 5. O'qish: fakturalar (T-10 bitta faktura = bitta yozuv, T-21 obyekt tegi) ─────────────
-- Manba: kirimlar (o'z yoki to'ldirilgan raqami bilan) + t2_faktura yozuvlari; kalit bo'yicha BIR guruh. Variantlar («06», «6», «№6») bitta fakturaga tushadi.
-- Obyekt: faktura tegi > kirimlar obyekti (hammasi bitta obyektda bo'lsa). Belgisiz faktura obyekt jamiga KIRMAYDI va alohida ro'yxatda.
-- takror_yozuv: bir kalitdagi ortiqcha t2_faktura yozuvlari; takror_qator: bir fakturadagi bir xil (nom, birlik, hajm, narx, sana) kirim qatorlari.
create or replace function public.t2_zanjir_fakturalar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint default null, p_limit integer default 200)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 200), 1), 1000); v_res jsonb; v_narx boolean; v_obs bigint[];
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'warehouse.read');
  if p_obyekt_id is not null and not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ');
  end if;
  v_narx := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'narx.read'), false);
  select coalesce(array_agg(o.id), array[]::bigint[]) into v_obs from public.t2_obyekt o
   where o.kompaniya_id = p_kompaniya_id and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id);
  with k0 as (
    select x.*, coalesce(nullif(btrim(coalesce(x.postavshik, '')), ''), kt.nom) as kont,
           coalesce((select r.raqam from public.t2_zanjir_kirim_raqam r where r.kompaniya_id = p_kompaniya_id and r.kirim_id = x.id and r.holat = 'faol'),
                    nullif(btrim(coalesce(x.c11_sf_tasdiq, '')), '')) as raqam
      from public.t2_sklad_harakat x
      left join public.t2_kontragent kt on kt.id = x.c11_kontragent_id and kt.kompaniya_id = p_kompaniya_id
     where x.kompaniya_id = p_kompaniya_id and x.operatsiya = 'prixod'
       and public._t2_zanjir_kirim_faol(p_kompaniya_id, x.id, x.operatsiya, x.holat, x.c11_storno_of_id)
  ), k as (
    select k0.*, public._t2_zanjir_faktura_kalit(k0.kont, k0.raqam) as kalit from k0 where k0.raqam is not null
  ), k2 as (
    select k.*, case when v_narx then public._t2_sklad_summa_v1(k.obyomi, k.narx) end as summa_k,
           public._t2_zanjir_kirim_obyekt(p_kompaniya_id, k.id, k.kalit, k.obyekt_id, k.c11_hedef_obyekt_id, k.c11_sklad_id) as ob,
           count(*) over (partition by k.kalit, k.nomi, k.birligi, k.obyomi, k.narx, k.sana) as tk
      from k
  ), fr as (
    select f.*, public._t2_zanjir_faktura_kalit(f.kontragent, f.raqam) as kalit
      from public.t2_faktura f where f.kompaniya_id = p_kompaniya_id and coalesce(f.holat, '') <> 'bekor'
  ), ka as (
    select k2.kalit, min(k2.kont) as kontragent, array_agg(distinct k2.raqam) as rv, count(*)::integer as kirim_soni, sum(k2.summa_k) as kirim_summa,
           count(*) filter (where k2.summa_k is null)::integer as narxsiz_soni, count(*) filter (where k2.tk > 1)::integer as takror_qator, min(k2.sana) as sana,
           count(distinct (k2.ob ->> 'obyekt_id'))::integer as ob_soni, min((k2.ob ->> 'obyekt_id')::bigint) as ob_bir,
           count(*) filter (where k2.ob ->> 'obyekt_id' is null)::integer as ob_yoq
      from k2 group by k2.kalit
  ), fa as (
    select fr.kalit, min(fr.id) as faktura_id, count(*)::integer as yozuv_soni, min(fr.kontragent) as kontragent, array_agg(distinct fr.raqam) as rv,
           case when v_narx then (array_agg(fr.summa order by fr.id))[1] end as hujjat_summa, (array_agg(fr.sana order by fr.id))[1] as hujjat_sana
      from fr where fr.kalit is not null group by fr.kalit
  ), g as (
    select coalesce(ka.kalit, fa.kalit) as kalit, fa.faktura_id, coalesce(fa.yozuv_soni, 0) as yozuv_soni, fa.hujjat_summa, fa.hujjat_sana,
           coalesce(ka.kontragent, fa.kontragent) as kontragent,
           (select array_agg(distinct v order by v) from unnest(coalesce(ka.rv, array[]::text[]) || coalesce(fa.rv, array[]::text[])) as v) as variantlar,
           coalesce(ka.kirim_soni, 0) as kirim_soni, ka.kirim_summa, coalesce(ka.narxsiz_soni, 0) as narxsiz_soni, coalesce(ka.takror_qator, 0) as takror_qator,
           ka.sana, coalesce(ka.ob_soni, 0) as ob_soni, ka.ob_bir, coalesce(ka.ob_yoq, 0) as ob_yoq,
           case when t.id is not null then jsonb_build_object('obyekt_id', t.obyekt_id, 'tegishli', t.tegishli, 'actor_id', t.actor_id, 'vaqt', t.yaratildi) end as teg
      from ka full join fa on fa.kalit = ka.kalit
      left join public.t2_zanjir_faktura_teg t on t.kompaniya_id = p_kompaniya_id and t.holat = 'faol' and t.kalit = coalesce(ka.kalit, fa.kalit)
  ), g2 as (
    select g.*,
      case when g.teg is not null and (g.teg ->> 'tegishli')::boolean then (g.teg ->> 'obyekt_id')::bigint
           when g.teg is null and g.ob_soni = 1 and g.ob_yoq = 0 then g.ob_bir end as obyekt_id,
      case when g.teg is not null then case when (g.teg ->> 'tegishli')::boolean then 'teg' else 'tegishli_emas' end
           when g.ob_soni = 1 and g.ob_yoq = 0 then 'ombor'
           when g.ob_soni > 1 then 'aralash'
           else 'belgisiz' end as obyekt_manba
    from g
  ), tanla as (
    select g2.* from g2
     where (p_obyekt_id is null or g2.obyekt_id = p_obyekt_id or g2.obyekt_manba in ('belgisiz', 'aralash'))
       and (g2.obyekt_id is null or g2.obyekt_id = any (v_obs))
  ), r as (
    select tanla.*, row_number() over (order by (tanla.obyekt_id is null), tanla.sana desc nulls last, tanla.kalit) as rn from tanla
  )
  select jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id, 'limit', v_lim, 'ruxsat', jsonb_build_object('narx', v_narx),
    'jami', jsonb_build_object(
      'soni', (select count(*) from tanla where tanla.obyekt_id is not null)::integer,
      'summa', (select sum(tanla.kirim_summa) from tanla where tanla.obyekt_id is not null),
      'belgisiz_soni', (select count(*) from tanla where tanla.obyekt_manba in ('belgisiz', 'aralash'))::integer,
      'belgisiz_summa', (select sum(tanla.kirim_summa) from tanla where tanla.obyekt_manba in ('belgisiz', 'aralash')),
      'tegishli_emas_soni', (select count(*) from tanla where tanla.obyekt_manba = 'tegishli_emas')::integer,
      'takror_yozuv_soni', (select coalesce(sum(greatest(tanla.yozuv_soni - 1, 0)), 0) from tanla)::integer,
      'takror_qator_soni', (select coalesce(sum(tanla.takror_qator), 0) from tanla)::integer),
    'fakturalar', coalesce((select jsonb_agg(jsonb_build_object('kalit', r.kalit, 'faktura_id', r.faktura_id, 'yozuv_soni', r.yozuv_soni, 'kontragent', r.kontragent,
        'raqam', (r.variantlar)[1], 'variantlar', to_jsonb(r.variantlar), 'sana', coalesce(r.sana, r.hujjat_sana), 'hujjat_summa', r.hujjat_summa,
        'kirim_soni', r.kirim_soni, 'kirim_summa', r.kirim_summa, 'narxsiz_soni', r.narxsiz_soni, 'takror_qator', r.takror_qator,
        'obyekt_id', r.obyekt_id, 'obyekt_manba', r.obyekt_manba, 'teg', r.teg) order by r.rn) from r where r.rn <= v_lim), '[]'::jsonb))
    into v_res;
  return v_res;
end $$;

-- ───────────── 6. Yozish: bog' / bog'ni bekor qilish / raqam to'ldirish / obyekt tegi ─────────────
-- p_amal: 'bog' {chap_tur, chap_id, ong_tur, ong_id, hajm?, summa?, izoh?} | 'bog_bekor' {bog_id} | 'raqam' {kirim_id, raqam} | 'teg' {kalit, obyekt_id?, tegishli}
-- Idempotent: shu kompaniyada shu operation_id bilan yozuv bo'lsa - takror:true va o'sha id (ikkinchi yozuv yo'q).
create or replace function public.t2_zanjir_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_amal text, p_yuk jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id bigint; v_ct text; v_ci bigint; v_ot text; v_oi bigint; v_hajm numeric; v_summa numeric; v_raqam text; v_kalit text; v_ob bigint; v_teg boolean; v_ok boolean;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  if p_yuk is null or jsonb_typeof(p_yuk) <> 'object' then return jsonb_build_object('ok', false, 'code', 'YUK_NOTOGRI'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not (coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'warehouse.write'), false)
       or coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'procurement.write'), false)) then
    perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'warehouse.write');   -- standart rad (42501)
  end if;
  perform pg_advisory_xact_lock(hashtextextended('zanjir:' || p_kompaniya_id::text || ':' || p_operation_id::text, 0));

  if p_amal = 'bog' then
    select b.id into v_id from public.t2_zanjir_bog b where b.kompaniya_id = p_kompaniya_id and b.operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'takror', true, 'bog_id', v_id); end if;
    v_ct := p_yuk ->> 'chap_tur'; v_ot := p_yuk ->> 'ong_tur';
    begin
      v_ci := (p_yuk ->> 'chap_id')::bigint; v_oi := (p_yuk ->> 'ong_id')::bigint;
      v_hajm := nullif(p_yuk ->> 'hajm', '')::numeric; v_summa := nullif(p_yuk ->> 'summa', '')::numeric;
    exception when others then return jsonb_build_object('ok', false, 'code', 'YUK_NOTOGRI');
    end;
    if v_ct is null or v_ot is null or v_ci is null or v_oi is null
       or v_ct not in ('akt_qator', 'kirim', 'faktura', 'shartnoma') or v_ot not in ('kirim', 'faktura', 'shartnoma', 'tolov')
       or array_position(array['akt_qator', 'kirim', 'faktura', 'shartnoma', 'tolov'], v_ct) >= array_position(array['akt_qator', 'kirim', 'faktura', 'shartnoma', 'tolov'], v_ot) then
      return jsonb_build_object('ok', false, 'code', 'TUR_NOTOGRI');
    end if;
    if (v_hajm is not null and (v_hajm < 0 or v_hajm > 1000000000)) or (v_summa is not null and (v_summa < 0 or v_summa > 1000000000000000)) then
      return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI');
    end if;
    -- shartnoma va to'lovni ko'rmaydigan odam ularga bog' ham qo'ymaydi
    if (v_ct = 'shartnoma' or v_ot in ('shartnoma', 'tolov')) and not coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read'), false) then
      return jsonb_build_object('ok', false, 'code', 'TOPILMADI');
    end if;
    -- ikkala uchi ham SHU kompaniyaniki va aktor obyekt doirasida (begona, yo'q yoki doiradan tashqari - bir xil javob)
    foreach v_ct in array array[v_ct || ':' || v_ci::text, v_ot || ':' || v_oi::text] loop
      v_ok := case split_part(v_ct, ':', 1)
        when 'akt_qator' then exists (select 1 from public.t2_akt_qator x join public.t2_akt a on a.id = x.akt_id and a.kompaniya_id = p_kompaniya_id
                                       where x.id = split_part(v_ct, ':', 2)::bigint and x.kompaniya_id = p_kompaniya_id and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, a.obyekt_id))
        when 'kirim' then exists (select 1 from public.t2_sklad_harakat x where x.id = split_part(v_ct, ':', 2)::bigint and x.kompaniya_id = p_kompaniya_id
                                    and public._t2_zanjir_kirim_faol(p_kompaniya_id, x.id, x.operatsiya, x.holat, x.c11_storno_of_id))
                          and public._t2_zanjir_kirim_doira_ok(p_actor_id, p_kompaniya_id, split_part(v_ct, ':', 2)::bigint)
        when 'faktura' then exists (select 1 from public.t2_faktura x where x.id = split_part(v_ct, ':', 2)::bigint and x.kompaniya_id = p_kompaniya_id)
        when 'shartnoma' then exists (select 1 from public.t2_shartnoma x where x.id = split_part(v_ct, ':', 2)::bigint and x.kompaniya_id = p_kompaniya_id)
        when 'tolov' then exists (select 1 from public.t2_tolov x where x.id = split_part(v_ct, ':', 2)::bigint and x.kompaniya_id = p_kompaniya_id)
        else false end;
      if not coalesce(v_ok, false) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
    end loop;
    v_ct := p_yuk ->> 'chap_tur';
    select b.id into v_id from public.t2_zanjir_bog b
     where b.kompaniya_id = p_kompaniya_id and b.holat = 'faol' and b.chap_tur = v_ct and b.chap_id = v_ci and b.ong_tur = v_ot and b.ong_id = v_oi;
    if found then return jsonb_build_object('ok', true, 'takror', true, 'bor_edi', true, 'bog_id', v_id); end if;
    insert into public.t2_zanjir_bog (kompaniya_id, chap_tur, chap_id, ong_tur, ong_id, hajm, summa, izoh, actor_id, operation_id)
    values (p_kompaniya_id, v_ct, v_ci, v_ot, v_oi, v_hajm, v_summa, nullif(btrim(left(coalesce(p_yuk ->> 'izoh', ''), 500)), ''), p_actor_id, p_operation_id)
    returning id into v_id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'zanjir_bog', 'zanjir', v_id, format('%s:%s -> %s:%s; operation_id=%s', v_ct, v_ci, v_ot, v_oi, p_operation_id), 'actor:' || p_actor_id::text, null);
    return jsonb_build_object('ok', true, 'takror', false, 'bog_id', v_id);

  elsif p_amal = 'bog_bekor' then
    begin v_id := (p_yuk ->> 'bog_id')::bigint; exception when others then return jsonb_build_object('ok', false, 'code', 'YUK_NOTOGRI'); end;
    if exists (select 1 from public.t2_zanjir_bog b where b.id = v_id and b.kompaniya_id = p_kompaniya_id and (
         (b.chap_tur = 'akt_qator' and not exists (select 1 from public.t2_akt_qator x join public.t2_akt a on a.id = x.akt_id
             where x.id = b.chap_id and x.kompaniya_id = p_kompaniya_id and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, a.obyekt_id)))
         or (b.chap_tur = 'kirim' and not public._t2_zanjir_kirim_doira_ok(p_actor_id, p_kompaniya_id, b.chap_id))
         or ((b.chap_tur = 'shartnoma' or b.ong_tur in ('shartnoma', 'tolov')) and not coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read'), false)))) then
      return jsonb_build_object('ok', false, 'code', 'TOPILMADI');
    end if;
    update public.t2_zanjir_bog set holat = 'bekor', bekor_actor_id = p_actor_id, bekor_vaqt = now()
     where id = v_id and kompaniya_id = p_kompaniya_id and holat = 'faol';
    if not found then
      if exists (select 1 from public.t2_zanjir_bog b where b.id = v_id and b.kompaniya_id = p_kompaniya_id) then
        return jsonb_build_object('ok', true, 'takror', true, 'bog_id', v_id);
      end if;
      return jsonb_build_object('ok', false, 'code', 'TOPILMADI');
    end if;
    perform public.t2_audit_yoz(p_kompaniya_id, 'zanjir_bog_bekor', 'zanjir', v_id, format('operation_id=%s', p_operation_id), 'actor:' || p_actor_id::text, null);
    return jsonb_build_object('ok', true, 'takror', false, 'bog_id', v_id);

  elsif p_amal = 'raqam' then
    select r.id into v_id from public.t2_zanjir_kirim_raqam r where r.kompaniya_id = p_kompaniya_id and r.operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'takror', true, 'raqam_id', v_id); end if;
    begin v_ci := (p_yuk ->> 'kirim_id')::bigint; exception when others then return jsonb_build_object('ok', false, 'code', 'YUK_NOTOGRI'); end;
    v_raqam := btrim(coalesce(p_yuk ->> 'raqam', ''));
    if length(v_raqam) > 64 or public._t2_zanjir_raqam_norm(v_raqam) is null then return jsonb_build_object('ok', false, 'code', 'RAQAM_NOTOGRI'); end if;
    if not exists (select 1 from public.t2_sklad_harakat x where x.id = v_ci and x.kompaniya_id = p_kompaniya_id and x.operatsiya = 'prixod')
       or not public._t2_zanjir_kirim_doira_ok(p_actor_id, p_kompaniya_id, v_ci) then
      return jsonb_build_object('ok', false, 'code', 'TOPILMADI');
    end if;
    update public.t2_zanjir_kirim_raqam set holat = 'bekor' where kompaniya_id = p_kompaniya_id and kirim_id = v_ci and holat = 'faol';
    insert into public.t2_zanjir_kirim_raqam (kompaniya_id, kirim_id, raqam, actor_id, operation_id) values (p_kompaniya_id, v_ci, v_raqam, p_actor_id, p_operation_id)
    returning id into v_id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'zanjir_kirim_raqam', 'zanjir', v_id, format('kirim_id=%s; operation_id=%s', v_ci, p_operation_id), 'actor:' || p_actor_id::text, null);
    return jsonb_build_object('ok', true, 'takror', false, 'raqam_id', v_id, 'raqam_norm', public._t2_zanjir_raqam_norm(v_raqam));

  elsif p_amal = 'teg' then
    select t.id into v_id from public.t2_zanjir_faktura_teg t where t.kompaniya_id = p_kompaniya_id and t.operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'takror', true, 'teg_id', v_id); end if;
    v_kalit := btrim(coalesce(p_yuk ->> 'kalit', ''));
    if length(v_kalit) not between 3 and 300 or v_kalit !~ '^(kirim:[0-9]+|nom:.+#.+)$' then return jsonb_build_object('ok', false, 'code', 'KALIT_NOTOGRI'); end if;
    begin
      v_teg := coalesce((p_yuk ->> 'tegishli')::boolean, true);
      v_ob := nullif(p_yuk ->> 'obyekt_id', '')::bigint;
    exception when others then return jsonb_build_object('ok', false, 'code', 'YUK_NOTOGRI');
    end;
    if v_teg and v_ob is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_KERAK'); end if;
    if not v_teg then v_ob := null; end if;
    if v_ob is not null and not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, v_ob) then
      return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ');
    end if;
    if v_kalit like 'kirim:%' then
      if not public._t2_zanjir_kirim_doira_ok(p_actor_id, p_kompaniya_id, substr(v_kalit, 7)::bigint) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
    -- boshqa obyektga belgilab qo'yilgan fakturani doirasi yetmagan odam o'zinikiga ko'chira olmaydi
    elsif exists (select 1 from public.t2_zanjir_faktura_teg t where t.kompaniya_id = p_kompaniya_id and t.kalit = v_kalit and t.holat = 'faol'
                    and t.obyekt_id is not null and not public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, t.obyekt_id)) then
      return jsonb_build_object('ok', false, 'code', 'TOPILMADI');
    end if;
    update public.t2_zanjir_faktura_teg set holat = 'bekor' where kompaniya_id = p_kompaniya_id and kalit = v_kalit and holat = 'faol';
    insert into public.t2_zanjir_faktura_teg (kompaniya_id, kalit, obyekt_id, tegishli, actor_id, operation_id) values (p_kompaniya_id, v_kalit, v_ob, v_teg, p_actor_id, p_operation_id)
    returning id into v_id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'zanjir_faktura_teg', 'zanjir', v_id, format('obyekt_id=%s; tegishli=%s; operation_id=%s', coalesce(v_ob::text, '-'), v_teg, p_operation_id), 'actor:' || p_actor_id::text, null);
    return jsonb_build_object('ok', true, 'takror', false, 'teg_id', v_id);
  end if;
  return jsonb_build_object('ok', false, 'code', 'AMAL_NOMALUM');
end $$;

-- ───────────── 7. Ruxsatlar: faqat service_role ─────────────
do $g$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_catalog.pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and p.proname in ('_t2_zanjir_raqam_norm', '_t2_zanjir_nom_kalit', '_t2_zanjir_faktura_kalit', '_t2_zanjir_kirim_obyekt', '_t2_zanjir_kirim_faol',
                                '_t2_zanjir_kirim_json', '_t2_zanjir_kirim_doira_ok', 't2_zanjir_qator_v1', 't2_zanjir_navbat_v1', 't2_zanjir_fakturalar_v1', 't2_zanjir_yoz_v1')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;
end
$g$;
