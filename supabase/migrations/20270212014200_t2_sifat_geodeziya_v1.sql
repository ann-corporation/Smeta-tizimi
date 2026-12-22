-- 20270212014200 - SIFAT va GEODEZIYA (docs/QURUVCHI_QAMROV.md paketlari P2 va P3). Pul YO'Q: hech bir narx/summa o'qilmaydi va yozilmaydi.
--
-- P2. Materiallarni kirish nazorati (Журнал входного контроля): har ombor KIRIMI qatoriga (t2_sklad_harakat, operatsiya='prixod') BITTA yozuv:
--   yetkazuvchi hujjati, sifat hujjati (sertifikat / pasport / deklaratsiya: raqam, sana, kim bergan, amal muddati, fayl), ko'rik natijasi
--   (qabul / izohli / rad + sabab), kim tekshirgani, laboratoriya namunasi (mavjud t2_lab_protokol ga bog'). Kirim (sana, nom, miqdor, yetkazuvchi)
--   omborda bor - qayta so'ralmaydi.
--   RAD etilgan partiya ishga berilmaydi: ombordan chiqim (rasxod) tranzaksiya oxirida tekshiriladi (kechiktirilgan cheklov triggeri): chiqimdan keyingi
--   qoldiq (t2_sklad_qoldiq - yagona qoldiq) shu materialning karantindagi rad miqdoridan kam bo'lsa - KIRISH_RAD_BLOK (sababi bilan).
--   Avtomatik fakt-trigger chiqimi (manba='trigger') to'silmaydi: bajarilgan ish faktini yozish hech qachon to'xtamaydi.
--   Karantin «Qaytarildi» (yetkazuvchiga qaytarildi) yoki yozuv bekor qilinsa (sabab bilan) yechiladi.
-- P3. Ijro hujjatlari: ijro sxemasi (исполнительная схема) va geodezik hujjatlar (акт разбивки осей, передача реперов, исполнительная съёмка).
--   Har biri obyekt + ish (smeta qatori) va/yoki АОСР ga bog'lanadi, fayl - mavjud hujjat reyestri (R2, t2_document_registry; bu yerda faqat ID).
--   Chetlanishlar jadvali (loyiha / haqiqiy / dopusk) va nuqtalar jadvali SERVERDA hisoblanadi (aniq numeric, yaxlitlashsiz solishtirish).
--   Imzochilar - mavjud imzochilar ma'lumotnomasidan (t2_obyekt_imzochi: obyekt, bo'lmasa loyiha darajasi) surat; topilmagan rol o'ylab topilmaydi.
--   Asbob qiyoslash (поверка) muddati o'tgan bo'lsa geodezik hujjat yozilmaydi.
-- Hamma funksiya: security definer + qat'iy search_path, faqat service_role; a'zolik (t2_actor_kompaniya_azo_tekshir) va ruxsat (t2_require_permission_v2)
-- ICHIDA; yozuvlar operation_id bilan idempotent; audit (t2_audit_yoz). Jadvallar RLS yoqilgan, to'g'ridan-to'g'ri kirish yo'q.
-- versiya: tarix (smeta qatori faqat id va obyekt tegishliligi bo'yicha tekshiriladi; hajm/narx o'qilmaydi)
begin;

-- ===================================================================== P2. Kirish nazorati
create table if not exists public.t2_sklad_kirish_nazorat (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  sklad_harakat_id bigint not null references public.t2_sklad_harakat(id),
  qator_id bigint references public.t2_qator(id),
  yetkazuvchi_hujjat text check (yetkazuvchi_hujjat is null or length(yetkazuvchi_hujjat) <= 200),
  yetkazuvchi_hujjat_sana date,
  sertifikat_turi text check (sertifikat_turi is null or sertifikat_turi in ('sertifikat', 'pasport', 'deklaratsiya')),
  sertifikat_raqam text check (sertifikat_raqam is null or length(sertifikat_raqam) <= 200),
  sertifikat_sana date,
  sertifikat_bergan text check (sertifikat_bergan is null or length(sertifikat_bergan) <= 300),
  sertifikat_amal_gacha date,
  document_id bigint,
  natija text not null check (natija in ('qabul', 'izohli', 'rad')),
  izoh text check (izoh is null or length(izoh) <= 1000),
  rad_miqdor numeric check (rad_miqdor is null or rad_miqdor > 0),
  tekshirdi_actor_id bigint not null,
  tekshirdi_fio text check (tekshirdi_fio is null or length(tekshirdi_fio) <= 200),
  tekshiruv_sana date not null,
  lab_namuna boolean not null default false,
  lab_protokol_id bigint references public.t2_lab_protokol(id),
  holat text not null default 'faol' check (holat in ('faol', 'qaytarildi', 'bekor')),
  yopish_sabab text check (yopish_sabab is null or length(yopish_sabab) <= 1000),
  yopdi_actor_id bigint,
  yopildi timestamptz,
  operation_id uuid not null,
  yaratildi timestamptz not null default now(),
  constraint t2_sklad_kirish_nazorat_op_uq unique (kompaniya_id, operation_id),
  constraint t2_sklad_kirish_nazorat_rad_chk check ((natija = 'rad') = (rad_miqdor is not null)),
  constraint t2_sklad_kirish_nazorat_sabab_chk check (natija = 'qabul' or length(btrim(coalesce(izoh, ''))) >= 3),
  constraint t2_sklad_kirish_nazorat_qaytar_chk check (holat <> 'qaytarildi' or natija = 'rad')
);
create unique index if not exists t2_sklad_kirish_nazorat_harakat_uq on public.t2_sklad_kirish_nazorat (sklad_harakat_id) where holat <> 'bekor';
create index if not exists t2_sklad_kirish_nazorat_obyekt_ix on public.t2_sklad_kirish_nazorat (obyekt_id, tekshiruv_sana);
create index if not exists t2_sklad_kirish_nazorat_rad_ix on public.t2_sklad_kirish_nazorat (obyekt_id) where holat = 'faol' and natija = 'rad';
alter table public.t2_sklad_kirish_nazorat enable row level security;
revoke all on table public.t2_sklad_kirish_nazorat from public, anon, authenticated;
comment on table public.t2_sklad_kirish_nazorat is
  'Materiallarni kirish nazorati: ombor kirimi qatoriga sifat hujjati va ko''rik natijasi. Pul yo''q. Faqat t2_sklad_kirish_nazorat_yoz_v1 / _yop_v1 yozadi.';

create or replace function public.t2_sklad_kirish_nazorat_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_harakat_id bigint, p_qator_id bigint, p_document_id bigint, p_protokol_id bigint,
  p_malumot jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
-- versiya: tarix (smeta qatori faqat id + obyekt tegishliligi bo'yicha tekshiriladi)
declare
  m jsonb := coalesce(p_malumot, '{}'::jsonb); h record; v_old public.t2_sklad_kirish_nazorat; v_id bigint;
  v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
  v_natija text := nullif(btrim(coalesce(m->>'natija', '')), ''); v_izoh text := nullif(btrim(coalesce(m->>'izoh', '')), '');
  v_tur text := nullif(btrim(coalesce(m->>'sertifikat_turi', '')), ''); v_raqam text := nullif(btrim(coalesce(m->>'sertifikat_raqam', '')), '');
  v_sana date; v_amal date; v_tsana date; v_yh_sana date; v_rad numeric; v_ogoh text[] := array[]::text[];
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_old from public.t2_sklad_kirish_nazorat where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'id', v_old.id, 'natija', v_old.natija, 'rad_miqdor', v_old.rad_miqdor, 'qayta', true); end if;

  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  select x.id, x.sana, x.nomi, x.birligi, x.obyomi into h from public.t2_sklad_harakat x
   where x.id = p_harakat_id and x.kompaniya_id = p_kompaniya_id and x.obyekt_id = p_obyekt_id and x.operatsiya = 'prixod'
     and coalesce(x.holat, 'faol') = 'faol' and x.obyomi > 0;
  if not found then return jsonb_build_object('ok', false, 'code', 'KIRIM_TOPILMADI', 'error', 'Ombor kirimi topilmadi (shu obyektning faol kirimi bo''lishi kerak)'); end if;
  select * into v_old from public.t2_sklad_kirish_nazorat where sklad_harakat_id = h.id and holat <> 'bekor';
  if found then return jsonb_build_object('ok', false, 'code', 'NAZORAT_BOR', 'id', v_old.id, 'error', 'Bu kirim allaqachon tekshirilgan: tuzatish uchun avval yozuvni sabab bilan bekor qiling'); end if;

  if v_natija is null or v_natija not in ('qabul', 'izohli', 'rad') then
    return jsonb_build_object('ok', false, 'code', 'NATIJA', 'error', 'Natija: qabul | izohli | rad'); end if;
  if v_natija <> 'qabul' and (v_izoh is null or length(v_izoh) < 3) then
    return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK', 'error', '«Izohli» yoki «rad» uchun sabab yozing'); end if;
  if v_tur is not null and v_tur not in ('sertifikat', 'pasport', 'deklaratsiya') then
    return jsonb_build_object('ok', false, 'code', 'SERTIFIKAT_TURI', 'error', 'Sifat hujjati turi: sertifikat | pasport | deklaratsiya'); end if;
  begin
    v_sana := nullif(m->>'sertifikat_sana', '')::date; v_amal := nullif(m->>'sertifikat_amal_gacha', '')::date;
    v_tsana := coalesce(nullif(m->>'tekshiruv_sana', '')::date, v_bugun); v_yh_sana := nullif(m->>'yetkazuvchi_hujjat_sana', '')::date;
    v_rad := nullif(replace(coalesce(m->>'rad_miqdor', ''), ',', '.'), '')::numeric;
  exception when others then return jsonb_build_object('ok', false, 'code', 'FORMAT', 'error', 'Sana yoki miqdor formati noto''g''ri'); end;
  if v_tsana > v_bugun or v_tsana < h.sana then
    return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI', 'error', 'Tekshiruv sanasi kirim sanasidan oldin yoki kelajakda bo''lishi mumkin emas'); end if;
  if v_sana is not null and v_sana > v_tsana then
    return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI', 'error', 'Sifat hujjati sanasi tekshiruvdan keyin bo''lishi mumkin emas'); end if;
  if v_amal is not null and v_amal < v_tsana and v_natija = 'qabul' then
    return jsonb_build_object('ok', false, 'code', 'SERTIFIKAT_MUDDATI_OTGAN', 'error', 'Sifat hujjatining amal muddati o''tgan: «izohli» yoki «rad» tanlang'); end if;
  if v_natija = 'rad' then
    v_rad := coalesce(v_rad, h.obyomi);
    if v_rad <= 0 or v_rad > h.obyomi then
      return jsonb_build_object('ok', false, 'code', 'RAD_MIQDOR', 'error', 'Rad miqdori 0 dan katta va kirim miqdoridan oshmasligi kerak'); end if;
  else v_rad := null; end if;
  if p_qator_id is not null and not exists (select 1 from public.t2_qator q where q.id = p_qator_id and q.obyekt_id = p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'QATOR_BEGONA', 'error', 'Ish shu obyektga tegishli emas'); end if;
  if p_document_id is not null and not exists (select 1 from public.t2_document_registry d where d.id = p_document_id and d.kompaniya_id = p_kompaniya_id and d.canonical_storage_status = 'stored') then
    return jsonb_build_object('ok', false, 'code', 'FAYL_BEGONA', 'error', 'Fayl sizning kompaniyangizniki emas yoki hali saqlanmagan'); end if;
  if p_protokol_id is not null and not exists (select 1 from public.t2_lab_protokol l where l.id = p_protokol_id and l.kompaniya_id = p_kompaniya_id and l.obyekt_id = p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'PROTOKOL_BEGONA', 'error', 'Laboratoriya protokoli shu obyektga tegishli emas'); end if;
  if v_raqam is null then v_ogoh := array_append(v_ogoh, 'sertifikat_yoq'); end if;
  if p_document_id is null then v_ogoh := array_append(v_ogoh, 'fayl_yoq'); end if;
  if coalesce(m->>'lab_namuna', '') in ('true', '1') and p_protokol_id is null then v_ogoh := array_append(v_ogoh, 'lab_kutilmoqda'); end if;

  insert into public.t2_sklad_kirish_nazorat (kompaniya_id, obyekt_id, sklad_harakat_id, qator_id, yetkazuvchi_hujjat, yetkazuvchi_hujjat_sana,
    sertifikat_turi, sertifikat_raqam, sertifikat_sana, sertifikat_bergan, sertifikat_amal_gacha, document_id, natija, izoh, rad_miqdor,
    tekshirdi_actor_id, tekshirdi_fio, tekshiruv_sana, lab_namuna, lab_protokol_id, operation_id)
  values (p_kompaniya_id, p_obyekt_id, h.id, p_qator_id, left(nullif(btrim(coalesce(m->>'yetkazuvchi_hujjat', '')), ''), 200), v_yh_sana,
    v_tur, left(v_raqam, 200), v_sana, left(nullif(btrim(coalesce(m->>'sertifikat_bergan', '')), ''), 300), v_amal, p_document_id, v_natija, left(v_izoh, 1000), v_rad,
    p_actor_id, left(nullif(btrim(coalesce(m->>'tekshirdi_fio', '')), ''), 200), v_tsana,
    coalesce(m->>'lab_namuna', '') in ('true', '1') or p_protokol_id is not null, p_protokol_id, p_operation_id)
  returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'kirish_nazorat_yozildi', 'sklad', p_obyekt_id,
    format('nazorat_id=%s; harakat_id=%s; natija=%s; rad=%s; actor_id=%s', v_id, h.id, v_natija, coalesce(v_rad::text, '-'), p_actor_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id, 'natija', v_natija, 'rad_miqdor', v_rad, 'ogoh', to_jsonb(v_ogoh));
end $$;

-- Rad partiyani yopish: 'qaytarildi' (yetkazuvchiga qaytarildi - karantin yechiladi) yoki yozuvni 'bekor' (xato yozilgan - sabab majburiy; keyin qayta yoziladi).
create or replace function public.t2_sklad_kirish_nazorat_yop_v1(p_actor_id bigint, p_kompaniya_id bigint, p_nazorat_id bigint, p_amal text, p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare k public.t2_sklad_kirish_nazorat; v_prev jsonb; v_natija jsonb; v_sabab text := nullif(btrim(coalesce(p_sabab, '')), '');
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_kompaniya_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  if p_amal is null or p_amal not in ('qaytarildi', 'bekor') then return jsonb_build_object('ok', false, 'code', 'AMAL', 'error', 'Amal: qaytarildi | bekor'); end if;
  if v_sabab is null or length(v_sabab) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK', 'error', 'Sabab yozing'); end if;
  select * into k from public.t2_sklad_kirish_nazorat where id = p_nazorat_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Yozuv topilmadi'); end if;
  if k.holat <> 'faol' then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Yozuv allaqachon yopilgan'); end if;
  if p_amal = 'qaytarildi' and k.natija <> 'rad' then return jsonb_build_object('ok', false, 'code', 'RAD_EMAS', 'error', 'Faqat rad etilgan partiya qaytariladi'); end if;
  update public.t2_sklad_kirish_nazorat set holat = p_amal, yopish_sabab = left(v_sabab, 1000), yopdi_actor_id = p_actor_id, yopildi = now() where id = k.id;
  v_natija := jsonb_build_object('ok', true, 'id', k.id, 'holat', p_amal);
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'sklad_kirish_nazorat_yop_v1', v_natija);
  perform public.t2_audit_yoz(p_kompaniya_id, 'kirish_nazorat_' || p_amal, 'sklad', k.obyekt_id,
    format('nazorat_id=%s; sabab=%s; actor_id=%s', k.id, left(v_sabab, 200), p_actor_id), 'actor:' || p_actor_id, null);
  return v_natija;
end $$;

-- Jurnal (o'qish): obyekt kirimlari + nazorat yozuvi (bo'lmasa null - noma'lum), jurnal tartib raqami, karantindagi (ochiq rad) materiallar.
create or replace function public.t2_sklad_kirish_nazorat_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.read');
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  with k as (
    select n.*, row_number() over (order by n.tekshiruv_sana, n.id) as tartib
      from public.t2_sklad_kirish_nazorat n where n.obyekt_id = p_obyekt_id and n.kompaniya_id = p_kompaniya_id and n.holat <> 'bekor'
  )
  select jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id,
    'yozuvlar', coalesce((select jsonb_agg(jsonb_build_object(
        'id', k.id, 'tartib', k.tartib, 'harakat_id', k.sklad_harakat_id, 'kirim_sana', h.sana, 'nomi', h.nomi, 'birligi', h.birligi, 'miqdor', h.obyomi,
        'yetkazuvchi', h.kontragent, 'qator_id', k.qator_id, 'yetkazuvchi_hujjat', k.yetkazuvchi_hujjat, 'yetkazuvchi_hujjat_sana', k.yetkazuvchi_hujjat_sana,
        'sertifikat_turi', k.sertifikat_turi, 'sertifikat_raqam', k.sertifikat_raqam, 'sertifikat_sana', k.sertifikat_sana,
        'sertifikat_bergan', k.sertifikat_bergan, 'sertifikat_amal_gacha', k.sertifikat_amal_gacha,
        'document_id', k.document_id, 'fayl', d.original_filename, 'natija', k.natija, 'izoh', k.izoh, 'rad_miqdor', k.rad_miqdor,
        'tekshirdi_fio', coalesce(k.tekshirdi_fio, u.ism), 'tekshiruv_sana', k.tekshiruv_sana, 'lab_namuna', k.lab_namuna,
        'lab_protokol_id', k.lab_protokol_id, 'lab_raqam', l.raqam, 'lab_natija', l.natija,
        'holat', k.holat, 'yopish_sabab', k.yopish_sabab) order by k.tartib)
      from k join public.t2_sklad_harakat h on h.id = k.sklad_harakat_id
      left join public.t2_document_registry d on d.id = k.document_id and d.kompaniya_id = k.kompaniya_id
      left join public.t2_lab_protokol l on l.id = k.lab_protokol_id
      left join public.t2_foydalanuvchi u on u.id = k.tekshirdi_actor_id), '[]'::jsonb),
    'karantin', coalesce((select jsonb_agg(jsonb_build_object('nomi', z.nomi, 'birligi', z.birligi, 'miqdor', z.miqdor, 'nazorat_idlar', z.idlar, 'sabab', z.sabab) order by z.nomi)
      from (select btrim(h.nomi) as nomi, h.birligi, sum(k.rad_miqdor) as miqdor, jsonb_agg(k.id order by k.id) as idlar, max(k.izoh) as sabab
              from k join public.t2_sklad_harakat h on h.id = k.sklad_harakat_id
             where k.holat = 'faol' and k.natija = 'rad' group by btrim(h.nomi), h.birligi) z), '[]'::jsonb))
    into v;
  return v;
end $$;

-- Rad partiya qo'riqchisi: chiqim (rasxod) tranzaksiya OXIRIDA tekshiriladi (qoldiq yangilanishi chiqim yozuvidan oldin yoki keyin bo'lishidan qat'i nazar).
create or replace function public._t2_sklad_kirish_rad_qorovul() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_rad numeric; v_q numeric; v_sabab text;
begin
  if new.obyekt_id is null or new.operatsiya is distinct from 'rasxod' or coalesce(new.holat, 'faol') <> 'faol' or coalesce(new.manba, '') = 'trigger' then return null; end if;
  select sum(k.rad_miqdor), max(k.izoh) into v_rad, v_sabab
    from public.t2_sklad_kirish_nazorat k join public.t2_sklad_harakat h on h.id = k.sklad_harakat_id
   where k.obyekt_id = new.obyekt_id and k.holat = 'faol' and k.natija = 'rad'
     and btrim(h.nomi) = btrim(new.nomi) and h.birligi is not distinct from new.birligi;
  if v_rad is null then return null; end if;
  select s.qoldiq into v_q from public.t2_sklad_qoldiq s where s.obyekt_id = new.obyekt_id and btrim(s.nomi) = btrim(new.nomi);
  if coalesce(v_q, 0) < v_rad then
    raise exception 'KIRISH_RAD_BLOK: «%» - rad etilgan partiya (% %) karantinda, sabab: %. Qaytarilmaguncha («Qaytarildi» belgisi) bu material ishga berilmaydi',
      btrim(new.nomi), v_rad, coalesce(new.birligi, ''), coalesce(v_sabab, '-') using errcode = '23514';
  end if;
  return null;
end $$;
drop trigger if exists t2_sklad_kirish_rad_qorovul on public.t2_sklad_harakat;
create constraint trigger t2_sklad_kirish_rad_qorovul after insert on public.t2_sklad_harakat
  deferrable initially deferred for each row execute function public._t2_sklad_kirish_rad_qorovul();

-- ===================================================================== P3. Ijro sxemasi va geodezik hujjatlar
create table if not exists public.t2_aosr_ijro_sxema (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  aosr_id bigint references public.t2_aosr(id),
  qator_id bigint references public.t2_qator(id),
  nom text not null check (length(btrim(nom)) between 2 and 300),
  raqam text check (raqam is null or length(raqam) <= 100),
  varaq text check (varaq is null or length(varaq) <= 50),
  sana date not null,
  chizdi_fio text not null check (length(btrim(chizdi_fio)) between 2 and 200),
  tekshirdi_fio text check (tekshirdi_fio is null or length(tekshirdi_fio) <= 200),
  document_id bigint,
  chetlanishlar jsonb not null default '[]'::jsonb,
  olchov_soni integer not null default 0,
  chetda_soni integer not null default 0,
  holat text not null default 'faol' check (holat in ('faol', 'bekor')),
  bekor_sabab text check (bekor_sabab is null or length(bekor_sabab) <= 1000),
  actor_id bigint not null,
  operation_id uuid not null,
  yaratildi timestamptz not null default now(),
  constraint t2_aosr_ijro_sxema_op_uq unique (kompaniya_id, operation_id),
  constraint t2_aosr_ijro_sxema_bog_chk check (aosr_id is not null or qator_id is not null)
);
create index if not exists t2_aosr_ijro_sxema_obyekt_ix on public.t2_aosr_ijro_sxema (obyekt_id) where holat = 'faol';
create index if not exists t2_aosr_ijro_sxema_aosr_ix on public.t2_aosr_ijro_sxema (aosr_id) where aosr_id is not null;
alter table public.t2_aosr_ijro_sxema enable row level security;
revoke all on table public.t2_aosr_ijro_sxema from public, anon, authenticated;

create table if not exists public.t2_aosr_ijro_geodez (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  tur text not null check (tur in ('razbivka', 'reper', 'syomka')),
  raqam text not null check (length(btrim(raqam)) between 1 and 100),
  sana date not null,
  aosr_id bigint references public.t2_aosr(id),
  qator_id bigint references public.t2_qator(id),
  joy text check (joy is null or length(joy) <= 500),
  asbob_nom text not null check (length(btrim(asbob_nom)) between 2 and 200),
  asbob_raqam text check (asbob_raqam is null or length(asbob_raqam) <= 100),
  asbob_tekshiruv_sana date not null,
  asbob_amal_gacha date not null,
  dopusk_plan_mm numeric check (dopusk_plan_mm is null or dopusk_plan_mm >= 0),
  dopusk_balandlik_mm numeric check (dopusk_balandlik_mm is null or dopusk_balandlik_mm >= 0),
  nuqtalar jsonb not null default '[]'::jsonb,
  nuqta_soni integer not null default 0,
  chetda_soni integer not null default 0,
  bajardi_fio text not null check (length(btrim(bajardi_fio)) between 2 and 200),
  imzochilar jsonb not null default '[]'::jsonb,
  document_id bigint,
  izoh text check (izoh is null or length(izoh) <= 1000),
  holat text not null default 'faol' check (holat in ('faol', 'bekor')),
  bekor_sabab text check (bekor_sabab is null or length(bekor_sabab) <= 1000),
  actor_id bigint not null,
  operation_id uuid not null,
  yaratildi timestamptz not null default now(),
  constraint t2_aosr_ijro_geodez_op_uq unique (kompaniya_id, operation_id),
  constraint t2_aosr_ijro_geodez_asbob_chk check (asbob_tekshiruv_sana <= asbob_amal_gacha)
);
create unique index if not exists t2_aosr_ijro_geodez_raqam_uq on public.t2_aosr_ijro_geodez (obyekt_id, tur, raqam) where holat = 'faol';
create index if not exists t2_aosr_ijro_geodez_obyekt_ix on public.t2_aosr_ijro_geodez (obyekt_id) where holat = 'faol';
alter table public.t2_aosr_ijro_geodez enable row level security;
revoke all on table public.t2_aosr_ijro_geodez from public, anon, authenticated;
comment on table public.t2_aosr_ijro_sxema is 'Ijro sxemasi (исполнительная схема): fayl ID (R2), varaq, kim chizdi/tekshirdi, chetlanishlar (server hisoblaydi). Pul yo''q.';
comment on table public.t2_aosr_ijro_geodez is 'Geodezik hujjat: razbivka / reper topshirish / ijro s''yomkasi; nuqtalar (server hisoblaydi), asbob qiyoslash muddati, imzochilar surati.';

-- Chetlanishlar jadvali: [{nom, loyiha, haqiqiy, birlik, dopusk_minus, dopusk_plus}] -> + farq, ichida. Aniq numeric; dopusk yo'q -> ichida null (noma'lum).
create or replace function public._t2_aosr_ijro_chetlanish(p jsonb) returns jsonb
language plpgsql immutable security definer set search_path = public, pg_temp as $$
declare e jsonb; v_out jsonb := '[]'::jsonb; l numeric; f numeric; dm numeric; dp numeric; fr numeric; v_ichida boolean;
begin
  if jsonb_typeof(p) is distinct from 'array' then raise exception 'CHETLANISH_FORMAT' using errcode = '22023'; end if;
  if jsonb_array_length(p) > 200 then raise exception 'CHETLANISH_KOP' using errcode = '22023'; end if;
  for e in select x from jsonb_array_elements(p) x loop
    if nullif(btrim(coalesce(e->>'nom', '')), '') is null then raise exception 'CHETLANISH_NOM' using errcode = '22023'; end if;
    l := nullif(e->>'loyiha', '')::numeric; f := nullif(e->>'haqiqiy', '')::numeric;
    dm := nullif(e->>'dopusk_minus', '')::numeric; dp := nullif(e->>'dopusk_plus', '')::numeric;
    if l is null or f is null then raise exception 'CHETLANISH_QIYMAT' using errcode = '22023'; end if;
    if (dm is not null and dm < 0) or (dp is not null and dp < 0) then raise exception 'CHETLANISH_DOPUSK' using errcode = '22023'; end if;
    fr := f - l;
    v_ichida := case when dm is null and dp is null then null else fr >= -coalesce(dm, 0) and fr <= coalesce(dp, 0) end;
    v_out := v_out || jsonb_build_array(jsonb_build_object('nom', left(btrim(e->>'nom'), 200), 'loyiha', l, 'haqiqiy', f, 'birlik', left(nullif(btrim(coalesce(e->>'birlik', '')), ''), 20),
      'dopusk_minus', dm, 'dopusk_plus', dp, 'farq', fr, 'ichida', v_ichida));
  end loop;
  return v_out;
end $$;

-- Nuqtalar: [{nom, x_l, y_l, z_l, x_h, y_h, z_h}] (metr) -> + dx_mm, dy_mm, dz_mm, plan_mm, ichida. Plan chetlanishi sqrt(dx^2 + dy^2) bilan dopusk KVADRATI solishtiriladi (aniq).
create or replace function public._t2_aosr_ijro_nuqtalar(p jsonb, p_tur text, p_dop_plan numeric, p_dop_h numeric) returns jsonb
language plpgsql immutable security definer set search_path = public, pg_temp as $$
declare e jsonb; v_out jsonb := '[]'::jsonb; xl numeric; yl numeric; zl numeric; xh numeric; yh numeric; zh numeric; dx numeric; dy numeric; dz numeric;
  v_plan boolean; v_h boolean; v_ichida boolean;
begin
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) = 0 then raise exception 'NUQTA_KERAK' using errcode = '22023'; end if;
  if jsonb_array_length(p) > 500 then raise exception 'NUQTA_KOP' using errcode = '22023'; end if;
  for e in select x from jsonb_array_elements(p) x loop
    if nullif(btrim(coalesce(e->>'nom', '')), '') is null then raise exception 'NUQTA_NOM' using errcode = '22023'; end if;
    xl := nullif(e->>'x_l', '')::numeric; yl := nullif(e->>'y_l', '')::numeric; zl := nullif(e->>'z_l', '')::numeric;
    xh := nullif(e->>'x_h', '')::numeric; yh := nullif(e->>'y_h', '')::numeric; zh := nullif(e->>'z_h', '')::numeric;
    if (xl is null or yl is null) and zl is null then raise exception 'NUQTA_LOYIHA' using errcode = '22023'; end if;
    if p_tur <> 'reper' and ((xl is not null and xh is null) or (yl is not null and yh is null) or (zl is not null and zh is null)) then
      raise exception 'NUQTA_HAQIQIY' using errcode = '22023'; end if;
    dx := (xh - xl) * 1000; dy := (yh - yl) * 1000; dz := (zh - zl) * 1000;
    -- Har o'lchangan o'q (plan / balandlik) o'z dopuski bilan; dopuski yo'q o'lchangan o'q - noma'lum. Biror o'q chetda bo'lsa - chetda.
    v_plan := case when dx is null or dy is null or p_dop_plan is null then null else dx * dx + dy * dy <= p_dop_plan * p_dop_plan end;
    v_h := case when dz is null or p_dop_h is null then null else abs(dz) <= p_dop_h end;
    v_ichida := case when p_tur = 'reper' then null
                     when v_plan is false or v_h is false then false
                     when (dx is not null and dy is not null and v_plan is null) or (dz is not null and v_h is null) then null
                     when v_plan is null and v_h is null then null
                     else true end;
    v_out := v_out || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('nom', left(btrim(e->>'nom'), 50),
      'x_l', xl, 'y_l', yl, 'z_l', zl, 'x_h', xh, 'y_h', yh, 'z_h', zh, 'dx_mm', dx, 'dy_mm', dy, 'dz_mm', dz,
      'plan_mm', case when dx is not null and dy is not null then round(sqrt(dx * dx + dy * dy), 1) end)) || jsonb_build_object('ichida', v_ichida));
  end loop;
  return v_out;
end $$;

-- Imzochilar surati: obyekt darajasi, bo'lmasa loyiha darajasi (t2_aosr_komissiya_toldir_v1 bilan bir xil meros). Topilmagan rol - 'topilmadi' (o'ylab topilmaydi).
create or replace function public._t2_aosr_ijro_imzochilar(p_obyekt_id bigint, p_rollar text[]) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_loyiha bigint; r text; i record; v jsonb := '[]'::jsonb;
begin
  select o.loyiha_id into v_loyiha from public.t2_obyekt o where o.id = p_obyekt_id;
  foreach r in array coalesce(p_rollar, array[]::text[]) loop
    select coalesce(o1.tashkilot, l1.tashkilot) as tashkilot, coalesce(o1.lavozim, l1.lavozim) as lavozim, coalesce(o1.fio, l1.fio) as fio,
           case when o1.id is not null then 'obyekt' when l1.id is not null then 'loyiha' end as daraja
      into i from (select 1) d
      left join public.t2_obyekt_imzochi o1 on o1.daraja = 'obyekt' and o1.obyekt_id = p_obyekt_id and o1.rol = r
      left join public.t2_obyekt_imzochi l1 on l1.daraja = 'loyiha' and l1.loyiha_id = v_loyiha and l1.rol = r;
    v := v || jsonb_build_array(case when i.daraja is null then jsonb_build_object('rol', r, 'topilmadi', true)
      else jsonb_strip_nulls(jsonb_build_object('rol', r, 'tashkilot', i.tashkilot, 'lavozim', i.lavozim, 'fio', i.fio, 'manba', i.daraja)) end);
  end loop;
  return v;
end $$;

-- Bog'larni tekshirish (ichki): АОСР va ish shu obyektniki, fayl shu kompaniyada saqlangan. Xato kodi yoki null.
create or replace function public._t2_aosr_ijro_bog_tekshir(p_kompaniya_id bigint, p_obyekt_id bigint, p_aosr_id bigint, p_qator_id bigint, p_document_id bigint) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
-- versiya: tarix (smeta qatori faqat id + obyekt tegishliligi bo'yicha tekshiriladi)
begin
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then return 'OBYEKT_BEGONA'; end if;
  if p_aosr_id is not null and not exists (select 1 from public.t2_aosr a where a.id = p_aosr_id and a.kompaniya_id = p_kompaniya_id and a.obyekt_id = p_obyekt_id and a.holat <> 'bekor') then return 'AOSR_BEGONA'; end if;
  if p_qator_id is not null and not exists (select 1 from public.t2_qator q where q.id = p_qator_id and q.obyekt_id = p_obyekt_id) then return 'QATOR_BEGONA'; end if;
  if p_document_id is not null and not exists (select 1 from public.t2_document_registry d where d.id = p_document_id and d.kompaniya_id = p_kompaniya_id and d.canonical_storage_status = 'stored') then return 'FAYL_BEGONA'; end if;
  return null;
end $$;

create or replace function public.t2_aosr_ijro_sxema_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_aosr_id bigint, p_qator_id bigint, p_document_id bigint, p_malumot jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m jsonb := coalesce(p_malumot, '{}'::jsonb); v_old public.t2_aosr_ijro_sxema; v_err text; v_ch jsonb; v_sana date; v_id bigint; v_chetda integer;
  v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_old from public.t2_aosr_ijro_sxema where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'id', v_old.id, 'chetda_soni', v_old.chetda_soni, 'qayta', true); end if;
  if p_aosr_id is null and p_qator_id is null then return jsonb_build_object('ok', false, 'code', 'BOG_KERAK', 'error', 'Sxemani ishga yoki АОСР ga bog''lang'); end if;
  v_err := public._t2_aosr_ijro_bog_tekshir(p_kompaniya_id, p_obyekt_id, p_aosr_id, p_qator_id, p_document_id);
  if v_err is not null then return jsonb_build_object('ok', false, 'code', v_err); end if;
  if length(btrim(coalesce(m->>'nom', ''))) < 2 then return jsonb_build_object('ok', false, 'code', 'NOM_KERAK', 'error', 'Sxema nomini yozing'); end if;
  if length(btrim(coalesce(m->>'chizdi_fio', ''))) < 2 then return jsonb_build_object('ok', false, 'code', 'CHIZDI_KERAK', 'error', 'Kim chizganini yozing'); end if;
  begin
    v_sana := coalesce(nullif(m->>'sana', '')::date, v_bugun);
    v_ch := public._t2_aosr_ijro_chetlanish(coalesce(m->'chetlanishlar', '[]'::jsonb));
  exception when others then return jsonb_build_object('ok', false, 'code', 'CHETLANISH_NOTOGRI', 'error', 'Chetlanishlar jadvali noto''g''ri: har qatorda nom, loyiha va haqiqiy son, dopusk >= 0'); end;
  if v_sana > v_bugun then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI', 'error', 'Sana kelajakda bo''lishi mumkin emas'); end if;
  select count(*) filter (where (x->>'ichida') = 'false') into v_chetda from jsonb_array_elements(v_ch) x;
  insert into public.t2_aosr_ijro_sxema (kompaniya_id, obyekt_id, aosr_id, qator_id, nom, raqam, varaq, sana, chizdi_fio, tekshirdi_fio, document_id,
    chetlanishlar, olchov_soni, chetda_soni, actor_id, operation_id)
  values (p_kompaniya_id, p_obyekt_id, p_aosr_id, p_qator_id, left(btrim(m->>'nom'), 300), left(nullif(btrim(coalesce(m->>'raqam', '')), ''), 100),
    left(nullif(btrim(coalesce(m->>'varaq', '')), ''), 50), v_sana, left(btrim(m->>'chizdi_fio'), 200), left(nullif(btrim(coalesce(m->>'tekshirdi_fio', '')), ''), 200),
    p_document_id, v_ch, jsonb_array_length(v_ch), v_chetda, p_actor_id, p_operation_id)
  returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'ijro_sxema_yozildi', 'aosr', p_obyekt_id,
    format('sxema_id=%s; aosr_id=%s; qator_id=%s; chetda=%s; actor_id=%s', v_id, coalesce(p_aosr_id::text, '-'), coalesce(p_qator_id::text, '-'), v_chetda, p_actor_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id, 'olchov_soni', jsonb_array_length(v_ch), 'chetda_soni', v_chetda, 'chetlanishlar', v_ch);
end $$;

create or replace function public.t2_aosr_ijro_geodez_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_aosr_id bigint, p_qator_id bigint, p_document_id bigint, p_malumot jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare m jsonb := coalesce(p_malumot, '{}'::jsonb); v_old public.t2_aosr_ijro_geodez; v_err text; v_tur text := m->>'tur'; v_sana date; v_ts date; v_ag date;
  v_dp numeric; v_dh numeric; v_n jsonb; v_imz jsonb; v_rollar text[]; v_id bigint; v_chetda integer;
  v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_old from public.t2_aosr_ijro_geodez where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'id', v_old.id, 'chetda_soni', v_old.chetda_soni, 'qayta', true); end if;
  if v_tur is null or v_tur not in ('razbivka', 'reper', 'syomka') then return jsonb_build_object('ok', false, 'code', 'TUR', 'error', 'Tur: razbivka | reper | syomka'); end if;
  v_err := public._t2_aosr_ijro_bog_tekshir(p_kompaniya_id, p_obyekt_id, p_aosr_id, p_qator_id, p_document_id);
  if v_err is not null then return jsonb_build_object('ok', false, 'code', v_err); end if;
  if length(btrim(coalesce(m->>'raqam', ''))) < 1 then return jsonb_build_object('ok', false, 'code', 'RAQAM_KERAK', 'error', 'Hujjat raqamini yozing'); end if;
  if length(btrim(coalesce(m->>'asbob_nom', ''))) < 2 then return jsonb_build_object('ok', false, 'code', 'ASBOB_KERAK', 'error', 'Asbob (instrument) nomini yozing'); end if;
  if length(btrim(coalesce(m->>'bajardi_fio', ''))) < 2 then return jsonb_build_object('ok', false, 'code', 'BAJARDI_KERAK', 'error', 'Kim bajarganini yozing'); end if;
  begin
    v_sana := coalesce(nullif(m->>'sana', '')::date, v_bugun); v_ts := nullif(m->>'asbob_tekshiruv_sana', '')::date; v_ag := nullif(m->>'asbob_amal_gacha', '')::date;
    v_dp := nullif(replace(coalesce(m->>'dopusk_plan_mm', ''), ',', '.'), '')::numeric; v_dh := nullif(replace(coalesce(m->>'dopusk_balandlik_mm', ''), ',', '.'), '')::numeric;
  exception when others then return jsonb_build_object('ok', false, 'code', 'FORMAT', 'error', 'Sana yoki dopusk formati noto''g''ri'); end;
  if v_sana > v_bugun then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI', 'error', 'Sana kelajakda bo''lishi mumkin emas'); end if;
  if v_ts is null or v_ag is null then return jsonb_build_object('ok', false, 'code', 'QIYOSLASH_KERAK', 'error', 'Asbob qiyoslash (поверка) sanasi va amal muddatini yozing'); end if;
  if v_ts > v_sana or v_ag < v_sana then
    return jsonb_build_object('ok', false, 'code', 'ASBOB_MUDDATI_OTGAN', 'error', 'Asbob qiyoslash muddati hujjat sanasida amal qilmaydi'); end if;
  if (v_dp is not null and v_dp < 0) or (v_dh is not null and v_dh < 0) then return jsonb_build_object('ok', false, 'code', 'DOPUSK', 'error', 'Dopusk manfiy bo''lmaydi'); end if;
  if v_tur <> 'reper' and v_dp is null and v_dh is null then return jsonb_build_object('ok', false, 'code', 'DOPUSK_KERAK', 'error', 'Razbivka va s''yomka uchun dopusk (mm) yozing'); end if;
  begin
    v_n := public._t2_aosr_ijro_nuqtalar(m->'nuqtalar', v_tur, v_dp, v_dh);
  exception when others then return jsonb_build_object('ok', false, 'code', 'NUQTA_NOTOGRI', 'error', 'Nuqtalar jadvali noto''g''ri: nom, loyiha koordinatalari (va razbivka/s''yomkada haqiqiy)'); end;
  select coalesce(array_agg(distinct x), array[]::text[]) into v_rollar from jsonb_array_elements_text(case when jsonb_typeof(m->'imzochi_rollar') = 'array' then m->'imzochi_rollar' else '[]'::jsonb end) x
   where x in ('zakazchik', 'pudratchi', 'subpudratchi', 'texnadzor', 'loyihachi');
  v_imz := public._t2_aosr_ijro_imzochilar(p_obyekt_id, v_rollar);
  select count(*) filter (where (x->>'ichida') = 'false') into v_chetda from jsonb_array_elements(v_n) x;
  begin
    insert into public.t2_aosr_ijro_geodez (kompaniya_id, obyekt_id, tur, raqam, sana, aosr_id, qator_id, joy, asbob_nom, asbob_raqam, asbob_tekshiruv_sana, asbob_amal_gacha,
      dopusk_plan_mm, dopusk_balandlik_mm, nuqtalar, nuqta_soni, chetda_soni, bajardi_fio, imzochilar, document_id, izoh, actor_id, operation_id)
    values (p_kompaniya_id, p_obyekt_id, v_tur, left(btrim(m->>'raqam'), 100), v_sana, p_aosr_id, p_qator_id, left(nullif(btrim(coalesce(m->>'joy', '')), ''), 500),
      left(btrim(m->>'asbob_nom'), 200), left(nullif(btrim(coalesce(m->>'asbob_raqam', '')), ''), 100), v_ts, v_ag, v_dp, v_dh, v_n, jsonb_array_length(v_n), v_chetda,
      left(btrim(m->>'bajardi_fio'), 200), v_imz, p_document_id, left(nullif(btrim(coalesce(m->>'izoh', '')), ''), 1000), p_actor_id, p_operation_id)
    returning id into v_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'RAQAM_BAND', 'error', 'Bu raqamli hujjat shu obyektda allaqachon bor');
  end;
  perform public.t2_audit_yoz(p_kompaniya_id, 'geodezik_hujjat_yozildi', 'aosr', p_obyekt_id,
    format('geodez_id=%s; tur=%s; nuqta=%s; chetda=%s; actor_id=%s', v_id, v_tur, jsonb_array_length(v_n), v_chetda, p_actor_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'id', v_id, 'nuqta_soni', jsonb_array_length(v_n), 'chetda_soni', v_chetda, 'nuqtalar', v_n, 'imzochilar', v_imz);
end $$;

create or replace function public.t2_aosr_ijro_bekor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_tur text, p_yozuv_id bigint, p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_natija jsonb; v_sabab text := nullif(btrim(coalesce(p_sabab, '')), ''); v_obyekt bigint;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_kompaniya_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  if p_tur is null or p_tur not in ('sxema', 'geodez') then return jsonb_build_object('ok', false, 'code', 'TUR', 'error', 'Tur: sxema | geodez'); end if;
  if v_sabab is null or length(v_sabab) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK', 'error', 'Sabab yozing'); end if;
  if p_tur = 'sxema' then
    update public.t2_aosr_ijro_sxema set holat = 'bekor', bekor_sabab = left(v_sabab, 1000) where id = p_yozuv_id and kompaniya_id = p_kompaniya_id and holat = 'faol' returning obyekt_id into v_obyekt;
  else
    update public.t2_aosr_ijro_geodez set holat = 'bekor', bekor_sabab = left(v_sabab, 1000) where id = p_yozuv_id and kompaniya_id = p_kompaniya_id and holat = 'faol' returning obyekt_id into v_obyekt;
  end if;
  if v_obyekt is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Faol yozuv topilmadi'); end if;
  v_natija := jsonb_build_object('ok', true, 'tur', p_tur, 'id', p_yozuv_id, 'holat', 'bekor');
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'aosr_ijro_bekor_v1', v_natija);
  perform public.t2_audit_yoz(p_kompaniya_id, 'ijro_hujjat_bekor', 'aosr', v_obyekt, format('tur=%s; id=%s; sabab=%s; actor_id=%s', p_tur, p_yozuv_id, left(v_sabab, 200), p_actor_id), 'actor:' || p_actor_id, null);
  return v_natija;
end $$;

-- Ro'yxat (o'qish): obyektning faol ijro sxemalari va geodezik hujjatlari (fayl nomi, АОСР raqami bilan).
create or replace function public.t2_aosr_ijro_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.read');
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  return jsonb_build_object('ok', true, 'obyekt_id', p_obyekt_id,
    'sxemalar', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'aosr_id', s.aosr_id, 'aosr_raqam', a.raqam, 'qator_id', s.qator_id, 'nom', s.nom, 'raqam', s.raqam,
        'varaq', s.varaq, 'sana', s.sana, 'chizdi_fio', s.chizdi_fio, 'tekshirdi_fio', s.tekshirdi_fio, 'document_id', s.document_id, 'fayl', d.original_filename,
        'chetlanishlar', s.chetlanishlar, 'olchov_soni', s.olchov_soni, 'chetda_soni', s.chetda_soni) order by s.sana desc, s.id desc)
      from public.t2_aosr_ijro_sxema s left join public.t2_aosr a on a.id = s.aosr_id
      left join public.t2_document_registry d on d.id = s.document_id and d.kompaniya_id = s.kompaniya_id
     where s.obyekt_id = p_obyekt_id and s.kompaniya_id = p_kompaniya_id and s.holat = 'faol'), '[]'::jsonb),
    'geodez', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'tur', g.tur, 'raqam', g.raqam, 'sana', g.sana, 'aosr_id', g.aosr_id, 'aosr_raqam', a.raqam, 'qator_id', g.qator_id,
        'joy', g.joy, 'asbob_nom', g.asbob_nom, 'asbob_raqam', g.asbob_raqam, 'asbob_tekshiruv_sana', g.asbob_tekshiruv_sana, 'asbob_amal_gacha', g.asbob_amal_gacha,
        'dopusk_plan_mm', g.dopusk_plan_mm, 'dopusk_balandlik_mm', g.dopusk_balandlik_mm, 'nuqtalar', g.nuqtalar, 'nuqta_soni', g.nuqta_soni, 'chetda_soni', g.chetda_soni,
        'bajardi_fio', g.bajardi_fio, 'imzochilar', g.imzochilar, 'document_id', g.document_id, 'fayl', d.original_filename, 'izoh', g.izoh) order by g.sana desc, g.id desc)
      from public.t2_aosr_ijro_geodez g left join public.t2_aosr a on a.id = g.aosr_id
      left join public.t2_document_registry d on d.id = g.document_id and d.kompaniya_id = g.kompaniya_id
     where g.obyekt_id = p_obyekt_id and g.kompaniya_id = p_kompaniya_id and g.holat = 'faol'), '[]'::jsonb));
end $$;

-- ===================================================================== Ruxsatlar: faqat service_role
do $g$
declare f text;
begin
  foreach f in array array[
    't2_sklad_kirish_nazorat_yoz_v1(bigint,bigint,bigint,bigint,bigint,bigint,bigint,jsonb,uuid)',
    't2_sklad_kirish_nazorat_yop_v1(bigint,bigint,bigint,text,text,uuid)',
    't2_sklad_kirish_nazorat_royxat_v1(bigint,bigint,bigint)',
    '_t2_sklad_kirish_rad_qorovul()',
    '_t2_aosr_ijro_chetlanish(jsonb)', '_t2_aosr_ijro_nuqtalar(jsonb,text,numeric,numeric)', '_t2_aosr_ijro_imzochilar(bigint,text[])',
    '_t2_aosr_ijro_bog_tekshir(bigint,bigint,bigint,bigint,bigint)',
    't2_aosr_ijro_sxema_yoz_v1(bigint,bigint,bigint,bigint,bigint,bigint,jsonb,uuid)',
    't2_aosr_ijro_geodez_yoz_v1(bigint,bigint,bigint,bigint,bigint,bigint,jsonb,uuid)',
    't2_aosr_ijro_bekor_v1(bigint,bigint,text,bigint,text,uuid)',
    't2_aosr_ijro_royxat_v1(bigint,bigint,bigint)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $g$;

comment on function public.t2_sklad_kirish_nazorat_royxat_v1(bigint, bigint, bigint) is 'Kirish nazorati jurnali (o''qish, pul yo''q). stable: /api/sb orqali GET.';
comment on function public.t2_aosr_ijro_royxat_v1(bigint, bigint, bigint) is 'Ijro sxemalari va geodezik hujjatlar (o''qish). stable: /api/sb orqali GET.';

comment on function public.t2_sklad_kirish_nazorat_yoz_v1(bigint, bigint, bigint, bigint, bigint, bigint, bigint, jsonb, uuid) is 'versiya: tarix — smeta qatori faqat id + obyekt tegishliligi bo''yicha tekshiriladi';
comment on function public._t2_sklad_kirish_rad_qorovul() is 'versiya: tarix — sklad yozuvlari bo''yicha qo''riqchi, smeta asosi o''qilmaydi';
comment on function public._t2_aosr_ijro_bog_tekshir(bigint, bigint, bigint, bigint, bigint) is 'versiya: tarix — smeta qatori faqat id + obyekt tegishliligi bo''yicha tekshiriladi';

commit;
