-- 20270208000400 - Q1 P8 + tomon -> bo'lim -> rol (egasi qarorlari 05.12 §2; Nazorat so'rovi P8). QO'LLANMAYDI (egasi tasdiqlaydi).
-- Mavjud (qayta ishlatiladi, yangi «party» jadvali YO'Q, E1 §1):
--   t2_yonalish (20261108000000)  - tomon roli ma'lumotnomasi (kalit, guruh, qollanish, eski_taxalluslar). ekspertiza va inspeksiya
--                                   allaqachon bor; buyurtmachi_davlat va direksiya yo'q edi.
--   t2_tomon_aloqa.taklif_rol / qabul_rol - hozir ERKIN matn (2-40 belgi). Prodda 05.12 dagi barcha qiymatlar (pudratchi, subpudratchi,
--                                   texnadzor, laboratoriya, taminotchi, loyihachi, zakazchik) t2_yonalish kaliti yoki taxallusiga mos.
--   t2_azolik.rol                 - a'zo (lavozim) roli; capability t2_role_permissions_v2 dan (o'zgarmaydi).
-- Yangi:
--   1. t2_yonalish: buyurtmachi_davlat, direksiya (guruh 'buyurtma').
--   2. _t2_yonalish_munosabat_kalit_v1(text): erkin matnni (katta-kichik harf, taxallus) yonalish kalitiga aylantiradi; munosabat
--      qo'llanmaydigan yoki noma'lum bo'lsa NULL. Aloqa triggeri faqat TEKSHIRADI (saqlangan matn o'zgarmaydi - mavjud lower(rol)='...'
--      solishtirishlari buzilmaydi).
--   3. t2_tomon_bolim: KATALOG (kompaniya ma'lumoti emas): tomon (yonalish) -> bo'lim -> a'zo rollari. Bo'lim = a'zo rollarining
--      kompaniya ichidagi guruhi. Ruxsat hali ham rol orqali (bo'lim ruxsat bermaydi). Rolsiz bo'lim = hali a'zo roli yo'q (ochiq savol).
--   4. t2_tomon_bolim_royxat_v1(p_yonalish): o'qish RPC (taxallus va guruh bo'yicha zaxira bilan), faqat service_role.
-- DB: ~50 katalog qatori (< 0,1 MB), o'sish yo'q.
begin;
set local lock_timeout = '3s';

-- ───────── 1. Tomon roli ma'lumotnomasi: yetishmagan 2 ta (P8) ─────────
insert into public.t2_yonalish (kalit, nom, nom_ru, guruh, qollanish, eski_taxalluslar, tartib) values
  ('buyurtmachi_davlat', 'Davlat buyurtmachisi', 'Государственный заказчик', 'buyurtma', '{tashkilot,munosabat}', '{}', 12),
  ('direksiya',          'Direksiya',            'Дирекция',                 'buyurtma', '{tashkilot,munosabat}', '{}', 14)
on conflict (kalit) do update set faol = true;  -- rollback faol=false qilgan bo'lsa qayta yoqiladi
-- 'xaridor' (buyurtma/tender aloqalarida xaridor tomoni) - buyurtmachi taxallusi; saqlangan matn o'zgarmaydi.
update public.t2_yonalish set eski_taxalluslar = eski_taxalluslar || '{xaridor}'::text[]
 where kalit = 'buyurtmachi' and not ('xaridor' = any (eski_taxalluslar));

-- ───────── 2. Erkin matn -> yonalish kaliti (munosabat uchun) ─────────
create or replace function public._t2_yonalish_munosabat_kalit_v1(p_rol text)
returns text language sql stable set search_path to 'public', 'pg_temp' as $$
  select y.kalit from public.t2_yonalish y
   where y.faol and 'munosabat' = any (y.qollanish)
     and (y.kalit = lower(btrim(p_rol)) or lower(btrim(p_rol)) = any (select lower(t) from unnest(y.eski_taxalluslar) t))
   order by (y.kalit = lower(btrim(p_rol))) desc, y.tartib
   limit 1
$$;

create or replace function public._t2_tomon_aloqa_rol_tekshir_trg_v1()
returns trigger language plpgsql set search_path to 'public', 'pg_temp' as $$
begin
  if public._t2_yonalish_munosabat_kalit_v1(new.taklif_rol) is null then
    raise exception 'TOMON_ROL_NOMALUM: taklif_rol «%» t2_yonalish ma''lumotnomasida yo''q', new.taklif_rol using errcode = '22023';
  end if;
  if public._t2_yonalish_munosabat_kalit_v1(new.qabul_rol) is null then
    raise exception 'TOMON_ROL_NOMALUM: qabul_rol «%» t2_yonalish ma''lumotnomasida yo''q', new.qabul_rol using errcode = '22023';
  end if;
  return new;
end $$;

drop trigger if exists t2_tomon_aloqa_rol_tekshir on public.t2_tomon_aloqa;
create trigger t2_tomon_aloqa_rol_tekshir before insert or update of taklif_rol, qabul_rol on public.t2_tomon_aloqa
  for each row execute function public._t2_tomon_aloqa_rol_tekshir_trg_v1();

-- ───────── 3. Bo'lim katalogi ─────────
create table if not exists public.t2_tomon_bolim (
  yonalish text    not null references public.t2_yonalish(kalit),
  kalit    text    not null check (kalit ~ '^[a-z][a-z0-9_]{1,40}$'),
  nom      text    not null check (length(btrim(nom)) between 2 and 80),
  nom_ru   text    not null check (length(btrim(nom_ru)) between 2 and 80),
  -- t2_azolik.rol qiymatlari (t2_role_permissions_v2 rollari). Yangi a'zo roli qo'shilsa - shu ro'yxat ham kengaytiriladi.
  rollar   text[]  not null default '{}' check (rollar <@ array['boss','rahbar','admin','pto','prorab','bugalter','kuzatuvchi','omborchi',
                    'mexanik','kadr','taminotchi','usta','brigadir','haydovchi','inspektor','loyihachi','sotuvchi','buyurtmachi','pudratchi']::text[]),
  -- P10: bo'limning ruxsat to'plami (t2_permission_catalog_v2 kalitlari). A'zoga avtomatik BERILMAYDI: UI bo'lim tanlanganda
  -- mavjud individual ruxsat konstruktoriga (t2_azolik ruxsatlari) shablon sifatida taklif qiladi. Bo'sh = hali belgilanmagan.
  ruxsatlar text[] not null default '{}' check (ruxsatlar <@ public.t2_permission_catalog_v2()),
  faol     boolean not null default true,
  tartib   integer not null default 0,
  primary key (yonalish, kalit)
);
alter table public.t2_tomon_bolim enable row level security;
revoke all on public.t2_tomon_bolim from anon, authenticated;

insert into public.t2_tomon_bolim (yonalish, kalit, nom, nom_ru, rollar, tartib) values
  -- Buyurtmachi (buyurtmachi_davlat, direksiya, investor - zaxira orqali shu ro'yxat)
  ('buyurtmachi', 'rahbariyat',        'Rahbariyat',                     'Руководство',                    '{boss,rahbar,admin}', 10),
  ('buyurtmachi', 'texnik_nazorat',    'Texnik nazorat',                 'Технический надзор',             '{inspektor,kuzatuvchi}', 20),
  ('buyurtmachi', 'pto_ekspertiza',    'PTO / smeta ekspertizasi',       'ПТО / экспертиза смет',          '{pto}', 30),
  ('buyurtmachi', 'tender',            'Tender komissiyasi',             'Тендерная комиссия',             '{}', 40),
  ('buyurtmachi', 'moliya',            'Moliya / buxgalteriya',          'Финансы / бухгалтерия',          '{bugalter}', 50),
  ('buyurtmachi', 'yuridik',           'Yuridik / shartnoma',            'Юридический / договоры',         '{}', 60),
  ('buyurtmachi', 'ekspluatatsiya',    'Ekspluatatsiyaga qabul',         'Приёмка в эксплуатацию',         '{}', 70),
  -- Quruvchi (bosh pudratchi; subpudratchi ham zaxira orqali)
  ('bosh_pudratchi', 'rahbariyat',     'Rahbariyat',                     'Руководство',                    '{boss,rahbar,admin}', 10),
  ('bosh_pudratchi', 'pto_smeta',      'PTO va smeta',                   'ПТО и сметы',                    '{pto}', 20),
  ('bosh_pudratchi', 'uchastka',       'Uchastka (prorab, master, usta)','Участок (прораб, мастер)',       '{prorab,usta,brigadir}', 30),
  ('bosh_pudratchi', 'taminot',        'Ta''minot',                      'Снабжение',                      '{taminotchi}', 40),
  ('bosh_pudratchi', 'ombor',          'Ombor',                          'Склад',                          '{omborchi}', 50),
  ('bosh_pudratchi', 'mexanizatsiya',  'Mexanizatsiya / transport',      'Механизация / транспорт',        '{mexanik,haydovchi}', 60),
  ('bosh_pudratchi', 'moliya',         'Moliya va buxgalteriya',         'Финансы и бухгалтерия',          '{bugalter}', 70),
  ('bosh_pudratchi', 'kadrlar',        'Kadrlar',                        'Кадры',                          '{kadr}', 80),
  ('bosh_pudratchi', 'sifat',          'Sifat (OTK)',                    'Качество (ОТК)',                 '{}', 90),
  ('bosh_pudratchi', 'mehnat_muhofaza','Mehnat muhofazasi',              'Охрана труда',                   '{}', 100),
  ('bosh_pudratchi', 'yuridik',        'Yuridik',                        'Юридический',                    '{}', 110),
  -- Loyihachi
  ('loyihachi', 'gip',                 'GIP',                            'ГИП',                            '{boss,rahbar}', 10),
  ('loyihachi', 'bolimlar',            'Bo''limlar (AR, KJ, OViK, VK, EOM, smeta)', 'Отделы (АР, КЖ, ОВиК, ВК, ЭОМ, смета)', '{loyihachi}', 20),
  ('loyihachi', 'muallif_nazorati',    'Muallif nazorati',               'Авторский надзор',               '{loyihachi}', 30),
  -- Texnadzor
  ('texnadzor', 'inspektor',           'Inspektor',                      'Инспектор',                      '{inspektor}', 10),
  ('texnadzor', 'aosr_qabul',          'AOSR qabuli',                    'Приёмка АОСР',                   '{inspektor}', 20),
  ('texnadzor', 'hisobot',             'Hisobot',                        'Отчётность',                     '{boss,rahbar}', 30),
  -- Laboratoriya
  ('laboratoriya', 'buyurtma_qabul',   'Buyurtma qabuli',                'Приём заявок',                   '{}', 10),
  ('laboratoriya', 'sinov',            'Sinov',                          'Испытания',                      '{}', 20),
  ('laboratoriya', 'protokol',         'Protokol',                       'Протоколы',                      '{}', 30),
  ('laboratoriya', 'metrologiya',      'Metrologiya',                    'Метрология',                     '{}', 40),
  -- Yetkazuvchi
  ('yetkazuvchi', 'savdo',             'Savdo',                          'Продажи',                        '{sotuvchi,taminotchi}', 10),
  ('yetkazuvchi', 'ombor',             'Ombor',                          'Склад',                          '{omborchi}', 20),
  ('yetkazuvchi', 'logistika',         'Logistika',                      'Логистика',                      '{haydovchi}', 30),
  ('yetkazuvchi', 'buxgalteriya',      'Buxgalteriya',                   'Бухгалтерия',                    '{bugalter}', 40),
  -- Yuk / texnika
  ('tashuvchi', 'dispetcher',          'Dispetcher',                     'Диспетчер',                      '{}', 10),
  ('tashuvchi', 'haydovchi_mexanik',   'Haydovchi / mexanik',            'Водитель / механик',             '{haydovchi,mexanik}', 20),
  -- Davlat
  ('inspeksiya', 'inspeksiya',         'Inspeksiya',                     'Инспекция',                      '{inspektor}', 10),
  ('ekspertiza', 'ekspertiza',         'Ekspertiza',                     'Экспертиза',                     '{}', 10),
  ('inspeksiya', 'shaffof_qurilish',   '«Shaffof qurilish»',             '«Прозрачное строительство»',     '{}', 20)
on conflict (yonalish, kalit) do nothing;

-- P10: Buyurtmachi 7 bo'limi -> ruxsat to'plami (NAZORAT_TOMONI.md, #876). Boshqa tomonlar keyingi so'rovlar bilan.
update public.t2_tomon_bolim b set ruxsatlar = v.r from (values
  ('rahbariyat',     '{company.read,project.read,object.read,document.read,financial.read,quality.read,f2.read,f2.approve,procurement.approve,accounting.approve}'::text[]),
  ('texnik_nazorat', '{object.read,fakt.read,f2.read,quality.read,quality.inspect,quality.decide,document.read,document.write}'::text[]),
  ('pto_ekspertiza', '{project.read,object.read,smeta.read,narx.read,fakt.read,f2.read,document.read}'::text[]),
  ('tender',         '{procurement.read,procurement.write,procurement.approve,narx.read,smeta.read,document.read}'::text[]),
  ('moliya',         '{financial.read,financial.write,accounting.read,accounting.write,accounting.approve,f2.read,document.read}'::text[]),
  ('yuridik',        '{project.read,document.read,document.write}'::text[]),
  ('ekspluatatsiya', '{object.read,quality.read,quality.inspect,document.read,document.write}'::text[])
) v(k, r)
 where b.yonalish = 'buyurtmachi' and b.kalit = v.k and b.ruxsatlar = '{}';

-- ───────── 4. O'qish RPC ─────────
-- p_yonalish: kalit yoki taxallus (zakazchik, pudratchi...). O'z bo'limi yo'q tomon guruhning asosiy tomoniga tushadi
-- (buyurtma -> buyurtmachi, pudrat -> bosh_pudratchi, loyiha -> loyihachi, nazorat -> texnadzor, logistika -> tashuvchi,
-- taminot -> yetkazuvchi). Zaxira ham yo'q bo'lsa (moliya, boshqa) - bo'sh ro'yxat.
-- NULL - butun katalog.
create or replace function public.t2_tomon_bolim_royxat_v1(p_yonalish text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
set statement_timeout to '5s' as $$
declare v_k text; v_manba text; v_guruh text;
begin
  if p_yonalish is not null then
    v_k := public._t2_yonalish_munosabat_kalit_v1(p_yonalish);
    if v_k is null then return jsonb_build_object('ok', false, 'code', 'TOMON_ROL_NOMALUM'); end if;
    v_manba := v_k;
    if not exists (select 1 from public.t2_tomon_bolim b where b.yonalish = v_k and b.faol) then
      select guruh into v_guruh from public.t2_yonalish where kalit = v_k;
      v_manba := case v_guruh when 'buyurtma' then 'buyurtmachi' when 'pudrat' then 'bosh_pudratchi' when 'loyiha' then 'loyihachi'
                              when 'nazorat' then 'texnadzor' when 'logistika' then 'tashuvchi' when 'taminot' then 'yetkazuvchi' end;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'yonalish', v_k, 'manba', v_manba, 'bolimlar', coalesce((
    select jsonb_agg(jsonb_build_object('yonalish', b.yonalish, 'kalit', b.kalit, 'nom', b.nom, 'nom_ru', b.nom_ru, 'rollar', to_jsonb(b.rollar), 'ruxsatlar', to_jsonb(b.ruxsatlar),
                                        'rolsiz', cardinality(b.rollar) = 0) order by b.yonalish, b.tartib, b.kalit)
      from public.t2_tomon_bolim b
     where b.faol and (p_yonalish is null or b.yonalish = v_manba)), '[]'::jsonb));
end $$;

revoke all on function public._t2_yonalish_munosabat_kalit_v1(text) from public, anon, authenticated;
revoke all on function public._t2_tomon_aloqa_rol_tekshir_trg_v1() from public, anon, authenticated;
revoke all on function public.t2_tomon_bolim_royxat_v1(text) from public, anon, authenticated;
grant execute on function public.t2_tomon_bolim_royxat_v1(text) to service_role;

commit;
