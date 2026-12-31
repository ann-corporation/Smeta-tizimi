-- 20270303132000 — yetkazuvchiga qaytarish dalolatnomasi, omborchi kirimining so'rovga tushishi, yetkazish kechikishi. Faqat ADDITIVE:
-- QAYTA YOZILGAN MAVJUD FUNKSIYA: _t2_bildirishnoma_guruhlar_v1 (20270220100000 dagi ro'yxat + 'yetkazish'). JONLI TA'RIFGA YAMA (matn langari bilan, tanasi ko'chirilmagan): 8-bo'lim —
-- t2_sklad_kirish_nazorat_yoz_v1, t2_sklad_kirish_nazorat_yop_v1; 9-bo'lim — t2_sklad_kirish_nazorat_yoz_v1, t2_sklad_navbatim_v1, t2_sklad_mjsh_holat_v1, _t2_pul_material_v1,
-- t2_sklad_partiya_izi_v1, t2_pul_narx_tarixi_v1, _t2_narx_nazorat_kirim_v1, _t2_nashr_manba_holat_v2, t2_ombor_zayavka_qaytar_v1, t2_zayavka_xarid_storno_v1,
-- _t2_sklad_obyekt_zaxira_v1, t2_pul_qotgan_v1, _t2_bux_m29_hisobla. ALMASHTIRILGAN INDEKS ikkita (nazorat va qarz qatori yagonaligi).
-- QAYTA YOZILGAN KO'RINISH: t2_korzinka (20270303131000 dagi ta'rif + bitta shart; ustunlari o'sha).
--
-- Nega:
-- a) Kirish nazoratida rad etilgan partiyaga «Qaytarildi» bosilsa faqat karantin yechilardi: qaytib ketgan mol obyekt/ombor qoldig'ida qolar, keyin ishlatilgan
--    deb yozilishi mumkin edi; so'rov «yetkazildi», xarid to'lovi to'liq bo'lib turardi. Hujjat (dalolatnoma) ham yo'q edi.
-- b) Omborchi «Keldi» deb yozgan markaziy ombor kirimi so'rovni yopmasdi: ekran kompaniya egasi ruxsatini talab qiladigan umumiy buyruqni (erp_amal) chaqirardi.
-- c) Yetkazish muddati o'tganini tizim hech kimga aytmasdi.
--
-- 1. t2_yetkazuvchi_qaytarish — dalolatnomalar (o'chmaydi, o'zgarmaydi). Narx yo'q.
-- 2. t2_yetkazuvchiga_qaytar_v1 — bitta tranzaksiyada: qoldiq, kirim yozuvi, nazorat, xarid, so'rov, dalolatnoma. Sarf (rasxod) YOZILMAYDI: M-29 va tannarx uni
--    ishlatilgan deb sanamasin (20270303131000 bilan bir xil qoida). Qisman qaytarishda asl kirim 'bekor' bo'lib, qolganiga yangi kirim qatori yoziladi (o'sha sana,
--    narx va bog'lar bilan). Markaziy ombor jurnali faqat qo'shiladigan: u yerda mavjud t2_ombor_tuzat_v1 ishlaydi.
--    YOPIQ OY (egasi qarori, 31.12.2026): kirim oyi buxgalteriyada yopilgan bo'lsa u oy va asl kirim o'zgarmaydi; qaytarish dalolatnoma sanasi bilan joriy ochiq oyga
--    alohida yoziladi: obyekt omborida minus kirim (sarf emas, narxi asl kirimniki), markaziy omborda yetkazuvchiga chiqim. Yetkazuvchi qarzi yozilgan bo'lsa joriy oyga
--    minus qarz qatori tushadi (ustun izohida shunday ko'zda tutilgan), yopiq oy provodkasiga tegilmaydi. Joriy oy ham yopiq bo'lsa — rad.
--    QARZ YOZILGAN KIRIM (qabul yakunlangan): oy ochiq bo'lsa ham shu yo'l. Asl qarz qatori turadi, minus qator qo'shiladi; asl qator bekor qilinsa minusi ham bekor bo'ladi.
--    To'lov: narx va hisob formulasi o'zgarmaydi. To'lanmagan xaridda qabul qilingan miqdor qaytarilganiga kamayadi, to'langaniga tegilmaydi (dalolatnomada «to'langan» belgisi).
-- 3. t2_yetkazuvchi_qaytarish_royxat_v1 — o'qish (document.read).
-- 4. t2_ombor_zayavka_keldi_v1 — t2_ombor_zayavka_qaytar_v1 ning teskarisi: ombor kirimi so'rovning yetkazilganiga qo'shiladi. Ruxsat ombor kirimi bilan bir xil.
-- 5. t2_yetkazish_kechikish_v1 + kunlik pg_cron — muddati o'tgan so'rov, buyurtma va yuk bo'yicha bir martadan bildirishnoma (mavjud t2_outbox yo'li).
begin;
set local lock_timeout = '3s';

do $pre$
declare t text;
begin
  foreach t in array array['t2_sklad_kirish_nazorat', 't2_sklad_harakat', 't2_sklad_qoldiq', 't2_zayavka_xarid', 't2_erp_taminot', 't2_sklad_mjsh_kirim', 't2_bux_davr', 't2_bux_provodka',
    't2_qarz_asos', 't2_ombor_narx_keyin', 't2_aosr_jurnal_yozuv', 't2_korzinka', 't2_procurement_request_operation', 't2_outbox_mavzu_ruxsat', 't2_buyurtma', 't2_buyurtma_qator', 't2_tomon_aloqa', 't2_yb_yuk', 't2_yb_bron', 't2_yb_tashuvchi'] loop
    if to_regclass('public.' || t) is null then raise exception '20270303132000: jadval yo''q: %', t; end if;
  end loop;
  foreach t in array array['t2_ombor_tuzat_v1(bigint,bigint,bigint,bigint,jsonb,text,uuid)', 't2_ombor_zayavka_qaytar_v1(bigint,bigint,bigint,bigint,bigint)', 't2_ombor_kirish_v1(bigint,bigint,bigint,boolean)',
    't2_ombor_birlik_v1(text)', 't2_procurement_request_transition(bigint,bigint,integer,text,uuid,text,numeric)', 't2_actor_kompaniya_azo_tekshir(bigint,bigint)',
    't2_require_permission_v2(bigint,bigint,text)', 't2_permission_allowed_v2(bigint,bigint,text)', 't2_audit_yoz(bigint,text,text,bigint,text,text,text)',
    't2_outbox_yoz(bigint,text,text,bigint,jsonb,bigint,uuid,bigint,bigint,bigint[],bigint[])', '_t2_zayavka_kirim_qoriq_trg()'] loop
    if to_regprocedure('public.' || t) is null then raise exception '20270303132000: funksiya yo''q: %', t; end if;
  end loop;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_zayavka_xarid' and column_name = 'qaytarilgan') then
    raise exception '20270303132000: avval 20270303131000 qo''llansin'; end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_yb_yuk' and column_name = 'kerak_vaqt') then
    raise exception '20270303132000: t2_yb_yuk.kerak_vaqt yo''q (20270219160000)'; end if;
end $pre$;

-- ===================================================================== 1. Dalolatnoma
create table if not exists public.t2_yetkazuvchi_qaytarish (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  raqam integer not null check (raqam > 0),
  sana date not null,
  nazorat_id bigint not null references public.t2_sklad_kirish_nazorat(id),
  kirim_harakat_id bigint not null references public.t2_sklad_harakat(id),
  qolgan_harakat_id bigint references public.t2_sklad_harakat(id),
  xarid_id bigint references public.t2_zayavka_xarid(id),
  zayavka_id bigint references public.t2_erp_taminot(id),
  nomi text not null,
  birligi text not null,
  kirim_miqdor numeric not null check (kirim_miqdor > 0),
  miqdor numeric not null check (miqdor > 0),
  kirim_sana date,
  yetkazuvchi text not null check (length(btrim(yetkazuvchi)) between 1 and 200),
  yuk_xati text check (yuk_xati is null or length(yuk_xati) <= 200),
  yuk_xati_sana date,
  sabab text not null check (length(btrim(sabab)) between 3 and 1000),
  talab text not null check (talab in ('almashtirish', 'pul', 'kelishiladi')),
  topshirdi_fio text check (topshirdi_fio is null or length(topshirdi_fio) <= 200),
  qabul_fio text check (qabul_fio is null or length(qabul_fio) <= 200),
  tolangan boolean,
  iz text not null,
  operation_id uuid not null,
  yaratildi timestamptz not null default now(),
  constraint t2_yetkazuvchi_qaytarish_op_uq unique (kompaniya_id, operation_id),
  constraint t2_yetkazuvchi_qaytarish_raqam_uq unique (kompaniya_id, raqam),
  constraint t2_yetkazuvchi_qaytarish_nazorat_uq unique (nazorat_id),
  constraint t2_yetkazuvchi_qaytarish_miqdor_chk check (miqdor <= kirim_miqdor)
);
create index if not exists t2_yetkazuvchi_qaytarish_obyekt_ix on public.t2_yetkazuvchi_qaytarish (obyekt_id, sana);
create index if not exists t2_yetkazuvchi_qaytarish_kirim_ix on public.t2_yetkazuvchi_qaytarish (kirim_harakat_id);
-- Yopiq oy: qaytarish yozilgan alohida harakat (asl kirim o'zgarmagan). NULL — qaytarish asl kirimning o'zida bajarilgan.
alter table public.t2_yetkazuvchi_qaytarish add column if not exists qaytarish_harakat_id bigint references public.t2_sklad_harakat(id);
create unique index if not exists t2_yetkazuvchi_qaytarish_harakat_uq on public.t2_yetkazuvchi_qaytarish (qaytarish_harakat_id) where qaytarish_harakat_id is not null;
-- Minus miqdor faqat shu holatda: obyekt omborining kirimi, asl kirimiga bog'langan (c11_juft_id). Boshqa har qanday harakat avvalgidek musbat.
alter table public.t2_sklad_harakat drop constraint if exists t2_sklad_harakat_obyomi_check;
alter table public.t2_sklad_harakat add constraint t2_sklad_harakat_obyomi_check
  check (obyomi > 0 or (obyomi < 0 and operatsiya = 'prixod' and obyekt_id is not null and c11_sklad_id is null and c11_juft_id is not null)) not valid;
alter table public.t2_sklad_harakat validate constraint t2_sklad_harakat_obyomi_check;
-- Asl kirim faol qolgani uchun unda «qaytarildi» yozuvi bilan birga qolgan molning tekshiruvi ham turadi.
drop index if exists public.t2_sklad_kirish_nazorat_harakat_uq;
create unique index t2_sklad_kirish_nazorat_harakat_uq on public.t2_sklad_kirish_nazorat (sklad_harakat_id) where holat not in ('bekor', 'qaytarildi');
-- Qaytarishning minus qarz qatori o'sha buyurtma qatoriga tegishli: bitta musbat qator qoidasi saqlanadi, minusi sig'adi.
drop index if exists public.t2_qarz_asos_buyurtma_qator_uq;
create unique index t2_qarz_asos_buyurtma_qator_uq on public.t2_qarz_asos (buyurtma_qator_id) where buyurtma_qator_id is not null and holat = 'faol' and coalesce(hajm, 0) >= 0;
-- Qaytarishning minus qatori qaysi qarz qatoriniki.
alter table public.t2_qarz_asos add column if not exists asl_asos_id bigint references public.t2_qarz_asos(id);
create index if not exists t2_qarz_asos_asl_ix on public.t2_qarz_asos (asl_asos_id) where asl_asos_id is not null;
comment on column public.t2_qarz_asos.asl_asos_id is 'Yetkazuvchiga qaytarishning minus qatori: kamaytirilayotgan asl qarz qatori. NULL — oddiy qator.';
alter table public.t2_yetkazuvchi_qaytarish enable row level security;
revoke all on table public.t2_yetkazuvchi_qaytarish from public, anon, authenticated;
grant select on table public.t2_yetkazuvchi_qaytarish to service_role;
comment on table public.t2_yetkazuvchi_qaytarish is
  'Yaroqsiz molni yetkazuvchiga qaytarish dalolatnomasi (Акт возврата). Narxsiz. tolangan: xarid to''langan edimi (NULL — xarid orqali kelmagan). Kim tuzgani — audit yozuvida (yetkazuvchiga_qaytarildi). Faqat t2_yetkazuvchiga_qaytar_v1 yozadi.';
comment on column public.t2_zayavka_xarid.storno_tarix is
  'Bekor bo''lgan kirimlar: harakat_id, miqdor, kim/qachon qabul qilgan, sabab, kim/qachon. t2_zayavka_xarid_storno_v1 (xato kirim) va t2_yetkazuvchiga_qaytar_v1 (qaytarish_id bilan) qo''shadi.';

-- Kirimdan joriy oyga yozib qaytarilgani (asl kirim yozuvi to'liq turadi, shuning uchun hisobda ayriladi).
create or replace function public._t2_sklad_qaytarilgan_v1(p_harakat_id bigint) returns numeric
language sql stable security definer set search_path to 'public', 'pg_temp'
as $function$ select coalesce(sum(q.miqdor), 0) from public.t2_yetkazuvchi_qaytarish q where q.kirim_harakat_id = p_harakat_id and q.qaytarish_harakat_id is not null $function$;

-- Qarz yozuvi moliyaniki: qaytarishning minus qatorini faqat shu funksiya yozadi (ombor uni chaqiradi). Asl qarz qatoriga tegilmaydi.
-- Qolgan qarz = qolgan miqdor bo'yicha summa (asl qator narxi summasiga aynan mos bo'lsa narxdan, aks holda ulush), minus qator — shungacha farq: hisob varag'i bilan
-- tiyinigacha teng turadi, hammasi qaytsa qarz nol. Summa noma'lum bo'lsa noma'lumligicha.
create or replace function public._t2_qarz_asos_qaytar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_kirim_id bigint, p_qaytish_id bigint, p_miqdor numeric, p_kirim_miqdor numeric,
  p_qolgan numeric, p_raqam text, p_sana date, p_belgi text, p_operation_id uuid) returns integer
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare a public.t2_qarz_asos; v_soni integer := 0; v_asos numeric;
begin
  for a in select q.* from public.t2_qarz_asos q where q.kompaniya_id = p_kompaniya_id and q.sklad_harakat_id = p_kirim_id and q.holat = 'faol' and q.tur = 'yetkazib_berish' order by q.id for update loop
    -- Shu qarz qatori yozilganda kirimdan qolgan miqdor: undan oldingi (minus qatori yo'q) qaytarishlar qarzga kirmagan.
    select p_kirim_miqdor - coalesce(sum(y.miqdor), 0) into v_asos from public.t2_yetkazuvchi_qaytarish y where y.kirim_harakat_id = p_kirim_id and y.qaytarish_harakat_id is not null
      and not exists (select 1 from public.t2_qarz_asos k where k.asl_asos_id = a.id and k.sklad_harakat_id = y.qaytarish_harakat_id and k.holat = 'faol');
    insert into public.t2_qarz_asos (kompaniya_id, shartnoma_id, tur, hujjat_raqam, sana, nomi, birlik, hajm, narx, summa, izoh, sklad_harakat_id, tartib, operation_id, kim, buyurtma_qator_id, asl_asos_id)
      values (a.kompaniya_id, a.shartnoma_id, a.tur, 'ВП-' || p_raqam, p_sana, a.nomi, a.birlik, -(a.hajm * p_miqdor / v_asos), a.narx,
        case when p_qolgan <= 0 then 0 when a.summa = public._t2_pul_yaxlit_v1(a.hajm * a.narx) then public._t2_pul_yaxlit_v1(a.hajm * p_qolgan * a.narx / v_asos)
          else public._t2_pul_yaxlit_v1(a.summa * p_qolgan / v_asos) end
          - a.summa - coalesce((select sum(k.summa) from public.t2_qarz_asos k where k.asl_asos_id = a.id and k.holat = 'faol'), 0),
        left(p_belgi || '. Asl yozuv #' || a.id || coalesce(', ' || to_char(a.sana, 'DD.MM.YYYY'), ''), 1000), p_qaytish_id, a.tartib, md5('yetkazuvchi_qaytarish_qarz:' || p_operation_id || ':' || a.id)::uuid, 'actor:' || p_actor_id, a.buyurtma_qator_id, a.id);
    v_soni := v_soni + 1;
  end loop;
  return v_soni;
end $$;

-- Qaytarishning minus qatori qo'lda bekor qilinmaydi va o'zgartirilmaydi (noma'lum summani to'ldirish mumkin): aks holda qarz oshib, hisob varag'i bilan ajralib qoladi. Asl qator bekor qilinsa minuslari ham u bilan bekor bo'ladi.
create or replace function public._t2_qarz_asos_qaytish_trg() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if old.asl_asos_id is not null then
    if (new.holat <> 'faol' or new.asl_asos_id is distinct from old.asl_asos_id or new.shartnoma_id is distinct from old.shartnoma_id or new.sklad_harakat_id is distinct from old.sklad_harakat_id
        or new.tur <> old.tur or round(new.hajm, 6) is distinct from round(old.hajm, 6) or (old.summa is not null and new.summa is distinct from old.summa))
       and exists (select 1 from public.t2_qarz_asos a where a.id = old.asl_asos_id and a.holat = 'faol') then
      raise exception 'QAYTARISH_QATORI' using errcode = 'P0001'; end if;
  elsif new.holat <> 'faol' then
    update public.t2_qarz_asos k set holat = 'bekor', versiya = k.versiya + 1, yangilandi = now(), kim = new.kim where k.asl_asos_id = old.id and k.holat = 'faol';
  end if;
  return null;
end $$;
revoke all on function public._t2_qarz_asos_qaytish_trg() from public, anon, authenticated;
drop trigger if exists t2_qarz_asos_qaytish on public.t2_qarz_asos;
create trigger t2_qarz_asos_qaytish after update on public.t2_qarz_asos for each row when (old.holat = 'faol') execute function public._t2_qarz_asos_qaytish_trg();

-- ===================================================================== 2. Qaytarish
-- Ruxsat: quality.decide YOKI (document.write va fakt.write | quality.inspect). Rad qarori va «Qaytarildi» belgisi ham shunday (8-bo'lim va 20270303210800). Qulf tartibi 20270303131000 bilan bir xil: xarid(lar) -> so'rov -> kirim -> qoldiq.
create or replace function public.t2_yetkazuvchiga_qaytar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_nazorat_id bigint, p_malumot jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare
  m jsonb := coalesce(p_malumot, '{}'::jsonb); v_iz text; d public.t2_yetkazuvchi_qaytarish; n public.t2_sklad_kirish_nazorat; h public.t2_sklad_harakat;
  x public.t2_zayavka_xarid; z public.t2_erp_taminot; r jsonb; v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
  v_sana date; v_xat_sana date; v_talab text; v_sabab text; v_yetk text; v_xat text; v_raqam int; v_bor numeric; v_rad numeric; v_qolgan numeric; v_yangi_h bigint;
  v_sof numeric; v_yangi numeric; v_holat text; v_belgi text; v_xaridli boolean := false; v_zid bigint;
  v_joriy boolean := false; v_oy_yopiq boolean := false; v_net numeric; v_qayt_h bigint; v_naz_h bigint;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  -- Sifat qarori egasi (inspektor, sifat) o'zi qaytaradi. Boshqalarga document.write va maydon yoki sifat ruxsati kerak: mol qoldig'i o'zgaradi, hujjat yozuvchi,
  -- lekin maydonga aloqasi yo'q rol (yurist, ekspert, loyihachi) qaytara olmaydi. 20270303210800 dagi 'kirish_nazorati' sohasi bilan mos.
  if not coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide'), false) then
    perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
    if not (coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'fakt.write'), false) or coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.inspect'), false)) then
      raise exception 'PERMISSION_DENIED: kirish_nazorati' using errcode = '42501'; end if;
  end if;
  if jsonb_typeof(m) <> 'object' then return jsonb_build_object('ok', false, 'code', 'FORMAT'); end if;
  v_iz := md5(jsonb_build_object('a', p_actor_id, 'n', p_nazorat_id, 'm', m)::text);
  perform pg_advisory_xact_lock(hashtextextended('yetkazuvchi_qaytarish:' || p_kompaniya_id, 0));
  select * into d from public.t2_yetkazuvchi_qaytarish where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then
    if d.iz <> v_iz then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
    return jsonb_build_object('ok', true, 'takror', true, 'id', d.id, 'raqam', d.raqam, 'miqdor', d.miqdor, 'birligi', d.birligi, 'qolgan', d.kirim_miqdor - d.miqdor);
  end if;

  v_talab := coalesce(nullif(btrim(coalesce(m->>'talab', '')), ''), 'kelishiladi');
  if v_talab not in ('almashtirish', 'pul', 'kelishiladi') then return jsonb_build_object('ok', false, 'code', 'TALAB'); end if;
  begin
    v_sana := coalesce(nullif(m->>'sana', '')::date, v_bugun); v_xat_sana := nullif(m->>'yuk_xati_sana', '')::date;
  exception when others then return jsonb_build_object('ok', false, 'code', 'FORMAT'); end;

  select * into n from public.t2_sklad_kirish_nazorat where id = p_nazorat_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if n.natija <> 'rad' then return jsonb_build_object('ok', false, 'code', 'RAD_EMAS'); end if;
  if n.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'HOLAT'); end if;
  if exists (select 1 from public.t2_yetkazuvchi_qaytarish q where q.nazorat_id = n.id) then return jsonb_build_object('ok', false, 'code', 'DALOLATNOMA_BOR'); end if;

  -- Xarid orqali kelgan bo'lsa: shu so'rovning hamma xaridi id tartibida, keyin so'rov qulflanadi.
  select y.zayavka_id into v_zid from public.t2_zayavka_xarid y where y.sklad_harakat_id = n.sklad_harakat_id and y.kompaniya_id = p_kompaniya_id and y.holat = 'keldi';
  if found then
    v_xaridli := true;
    perform 1 from public.t2_zayavka_xarid where zayavka_id = v_zid order by id for update;
    select * into x from public.t2_zayavka_xarid where sklad_harakat_id = n.sklad_harakat_id and kompaniya_id = p_kompaniya_id and holat = 'keldi';
    if not found then return jsonb_build_object('ok', false, 'code', 'KIRIM_BEKOR'); end if;
    select * into z from public.t2_erp_taminot where id = v_zid for update;
  end if;
  -- Buyurtma kirimi: avval buyurtma qulflanadi (t2_buyurtma_qabul_yakunla_v1 bilan bir xil tartib).
  perform 1 from public.t2_buyurtma b where b.kompaniya_id = p_kompaniya_id and b.id = (select q.buyurtma_id from public.t2_sklad_harakat q where q.id = n.sklad_harakat_id) for update;
  select * into h from public.t2_sklad_harakat where id = n.sklad_harakat_id and kompaniya_id = p_kompaniya_id and operatsiya = 'prixod' for update;
  if not found or coalesce(h.holat, 'faol') <> 'faol' then return jsonb_build_object('ok', false, 'code', 'KIRIM_BEKOR'); end if;
  select * into n from public.t2_sklad_kirish_nazorat where id = p_nazorat_id for update;
  if n.natija <> 'rad' or n.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'HOLAT'); end if;
  v_net := h.obyomi - public._t2_sklad_qaytarilgan_v1(h.id);
  if n.rad_miqdor > v_net then return jsonb_build_object('ok', false, 'code', 'RAD_MIQDOR'); end if;
  if v_sana > v_bugun or v_sana < h.sana then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;

  v_sabab := left(coalesce(nullif(btrim(coalesce(m->>'sabab', '')), ''), n.izoh), 1000);
  if length(coalesce(v_sabab, '')) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  v_yetk := left(coalesce(nullif(btrim(coalesce(m->>'yetkazuvchi', '')), ''), case when v_xaridli then x.yetkazuvchi end, nullif(btrim(coalesce(h.postavshik, '')), '')), 200);
  if v_yetk is null then return jsonb_build_object('ok', false, 'code', 'YETKAZUVCHI_KERAK'); end if;
  v_xat := left(coalesce(nullif(btrim(coalesce(m->>'yuk_xati', '')), ''), n.yetkazuvchi_hujjat), 200);
  v_xat_sana := coalesce(v_xat_sana, n.yetkazuvchi_hujjat_sana);

  -- Kirimga tayangan keyingi bo'g'in bo'lsa — avval o'sha qaytariladi (20270303131000 dagi storno bilan bir xil to'siqlar; laboratoriya protokoli to'sqinlik qilmaydi: u rad sababi bo'lishi mumkin).
  if h.obyekt_id is not null and h.c11_juft_id is not null then return jsonb_build_object('ok', false, 'code', 'OMBORDAN_BERILGAN'); end if;
  if exists (select 1 from public.t2_sklad_mjsh_kirim k where k.sklad_harakat_id = h.id) then return jsonb_build_object('ok', false, 'code', 'MJSH_TASDIQLAGAN'); end if;
  -- Kirim oyi yopiq: qaytarish dalolatnoma sanasi bilan joriy oyga yoziladi. Shu kirimdan oldin ham shunday qaytarilgan bo'lsa, davom ettiriladi (oy keyin ochilsa ham).
  -- Qabul yakunlanib qarz yozilgan bo'lsa ham shunday (oy ochiq bo'lsa ham): asl qarz qatori turadi, minus qator qo'shiladi, buxgalterdan hech narsa bekor qildirilmaydi.
  v_oy_yopiq := exists (select 1 from public.t2_bux_davr b where b.kompaniya_id = p_kompaniya_id and b.holat = 'yopiq' and b.oy = date_trunc('month', h.sana)::date);
  v_joriy := v_net < h.obyomi or v_oy_yopiq
    or exists (select 1 from public.t2_qarz_asos q where q.kompaniya_id = p_kompaniya_id and q.sklad_harakat_id = h.id and q.holat = 'faol' and q.tur = 'yetkazib_berish');
  if v_joriy and exists (select 1 from public.t2_bux_davr b where b.kompaniya_id = p_kompaniya_id and b.holat = 'yopiq' and b.oy = date_trunc('month', v_sana)::date) then
    return jsonb_build_object('ok', false, 'code', 'DAVR_YOPIQ', 'oy', to_char(v_sana, 'YYYY-MM')); end if;
  if exists (select 1 from public.t2_qarz_asos q where q.kompaniya_id = p_kompaniya_id and q.sklad_harakat_id = h.id and q.holat = 'faol' and q.tur <> 'yetkazib_berish') then
    return jsonb_build_object('ok', false, 'code', 'QARZ_ASOSI_BOR'); end if;
  if not v_joriy and exists (select 1 from public.t2_bux_provodka p
              where p.kompaniya_id = p_kompaniya_id
                and ((p.manba_tur = 'm29' and p.manba_id = h.id)
                  or (p.manba_tur in ('ombor_kirim', 'qarz_yetkazish') and p.manba_id in (select a.id from public.t2_qarz_asos a
                        where a.kompaniya_id = p_kompaniya_id and a.sklad_harakat_id = h.id)))
              group by p.manba_tur, p.manba_id, p.dt_kod, p.kt_kod having sum(p.summa) <> 0) then
    return jsonb_build_object('ok', false, 'code', 'PROVODKA_BOR'); end if;
  if exists (select 1 from public.t2_aosr_jurnal_yozuv j where j.kompaniya_id = p_kompaniya_id and j.kirim_id = h.id and j.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'AOSR_BOGLANGAN'); end if;

  v_qolgan := v_net - n.rad_miqdor;
  select coalesce(max(q.raqam), 0) + 1 into v_raqam from public.t2_yetkazuvchi_qaytarish q where q.kompaniya_id = p_kompaniya_id;
  v_belgi := 'Yetkazuvchiga qaytarildi: ВП-' || v_raqam;

  if h.obyekt_id is null and v_joriy then
    -- Markaziy ombor, yopiq oy: asl kirim turadi, joriy oyga yetkazuvchiga chiqim yoziladi (obyektga berilmagan, sarf emas). Tekshiruvlar t2_ombor_tuzat_v1 dagidek.
    v_holat := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, h.c11_sklad_id, true);
    if v_holat <> 'OK' then return jsonb_build_object('ok', false, 'code', v_holat); end if;
    perform pg_advisory_xact_lock(hashtextextended('ombor:' || p_kompaniya_id::text || ':' || h.c11_sklad_id::text, 0));
    if not (h.manba = any (public.t2_ombor_kirim_manba_v1())) then return jsonb_build_object('ok', false, 'code', 'MOVEMENT_NOT_CORRECTABLE', 'manba', h.manba); end if;
    if exists (select 1 from public.t2_sklad_harakat q where q.kompaniya_id = p_kompaniya_id and ((q.c11_juft_id = h.id and q.manba = 'ombor_tuzat_storno_v1') or q.c11_storno_of_id = h.id)) then
      return jsonb_build_object('ok', false, 'code', 'ALREADY_REVERSED'); end if;
    v_bor := public.t2_ombor_guruh_qoldiq_v1(p_kompaniya_id, h.c11_sklad_id, h.nomi, h.birligi);
    if v_bor < n.rad_miqdor then return jsonb_build_object('ok', false, 'code', 'QOLDIQ_YETMAYDI', 'qoldiq', v_bor, 'kirim', n.rad_miqdor, 'birligi', h.birligi); end if;
    insert into public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, qabul_qiluvchi, qabul_turi, izoh, holat, manba, kim, c11_sklad_id, c11_operation_id, c11_actor_id, c11_manba_turi)
      values (p_kompaniya_id, null, 'rasxod', 'mat', v_sana, h.nomi, h.birligi, n.rad_miqdor, v_yetk, 'boshqa', left(v_belgi || '. Kirim #' || h.id || ', ' || to_char(h.sana, 'DD.MM.YYYY') || '. ' || v_sabab, 1000),
        'faol', 'ombor_chiqim_v1', 'actor:' || p_actor_id, h.c11_sklad_id, p_operation_id, p_actor_id, h.c11_manba_turi)
      returning id into v_qayt_h;
    v_zid := substring(coalesce(h.izoh, '') from 'заявка №([0-9]{1,15})')::bigint;
    if not exists (select 1 from public.t2_erp_taminot t where t.id = v_zid and t.kompaniya_id = p_kompaniya_id) then v_zid := null; end if;
  elsif h.obyekt_id is null then
    -- Markaziy ombor: mavjud tuzatish buyrug'i (teskari yozuv + qolgani) va so'rovni qaytarish.
    r := public.t2_ombor_tuzat_v1(p_actor_id, p_kompaniya_id, h.c11_sklad_id, h.id,
      case when v_qolgan > 0 then jsonb_build_object('miqdor', v_qolgan) else '{}'::jsonb end, left(v_belgi || '. ' || v_sabab, 500), p_operation_id);
    if coalesce((r->>'ok')::boolean, false) is not true then return r; end if;
    -- Shu raqam bilan oldin boshqa tuzatish qilingan: ombor o'zgarmadi, demak dalolatnoma ham yozilmaydi.
    if coalesce((r->>'takror')::boolean, false) then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_CONFLICT'); end if;
    v_yangi_h := (r->>'yangi_id')::bigint;
    -- Qolgan mol o'sha partiya: kirim narxi yo'qolmasin.
    if h.narx is not null then update public.t2_sklad_harakat set narx = h.narx where id = v_yangi_h and narx is null; end if;
    v_zid := substring(coalesce(h.izoh, '') from 'заявка №([0-9]{1,15})')::bigint;
    if not exists (select 1 from public.t2_erp_taminot t where t.id = v_zid and t.kompaniya_id = p_kompaniya_id) then v_zid := null; end if;
  else
    select q.qoldiq into v_bor from public.t2_sklad_qoldiq q where q.kompaniya_id = p_kompaniya_id and q.obyekt_id = h.obyekt_id and q.nomi = h.nomi for update;
    -- Boshqa kirimning karantindagi miqdori «bor» hisoblanmaydi.
    select coalesce(sum(k.rad_miqdor), 0) into v_rad from public.t2_sklad_kirish_nazorat k join public.t2_sklad_harakat b on b.id = k.sklad_harakat_id
     where k.obyekt_id = h.obyekt_id and k.holat = 'faol' and k.natija = 'rad' and b.id <> h.id and b.nomi = h.nomi;
    if v_bor is null or v_bor - v_rad < n.rad_miqdor then
      return jsonb_build_object('ok', false, 'code', 'QOLDIQ_YETMAYDI', 'qoldiq', v_bor, 'karantin', v_rad, 'kirim', n.rad_miqdor, 'birligi', h.birligi); end if;
    -- Qolgani: asl kirimning nusxasi (o'sha sana, narx va bog'lar), miqdori kamaygan. buyurtma_qator_id faol kirimda yagona, shuning uchun u oxirida ko'chiriladi.
    if v_joriy then
      -- Yopiq oy: asl kirim turadi, joriy oyga minus kirim. Qoldiq, xarajat va so'rov yig'indilari kirimlarni ishorasi bilan qo'shadi; sarfga tushmaydi. Buyurtma qatori unga yozilmaydi (faol kirimda yagona).
      insert into public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, postavshik, izoh, holat, manba, kim, narx, c11_taminot_id, c11_kontragent_id, c11_actor_id, kategoriya, c11_juft_id)
        values (h.kompaniya_id, h.obyekt_id, 'prixod', h.turi, v_sana, h.nomi, h.birligi, -n.rad_miqdor, h.postavshik, left(v_belgi || '. Kirim #' || h.id || ', ' || to_char(h.sana, 'DD.MM.YYYY') || '. ' || v_sabab, 1000),
          'faol', h.manba, 'actor:' || p_actor_id, coalesce(nullif(h.narx, 0), (select k.narx from public.t2_ombor_narx_keyin k where k.kompaniya_id = h.kompaniya_id and k.harakat_id = h.id), h.narx), h.c11_taminot_id, h.c11_kontragent_id, p_actor_id, h.kategoriya, h.id)
        returning id into v_qayt_h;
    elsif v_qolgan > 0 then
      insert into public.t2_sklad_harakat (kompaniya_id, obyekt_id, operatsiya, turi, sana, nomi, birligi, obyomi, postavshik, qabul_qiluvchi, qabul_turi, izoh, holat, manba, kim, narx,
          c11_taminot_id, c11_kontragent_id, c11_actor_id, kategoriya)
        values (h.kompaniya_id, h.obyekt_id, h.operatsiya, h.turi, h.sana, h.nomi, h.birligi, v_qolgan, h.postavshik, h.qabul_qiluvchi, h.qabul_turi,
          left(concat_ws(' | ', nullif(h.izoh, ''), 'Kirim #' || h.id || ' ning qolgani. ' || v_belgi), 1000), 'faol', h.manba, h.kim, h.narx,
          h.c11_taminot_id, h.c11_kontragent_id, h.c11_actor_id, h.kategoriya)
        returning id into v_yangi_h;
    end if;
    -- Xarid kirimdan OLDIN: korzinka qo'riqchisi (20270303131000, 8-bo'lim) faol xaridga bog'langan kirimni bekor qildirmaydi.
    if v_xaridli then
      update public.t2_zayavka_xarid set
          holat = case when v_qolgan > 0 then 'keldi' else 'bekor' end,
          bekor_sabab = case when v_qolgan > 0 then bekor_sabab else v_belgi end,
          miqdor = case when v_qolgan > 0 then least(x.miqdor, greatest(v_qolgan, x.miqdor - n.rad_miqdor)) else x.miqdor end,
          -- To'lanmagan xaridda to'lanadigan miqdor omborda qolganiga tenglashadi; to'langanida to'langan miqdor o'zgarmaydi.
          keldi_miqdor = case when v_qolgan > 0 and x.tolov_holat = 'tolanmagan' then v_qolgan else x.keldi_miqdor end,
          qaytarilgan = x.qaytarilgan + n.rad_miqdor, sklad_harakat_id = case when v_joriy and v_qolgan > 0 then h.id else v_yangi_h end,
          storno_tarix = storno_tarix || jsonb_build_array(jsonb_build_object('harakat_id', coalesce(v_qayt_h, h.id), 'miqdor', case when v_joriy then n.rad_miqdor else h.obyomi end, 'xarid_miqdor', x.miqdor, 'keldi_kim', x.keldi_kim, 'keldi_vaqt', x.keldi_vaqt,
            'sabab', v_belgi, 'kim', p_actor_id, 'vaqt', now(), 'qaytarilgan', n.rad_miqdor))
       where id = x.id;
    end if;
    if not v_joriy then update public.t2_sklad_harakat set holat = 'bekor', izoh = left(concat_ws(' | ', nullif(izoh, ''), v_belgi), 1000) where id = h.id; end if;
    if v_yangi_h is not null and h.buyurtma_id is not null then
      update public.t2_sklad_harakat set buyurtma_id = h.buyurtma_id, buyurtma_qator_id = h.buyurtma_qator_id where id = v_yangi_h;
    end if;
    -- Buyurtmaning qabul qilingan miqdori ham kamayadi: yetkazuvchi qarzi va solishtirma shundan yig'iladi. Narxga tegilmaydi.
    if h.buyurtma_qator_id is not null then
      update public.t2_buyurtma_qator set qabul_miqdor = greatest(qabul_miqdor - n.rad_miqdor, 0), qabul_holat = case when qabul_holat = 'butun' then 'kam' else qabul_holat end,
          izoh = left(concat_ws(' | ', nullif(izoh, ''), v_belgi || ' (' || n.rad_miqdor || ' ' || h.birligi || ')'), 1000)
       where id = h.buyurtma_qator_id and qabul_miqdor is not null;
    end if;
    update public.t2_sklad_qoldiq set qoldiq = qoldiq - n.rad_miqdor, versiya = versiya + 1, oxirgi_harakat = now()
     where kompaniya_id = p_kompaniya_id and obyekt_id = h.obyekt_id and nomi = h.nomi;
    v_zid := coalesce(v_zid, (select t.id from public.t2_erp_taminot t where t.id = h.c11_taminot_id and t.kompaniya_id = p_kompaniya_id));
  end if;

  -- Yopiq oy: yetkazuvchi qarzi joriy oyga minus qator bilan kamayadi (oxirgi qaytarishda qoldiq summa to'liq yopiladi). Summa noma'lum bo'lsa noma'lumligicha.
  if v_joriy then
    perform public._t2_qarz_asos_qaytar_v1(p_actor_id, p_kompaniya_id, h.id, v_qayt_h, n.rad_miqdor, h.obyomi, v_qolgan, v_raqam::text, v_sana, v_belgi, p_operation_id);
  end if;

  update public.t2_sklad_kirish_nazorat set holat = 'qaytarildi', yopish_sabab = left(coalesce(nullif(yopish_sabab, '') || ' | ', '') || v_belgi, 1000),
      yopdi_actor_id = coalesce(yopdi_actor_id, p_actor_id), yopildi = coalesce(yopildi, now()) where id = n.id;
  -- Qolgan mol nazoratsiz ko'rinmasin: xulosa va hujjatlar o'sha, natija «izoh bilan».
  v_naz_h := case when v_joriy and v_qolgan > 0 then h.id else v_yangi_h end;
  if v_naz_h is not null then
    insert into public.t2_sklad_kirish_nazorat (kompaniya_id, obyekt_id, sklad_harakat_id, qator_id, yetkazuvchi_hujjat, yetkazuvchi_hujjat_sana, sertifikat_turi, sertifikat_raqam, sertifikat_sana,
        sertifikat_bergan, sertifikat_amal_gacha, document_id, natija, izoh, tekshirdi_actor_id, tekshirdi_fio, tekshiruv_sana, lab_namuna, lab_protokol_id, operation_id)
      values (n.kompaniya_id, n.obyekt_id, v_naz_h, n.qator_id, n.yetkazuvchi_hujjat, n.yetkazuvchi_hujjat_sana, n.sertifikat_turi, n.sertifikat_raqam, n.sertifikat_sana,
        n.sertifikat_bergan, n.sertifikat_amal_gacha, n.document_id, 'izohli', left(v_belgi || ' (' || n.rad_miqdor || ' ' || h.birligi || '). ' || coalesce(n.izoh, ''), 1000),
        n.tekshirdi_actor_id, n.tekshirdi_fio, n.tekshiruv_sana, n.lab_namuna, n.lab_protokol_id, gen_random_uuid());
  end if;

  -- So'rovning yetkazilgani: omborda qolgani bo'yicha. Yopilgan va bekor so'rovga tegilmaydi.
  if h.obyekt_id is null and not v_joriy then
    -- Kirim tuzatilgan; so'rov raqami bo'lmasa yoki so'rov boshqa holatda bo'lsa funksiya o'zi hech narsa qilmaydi.
    if v_zid is not null then perform public.t2_ombor_zayavka_qaytar_v1(p_actor_id, p_kompaniya_id, h.c11_sklad_id, h.id, v_zid); end if;
  elsif v_zid is not null then
    select * into z from public.t2_erp_taminot where id = v_zid for update;
    if z.status in ('partially_delivered', 'delivered') then
      select coalesce(sum(q.obyomi - case when q.c11_sklad_id is not null then public._t2_sklad_qaytarilgan_v1(q.id) else 0 end), 0) into v_sof from public.t2_sklad_harakat q
       where q.kompaniya_id = p_kompaniya_id and q.operatsiya = 'prixod' and coalesce(q.holat, 'faol') = 'faol' and q.c11_storno_of_id is null and coalesce(q.manba, '') <> 'ombor_tuzat_storno_v1'
         and ((q.c11_sklad_id is null and q.c11_taminot_id = z.id)
           or (q.c11_sklad_id is not null and coalesce(q.izoh, '') ~ ('заявка №' || z.id || '([^0-9]|$)')
             and not exists (select 1 from public.t2_sklad_harakat r2 where r2.kompaniya_id = q.kompaniya_id and r2.holat = 'faol'
                   and ((r2.c11_juft_id = q.id and r2.manba = 'ombor_tuzat_storno_v1') or r2.c11_storno_of_id = q.id))));
      if v_joriy and h.obyekt_id is null then v_sof := v_sof - n.rad_miqdor; end if; -- shu dalolatnoma hali yozilmagan
      v_yangi := least(z.delivered_qty, greatest(v_sof, z.delivered_qty - n.rad_miqdor, 0));
      v_holat := case when v_yangi <= 0 then 'ordered' when v_yangi < z.requested_qty then 'partially_delivered' else 'delivered' end;
      update public.t2_erp_taminot set status = v_holat, delivered_qty = v_yangi, version = version + 1 where id = z.id returning * into z;
      insert into public.t2_procurement_request_operation (kompaniya_id, operation_id, request_id, action, result_version)
        values (p_kompaniya_id, md5('yetkazuvchi_qaytarish:' || p_kompaniya_id || ':' || p_operation_id)::uuid, z.id, 'transition', z.version);
    end if;
  end if;

  insert into public.t2_yetkazuvchi_qaytarish (kompaniya_id, obyekt_id, raqam, sana, nazorat_id, kirim_harakat_id, qolgan_harakat_id, qaytarish_harakat_id, xarid_id, zayavka_id, nomi, birligi, kirim_miqdor, miqdor,
      kirim_sana, yetkazuvchi, yuk_xati, yuk_xati_sana, sabab, talab, topshirdi_fio, qabul_fio, tolangan, iz, operation_id)
    values (p_kompaniya_id, n.obyekt_id, v_raqam, v_sana, n.id, h.id, v_yangi_h, v_qayt_h, case when v_xaridli then x.id end, v_zid, h.nomi, h.birligi, v_net, n.rad_miqdor,
      h.sana, v_yetk, v_xat, v_xat_sana, v_sabab, v_talab, left(nullif(btrim(coalesce(m->>'topshirdi_fio', '')), ''), 200), left(nullif(btrim(coalesce(m->>'qabul_fio', '')), ''), 200),
      case when v_xaridli then x.tolov_holat = 'tolandi' end, v_iz, p_operation_id)
    returning * into d;
  perform public.t2_audit_yoz(p_kompaniya_id, 'yetkazuvchiga_qaytarildi', 'sklad', n.obyekt_id,
    format('raqam=ВП-%s; nazorat=%s; harakat=%s; qolgan_harakat=%s; joriy_oy_harakat=%s; miqdor=%s; kirim=%s; xarid=%s; zayavka=%s; talab=%s; actor_id=%s; operation_id=%s', v_raqam, n.id, h.id, coalesce(v_yangi_h::text, '-'),
      coalesce(v_qayt_h::text, '-'), n.rad_miqdor, h.obyomi, coalesce(d.xarid_id::text, '-'), coalesce(v_zid::text, '-'), v_talab, p_actor_id, p_operation_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'takror', false, 'id', d.id, 'raqam', d.raqam, 'miqdor', d.miqdor, 'birligi', d.birligi, 'qolgan', v_qolgan, 'zayavka_id', v_zid,
    'zayavka_holat', (select t.status from public.t2_erp_taminot t where t.id = v_zid), 'tolangan', d.tolangan, 'asl_oy', case when v_oy_yopiq then to_char(h.sana, 'YYYY-MM') end);
end $function$;
comment on function public.t2_yetkazuvchiga_qaytar_v1(bigint, bigint, bigint, jsonb, uuid) is
  'Rad etilgan partiyani yetkazuvchiga qaytarish: qoldiq kamayadi (sarf emas), kirim qolganiga almashadi, xarid va so''rov qolgani bo''yicha, dalolatnoma ВП-n yoziladi. Ruxsat quality.decide yoki document.write bilan (fakt.write yoki quality.inspect).';

-- ===================================================================== 3. Dalolatnomalar ro'yxati (o'qish, narxsiz)
create or replace function public.t2_yetkazuvchi_qaytarish_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare v jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.read');
  if not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA'); end if;
  select jsonb_agg(jsonb_build_object('id', q.id, 'raqam', q.raqam, 'sana', q.sana, 'nazorat_id', q.nazorat_id, 'nomi', q.nomi, 'birligi', q.birligi, 'kirim_miqdor', q.kirim_miqdor, 'miqdor', q.miqdor, 'qolgan', q.kirim_miqdor - q.miqdor,
      'kirim_sana', q.kirim_sana, 'yetkazuvchi', q.yetkazuvchi, 'yuk_xati', q.yuk_xati, 'yuk_xati_sana', q.yuk_xati_sana, 'sabab', q.sabab, 'talab', q.talab, 'topshirdi_fio', q.topshirdi_fio,
      'qabul_fio', q.qabul_fio, 'zayavka_id', q.zayavka_id, 'tolangan', q.tolangan, 'joriy_yozuv', q.qaytarish_harakat_id is not null) order by q.raqam desc) into v
    from public.t2_yetkazuvchi_qaytarish q where q.kompaniya_id = p_kompaniya_id and q.obyekt_id = p_obyekt_id;
  return jsonb_build_object('ok', true, 'qaytarishlar', coalesce(v, '[]'::jsonb));
end $function$;
comment on function public.t2_yetkazuvchi_qaytarish_royxat_v1(bigint, bigint, bigint) is 'Obyektning qaytarish dalolatnomalari. Narxsiz. STABLE; document.read.';

-- ===================================================================== 4. Korzinka: qaytarilgan kirim tiklanmaydi va o'chirilmaydi
-- Xarid kirimlarini 20270303131000 qo'riqchisi ushlaydi (storno_tarix); bu yerda qolganlari — dalolatnomasi bor har qanday kirim.
create or replace function public._t2_qaytarish_kirim_qoriq_trg() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
begin
  if tg_op = 'INSERT' then
    -- Ombor tuzatishi: joriy oyga yozib qaytarilgan kirim ham, qaytarish yozuvining o'zi ham teskari qilinmaydi (qoldiq ikki marta o'zgarardi, dalolatnoma esa turaverardi).
    if exists (select 1 from public.t2_yetkazuvchi_qaytarish q where q.qaytarish_harakat_id is not null and coalesce(new.c11_storno_of_id, new.c11_juft_id) in (q.kirim_harakat_id, q.qaytarish_harakat_id)) then
      raise exception 'KIRIM_QAYTARILGAN' using errcode = 'P0001'; end if;
    return new;
  end if;
  if exists (select 1 from public.t2_yetkazuvchi_qaytarish q where q.kirim_harakat_id = old.id or q.qaytarish_harakat_id = old.id) then raise exception 'KIRIM_QAYTARILGAN' using errcode = 'P0001'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $function$;
drop trigger if exists t2_qaytarish_kirim_qoriq_upd on public.t2_sklad_harakat;
create trigger t2_qaytarish_kirim_qoriq_upd before update of holat on public.t2_sklad_harakat for each row
  when (old.holat = 'bekor' and new.holat is distinct from old.holat) execute function public._t2_qaytarish_kirim_qoriq_trg();
-- Yopiq oydan qaytarilganda asl kirim va minus yozuv faol turadi: ularni bekor qilish yoki miqdorini o'zgartirish ham mumkin emas. Oddiy qaytarishda kirim dalolatnomadan oldin bekor bo'ladi.
drop trigger if exists t2_qaytarish_kirim_qoriq_faol on public.t2_sklad_harakat;
create trigger t2_qaytarish_kirim_qoriq_faol before update of holat, obyomi on public.t2_sklad_harakat for each row
  when (coalesce(old.holat, 'faol') = 'faol' and (new.holat is distinct from old.holat or new.obyomi is distinct from old.obyomi)) execute function public._t2_qaytarish_kirim_qoriq_trg();
drop trigger if exists t2_qaytarish_kirim_qoriq_ins on public.t2_sklad_harakat;
create trigger t2_qaytarish_kirim_qoriq_ins before insert on public.t2_sklad_harakat for each row
  when (new.manba = 'ombor_tuzat_storno_v1' or new.c11_storno_of_id is not null) execute function public._t2_qaytarish_kirim_qoriq_trg();
drop trigger if exists t2_qaytarish_kirim_qoriq_del on public.t2_sklad_harakat;
create trigger t2_qaytarish_kirim_qoriq_del before delete on public.t2_sklad_harakat for each row
  when (old.operatsiya in ('prixod', 'rasxod')) execute function public._t2_qaytarish_kirim_qoriq_trg();
-- Asl kirimning narxi keyin qo'yilsa (yoki tuzatilsa), qaytarish yozuvi ham shu narxni oladi: aks holda joriy oy xarajati kamaymay qolardi.
create or replace function public._t2_qaytarish_narx_trg() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
begin
  update public.t2_sklad_harakat set narx = new.narx where kompaniya_id = new.kompaniya_id and c11_juft_id = new.harakat_id and obyomi < 0;
  return null;
end $function$;
drop trigger if exists t2_qaytarish_narx on public.t2_ombor_narx_keyin;
create trigger t2_qaytarish_narx after insert or update of narx on public.t2_ombor_narx_keyin for each row execute function public._t2_qaytarish_narx_trg();
-- 20270303131000 dagi ta'rif, faqat ombor qismiga bitta shart qo'shilgan (ustunlar, tartib va grantlar o'sha).
create or replace view public.t2_korzinka as
 select t2_obyekt.id, t2_obyekt.nom as nomi, 't2_obyekt'::text as jadval, t2_obyekt.kompaniya_id, t2_obyekt.yangilandi as ochirilgan_vaqt,
        null::bigint as ochirgan_id
   from t2_obyekt where t2_obyekt.holat = 'bekor'
 union all
 select t2_shaxsiy_smeta.id, t2_shaxsiy_smeta.nom, 't2_shaxsiy_smeta'::text, t2_shaxsiy_smeta.kompaniya_id, t2_shaxsiy_smeta.yangilandi,
        null::bigint
   from t2_shaxsiy_smeta where t2_shaxsiy_smeta.holat = 'bekor'
 union all
 select t2_sklad_harakat.id, t2_sklad_harakat.nomi, 't2_sklad_harakat'::text, t2_sklad_harakat.kompaniya_id, t2_sklad_harakat.yaratildi,
        null::bigint
   from t2_sklad_harakat where t2_sklad_harakat.holat = 'bekor'
    -- Xarid bo'limida qaytarilgan kirim korzinkada emas: uni tiklash yoki o'chirish mumkin emas.
    and not (t2_sklad_harakat.manba is not distinct from 'zayavka_xarid' and exists (select 1 from t2_zayavka_xarid x where x.zayavka_id = t2_sklad_harakat.c11_taminot_id
      and x.storno_tarix @> jsonb_build_array(jsonb_build_object('harakat_id', t2_sklad_harakat.id))))
    -- Yetkazuvchiga qaytarilgan kirim ham korzinkada emas.
    and not exists (select 1 from t2_yetkazuvchi_qaytarish yq where yq.kirim_harakat_id = t2_sklad_harakat.id)
 union all
 select l.id, l.nom, 't2_loyiha'::text, l.kompaniya_id, a.vaqt, a.kim_id
   from t2_loyiha l join t2_arxiv_yozuv a on a.tur = 'loyiha' and a.rid = l.id where l.holat = 'bekor'
 union all
 select s.id, btrim(coalesce(s.raqam, '') || ' ' || coalesce(s.nom, '')), 't2_shartnoma'::text, s.kompaniya_id, a.vaqt, a.kim_id
   from t2_shartnoma s join t2_arxiv_yozuv a on a.tur = 'shartnoma' and a.rid = s.id where s.holat = 'bekor'
 union all
 select k.id, k.nom, 't2_kontragent'::text, k.kompaniya_id, a.vaqt, a.kim_id
   from t2_kontragent k join t2_arxiv_yozuv a on a.tur = 'kontragent' and a.rid = k.id where k.holat = 'bekor'
 union all
 select r.id, 'AOSR ' || coalesce(r.raqam, ''), 't2_aosr'::text, r.kompaniya_id, a.vaqt, a.kim_id
   from t2_aosr r join t2_arxiv_yozuv a on a.tur = 'aosr' and a.rid = r.id where r.holat = 'bekor'
 union all
 select f.id, 'F2 ' || coalesce(f.raqam, ''), 't2_akt'::text, f.kompaniya_id, a.vaqt, a.kim_id
   from t2_akt f join t2_arxiv_yozuv a on a.tur = 'akt' and a.rid = f.id where f.holat = 'bekor';

-- ===================================================================== 5. Omborchi «Keldi» deb yozgan kirim so'rovga tushadi
-- t2_ombor_zayavka_qaytar_v1 ning teskarisi. Kirim izohida «заявка №<id>» belgisi bo'lishi shart (qabul ekrani shunday yozadi), aks holda begona kirim so'rovni yopib qo'yardi.
create or replace function public.t2_ombor_zayavka_keldi_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_harakat_id bigint, p_zayavka_id bigint)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_kirish text; h public.t2_sklad_harakat; z public.t2_erp_taminot; v_op uuid; v_yangi numeric; v_kim text := 'actor:' || p_actor_id;
begin
  v_kirish := public.t2_ombor_kirish_v1(p_actor_id, p_kompaniya_id, p_sklad_id, true);
  if v_kirish is distinct from 'OK' then return jsonb_build_object('ok', false, 'code', coalesce(v_kirish, 'PERMISSION_DENIED')); end if;
  if p_harakat_id is null or p_zayavka_id is null then return jsonb_build_object('ok', false, 'code', 'REQUIRED_FIELD'); end if;
  select * into z from public.t2_erp_taminot where id = p_zayavka_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_TOPILMADI'); end if;
  select * into h from public.t2_sklad_harakat x where x.id = p_harakat_id and x.kompaniya_id = p_kompaniya_id and x.c11_sklad_id = p_sklad_id and x.operatsiya = 'prixod' and x.holat = 'faol';
  if not found or h.manba = 'ombor_tuzat_storno_v1' then return jsonb_build_object('ok', false, 'code', 'KIRIM_TOPILMADI'); end if;
  if coalesce(h.izoh, '') !~ ('заявка №' || z.id || '([^0-9]|$)') then return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_BOGLANMAGAN'); end if;
  -- Bitta kirim bir marta sanaladi (ekran qayta yuborsa ham).
  v_op := md5('ombor_zayavka_keldi:' || p_kompaniya_id || ':' || p_harakat_id)::uuid;
  if exists (select 1 from public.t2_procurement_request_operation o where o.kompaniya_id = p_kompaniya_id and o.operation_id = v_op) then
    return jsonb_build_object('ok', true, 'takror', true, 'status', z.status, 'delivered_qty', z.delivered_qty); end if;
  if exists (select 1 from public.t2_sklad_harakat r where r.kompaniya_id = p_kompaniya_id and r.holat = 'faol'
       and ((r.c11_juft_id = h.id and r.manba = 'ombor_tuzat_storno_v1') or r.c11_storno_of_id = h.id)) then return jsonb_build_object('ok', false, 'code', 'KIRIM_BEKOR'); end if;
  if z.status not in ('approved', 'procurement', 'ordered', 'partially_delivered') then return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_HOLATI', 'status', z.status); end if;
  -- Boshqa birlikdagi miqdor so'rovga qo'shilmaydi (10 «qop» 10 tonna emas). t2_ombor_birlik_v1 qo'sh harfni yig'gani uchun «тонна» unda 'tona' bo'lib qoladi: shu yerda tenglashtiriladi.
  if nullif(btrim(coalesce(z.unit, '')), '') is not null and regexp_replace(public.t2_ombor_birlik_v1(z.unit), '^tona?$', 'tn')
       is distinct from regexp_replace(public.t2_ombor_birlik_v1(h.birligi), '^tona?$', 'tn') then
    return jsonb_build_object('ok', false, 'code', 'BIRLIK_FARQ', 'zayavka_birligi', z.unit, 'kirim_birligi', h.birligi); end if;
  if h.c11_juft_id is null then v_yangi := z.delivered_qty + h.obyomi;
  else
    -- Tuzatilgan yoki qisman qaytarilgan kirimning yangi qatori: asli allaqachon sanalgan bo'lishi mumkin. Shuning uchun qo'shilmaydi, so'rovning tirik kirimlari yig'indisi olinadi.
    select coalesce(sum(q.obyomi - case when q.c11_sklad_id is not null then public._t2_sklad_qaytarilgan_v1(q.id) else 0 end), 0) into v_yangi from public.t2_sklad_harakat q
     where q.kompaniya_id = p_kompaniya_id and q.operatsiya = 'prixod' and coalesce(q.holat, 'faol') = 'faol' and q.c11_storno_of_id is null and coalesce(q.manba, '') <> 'ombor_tuzat_storno_v1'
       and ((q.c11_sklad_id is null and q.c11_taminot_id = z.id)
         or (q.c11_sklad_id is not null and coalesce(q.izoh, '') ~ ('заявка №' || z.id || '([^0-9]|$)')
           and not exists (select 1 from public.t2_sklad_harakat r2 where r2.kompaniya_id = q.kompaniya_id and r2.holat = 'faol'
                 and ((r2.c11_juft_id = q.id and r2.manba = 'ombor_tuzat_storno_v1') or r2.c11_storno_of_id = q.id))));
    v_yangi := greatest(v_yangi, z.delivered_qty);
  end if;
  v_yangi := least(z.requested_qty, v_yangi);
  if v_yangi <= z.delivered_qty then -- so'rovda bor: faqat «sanaldi» belgisi qoladi
    insert into public.t2_procurement_request_operation (kompaniya_id, operation_id, request_id, action, result_version) values (p_kompaniya_id, v_op, z.id, 'transition', z.version);
    return jsonb_build_object('ok', true, 'takror', true, 'status', z.status, 'delivered_qty', z.delivered_qty); end if;
  if z.status = 'approved' then
    perform public.t2_procurement_request_transition(p_kompaniya_id, z.id, z.version, 'procurement', gen_random_uuid(), v_kim, null);
    select * into z from public.t2_erp_taminot where id = z.id; end if;
  if z.status = 'procurement' then
    perform public.t2_procurement_request_transition(p_kompaniya_id, z.id, z.version, 'ordered', gen_random_uuid(), v_kim, null);
    select * into z from public.t2_erp_taminot where id = z.id; end if;
  if v_yangi >= z.requested_qty then perform public.t2_procurement_request_transition(p_kompaniya_id, z.id, z.version, 'delivered', v_op, v_kim, z.requested_qty);
  else perform public.t2_procurement_request_transition(p_kompaniya_id, z.id, z.version, 'partially_delivered', v_op, v_kim, v_yangi); end if;
  select * into z from public.t2_erp_taminot where id = z.id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'zayavka_ombor_keldi', 'taminot', z.obyekt_id,
    format('zayavka_id=%s; harakat_id=%s; miqdor=%s; holat=%s; yetkazilgan=%s; actor_id=%s', z.id, h.id, h.obyomi, z.status, z.delivered_qty, p_actor_id), v_kim, null);
  return jsonb_build_object('ok', true, 'takror', false, 'status', z.status, 'delivered_qty', z.delivered_qty);
end $function$;
comment on function public.t2_ombor_zayavka_keldi_v1(bigint, bigint, bigint, bigint, bigint) is
  'Ombor kirimini so''rovning yetkazilganiga qo''shadi (izohida «заявка №» belgisi bor kirim, bir marta). Ruxsat ombor kirimi bilan bir xil (warehouse.write yoki document.write).';

-- ===================================================================== 6. Yetkazish kechikdi — bir martadan bildirishnoma
-- Har yozuv va har muddat uchun bitta hodisa (operation_id muddatdan yasaladi: muddat surilsa, yangisi o'tganda yana bir marta aytiladi). Faqat oxirgi 7 kunda o'tgan
-- muddatlar: birinchi ishga tushishda eski yozuvlar bosib ketmasin. Narx va shaxsiy ma'lumot yozilmaydi.
create or replace function public.t2_yetkazish_kechikish_v1(p_bugun date default null) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_b date := coalesce(p_bugun, (now() at time zone 'Asia/Tashkent')::date); c_kun constant int := 7; r record; v_m date; v_n int := 0;
begin
  -- a) so'rov: kerak bo'lgan sana o'tdi, to'liq yetkazilmagan
  for r in select t.id, t.kompaniya_id, t.obyekt_id, t.item_text, t.required_date from public.t2_erp_taminot t
            where t.status in ('approved', 'procurement', 'ordered', 'partially_delivered') and t.delivered_qty < t.requested_qty
              and t.required_date < v_b and t.required_date >= v_b - c_kun loop
    perform public.t2_outbox_yoz(r.kompaniya_id, 'taminot.kechikdi', 't2_erp_taminot', r.id,
      jsonb_build_object('zayavka_id', r.id, 'obyekt_id', r.obyekt_id, 'nomi', left(r.item_text, 120), 'muddat', r.required_date),
      null, md5('taminot-kech:' || r.id || ':' || r.required_date)::uuid, r.obyekt_id, null, array[r.kompaniya_id], '{}'::bigint[]);
    v_n := v_n + 1;
  end loop;
  -- b) buyurtma: kelishilgan yetkazish sanasi o'tdi, topshirilmagan. Xaridor ham, yetkazuvchi ham biladi. Sana — odam yozgan matn: o'qib bo'lmasa o'tkaziladi.
  for r in select b.id, b.kompaniya_id, b.ijrochi_kompaniya_id, b.obyekt_id, b.aloqa_id, b.shart->>'oyna_gacha' matn from public.t2_buyurtma b
            where b.holat in ('yuborildi', 'qabul_qilindi', 'bajarilmoqda', 'tayyor') and b.shart->>'oyna_gacha' ~ '^\d{4}-\d{2}-\d{2}' loop
    begin v_m := left(r.matn, 10)::date; exception when others then continue; end;
    if v_m >= v_b or v_m < v_b - c_kun then continue; end if;
    perform public.t2_outbox_yoz(r.kompaniya_id, 'buyurtma.kechikdi', 't2_buyurtma', r.id, jsonb_build_object('buyurtma_id', r.id, 'muddat', v_m),
      null, md5('buyurtma-kech:' || r.id || ':' || v_m)::uuid, r.obyekt_id, r.aloqa_id, array[r.kompaniya_id], '{}'::bigint[]);
    v_n := v_n + 1;
    -- Yetkazuvchiga alohida mavzu: matni va sahifasi boshqa; xaridorning obyekt raqami unga berilmaydi. Aloqasi to'xtatilgan yoki yopilgan yetkazuvchiga yuborilmaydi.
    if exists (select 1 from public.t2_tomon_aloqa a where a.id = r.aloqa_id and a.holat <> 'faol') then continue; end if;
    perform public.t2_outbox_yoz(r.kompaniya_id, 'buyurtma.topshirish_kechikdi', 't2_buyurtma', r.id, jsonb_build_object('buyurtma_id', r.id, 'muddat', v_m),
      null, md5('buyurtma-kech:' || r.id || ':' || v_m)::uuid, null, r.aloqa_id, array[r.ijrochi_kompaniya_id], '{}'::bigint[]);
    v_n := v_n + 1;
  end loop;
  -- c) yuk: tashuvchi tanlangan yoki yo'lda, muddat (kerak_vaqt, bo'lmasa sana_gacha) o'tdi. Yuk egasi va tashuvchi firma; yakka tashuvchi — o'zi.
  for r in select y.id, y.kompaniya_id, y.b_obyekt_id, y.nom, y.holat, coalesce((y.kerak_vaqt at time zone 'Asia/Tashkent')::date, y.sana_gacha) muddat, t.kompaniya_id tk, case when t.tur = 'yakka' then t.foydalanuvchi_id end tf
             from public.t2_yb_yuk y join public.t2_yb_bron b on b.yuk_id = y.id and b.holat in ('bron', 'yolda') join public.t2_yb_tashuvchi t on t.id = b.tashuvchi_id
            where y.holat in ('bron', 'yolda') loop
    if r.muddat is null or r.muddat >= v_b or r.muddat < v_b - c_kun then continue; end if;
    perform public.t2_outbox_yoz(r.kompaniya_id, 'yuk.kechikdi', 't2_yb_yuk', r.id, jsonb_build_object('yuk_id', r.id, 'nomi', left(r.nom, 120), 'holat', r.holat, 'muddat', r.muddat),
      null, md5('yuk-kech:' || r.id || ':' || r.muddat)::uuid, r.b_obyekt_id, null,
      case when r.tk is null or r.tk = r.kompaniya_id then array[r.kompaniya_id] else array[r.kompaniya_id, r.tk] end, array_remove(array[r.tf], null));
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'hodisa', v_n, 'bugun', v_b);
end $function$;
comment on function public.t2_yetkazish_kechikish_v1(date) is 'Muddati oxirgi 7 kunda o''tgan so''rov, buyurtma va yuk bo''yicha bir martadan t2_outbox hodisasi. Kunlik (pg_cron).';

insert into public.t2_outbox_mavzu_ruxsat (mavzu_naqsh, ruxsatlar, izoh) values
  ('taminot.kechikdi', array['procurement.write', 'warehouse.receive'], 'so''rov muddati o''tdi: ta''minotchi va qabul qiluvchi'),
  ('buyurtma.kechikdi', array['procurement.write', 'warehouse.receive'], 'buyurtma yetkazish sanasi o''tdi: xaridor'),
  ('buyurtma.topshirish_kechikdi', array['supply.fulfil'], 'buyurtma yetkazish sanasi o''tdi: yetkazuvchi')
on conflict (mavzu_naqsh) do nothing;   -- 'yuk.kechikdi' — mavjud 'yuk.%' qatori

-- Bildirishnoma sozlamasida yangi guruh: odam yetkazish xabarlarini o'chirib qo'ya oladi (frontend/src/lib/bildirishnoma-sozlama.ts bilan bir xil).
create or replace function public._t2_bildirishnoma_guruhlar_v1() returns text[]
language sql immutable parallel safe set search_path = pg_catalog as $$ select array['hujjat','akt','tomon','chizma','narx','bitim','hse','darvoza','yetkazish'] $$;
revoke all on function public._t2_bildirishnoma_guruhlar_v1() from public, anon, authenticated;

do $cron$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise warning 'pg_cron yoqilmagan — t2-yetkazish-kechikish-kunlik yaratilmadi; tashqi scheduler public.t2_yetkazish_kechikish_v1() ni chaqirishi kerak';
    return;
  end if;
  if exists (select 1 from cron.job where jobname = 't2-yetkazish-kechikish-kunlik') then perform cron.unschedule('t2-yetkazish-kechikish-kunlik'); end if;
  perform cron.schedule('t2-yetkazish-kechikish-kunlik', '10 3 * * *', 'select public.t2_yetkazish_kechikish_v1()');
end $cron$;

-- ===================================================================== 7. Grantlar
do $grant$ declare f text; begin
  foreach f in array array['t2_yetkazuvchiga_qaytar_v1(bigint,bigint,bigint,jsonb,uuid)', 't2_yetkazuvchi_qaytarish_royxat_v1(bigint,bigint,bigint)',
    't2_ombor_zayavka_keldi_v1(bigint,bigint,bigint,bigint,bigint)', 't2_yetkazish_kechikish_v1(date)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $grant$;
revoke all on function public._t2_qaytarish_kirim_qoriq_trg() from public, anon, authenticated;
revoke all on function public._t2_sklad_qaytarilgan_v1(bigint) from public, anon, authenticated;
revoke all on function public._t2_qarz_asos_qaytar_v1(bigint, bigint, bigint, bigint, numeric, numeric, numeric, text, date, text, uuid) from public, anon, authenticated;
revoke all on function public._t2_qaytarish_narx_trg() from public, anon, authenticated;

-- ===================================================================== 8. Rad qarori: sifat qarori egasi (quality.decide) ham yozadi
-- Yamalgan (jonli ta'rifdan, langar aynan 1 marta): t2_sklad_kirish_nazorat_yoz_v1, t2_sklad_kirish_nazorat_yop_v1. Faqat ruxsat sharti: document.write talabi quality.decide egasidan so'ralmaydi.
-- 20270303210800 oldin ham, keyin ham qo'llanishi mumkin: uning soha tekshiruvi (bo'lsa) shart ichida qoladi, langari o'zgarmaydi.
do $yama$
declare f regprocedure; d text; v_shart text;
  c_langar constant text := $s$perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');$s$;
  c_soha constant text := $s$ perform public._t2_yozuv_soha_talab_v1(p_kompaniya_id, p_actor_id, 'kirish_nazorati');$s$;
  c_bosh constant text := $s$if not coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide'), false) then $s$;
begin
  foreach f in array array['public.t2_sklad_kirish_nazorat_yoz_v1(bigint,bigint,bigint,bigint,bigint,bigint,bigint,jsonb,uuid)'::regprocedure,
    'public.t2_sklad_kirish_nazorat_yop_v1(bigint,bigint,bigint,text,text,uuid)'::regprocedure] loop
    d := pg_get_functiondef(f);
    if position(c_bosh in d) > 0 then continue; end if;
    if (length(d) - length(replace(d, c_langar, ''))) / length(c_langar) <> 1 then raise exception '20270303132000: % ruxsat sharti kutilgandek emas', f; end if;
    v_shart := case when position(c_langar || c_soha in d) > 0 then c_langar || c_soha else c_langar end;
    execute replace(d, v_shart, c_bosh || v_shart || ' end if;');
  end loop;
end $yama$;
-- ===================================================================== 9. Yopiq oydan qaytarish: minus kirimni boshqa o'quvchilar to'g'ri ko'rsin
-- Yig'indilar (qoldiq, xarajat, so'rov) minusni o'zi hisoblaydi. Bu yerda faqat ro'yxat va narx o'quvchilari: MJSH tasdig'i navbati, oxirgi narx, narx tarixi va partiya izi
-- qaytarishni «yangi kirim» deb olmasin; so'rov yig'indilari joriy oyga yozib qaytarilganini ayirsin. Matn jonli ta'rifda aynan kutilgancha uchramasa — to'xtaydi.
do $yopiq$
declare r record; f oid; d text; k int;
begin
  for r in select * from (values
    ('t2_sklad_kirish_nazorat_yoz_v1', $a$where sklad_harakat_id = h.id and holat <> 'bekor';$a$, $a$where sklad_harakat_id = h.id and holat <> 'bekor' and not exists (select 1 from public.t2_yetkazuvchi_qaytarish yq where yq.nazorat_id = t2_sklad_kirish_nazorat.id);$a$, 1),
    ('t2_sklad_kirish_nazorat_yoz_v1', $a$x.birligi, x.obyomi into h from$a$, $a$x.birligi, x.obyomi - public._t2_sklad_qaytarilgan_v1(x.id) as obyomi into h from$a$, 1),
    ('t2_sklad_navbatim_v1', $a$and h.sana > current_date - 60$a$, $a$and h.sana > current_date - 60 and h.obyomi > 0$a$, 1),
    ('t2_sklad_mjsh_holat_v1', $a$and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol'$a$, $a$and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol' and h.obyomi > 0$a$, 2),
    ('_t2_pul_material_v1', $a$case when h.operatsiya = 'prixod' then h.narx end as narx,$a$, $a$case when h.operatsiya = 'prixod' and h.obyomi > 0 then h.narx end as narx,$a$, 1),
    ('_t2_pul_material_v1', $a$h.operatsiya = 'prixod' and h.narx is null as narxsiz$a$, $a$h.operatsiya = 'prixod' and h.obyomi > 0 and h.narx is null as narxsiz$a$, 1),
    ('t2_sklad_partiya_izi_v1', $a$select h.* from public.t2_sklad_harakat h
$a$, $a$select nx.* from public.t2_sklad_harakat h cross join lateral jsonb_populate_record(h, jsonb_build_object('obyomi', h.obyomi - public._t2_sklad_qaytarilgan_v1(h.id))) nx
$a$, 1),
    ('t2_sklad_partiya_izi_v1', $a$and h.operatsiya in ('prixod', 'rasxod')$a$, $a$and h.operatsiya in ('prixod', 'rasxod') and h.obyomi > 0$a$, 1),
    ('t2_pul_narx_tarixi_v1', $a$h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol' and h.sana is not null$a$, $a$h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol' and h.obyomi > 0 and h.sana is not null$a$, 1),
    ('_t2_narx_nazorat_kirim_v1', $a$h.operatsiya = 'prixod' and h.sana is not null$a$, $a$h.operatsiya = 'prixod' and h.obyomi > 0 and h.sana is not null$a$, 1),
    ('_t2_nashr_manba_holat_v2', $a$and h.holat = 'faol' and h.operatsiya = c.operatsiya and h.sana is not distinct from c.sana$a$, $a$and h.holat = 'faol' and h.operatsiya = c.operatsiya and h.obyomi > 0 and h.sana is not distinct from c.sana$a$, 1),
    ('t2_ombor_zayavka_qaytar_v1', $a$select coalesce(sum(x.obyomi), 0) into v_sof$a$, $a$select coalesce(sum(x.obyomi - public._t2_sklad_qaytarilgan_v1(x.id)), 0) into v_sof$a$, 1),
    ('t2_zayavka_xarid_storno_v1', $a$(select sum(q.obyomi) from public.t2_zayavka_xarid y$a$, $a$(select sum(q.obyomi - public._t2_sklad_qaytarilgan_v1(q.id)) from public.t2_zayavka_xarid y$a$, 1),
    ('t2_zayavka_xarid_storno_v1', $a$(select sum(m.obyomi) from public.t2_sklad_harakat m$a$, $a$(select sum(m.obyomi - public._t2_sklad_qaytarilgan_v1(m.id)) from public.t2_sklad_harakat m$a$, 1),
    -- Partiyaning qaytarilgani o'sha partiyadan ayriladi (qoldiq o'z narxida), M-29 o'rtacha narxi ham qaytarish sanasidan keyin qolgani bo'yicha.
    ('_t2_sklad_obyekt_zaxira_v1', $a$h.birligi, h.obyomi, coalesce(nullif(h.narx, 0), kn.narx) as narx,$a$, $a$h.birligi, h.obyomi - case when h.operatsiya = 'prixod' then public._t2_sklad_qaytarilgan_v1(h.id) else 0 end as obyomi, coalesce(nullif(h.narx, 0), kn.narx) as narx,$a$, 1),
    ('_t2_sklad_obyekt_zaxira_v1', $a$and (h.obyekt_id is null or h.obyekt_id = any (ob.ids))
  ), oz as ($a$, $a$and (h.obyekt_id is null or h.obyekt_id = any (ob.ids)) and not exists (select 1 from public.t2_yetkazuvchi_qaytarish yq where yq.qaytarish_harakat_id = h.id)
  ), oz as ($a$, 1),
    ('t2_pul_qotgan_v1', $a$h.birligi, h.obyomi, coalesce(nullif(h.narx, 0), nk.narx) as narx,$a$, $a$h.birligi, h.obyomi - case when h.operatsiya = 'prixod' then public._t2_sklad_qaytarilgan_v1(h.id) else 0 end as obyomi, coalesce(nullif(h.narx, 0), nk.narx) as narx,$a$, 1),
    ('t2_pul_qotgan_v1', $a$and (h.obyekt_id is null or h.obyekt_id = any (v_ob))
  ), q as ($a$, $a$and (h.obyekt_id is null or h.obyekt_id = any (v_ob)) and not exists (select 1 from public.t2_yetkazuvchi_qaytarish yq where yq.qaytarish_harakat_id = h.id)
  ), q as ($a$, 1),
    ('_t2_bux_m29_hisobla', $a$p.sana, p.obyomi, p.narx
$a$, $a$p.sana, p.obyomi, case when p.obyomi < 0 then (select a.narx from public.t2_sklad_harakat a where a.id = p.c11_juft_id) else p.narx end as narx
$a$, 1),
    ('_t2_bux_m29_hisobla', $a$and p.narx is not null and p.obyomi is not null and p.obyomi > 0$a$, $a$and p.obyomi is not null and p.obyomi <> 0 and case when p.obyomi < 0 then (select a.narx from public.t2_sklad_harakat a where a.id = p.c11_juft_id) else p.narx end is not null$a$, 1)
  ) as t(fn, eski, yangi, soni) loop
    select p.oid into strict f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    d := pg_get_functiondef(f);
    if position(r.yangi in d) > 0 then continue; end if;
    k := (length(d) - length(replace(d, r.eski, ''))) / length(r.eski);
    if k <> r.soni then raise exception '20270303132000: % matni kutilgandek emas (% marta)', r.fn, k; end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $yopiq$;
notify pgrst, 'reload schema';
commit;
