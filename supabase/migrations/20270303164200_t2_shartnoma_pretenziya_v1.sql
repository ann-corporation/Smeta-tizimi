-- PRETENZIYA-R9: shartnoma bo'yicha pretenziyalar (da'vo xatlari) reestri: biz bergan va bizga kelgan, javob muddati, javob, summa, dalillar.
-- QO'LLANMAGAN: egasi tasdig'i kerak.
--
-- Sabab: pretenziya faqat xat shabloni edi (lib/shartnoma-shablon): qayd, muddat, javob, summa va dalil saqlanmasdi.
--   t2_tomon_murojaat / t2_xat mos emas: ular faqat tizimdagi IKKI kompaniya orasida (faol aloqa) va yozilishi bilan qarshi tomonga ko'rinadi;
--   pretenziya esa shartnomaning istalgan tomoniga (tizimda yo'q bo'lsa ham) beriladigan ichki yuridik qayd va qoralama bo'lib turadi.
-- ADDITIV: 3 jadval + 7 RPC + 7 ichki yordamchi. Qayta ta'riflangan mavjud funksiya BITTA: t2_hujjat_eslatma_v1 (20261127000000 tanasi + bitta qator:
--   pretenziya javob muddati). Mavjud mavzular (hujjat.muddat_yaqin / hujjat.muddat_otdi) qayta ishlatiladi, yangi cron yo'q.
--
-- Qoidalar:
--   * summa QO'LDA kiritiladi va asosi (matn) bilan saqlanadi; tizim penya/jarima HISOBLAMAYDI. NULL = noma'lum, 0 emas. Hech qaysi hisob, qarz, to'lov yoki
--     provodkaga o'tmaydi. Jami faqat ma'lum summalar, noma'lumlari alohida sanaladi; yo'nalish va holat bo'yicha alohida;
--   * har summa bilan QQS belgisi saqlanadi (talab_qqs, qabul_qqs: 'bilan' | 'siz') - majburiy, sukut yo'q. Belgisi har xil summalar bir-biriga QO'SHILMAYDI,
--     solishtirilmaydi (tan olingan <= talab faqat belgilar bir xil bo'lsa) va biridan ikkinchisiga o'tkazilmaydi;
--   * pul maydonlari faqat financial.read bilan qaytadi, faqat financial.write bilan (alohida RPC) yoziladi; auditga summa qiymati yozilmaydi;
--   * O'QISH: pretenziya yozadigan odam YOKI financial.read (_t2_shartnoma_pretenziya_oqiy). document.read yetmaydi: u usta, brigadir, omborchi, mexanik kabi rollarda ham bor,
--     pretenziya matnida esa odatda summa va nizo mazmuni yoziladi. Shu sababli mas'ul ham shunday odam bo'ladi, umumiy auditga esa matn va sabab yozilmaydi (tarixda bor);
--   * yozish (_t2_shartnoma_pretenziya_yozadi) - document.write VA (project.write | financial.write | yurist roli). document.write ning o'zi yetmaydi: u laborant, ekspert,
--     loyihachi va mehnat muhofazasida ham bor. Qoida shartnoma yozish sohasi (_t2_yozuv_soha_v1, 20270303210800) bilan bir xil; u keyin keladi, shuning uchun bu yerda alohida;
--      To'xtalish va foto - fakt.read, akt - f2.read bor odam biriktiradi;
--     biriktirilgan dalilning PULSIZ tavsifi pretenziyani ko'ra oladigan odamga ko'rinadi;
--   * OBYEKT DOIRASI (_t2_topshiriq_doira = _t2_obyekt_doira_ok, obyektsiz - ochiq): ruxsati ayrim obyektlar bilan cheklangan odam boshqa obyektga oid pretenziyani
--     ko'rmaydi va yozmaydi (DOIRA_YOQ; ro'yxatda faqat soni aytiladi). Obyektsiz (butun shartnoma bo'yicha) pretenziya mavjud shartnoma RPC lari kabi - a'zolik va
--     ruxsat bilan. Dalil har doim O'Z obyekti bo'yicha: yopiq obyekt yozuvini biriktirib, olib yoki ko'rib bo'lmaydi - «boshqa obyekt» deb belgilanadi;
--   * bekor qilingan shartnomaga YANGI pretenziya yozilmaydi, lekin undagi ochiq pretenziya ishlayveradi (tuzatish, javob, dalil, yopish);
--   * javob muddatini foydalanuvchi yozadi (qonuniy muddat o'ylab topilmaydi; shartnomada saqlanadigan pretenziya muddati ustuni yo'q);
--   * holat: qoralama -> ochiq -> javob_berildi -> yopildi; bekor. Kelgan pretenziya darhol ochiq. Qoralamadan keyingi tuzatish - sabab bilan, tarix o'chmaydi;
--   * hech narsa yuborilmaydi: «topshir» - odam o'zi topshirganini qayd qilishi;
--   * qarshi tomon - shartnomaning mavjud tomoni (nom, rol, INN nusxasi: tomonlar ro'yxati saqlashda qayta yoziladi, id si turg'un emas).
-- Funksiya nomida narx/tolov/f2 yo'q: shlyuzning umumiy tasnifi (dataPermission) document.read; sb.ts ustiga yuqoridagi o'qish qoidasini qo'shadi (_shared/pretenziya-yuk.ts); yozish - write-command-policy.ts dagi aniq capability.
-- Hajm: qator ~1 KB, dalil ~100 B, tarix ~300 B; shartnomaga bir necha qator. Backfill yo'q. versiya: texnik - t2_qator o'qilmaydi.
-- Migratsiyada o'z begin/commit YO'Q (ijrochi tranzaksiyada qo'llaydi).

do $pre$ begin
  if to_regprocedure('public._t2_topshiriq_doira(bigint,bigint,bigint)') is null then raise exception '20270303164200: avval 20261108600000 qo''llanishi kerak'; end if;
end $pre$;

create table if not exists public.t2_shartnoma_pretenziya (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  shartnoma_id bigint not null references public.t2_shartnoma(id) on delete cascade,
  obyekt_id bigint references public.t2_obyekt(id) on delete set null,
  yonalish text not null check (yonalish in ('bizdan', 'bizga')),
  mavzu text not null check (mavzu in ('kechikish', 'sifat', 'tolov_kechikishi', 'yetkazib_bermaslik', 'boshqa')),
  tomon_nom text not null check (length(btrim(tomon_nom)) between 1 and 300),
  tomon_rol text,
  tomon_inn text,
  kontragent_id bigint references public.t2_kontragent(id) on delete set null,
  raqam text check (raqam is null or length(raqam) <= 60),
  matn text not null check (length(btrim(matn)) between 3 and 4000),
  talab text check (talab is null or length(talab) <= 2000),
  sana date,                                    -- topshirilgan (bizdan) / kelgan (bizga) sana
  javob_muddati date,
  holat text not null default 'qoralama' check (holat in ('qoralama', 'ochiq', 'javob_berildi', 'yopildi', 'bekor')),
  javob_natija text check (javob_natija in ('toliq', 'qisman', 'rad')),
  javob_sana date,
  javob_matn text check (javob_matn is null or length(javob_matn) <= 4000),
  xat_document_id bigint references public.t2_document_registry(id) on delete set null,
  javob_document_id bigint references public.t2_document_registry(id) on delete set null,
  masul_id bigint references public.t2_foydalanuvchi(id) on delete set null,
  talab_summa numeric check (talab_summa is null or talab_summa > 0),
  talab_qqs text check (talab_qqs in ('bilan', 'siz')),            -- kiritilgan summa QQS bilanmi yoki QQS siz
  talab_asos text check (talab_asos is null or length(btrim(talab_asos)) between 3 and 500),
  qabul_summa numeric check (qabul_summa is null or qabul_summa > 0),
  qabul_qqs text check (qabul_qqs in ('bilan', 'siz')),
  qabul_asos text check (qabul_asos is null or length(btrim(qabul_asos)) between 3 and 500),
  actor_id bigint not null,
  versiya integer not null default 1,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now(),
  constraint t2_shartnoma_pretenziya_qoralama_ck check (holat <> 'qoralama' or (yonalish = 'bizdan' and sana is null)),
  constraint t2_shartnoma_pretenziya_sana_ck check (holat not in ('ochiq', 'javob_berildi', 'yopildi') or sana is not null),
  constraint t2_shartnoma_pretenziya_muddat_ck check (javob_muddati is null or sana is null or javob_muddati >= sana),
  constraint t2_shartnoma_pretenziya_javob_ck check ((javob_natija is null) = (javob_sana is null) and (holat <> 'javob_berildi' or javob_natija is not null)
    and (javob_sana is null or javob_sana >= sana)),
  constraint t2_shartnoma_pretenziya_asos_ck check ((talab_summa is null) = (talab_asos is null) and (qabul_summa is null) = (qabul_asos is null)),
  constraint t2_shartnoma_pretenziya_qqs_ck check ((talab_summa is null) = (talab_qqs is null) and (qabul_summa is null) = (qabul_qqs is null)),
  constraint t2_shartnoma_pretenziya_qabul_ck check (qabul_summa is null or (javob_natija is not null and javob_natija <> 'rad'))
);
create index if not exists t2_shartnoma_pretenziya_sh_idx on public.t2_shartnoma_pretenziya (shartnoma_id, id desc);
create index if not exists t2_shartnoma_pretenziya_muddat_idx on public.t2_shartnoma_pretenziya (kompaniya_id, javob_muddati) where holat = 'ochiq';
alter table public.t2_shartnoma_pretenziya enable row level security;
revoke all on public.t2_shartnoma_pretenziya from public, anon, authenticated, service_role;
grant select on public.t2_shartnoma_pretenziya to service_role;   -- yozish faqat quyidagi funksiyalar orqali (Supabase sukut huquqi ALL beradi)
comment on table public.t2_shartnoma_pretenziya is
  'Shartnoma bo''yicha pretenziya (da''vo) qaydi. Summa qo''lda, asosi bilan; NULL = noma''lum; qarz/buxgalteriyaga o''tmaydi. Yozish: t2_shartnoma_pretenziya_*_v1.';

create table if not exists public.t2_shartnoma_pretenziya_dalil (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  pretenziya_id bigint not null references public.t2_shartnoma_pretenziya(id) on delete cascade,
  tur text not null check (tur in ('prostoy', 'akt', 'sub_akt', 'murojaat', 'foto', 'hujjat')),
  manba_id bigint not null check (manba_id > 0),
  holat text not null default 'faol' check (holat in ('faol', 'olindi')),
  actor_id bigint not null,
  yaratildi timestamptz not null default now()
);
create unique index if not exists t2_shartnoma_pretenziya_dalil_uq on public.t2_shartnoma_pretenziya_dalil (pretenziya_id, tur, manba_id) where holat = 'faol';
alter table public.t2_shartnoma_pretenziya_dalil enable row level security;
revoke all on public.t2_shartnoma_pretenziya_dalil from public, anon, authenticated, service_role;
grant select on public.t2_shartnoma_pretenziya_dalil to service_role;
comment on table public.t2_shartnoma_pretenziya_dalil is
  'Pretenziya dalillari: mavjud yozuvga ko''rsatgich (nusxa emas): t2_maydon_prostoy, t2_akt, t2_sub_akt, t2_tomon_murojaat, t2_foto_dalil, t2_document_registry (shartnomaga bog''langan).';

create table if not exists public.t2_shartnoma_pretenziya_tarix (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  pretenziya_id bigint not null references public.t2_shartnoma_pretenziya(id) on delete cascade,
  amal text not null check (amal in ('yaratildi', 'tuzatildi', 'topshirildi', 'javob', 'yopildi', 'qayta_ochildi', 'bekor', 'talab_summa', 'qabul_summa', 'dalil')),
  ozgarish jsonb,
  sabab text check (sabab is null or length(sabab) <= 500),
  actor_id bigint not null,
  yaratildi timestamptz not null default now()
);
create index if not exists t2_shartnoma_pretenziya_tarix_idx on public.t2_shartnoma_pretenziya_tarix (pretenziya_id, id desc);
alter table public.t2_shartnoma_pretenziya_tarix enable row level security;
revoke all on public.t2_shartnoma_pretenziya_tarix from public, anon, authenticated, service_role;
grant select on public.t2_shartnoma_pretenziya_tarix to service_role;
comment on table public.t2_shartnoma_pretenziya_tarix is
  'Pretenziya tarixi (faqat qo''shiladi). talab_summa / qabul_summa qatorlarining ozgarish va sabab maydoni pul: faqat financial.read bilan qaytadi.';

-- ───────────── Ichki yordamchilar ─────────────
-- Pretenziyani kim o'qiy oladi: hujjat yozadigan yoki moliyani ko'radigan a'zo.
create or replace function public._t2_shartnoma_pretenziya_yozadi(p_kompaniya_id bigint, p_actor_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write') and (
      public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'project.write') or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.write')
      or exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' and a.rol = 'yurist')), false)
$$;
create or replace function public._t2_shartnoma_pretenziya_oqiy(p_kompaniya_id bigint, p_actor_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public._t2_shartnoma_pretenziya_yozadi(p_kompaniya_id, p_actor_id) or public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read'), false)
$$;

-- Takror operatsiya: NULL - yangi; aks holda oldingi natija yoki OPERATION_ID_BAND (boshqa odam, amal, yozuv yoki kompaniyaning operation_id si; doirasi toraygan odamga ham).
create or replace function public._t2_shartnoma_pretenziya_takror(p_operation_id uuid, p_actor_id bigint, p_kompaniya_id bigint, p_command text, p_bog jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_log public.t2_onboarding_command_log%rowtype;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_shartnoma_pretenziya:' || p_operation_id, 0));
  select * into v_log from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if not found then return null; end if;
  if v_log.command <> p_command or v_log.actor_id is distinct from p_actor_id or not coalesce(v_log.natija @> p_bog, false)
     or not exists (select 1 from public.t2_shartnoma_pretenziya p where p.id::text = v_log.natija->>'id' and p.kompaniya_id = p_kompaniya_id
                       and public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, p.obyekt_id)) then
    return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND');
  end if;
  return v_log.natija;
end $$;

-- Shartnomaning faol obyektlari (asosiy va qo'shimcha bog').
create or replace function public._t2_shartnoma_pretenziya_obyektlar(p_shartnoma_id bigint)
returns bigint[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct x.obyekt_id), '{}'::bigint[]) from (
    select b.obyekt_id from public.t2_shartnoma_bog b where b.shartnoma_id = p_shartnoma_id and b.holat = 'faol'
    union all
    select b.obyekt_id from public.t2_shartnoma_qoshimcha_bog b where b.shartnoma_id = p_shartnoma_id and b.holat = 'faol') x
$$;

-- Dalil yozuvining O'Z obyekti (doira shu bo'yicha tekshiriladi). NULL - obyektsiz (shartnoma hujjati, obyektsiz remark) yoki yozuv yo'q.
create or replace function public._t2_shartnoma_pretenziya_dalil_obyekt(p_tur text, p_manba_id bigint)
returns bigint language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v bigint;
begin
  if p_tur = 'prostoy' then select x.obyekt_id into v from public.t2_maydon_prostoy x where x.id = p_manba_id;
  elsif p_tur = 'akt' then select x.obyekt_id into v from public.t2_akt x where x.id = p_manba_id;
  elsif p_tur = 'sub_akt' then select x.obyekt_id into v from public.t2_sub_akt x where x.id = p_manba_id;
  elsif p_tur = 'murojaat' then select x.obyekt_id into v from public.t2_tomon_murojaat x where x.id = p_manba_id;
  elsif p_tur = 'foto' then select x.obyekt_id into v from public.t2_foto_dalil x where x.id = p_manba_id; end if;
  return v;
end $$;

-- Dalil yaroqliligi: NULL - yaroqli, aks holda xato kodi. Ruxsat ham shu yerda: o'zi ko'ra olmaydigan yozuvni biriktirib bo'lmaydi.
create or replace function public._t2_shartnoma_pretenziya_dalil_xato(p_kompaniya_id bigint, p_actor_id bigint, p_shartnoma_id bigint, p_obyekt_id bigint, p_tur text, p_manba_id bigint)
returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_ob bigint[] := case when p_obyekt_id is not null then array[p_obyekt_id] else public._t2_shartnoma_pretenziya_obyektlar(p_shartnoma_id) end; v_bor boolean := false;
begin
  if p_tur is null or p_tur not in ('prostoy', 'akt', 'sub_akt', 'murojaat', 'foto', 'hujjat') or p_manba_id is null or p_manba_id <= 0 then return 'DALIL_NOTOGRI'; end if;
  if p_tur in ('prostoy', 'foto') and not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'fakt.read') then return 'DALIL_RUXSAT_YOQ'; end if;
  if p_tur in ('akt', 'sub_akt') and not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'f2.read') then return 'DALIL_RUXSAT_YOQ'; end if;
  if p_tur = 'prostoy' then
    select exists (select 1 from public.t2_maydon_prostoy p where p.id = p_manba_id and p.kompaniya_id = p_kompaniya_id and p.holat = 'faol' and p.obyekt_id = any (v_ob)) into v_bor;
  elsif p_tur = 'akt' then
    -- Shartnomani aniqlash t2_qarz_svod_v1 / to'lov zanjiridagi bilan bir xil.
    select exists (select 1 from public.t2_akt a join public.t2_obyekt o on o.id = a.obyekt_id
                    where a.id = p_manba_id and a.tur = 'f2' and a.holat = 'tasdiqlangan' and o.kompaniya_id = p_kompaniya_id
                      and (a.kompaniya_id = p_kompaniya_id or a.kompaniya_id is null) and (p_obyekt_id is null or a.obyekt_id = p_obyekt_id)
                      and coalesce(a.shartnoma_id, (select b.shartnoma_id from public.t2_shartnoma_bog b where b.obyekt_id = a.obyekt_id and b.holat = 'faol'
                                                     order by b.shartnoma_id limit 1)) = p_shartnoma_id) into v_bor;
  elsif p_tur = 'sub_akt' then
    select exists (select 1 from public.t2_sub_akt s where s.id = p_manba_id and s.kompaniya_id = p_kompaniya_id and s.holat = 'qabul'
                      and (p_obyekt_id is null or s.obyekt_id = p_obyekt_id)
                      and exists (select 1 from public.t2_sub_akt_qator l join public.t2_sub_topshiriq t on t.id = l.topshiriq_id
                                   where l.sub_akt_id = s.id and t.shartnoma_id = p_shartnoma_id)) into v_bor;
  elsif p_tur = 'murojaat' then
    select exists (select 1 from public.t2_tomon_murojaat m where m.id = p_manba_id and m.holat <> 'bekor'
                      and p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id) and (m.obyekt_id is null or m.obyekt_id = any (v_ob))) into v_bor;
  elsif p_tur = 'foto' then
    select exists (select 1 from public.t2_foto_dalil f where f.id = p_manba_id and f.kompaniya_id = p_kompaniya_id and f.holat = 'faol' and f.obyekt_id = any (v_ob)) into v_bor;
  else
    select exists (select 1 from public.t2_shartnoma_hujjat h where h.document_id = p_manba_id and h.shartnoma_id = p_shartnoma_id
                      and h.kompaniya_id = p_kompaniya_id and h.holat = 'faol') into v_bor;
  end if;
  if v_bor and not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, public._t2_shartnoma_pretenziya_dalil_obyekt(p_tur, p_manba_id)) then return 'DALIL_DOIRA_YOQ'; end if;
  return case when v_bor then null else 'DALIL_TOPILMADI' end;
end $$;

-- Dalil tavsifi - PULSIZ (summa hech qachon qaytmaydi). Yozuv yo'q bo'lsa NULL.
create or replace function public._t2_shartnoma_pretenziya_dalil_malumot(p_kompaniya_id bigint, p_shartnoma_id bigint, p_tur text, p_manba_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if p_tur = 'prostoy' then
    select jsonb_build_object('sana', p.sana, 'soat', p.soat, 'sabab', p.sabab, 'javobgar', p.javobgar, 'obyekt', o.nom, 'amalda', p.holat = 'faol') into v
      from public.t2_maydon_prostoy p join public.t2_obyekt o on o.id = p.obyekt_id where p.id = p_manba_id and p.kompaniya_id = p_kompaniya_id;
  elsif p_tur = 'akt' then
    select jsonb_build_object('raqam', a.raqam, 'oy', a.oy, 'sana', a.sana, 'obyekt', o.nom, 'amalda', a.holat = 'tasdiqlangan') into v
      from public.t2_akt a join public.t2_obyekt o on o.id = a.obyekt_id where a.id = p_manba_id and o.kompaniya_id = p_kompaniya_id;
  elsif p_tur = 'sub_akt' then
    select jsonb_build_object('raqam', s.raqam, 'oy', s.oy, 'obyekt', o.nom, 'amalda', s.holat = 'qabul') into v
      from public.t2_sub_akt s join public.t2_obyekt o on o.id = s.obyekt_id where s.id = p_manba_id and s.kompaniya_id = p_kompaniya_id;
  elsif p_tur = 'murojaat' then
    select jsonb_build_object('turi', t.nom, 'turi_ru', t.nom_ru, 'sarlavha', m.sarlavha, 'sana', (m.yaratildi at time zone 'Asia/Tashkent')::date, 'muddat', m.muddat,
             'murojaat_holat', m.holat, 'obyekt', (select o.nom from public.t2_obyekt o where o.id = m.obyekt_id), 'amalda', m.holat <> 'bekor') into v
      from public.t2_tomon_murojaat m left join public.t2_tomon_murojaat_turi t on t.kalit = m.turi
     where m.id = p_manba_id and p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id);
  elsif p_tur = 'foto' then
    select jsonb_build_object('document_id', f.document_id, 'sana', f.sana, 'razdel', f.razdel_nom, 'izoh', f.izoh, 'obyekt', o.nom, 'amalda', f.holat = 'faol') into v
      from public.t2_foto_dalil f join public.t2_obyekt o on o.id = f.obyekt_id where f.id = p_manba_id and f.kompaniya_id = p_kompaniya_id;
  elsif p_tur = 'hujjat' then
    select jsonb_build_object('document_id', d.id, 'fayl', d.original_filename, 'sana', (d.created_at at time zone 'Asia/Tashkent')::date, 'amalda', exists (
             select 1 from public.t2_shartnoma_hujjat h where h.document_id = d.id and h.shartnoma_id = p_shartnoma_id and h.holat = 'faol')) into v
      from public.t2_document_registry d where d.id = p_manba_id and d.kompaniya_id = p_kompaniya_id;
  end if;
  return v;
end $$;

-- Javob muddati yaqin/o'tgan ochiq pretenziyalar -> mavjud mavzular (hujjat.muddat_yaqin / hujjat.muddat_otdi). Kuniga bir marta (operation_id = md5).
-- Oluvchi: kompaniya rahbariyati (outbox qoidasi) + mas'ul (hali a'zo va pretenziyani o'qiy olsa). Payload da pul va matn yo'q: faqat raqamlar (id) va muddat.
create or replace function public._t2_shartnoma_pretenziya_eslatma(p_kun_oldin integer)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; v_n integer := 0; v_mavzu text; v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
begin
  for r in select p.id, p.kompaniya_id, p.shartnoma_id, p.obyekt_id, p.javob_muddati,
                  (select z.foydalanuvchi_id from public.t2_azolik z where z.kompaniya_id = p.kompaniya_id and z.foydalanuvchi_id = p.masul_id and z.holat = 'faol'
                      and public._t2_shartnoma_pretenziya_oqiy(p.kompaniya_id, p.masul_id) limit 1) as masul
             from public.t2_shartnoma_pretenziya p
            where p.holat = 'ochiq' and p.javob_muddati is not null and p.javob_muddati <= v_bugun + p_kun_oldin and p.javob_muddati >= v_bugun - 30 loop
    v_mavzu := case when r.javob_muddati < v_bugun then 'hujjat.muddat_otdi' else 'hujjat.muddat_yaqin' end;
    perform public.t2_outbox_yoz(r.kompaniya_id, v_mavzu, 't2_shartnoma_pretenziya', r.id,
      jsonb_build_object('pretenziya_id', r.id, 'shartnoma_id', r.shartnoma_id, 'muddat', r.javob_muddati), null,
      md5('pre:' || r.id || ':' || v_mavzu || ':' || v_bugun)::uuid, r.obyekt_id, null, array[r.kompaniya_id],
      case when r.masul is null then '{}'::bigint[] else array[r.masul] end);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- ───────────── 1. Yaratish / tuzatish ─────────────
-- p_malumot: yonalish (faqat yaratishda), obyekt_id, mavzu, tomon_nom, tomon_rol, raqam, matn, talab, sana (faqat kelgan / topshirilganda), javob_muddati, masul_id, xat_document_id.
-- Tahrirda shakl TO'LIQ yuboriladi (yo'q kalit = bo'sh). p_dalillar: [{tur, id}] faqat yaratishda. Pul kalitlari rad etiladi (alohida RPC).
create or replace function public.t2_shartnoma_pretenziya_saqla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_id bigint, p_shartnoma_id bigint, p_malumot jsonb,
  p_dalillar jsonb, p_sabab text, p_kutilgan_versiya integer, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb; v_res jsonb; v_e public.t2_shartnoma_pretenziya%rowtype; v_n public.t2_shartnoma_pretenziya%rowtype; v_t public.t2_shartnoma_tomon%rowtype;
  v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_sabab text := nullif(btrim(coalesce(p_sabab, '')), ''); v_ozg jsonb; d jsonb; v_kod text; v_soni integer := 0;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  if not public._t2_shartnoma_pretenziya_yozadi(p_kompaniya_id, p_actor_id) then raise exception 'PERMISSION_DENIED: pretenziya' using errcode = '42501'; end if;
  v_prev := public._t2_shartnoma_pretenziya_takror(p_operation_id, p_actor_id, p_kompaniya_id, 'shartnoma_pretenziya_saqla_v1',
    case when p_id is null then jsonb_build_object('shartnoma_id', p_shartnoma_id, 'yangi', true) else jsonb_build_object('id', p_id, 'yangi', false) end);
  if v_prev is not null then return v_prev; end if;
  if p_malumot is null or jsonb_typeof(p_malumot) <> 'object' then return jsonb_build_object('ok', false, 'code', 'MALUMOT_NOTOGRI'); end if;
  if p_malumot ?| array['talab_summa', 'qabul_summa', 'talab_qqs', 'qabul_qqs', 'talab_asos', 'qabul_asos'] then return jsonb_build_object('ok', false, 'code', 'SUMMA_ALOHIDA'); end if;
  if length(coalesce(v_sabab, '')) > 500 then return jsonb_build_object('ok', false, 'code', 'MATN_UZUN'); end if;

  if p_id is null then
    if not exists (select 1 from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_NOT_FOUND'); end if;
    if exists (select 1 from public.t2_shartnoma s where s.id = p_shartnoma_id and s.holat = 'bekor') then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_BEKOR'); end if;
    if coalesce(p_malumot->>'yonalish', '') not in ('bizdan', 'bizga') then return jsonb_build_object('ok', false, 'code', 'YONALISH_KERAK'); end if;
    v_n.shartnoma_id := p_shartnoma_id; v_n.yonalish := p_malumot->>'yonalish'; v_n.holat := case when p_malumot->>'yonalish' = 'bizdan' then 'qoralama' else 'ochiq' end;
  else
    select * into v_e from public.t2_shartnoma_pretenziya where id = p_id and kompaniya_id = p_kompaniya_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'PRETENZIYA_NOT_FOUND'); end if;
    if not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, v_e.obyekt_id) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
    if p_kutilgan_versiya is null or v_e.versiya <> p_kutilgan_versiya then return jsonb_build_object('ok', false, 'code', 'STALE_VERSION', 'versiya', v_e.versiya); end if;
    if v_e.holat in ('yopildi', 'bekor') then return jsonb_build_object('ok', false, 'code', 'HOLAT_YOPIQ'); end if;
    v_n := v_e;
  end if;

  v_n.obyekt_id := nullif(p_malumot->>'obyekt_id', '')::bigint; v_n.mavzu := p_malumot->>'mavzu'; v_n.raqam := nullif(btrim(coalesce(p_malumot->>'raqam', '')), '');
  v_n.matn := btrim(coalesce(p_malumot->>'matn', '')); v_n.talab := nullif(btrim(coalesce(p_malumot->>'talab', '')), '');
  v_n.javob_muddati := nullif(p_malumot->>'javob_muddati', '')::date; v_n.masul_id := nullif(p_malumot->>'masul_id', '')::bigint;
  v_n.xat_document_id := nullif(p_malumot->>'xat_document_id', '')::bigint;
  -- Qoralamada topshirilgan sana bo'lmaydi: u «topshir» amalida yoziladi.
  v_n.sana := case when v_n.holat = 'qoralama' then null else nullif(p_malumot->>'sana', '')::date end;

  if v_n.mavzu is null or v_n.mavzu not in ('kechikish', 'sifat', 'tolov_kechikishi', 'yetkazib_bermaslik', 'boshqa') then return jsonb_build_object('ok', false, 'code', 'MAVZU_KERAK'); end if;
  if length(v_n.matn) < 3 then return jsonb_build_object('ok', false, 'code', 'MATN_KERAK'); end if;
  if length(v_n.matn) > 4000 or length(coalesce(v_n.talab, '')) > 2000 or length(coalesce(v_n.raqam, '')) > 60 then return jsonb_build_object('ok', false, 'code', 'MATN_UZUN'); end if;
  if v_n.holat <> 'qoralama' and v_n.sana is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK'); end if;
  if v_n.sana > v_bugun then return jsonb_build_object('ok', false, 'code', 'SANA_KELAJAKDA'); end if;
  if v_n.javob_sana is not null and v_n.sana > v_n.javob_sana then return jsonb_build_object('ok', false, 'code', 'JAVOB_SANADAN_OLDIN'); end if;
  if v_n.sana is not null and v_n.javob_muddati < v_n.sana then return jsonb_build_object('ok', false, 'code', 'MUDDAT_SANADAN_OLDIN'); end if;
  -- Qarshi tomon: shartnomaning mavjud tomoni; tahrirda o'zgarmagan nusxa ham yaroqli (tomon keyin qayta nomlangan bo'lishi mumkin).
  select * into v_t from public.t2_shartnoma_tomon t where t.shartnoma_id = v_n.shartnoma_id and t.nom = btrim(coalesce(p_malumot->>'tomon_nom', ''))
   order by (t.rol is not distinct from p_malumot->>'tomon_rol') desc, t.tartib, t.id limit 1;
  if found then
    -- O'zimiz qarshi tomon bo'la olmaymiz (manba ro'yxatidagi «biz» bilan bir xil qoida); eski qayddagi o'zgarmagan nom tekshirilmaydi.
    if v_t.nom is distinct from v_e.tomon_nom and (v_t.tomon_kompaniya_id is not distinct from p_kompaniya_id
       or exists (select 1 from public.t2_kompaniya k where k.id = p_kompaniya_id and lower(btrim(k.nom)) = lower(btrim(v_t.nom)))) then
      return jsonb_build_object('ok', false, 'code', 'TOMON_OZIMIZ');
    end if;
    v_n.tomon_nom := v_t.nom; v_n.tomon_rol := v_t.rol; v_n.tomon_inn := v_t.inn; v_n.kontragent_id := v_t.kontragent_id;
  elsif p_id is null or btrim(coalesce(p_malumot->>'tomon_nom', '')) <> v_e.tomon_nom then
    return jsonb_build_object('ok', false, 'code', 'TOMON_NOT_FOUND');
  end if;
  if v_n.obyekt_id is not null and v_n.obyekt_id is distinct from v_e.obyekt_id and not (v_n.obyekt_id = any (public._t2_shartnoma_pretenziya_obyektlar(v_n.shartnoma_id))) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_SHARTNOMADA_EMAS');
  end if;
  if not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, v_n.obyekt_id) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  if p_id is not null and v_n.obyekt_id is distinct from v_e.obyekt_id and exists (select 1 from public.t2_shartnoma_pretenziya_dalil x where x.pretenziya_id = p_id and x.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'DALIL_BOR');
  end if;
  if v_n.masul_id is not null and v_n.masul_id is distinct from v_e.masul_id
     and not exists (select 1 from public.t2_azolik z where z.kompaniya_id = p_kompaniya_id and z.foydalanuvchi_id = v_n.masul_id and z.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'MASUL_AZO_EMAS');
  end if;
  if v_n.masul_id is not null and v_n.masul_id is distinct from v_e.masul_id and not public._t2_shartnoma_pretenziya_oqiy(p_kompaniya_id, v_n.masul_id) then
    return jsonb_build_object('ok', false, 'code', 'MASUL_RUXSAT_YOQ');
  end if;
  if v_n.xat_document_id is not null and v_n.xat_document_id is distinct from v_e.xat_document_id
     and public._t2_shartnoma_pretenziya_dalil_xato(p_kompaniya_id, p_actor_id, v_n.shartnoma_id, null, 'hujjat', v_n.xat_document_id) is not null then
    return jsonb_build_object('ok', false, 'code', 'HUJJAT_NOT_FOUND');
  end if;

  if p_id is null then
    if p_dalillar is not null and (jsonb_typeof(p_dalillar) <> 'array' or jsonb_array_length(p_dalillar) > 200) then return jsonb_build_object('ok', false, 'code', 'DALIL_NOTOGRI'); end if;
    for d in select value from jsonb_array_elements(coalesce(p_dalillar, '[]'::jsonb)) loop
      v_kod := public._t2_shartnoma_pretenziya_dalil_xato(p_kompaniya_id, p_actor_id, v_n.shartnoma_id, v_n.obyekt_id, d->>'tur', case when d->>'id' ~ '^[0-9]{1,18}$' then (d->>'id')::bigint end);
      if v_kod is not null then return jsonb_build_object('ok', false, 'code', v_kod, 'dalil', d); end if;
    end loop;
    insert into public.t2_shartnoma_pretenziya (kompaniya_id, shartnoma_id, obyekt_id, yonalish, mavzu, tomon_nom, tomon_rol, tomon_inn, kontragent_id, raqam, matn, talab, sana, javob_muddati, holat,
                                                xat_document_id, masul_id, actor_id)
    values (p_kompaniya_id, v_n.shartnoma_id, v_n.obyekt_id, v_n.yonalish, v_n.mavzu, v_n.tomon_nom, v_n.tomon_rol, v_n.tomon_inn, v_n.kontragent_id, v_n.raqam, v_n.matn, v_n.talab, v_n.sana,
            v_n.javob_muddati, v_n.holat, v_n.xat_document_id, v_n.masul_id, p_actor_id) returning * into v_n;
    insert into public.t2_shartnoma_pretenziya_dalil (kompaniya_id, pretenziya_id, tur, manba_id, actor_id)
    select distinct p_kompaniya_id, v_n.id, x.value->>'tur', (x.value->>'id')::bigint, p_actor_id from jsonb_array_elements(coalesce(p_dalillar, '[]'::jsonb)) x;
    get diagnostics v_soni = row_count;
    insert into public.t2_shartnoma_pretenziya_tarix (kompaniya_id, pretenziya_id, amal, ozgarish, actor_id)
    values (p_kompaniya_id, v_n.id, 'yaratildi', jsonb_build_object('yonalish', v_n.yonalish, 'holat', v_n.holat, 'dalil_soni', v_soni), p_actor_id);
  else
    select jsonb_object_agg(k, jsonb_build_object('eski', to_jsonb(v_e)->k, 'yangi', to_jsonb(v_n)->k)) into v_ozg
      from unnest(array['obyekt_id', 'mavzu', 'tomon_nom', 'tomon_rol', 'tomon_inn', 'raqam', 'matn', 'talab', 'sana', 'javob_muddati', 'masul_id', 'xat_document_id']) k
     where to_jsonb(v_e)->k is distinct from to_jsonb(v_n)->k;
    if v_ozg is null then
      v_res := jsonb_build_object('ok', true, 'id', p_id, 'shartnoma_id', v_e.shartnoma_id, 'yangi', false, 'versiya', v_e.versiya, 'holat', v_e.holat, 'ozgarish_yoq', true);
    else
      if v_e.holat <> 'qoralama' and length(coalesce(v_sabab, '')) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
      update public.t2_shartnoma_pretenziya set obyekt_id = v_n.obyekt_id, mavzu = v_n.mavzu, tomon_nom = v_n.tomon_nom, tomon_rol = v_n.tomon_rol, tomon_inn = v_n.tomon_inn, kontragent_id = v_n.kontragent_id,
             raqam = v_n.raqam, matn = v_n.matn, talab = v_n.talab, sana = v_n.sana, javob_muddati = v_n.javob_muddati, masul_id = v_n.masul_id, xat_document_id = v_n.xat_document_id,
             versiya = versiya + 1, yangilandi = now() where id = p_id returning * into v_n;
      insert into public.t2_shartnoma_pretenziya_tarix (kompaniya_id, pretenziya_id, amal, ozgarish, sabab, actor_id) values (p_kompaniya_id, p_id, 'tuzatildi', v_ozg, v_sabab, p_actor_id);
    end if;
  end if;
  if v_res is null then
    perform public.t2_audit_yoz(p_kompaniya_id, 'shartnoma_pretenziya_saqla', 'shartnoma', v_n.obyekt_id,
      format('pretenziya=%s shartnoma=%s yonalish=%s holat=%s yangi=%s', v_n.id, v_n.shartnoma_id, v_n.yonalish, v_n.holat, p_id is null), 'actor:' || p_actor_id, null);
    v_res := jsonb_build_object('ok', true, 'id', v_n.id, 'shartnoma_id', v_n.shartnoma_id, 'yangi', p_id is null, 'versiya', v_n.versiya, 'holat', v_n.holat, 'dalil_soni', v_soni);
  end if;
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'shartnoma_pretenziya_saqla_v1', v_res);
  return v_res;
end $$;

-- ───────────── 2. Holat o'tishlari ─────────────
-- topshir: qoralama -> ochiq {sana, javob_muddati, raqam}. javob: ochiq -> javob_berildi {natija, sana, matn, document_id}; javob_berildi da qayta yozish - tuzatish (sabab bilan).
-- yop: ochiq | javob_berildi -> yopildi (sabab = nima bilan tugadi). qayta_och: yopildi -> oldingi holat (sabab). bekor: qoralama | ochiq | javob_berildi -> bekor (sabab).
create or replace function public.t2_shartnoma_pretenziya_holat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_id bigint, p_amal text, p_malumot jsonb, p_sabab text,
  p_kutilgan_versiya integer, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb; v_res jsonb; v_e public.t2_shartnoma_pretenziya%rowtype; v_n public.t2_shartnoma_pretenziya%rowtype; v_ozg jsonb; v_m jsonb := coalesce(p_malumot, '{}'::jsonb);
  v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_sabab text := nullif(btrim(coalesce(p_sabab, '')), ''); v_tarix text;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  if not public._t2_shartnoma_pretenziya_yozadi(p_kompaniya_id, p_actor_id) then raise exception 'PERMISSION_DENIED: pretenziya' using errcode = '42501'; end if;
  v_prev := public._t2_shartnoma_pretenziya_takror(p_operation_id, p_actor_id, p_kompaniya_id, 'shartnoma_pretenziya_holat_v1', jsonb_build_object('id', p_id, 'amal', p_amal));
  if v_prev is not null then return v_prev; end if;
  if p_amal is null or p_amal not in ('topshir', 'javob', 'yop', 'qayta_och', 'bekor') then return jsonb_build_object('ok', false, 'code', 'AMAL_NOTOGRI'); end if;
  if length(coalesce(v_sabab, '')) > 500 then return jsonb_build_object('ok', false, 'code', 'MATN_UZUN'); end if;
  select * into v_e from public.t2_shartnoma_pretenziya where id = p_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'PRETENZIYA_NOT_FOUND'); end if;
  if not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, v_e.obyekt_id) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  if p_kutilgan_versiya is null or v_e.versiya <> p_kutilgan_versiya then return jsonb_build_object('ok', false, 'code', 'STALE_VERSION', 'versiya', v_e.versiya); end if;
  if not (case p_amal when 'topshir' then v_e.holat = 'qoralama' when 'javob' then v_e.holat in ('ochiq', 'javob_berildi') when 'yop' then v_e.holat in ('ochiq', 'javob_berildi')
                      when 'qayta_och' then v_e.holat = 'yopildi' else v_e.holat in ('qoralama', 'ochiq', 'javob_berildi') end) then
    return jsonb_build_object('ok', false, 'code', 'HOLAT_MOS_EMAS', 'holat', v_e.holat);
  end if;
  if (p_amal in ('yop', 'qayta_och', 'bekor') or (p_amal = 'javob' and v_e.holat = 'javob_berildi')) and length(coalesce(v_sabab, '')) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;

  v_n := v_e;
  if p_amal = 'topshir' then
    v_n.sana := nullif(v_m->>'sana', '')::date; v_n.javob_muddati := nullif(v_m->>'javob_muddati', '')::date; v_n.raqam := coalesce(nullif(btrim(coalesce(v_m->>'raqam', '')), ''), v_e.raqam);
    if v_n.sana is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK'); end if;
    if v_n.sana > v_bugun then return jsonb_build_object('ok', false, 'code', 'SANA_KELAJAKDA'); end if;
    if v_n.javob_muddati < v_n.sana then return jsonb_build_object('ok', false, 'code', 'MUDDAT_SANADAN_OLDIN'); end if;
    if length(coalesce(v_n.raqam, '')) > 60 then return jsonb_build_object('ok', false, 'code', 'MATN_UZUN'); end if;
    v_n.holat := 'ochiq'; v_tarix := 'topshirildi';
  elsif p_amal = 'javob' then
    v_n.javob_natija := v_m->>'natija'; v_n.javob_sana := nullif(v_m->>'sana', '')::date; v_n.javob_matn := nullif(btrim(coalesce(v_m->>'matn', '')), '');
    v_n.javob_document_id := nullif(v_m->>'document_id', '')::bigint;
    if v_n.javob_natija is null or v_n.javob_natija not in ('toliq', 'qisman', 'rad') then return jsonb_build_object('ok', false, 'code', 'NATIJA_KERAK'); end if;
    if v_n.javob_sana is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK'); end if;
    if v_n.javob_sana > v_bugun then return jsonb_build_object('ok', false, 'code', 'SANA_KELAJAKDA'); end if;
    if v_n.javob_sana < v_e.sana then return jsonb_build_object('ok', false, 'code', 'JAVOB_SANADAN_OLDIN'); end if;
    if length(coalesce(v_n.javob_matn, '')) > 4000 then return jsonb_build_object('ok', false, 'code', 'MATN_UZUN'); end if;
    if v_n.javob_natija = 'rad' and v_e.qabul_summa is not null then return jsonb_build_object('ok', false, 'code', 'QABUL_SUMMA_BOR'); end if;
    if v_n.javob_document_id is not null and v_n.javob_document_id is distinct from v_e.javob_document_id
       and public._t2_shartnoma_pretenziya_dalil_xato(p_kompaniya_id, p_actor_id, v_e.shartnoma_id, null, 'hujjat', v_n.javob_document_id) is not null then
      return jsonb_build_object('ok', false, 'code', 'HUJJAT_NOT_FOUND');
    end if;
    v_n.holat := 'javob_berildi'; v_tarix := 'javob';
  elsif p_amal = 'yop' then v_n.holat := 'yopildi'; v_tarix := 'yopildi';
  elsif p_amal = 'qayta_och' then v_n.holat := case when v_e.javob_natija is null then 'ochiq' else 'javob_berildi' end; v_tarix := 'qayta_ochildi';
  else v_n.holat := 'bekor'; v_tarix := 'bekor'; end if;

  select jsonb_object_agg(k, jsonb_build_object('eski', to_jsonb(v_e)->k, 'yangi', to_jsonb(v_n)->k)) into v_ozg
    from unnest(array['holat', 'sana', 'javob_muddati', 'raqam', 'javob_natija', 'javob_sana', 'javob_matn', 'javob_document_id']) k where to_jsonb(v_e)->k is distinct from to_jsonb(v_n)->k;
  if v_ozg is null then
    v_res := jsonb_build_object('ok', true, 'id', p_id, 'amal', p_amal, 'versiya', v_e.versiya, 'holat', v_e.holat, 'ozgarish_yoq', true);
  else
    update public.t2_shartnoma_pretenziya set holat = v_n.holat, sana = v_n.sana, javob_muddati = v_n.javob_muddati, raqam = v_n.raqam, javob_natija = v_n.javob_natija, javob_sana = v_n.javob_sana,
           javob_matn = v_n.javob_matn, javob_document_id = v_n.javob_document_id, versiya = versiya + 1, yangilandi = now() where id = p_id returning * into v_n;
    insert into public.t2_shartnoma_pretenziya_tarix (kompaniya_id, pretenziya_id, amal, ozgarish, sabab, actor_id) values (p_kompaniya_id, p_id, v_tarix, v_ozg, v_sabab, p_actor_id);
    perform public.t2_audit_yoz(p_kompaniya_id, 'shartnoma_pretenziya_holat', 'shartnoma', v_e.obyekt_id,
      format('pretenziya=%s shartnoma=%s amal=%s %s->%s', p_id, v_e.shartnoma_id, p_amal, v_e.holat, v_n.holat), 'actor:' || p_actor_id, null);
    v_res := jsonb_build_object('ok', true, 'id', p_id, 'amal', p_amal, 'versiya', v_n.versiya, 'holat', v_n.holat);
  end if;
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'shartnoma_pretenziya_holat_v1', v_res);
  return v_res;
end $$;

-- ───────────── 3. Summa (faqat financial.write) ─────────────
-- p_tur: talab (pretenziyada so'ralgan) | qabul (javobda tan olingan). p_qqs: 'bilan' | 'siz' - summa bilan majburiy. p_summa NULL = noma'lumga qaytarish. Mavjud qiymatni o'zgartirish - sabab bilan
-- (qoralamadagi talab bundan mustasno). Hech narsa hisoblanmaydi va hech qayerga o'tkazilmaydi; javob va auditda summa qiymati yo'q.
create or replace function public.t2_shartnoma_pretenziya_summa_v1(p_actor_id bigint, p_kompaniya_id bigint, p_id bigint, p_tur text, p_summa numeric, p_qqs text, p_asos text, p_sabab text,
  p_kutilgan_versiya integer, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb; v_res jsonb; v_e public.t2_shartnoma_pretenziya%rowtype; v_asos text := nullif(btrim(coalesce(p_asos, '')), ''); v_sabab text := nullif(btrim(coalesce(p_sabab, '')), '');
  v_eski numeric; v_eski_qqs text; v_eski_asos text; v_versiya integer; v_qqs text := case when p_summa is not null then p_qqs end;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.write');
  v_prev := public._t2_shartnoma_pretenziya_takror(p_operation_id, p_actor_id, p_kompaniya_id, 'shartnoma_pretenziya_summa_v1', jsonb_build_object('id', p_id, 'tur', p_tur));
  if v_prev is not null then return v_prev; end if;
  if p_tur is null or p_tur not in ('talab', 'qabul') then return jsonb_build_object('ok', false, 'code', 'TUR_NOTOGRI'); end if;
  if p_summa is null then v_asos := null;
  else
    if p_summa = 'NaN'::numeric or p_summa <= 0 or p_summa >= 1e15 then return jsonb_build_object('ok', false, 'code', 'SUMMA_NOTOGRI'); end if;
    if v_qqs is null or v_qqs not in ('bilan', 'siz') then return jsonb_build_object('ok', false, 'code', 'QQS_KERAK'); end if;
    if length(coalesce(v_asos, '')) < 3 then return jsonb_build_object('ok', false, 'code', 'ASOS_KERAK'); end if;
  end if;
  if length(coalesce(v_asos, '')) > 500 or length(coalesce(v_sabab, '')) > 500 then return jsonb_build_object('ok', false, 'code', 'MATN_UZUN'); end if;
  select * into v_e from public.t2_shartnoma_pretenziya where id = p_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'PRETENZIYA_NOT_FOUND'); end if;
  if not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, v_e.obyekt_id) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  if p_kutilgan_versiya is null or v_e.versiya <> p_kutilgan_versiya then return jsonb_build_object('ok', false, 'code', 'STALE_VERSION', 'versiya', v_e.versiya); end if;
  if v_e.holat in ('yopildi', 'bekor') then return jsonb_build_object('ok', false, 'code', 'HOLAT_YOPIQ'); end if;
  if p_tur = 'qabul' and p_summa is not null then
    if coalesce(v_e.javob_natija, 'rad') = 'rad' then return jsonb_build_object('ok', false, 'code', 'QABUL_JAVOBSIZ'); end if;
    if v_qqs = v_e.talab_qqs and p_summa > v_e.talab_summa then return jsonb_build_object('ok', false, 'code', 'QABUL_TALABDAN_KOP'); end if;
  end if;
  if p_tur = 'talab' and v_qqs = v_e.qabul_qqs and p_summa < v_e.qabul_summa then return jsonb_build_object('ok', false, 'code', 'QABUL_TALABDAN_KOP'); end if;
  if p_tur = 'talab' then v_eski := v_e.talab_summa; v_eski_qqs := v_e.talab_qqs; v_eski_asos := v_e.talab_asos;
  else v_eski := v_e.qabul_summa; v_eski_qqs := v_e.qabul_qqs; v_eski_asos := v_e.qabul_asos; end if;
  if v_eski is not distinct from p_summa and v_eski_qqs is not distinct from v_qqs and v_eski_asos is not distinct from v_asos then
    v_res := jsonb_build_object('ok', true, 'id', p_id, 'tur', p_tur, 'versiya', v_e.versiya, 'ozgarish_yoq', true);
  else
    if v_eski is not null and not (p_tur = 'talab' and v_e.holat = 'qoralama') and length(coalesce(v_sabab, '')) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
    update public.t2_shartnoma_pretenziya set
           talab_summa = case when p_tur = 'talab' then p_summa else talab_summa end, talab_qqs = case when p_tur = 'talab' then v_qqs else talab_qqs end, talab_asos = case when p_tur = 'talab' then v_asos else talab_asos end,
           qabul_summa = case when p_tur = 'qabul' then p_summa else qabul_summa end, qabul_qqs = case when p_tur = 'qabul' then v_qqs else qabul_qqs end, qabul_asos = case when p_tur = 'qabul' then v_asos else qabul_asos end,
           versiya = versiya + 1, yangilandi = now() where id = p_id returning versiya into v_versiya;
    insert into public.t2_shartnoma_pretenziya_tarix (kompaniya_id, pretenziya_id, amal, ozgarish, sabab, actor_id)
    values (p_kompaniya_id, p_id, p_tur || '_summa', jsonb_build_object('summa', jsonb_build_object('eski', v_eski, 'yangi', p_summa), 'qqs', jsonb_build_object('eski', v_eski_qqs, 'yangi', v_qqs), 'asos', jsonb_build_object('eski', v_eski_asos, 'yangi', v_asos)), v_sabab, p_actor_id);
    perform public.t2_audit_yoz(p_kompaniya_id, 'shartnoma_pretenziya_summa', 'shartnoma', v_e.obyekt_id,
      format('pretenziya=%s shartnoma=%s tur=%s', p_id, v_e.shartnoma_id, p_tur), 'actor:' || p_actor_id, null);
    v_res := jsonb_build_object('ok', true, 'id', p_id, 'tur', p_tur, 'versiya', v_versiya);
  end if;
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'shartnoma_pretenziya_summa_v1', v_res);
  return v_res;
end $$;

-- ───────────── 4. Dalil qo'shish / olish ─────────────
-- p_qosh: [{tur, id}]; p_olish: dalil qatori id lari. Qoralamadan keyin olish - sabab bilan (xat ilovalari o'zgaradi). Versiya oshmaydi (matn shakli eskirmaydi).
create or replace function public.t2_shartnoma_pretenziya_dalil_v1(p_actor_id bigint, p_kompaniya_id bigint, p_id bigint, p_qosh jsonb, p_olish bigint[], p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_res jsonb; v_e public.t2_shartnoma_pretenziya%rowtype; d jsonb; v_kod text; v_q integer := 0; v_o integer := 0; v_sabab text := nullif(btrim(coalesce(p_sabab, '')), '');
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  if not public._t2_shartnoma_pretenziya_yozadi(p_kompaniya_id, p_actor_id) then raise exception 'PERMISSION_DENIED: pretenziya' using errcode = '42501'; end if;
  v_prev := public._t2_shartnoma_pretenziya_takror(p_operation_id, p_actor_id, p_kompaniya_id, 'shartnoma_pretenziya_dalil_v1', jsonb_build_object('id', p_id));
  if v_prev is not null then return v_prev; end if;
  if (p_qosh is not null and (jsonb_typeof(p_qosh) <> 'array' or jsonb_array_length(p_qosh) > 200)) or coalesce(cardinality(p_olish), 0) > 200 then return jsonb_build_object('ok', false, 'code', 'DALIL_NOTOGRI'); end if;
  if length(coalesce(v_sabab, '')) > 500 then return jsonb_build_object('ok', false, 'code', 'MATN_UZUN'); end if;
  select * into v_e from public.t2_shartnoma_pretenziya where id = p_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'PRETENZIYA_NOT_FOUND'); end if;
  if not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, v_e.obyekt_id) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  if exists (select 1 from public.t2_shartnoma_pretenziya_dalil x where x.pretenziya_id = p_id and x.holat = 'faol' and x.id = any (coalesce(p_olish, '{}'::bigint[]))
       and not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, public._t2_shartnoma_pretenziya_dalil_obyekt(x.tur, x.manba_id))) then return jsonb_build_object('ok', false, 'code', 'DALIL_DOIRA_YOQ'); end if;
  if v_e.holat in ('yopildi', 'bekor') then return jsonb_build_object('ok', false, 'code', 'HOLAT_YOPIQ'); end if;
  if coalesce(cardinality(p_olish), 0) > 0 and v_e.holat <> 'qoralama' and length(coalesce(v_sabab, '')) < 3 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK'); end if;
  for d in select value from jsonb_array_elements(coalesce(p_qosh, '[]'::jsonb)) loop
    v_kod := public._t2_shartnoma_pretenziya_dalil_xato(p_kompaniya_id, p_actor_id, v_e.shartnoma_id, v_e.obyekt_id, d->>'tur', case when d->>'id' ~ '^[0-9]{1,18}$' then (d->>'id')::bigint end);
    if v_kod is not null then return jsonb_build_object('ok', false, 'code', v_kod, 'dalil', d); end if;
  end loop;
  update public.t2_shartnoma_pretenziya_dalil set holat = 'olindi' where pretenziya_id = p_id and holat = 'faol' and id = any (coalesce(p_olish, '{}'::bigint[]));
  get diagnostics v_o = row_count;
  insert into public.t2_shartnoma_pretenziya_dalil (kompaniya_id, pretenziya_id, tur, manba_id, actor_id)
  select distinct p_kompaniya_id, p_id, x.value->>'tur', (x.value->>'id')::bigint, p_actor_id from jsonb_array_elements(coalesce(p_qosh, '[]'::jsonb)) x
  on conflict (pretenziya_id, tur, manba_id) where holat = 'faol' do nothing;
  get diagnostics v_q = row_count;
  if v_q + v_o > 0 then
    insert into public.t2_shartnoma_pretenziya_tarix (kompaniya_id, pretenziya_id, amal, ozgarish, sabab, actor_id)
    values (p_kompaniya_id, p_id, 'dalil', jsonb_build_object('qoshildi', v_q, 'olindi', v_o), v_sabab, p_actor_id);
    perform public.t2_audit_yoz(p_kompaniya_id, 'shartnoma_pretenziya_dalil', 'shartnoma', v_e.obyekt_id,
      format('pretenziya=%s qoshildi=%s olindi=%s', p_id, v_q, v_o), 'actor:' || p_actor_id, null);
  end if;
  v_res := jsonb_build_object('ok', true, 'id', p_id, 'qoshildi', v_q, 'olindi', v_o);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'shartnoma_pretenziya_dalil_v1', v_res);
  return v_res;
end $$;

-- ───────────── 5. Ro'yxat ─────────────
-- p_shartnoma_id berilsa - shu shartnomaning hammasi va jamilar; berilmasa - kompaniya bo'yicha javob kutilayotgan (ochiq) lar, muddati bo'yicha.
-- yaqin = mavjud eslatma oynasi (2 kun, t2-hujjat-eslatma-kunlik) bilan bir xil. Pul kalitlari faqat financial.read bor bo'lsa qo'shiladi (summa_korinadi).
create or replace function public.t2_shartnoma_pretenziya_royxat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_shartnoma_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_pul boolean; v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_q jsonb; v_jami jsonb; v_soni integer; v_yopiq integer; v_ob bigint[];
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not public._t2_shartnoma_pretenziya_oqiy(p_kompaniya_id, p_actor_id) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if p_shartnoma_id is not null and not exists (select 1 from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_NOT_FOUND');
  end if;
  v_pul := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  -- Pretenziyalari bor obyektlardan odamga ochiqlari (har obyekt bir marta tekshiriladi); boshqasi ro'yxatga ham, jamiga ham kirmaydi - soni aytiladi.
  select coalesce(array_agg(z.obyekt_id), '{}'::bigint[]) into v_ob from (select distinct p.obyekt_id from public.t2_shartnoma_pretenziya p
    where p.kompaniya_id = p_kompaniya_id and p.obyekt_id is not null and case when p_shartnoma_id is null then p.holat = 'ochiq' else p.shartnoma_id = p_shartnoma_id end) z
   where public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, z.obyekt_id);
  select count(*) filter (where p.obyekt_id is null or p.obyekt_id = any (v_ob)), count(*) filter (where p.obyekt_id is not null and not (p.obyekt_id = any (v_ob))) into v_soni, v_yopiq
    from public.t2_shartnoma_pretenziya p
   where p.kompaniya_id = p_kompaniya_id and case when p_shartnoma_id is null then p.holat = 'ochiq' else p.shartnoma_id = p_shartnoma_id end;
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'shartnoma_id', x.shartnoma_id, 'shartnoma_raqam', s.raqam, 'obyekt_id', x.obyekt_id, 'obyekt', o.nom, 'yonalish', x.yonalish, 'mavzu', x.mavzu,
             'tomon_nom', x.tomon_nom, 'tomon_rol', x.tomon_rol, 'raqam', x.raqam, 'matn', left(x.matn, 240), 'sana', x.sana, 'javob_muddati', x.javob_muddati, 'holat', x.holat,
             'javob_natija', x.javob_natija, 'javob_sana', x.javob_sana, 'masul_id', x.masul_id, 'masul', f.ism, 'versiya', x.versiya,
             'kechikkan', coalesce(x.holat = 'ochiq' and x.javob_muddati < v_bugun, false), 'yaqin', coalesce(x.holat = 'ochiq' and x.javob_muddati between v_bugun and v_bugun + 2, false),
             'dalil_soni', (select count(*) from public.t2_shartnoma_pretenziya_dalil d where d.pretenziya_id = x.id and d.holat = 'faol'))
             || case when v_pul then jsonb_build_object('talab_summa', x.talab_summa, 'talab_qqs', x.talab_qqs, 'qabul_summa', x.qabul_summa, 'qabul_qqs', x.qabul_qqs) else '{}'::jsonb end order by x.tartib), '[]'::jsonb) into v_q
    from (select p.*, row_number() over (order by case when p_shartnoma_id is null then p.javob_muddati end nulls last, p.id desc) as tartib from public.t2_shartnoma_pretenziya p
           where p.kompaniya_id = p_kompaniya_id and case when p_shartnoma_id is null then p.holat = 'ochiq' else p.shartnoma_id = p_shartnoma_id end
             and (p.obyekt_id is null or p.obyekt_id = any (v_ob))
           order by tartib limit 200) x
    join public.t2_shartnoma s on s.id = x.shartnoma_id left join public.t2_obyekt o on o.id = x.obyekt_id left join public.t2_foydalanuvchi f on f.id = x.masul_id;
  if p_shartnoma_id is not null then
    select coalesce(jsonb_agg(jsonb_build_object('yonalish', g.yonalish, 'holat', g.holat, 'soni', g.soni)
             -- QQS bilan va QQS siz summalar alohida jami: umumiy (aralash) jami berilmaydi
             || case when v_pul then jsonb_build_object('talab_qqs_siz', g.talab_siz, 'talab_qqs_bilan', g.talab_bilan, 'talab_malum', g.talab_malum, 'talab_nomalum', g.soni - g.talab_malum,
                                                        'qabul_qqs_siz', g.qabul_siz, 'qabul_qqs_bilan', g.qabul_bilan, 'qabul_malum', g.qabul_malum, 'qabul_nomalum', g.qabul_kerak - g.qabul_malum) else '{}'::jsonb end
             order by g.yonalish, g.holat), '[]'::jsonb) into v_jami
      from (select p.yonalish, p.holat, count(*) as soni, count(p.talab_summa) as talab_malum, count(p.qabul_summa) as qabul_malum,
                   sum(p.talab_summa) filter (where p.talab_qqs = 'siz') as talab_siz, sum(p.talab_summa) filter (where p.talab_qqs = 'bilan') as talab_bilan,
                   sum(p.qabul_summa) filter (where p.qabul_qqs = 'siz') as qabul_siz, sum(p.qabul_summa) filter (where p.qabul_qqs = 'bilan') as qabul_bilan,
                   count(*) filter (where p.javob_natija in ('toliq', 'qisman')) as qabul_kerak
              from public.t2_shartnoma_pretenziya p where p.shartnoma_id = p_shartnoma_id and p.kompaniya_id = p_kompaniya_id and (p.obyekt_id is null or p.obyekt_id = any (v_ob)) group by p.yonalish, p.holat) g;
  end if;
  return jsonb_build_object('ok', true, 'bugun', v_bugun, 'soni', v_soni, 'yopiq_soni', v_yopiq, 'chegara', 200, 'summa_korinadi', v_pul, 'qatorlar', v_q, 'jami', v_jami,
    'yozish', public._t2_shartnoma_pretenziya_yozadi(p_kompaniya_id, p_actor_id));
end $$;

-- ───────────── 6. Bitta pretenziya ─────────────
create or replace function public.t2_shartnoma_pretenziya_ol_v1(p_kompaniya_id bigint, p_actor_id bigint, p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_p public.t2_shartnoma_pretenziya%rowtype; v_pul boolean;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not public._t2_shartnoma_pretenziya_oqiy(p_kompaniya_id, p_actor_id) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  select * into v_p from public.t2_shartnoma_pretenziya where id = p_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'PRETENZIYA_NOT_FOUND'); end if;
  if not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, v_p.obyekt_id) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  v_pul := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  return jsonb_build_object('ok', true, 'summa_korinadi', v_pul, 'yozish', public._t2_shartnoma_pretenziya_yozadi(p_kompaniya_id, p_actor_id),
    'summa_yozish', public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.write'),
    'pretenziya', (to_jsonb(v_p) - 'kompaniya_id' - 'actor_id' - 'kontragent_id' - case when v_pul then '{}'::text[] else array['talab_summa', 'talab_qqs', 'talab_asos', 'qabul_summa', 'qabul_qqs', 'qabul_asos'] end)
      || jsonb_build_object('shartnoma_raqam', (select s.raqam from public.t2_shartnoma s where s.id = v_p.shartnoma_id), 'obyekt', (select o.nom from public.t2_obyekt o where o.id = v_p.obyekt_id),
           'masul', (select f.ism from public.t2_foydalanuvchi f where f.id = v_p.masul_id), 'yozgan', (select f.ism from public.t2_foydalanuvchi f where f.id = v_p.actor_id),
           'xat_fayl', (select d.original_filename from public.t2_document_registry d where d.id = v_p.xat_document_id),
           'javob_fayl', (select d.original_filename from public.t2_document_registry d where d.id = v_p.javob_document_id)),
    'dalillar', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'tur', d.tur, 'manba_id', d.manba_id,
                        -- Yopiq obyekt yozuvi: borligi yashirilmaydi, mazmuni berilmaydi
                        'malumot', case when public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, public._t2_shartnoma_pretenziya_dalil_obyekt(d.tur, d.manba_id))
                                        then public._t2_shartnoma_pretenziya_dalil_malumot(p_kompaniya_id, v_p.shartnoma_id, d.tur, d.manba_id) else jsonb_build_object('yopiq', true) end) order by d.tur, d.id), '[]'::jsonb)
                   from (select * from public.t2_shartnoma_pretenziya_dalil where pretenziya_id = p_id and holat = 'faol' order by id limit 400) d),
    'tarix', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'amal', h.amal, 'kim', f.ism, 'yaratildi', h.yaratildi)
                        || case when v_pul or h.amal not in ('talab_summa', 'qabul_summa') then jsonb_build_object('ozgarish', h.ozgarish, 'sabab', h.sabab) else '{}'::jsonb end order by h.id desc), '[]'::jsonb)
                from (select * from public.t2_shartnoma_pretenziya_tarix where pretenziya_id = p_id order by id desc limit 100) h left join public.t2_foydalanuvchi f on f.id = h.actor_id));
end $$;

-- ───────────── 7. Shakl uchun manbalar ─────────────
-- Shartnoma yoki obyekt bo'yicha: shartnomalar (tomonlari, obyektlari bilan), mas'ul nomzodlari va (shartnoma berilsa) biriktirish mumkin bo'lgan dalillar.
-- Ruxsat yo'q dalil turi NULL qaytadi («yo'q» emas). Pul yo'q. Har tur eng yangi 200 ta.
create or replace function public.t2_shartnoma_pretenziya_manba_v1(p_kompaniya_id bigint, p_actor_id bigint, p_shartnoma_id bigint default null, p_obyekt_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_yoz boolean; v_ob bigint[]; v_sh jsonb; v_az jsonb := '[]'::jsonb; v_d jsonb := '{}'::jsonb; v_x jsonb; v_fakt boolean; v_f2 boolean;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not public._t2_shartnoma_pretenziya_oqiy(p_kompaniya_id, p_actor_id) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  if p_shartnoma_id is null and p_obyekt_id is null then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_KERAK'); end if;
  if p_shartnoma_id is not null and not exists (select 1 from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_NOT_FOUND'); end if;
  if p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_NOT_FOUND'); end if;
  if not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  v_yoz := public._t2_shartnoma_pretenziya_yozadi(p_kompaniya_id, p_actor_id);
  v_fakt := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'fakt.read'); v_f2 := public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'f2.read');
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'raqam', s.raqam, 'nom', s.nom, 'turi', s.turi, 'asosiy', s.asosiy, 'bekor', s.holat = 'bekor',
           'tomonlar', (select coalesce(jsonb_agg(jsonb_build_object('nom', t.nom, 'rol', t.rol, 'inn', t.inn, 'biz', t.tomon_kompaniya_id is not distinct from p_kompaniya_id
                                                             or exists (select 1 from public.t2_kompaniya k where k.id = p_kompaniya_id and lower(btrim(k.nom)) = lower(btrim(t.nom)))) order by t.tartib, t.id), '[]'::jsonb)
                          from public.t2_shartnoma_tomon t where t.shartnoma_id = s.id),
           'obyektlar', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom) order by o.nom, o.id), '[]'::jsonb) from public.t2_obyekt o where o.id = any (s.ob) and public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, o.id))) order by s.asosiy desc, s.id), '[]'::jsonb) into v_sh
    from (select x.*, public._t2_shartnoma_pretenziya_obyektlar(x.id) as ob from public.t2_shartnoma x
           where x.kompaniya_id = p_kompaniya_id and case when p_shartnoma_id is null then x.holat <> 'bekor' else x.id = p_shartnoma_id end) s   -- aniq so'ralgan shartnoma bekor bo'lsa ham qaytadi
   where p_shartnoma_id is not null or p_obyekt_id = any (s.ob);
  if v_yoz then
    select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'ism', f.ism, 'rol', z.rol) order by f.ism, f.id), '[]'::jsonb) into v_az
      from public.t2_azolik z join public.t2_foydalanuvchi f on f.id = z.foydalanuvchi_id where z.kompaniya_id = p_kompaniya_id and z.holat = 'faol'
       and public._t2_shartnoma_pretenziya_oqiy(p_kompaniya_id, z.foydalanuvchi_id);
  end if;
  if p_shartnoma_id is not null and v_yoz then
    select coalesce(array_agg(o), '{}'::bigint[]) into v_ob from unnest(case when p_obyekt_id is not null then array[p_obyekt_id] else public._t2_shartnoma_pretenziya_obyektlar(p_shartnoma_id) end) o
     where public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, o);
    if v_fakt and to_regclass('public.t2_maydon_prostoy') is not null then
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'malumot', public._t2_shartnoma_pretenziya_dalil_malumot(p_kompaniya_id, p_shartnoma_id, 'prostoy', x.id)) order by x.sana desc, x.id desc), '[]'::jsonb) into v_x
        from (select p.id, p.sana from public.t2_maydon_prostoy p where p.kompaniya_id = p_kompaniya_id and p.holat = 'faol' and p.obyekt_id = any (v_ob) order by p.sana desc, p.id desc limit 200) x;
      v_d := v_d || jsonb_build_object('prostoy', v_x);
    end if;
    if v_fakt and to_regclass('public.t2_foto_dalil') is not null then
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'malumot', public._t2_shartnoma_pretenziya_dalil_malumot(p_kompaniya_id, p_shartnoma_id, 'foto', x.id)) order by x.sana desc, x.id desc), '[]'::jsonb) into v_x
        from (select p.id, p.sana from public.t2_foto_dalil p where p.kompaniya_id = p_kompaniya_id and p.holat = 'faol' and p.obyekt_id = any (v_ob) order by p.sana desc, p.id desc limit 200) x;
      v_d := v_d || jsonb_build_object('foto', v_x);
    end if;
    if v_f2 then
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'malumot', public._t2_shartnoma_pretenziya_dalil_malumot(p_kompaniya_id, p_shartnoma_id, 'akt', x.id)) order by x.oy desc, x.id desc), '[]'::jsonb) into v_x
        from (select a.id, a.oy from public.t2_akt a where a.tur = 'f2' and a.holat = 'tasdiqlangan' and (a.shartnoma_id = p_shartnoma_id or (a.shartnoma_id is null and a.obyekt_id = any (v_ob)))
                 and public._t2_shartnoma_pretenziya_dalil_xato(p_kompaniya_id, p_actor_id, p_shartnoma_id, p_obyekt_id, 'akt', a.id) is null order by a.oy desc, a.id desc limit 200) x;
      v_d := v_d || jsonb_build_object('akt', v_x);
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'malumot', public._t2_shartnoma_pretenziya_dalil_malumot(p_kompaniya_id, p_shartnoma_id, 'sub_akt', x.id)) order by x.oy desc, x.id desc), '[]'::jsonb) into v_x
        from (select s.id, s.oy from public.t2_sub_akt s where s.kompaniya_id = p_kompaniya_id and s.holat = 'qabul'
                 and public._t2_shartnoma_pretenziya_dalil_xato(p_kompaniya_id, p_actor_id, p_shartnoma_id, p_obyekt_id, 'sub_akt', s.id) is null order by s.oy desc, s.id desc limit 200) x;
      v_d := v_d || jsonb_build_object('sub_akt', v_x);
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'malumot', public._t2_shartnoma_pretenziya_dalil_malumot(p_kompaniya_id, p_shartnoma_id, 'murojaat', x.id)) order by x.id desc), '[]'::jsonb) into v_x
      from (select m.id from public.t2_tomon_murojaat m where p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id) and m.holat <> 'bekor'
               and (m.obyekt_id is null or m.obyekt_id = any (v_ob)) order by m.id desc limit 200) x;
    v_d := v_d || jsonb_build_object('murojaat', v_x);
    select coalesce(jsonb_agg(jsonb_build_object('id', x.document_id, 'malumot', public._t2_shartnoma_pretenziya_dalil_malumot(p_kompaniya_id, p_shartnoma_id, 'hujjat', x.document_id)) order by x.document_id desc), '[]'::jsonb) into v_x
      from (select distinct h.document_id from public.t2_shartnoma_hujjat h where h.shartnoma_id = p_shartnoma_id and h.kompaniya_id = p_kompaniya_id and h.holat = 'faol' order by h.document_id desc limit 200) x;
    v_d := v_d || jsonb_build_object('hujjat', v_x);
  end if;
  return jsonb_build_object('ok', true, 'yozish', v_yoz, 'shartnomalar', v_sh, 'azolar', v_az, 'chegara', 200,
    'dalillar', jsonb_build_object('prostoy', null, 'akt', null, 'sub_akt', null, 'murojaat', null, 'foto', null, 'hujjat', null) || v_d);
end $$;

-- ───────────── 8. Mavjud kunlik eslatma: pretenziya javob muddati ham (20261127000000 tanasi o'zgarmagan, bitta qator qo'shildi) ─────────────
create or replace function public.t2_hujjat_eslatma_v1(p_kun_oldin integer default 2)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; v_oldin integer := least(greatest(coalesce(p_kun_oldin, 2), 0), 14); v_n integer := 0; v_mavzu text;
begin
  -- Xat: javob muddati (qabul qiluvchi javob berishi kerak).
  for r in select x.id, x.kompaniya_id, x.qabul_kompaniya_id, x.obyekt_id, x.javob_muddati from public.t2_xat x
            where x.javob_muddati is not null and x.holat <> 'javob_berildi' and x.javob_muddati <= current_date + v_oldin and x.javob_muddati >= current_date - 30 loop
    v_mavzu := case when r.javob_muddati < current_date then 'hujjat.muddat_otdi' else 'hujjat.muddat_yaqin' end;
    perform public.t2_outbox_yoz(r.kompaniya_id, v_mavzu, 't2_xat', r.id, jsonb_build_object('xat_id', r.id, 'muddat', r.javob_muddati), null,
      md5('xat:' || r.id || ':' || v_mavzu || ':' || current_date)::uuid, r.obyekt_id, null,
      case when r.javob_muddati < current_date then array[r.qabul_kompaniya_id, r.kompaniya_id] else array[r.qabul_kompaniya_id] end, '{}'::bigint[]);
    v_n := v_n + 1;
  end loop;
  -- Murojaat (predpisaniya / talabnoma / remark …): ijrochi muddatini bajarishi kerak.
  for r in select m.id, m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id, m.obyekt_id, m.muddat from public.t2_tomon_murojaat m
            where m.muddat is not null and m.holat = 'ochiq' and m.muddat <= current_date + v_oldin and m.muddat >= current_date - 30 loop
    v_mavzu := case when r.muddat < current_date then 'hujjat.muddat_otdi' else 'hujjat.muddat_yaqin' end;
    perform public.t2_outbox_yoz(r.beruvchi_kompaniya_id, v_mavzu, 't2_tomon_murojaat', r.id, jsonb_build_object('murojaat_id', r.id, 'muddat', r.muddat), null,
      md5('mur:' || r.id || ':' || v_mavzu || ':' || current_date)::uuid, r.obyekt_id, null,
      case when r.muddat < current_date then array[r.ijrochi_kompaniya_id, r.beruvchi_kompaniya_id] else array[r.ijrochi_kompaniya_id] end, '{}'::bigint[]);
    v_n := v_n + 1;
  end loop;
  -- Tasdiq zanjiri: navbatdagi qadam muddati.
  for r in select z.id, z.kompaniya_id, z.obyekt_id, s.kompaniya_id as qk, s.muddat from public.t2_hujjat_zanjir z
             join public.t2_hujjat_zanjir_qadam s on s.zanjir_id = z.id and s.holat = 'navbat'
            where z.holat = 'jarayonda' and s.muddat is not null and s.muddat <= current_date + v_oldin and s.muddat >= current_date - 30 loop
    v_mavzu := case when r.muddat < current_date then 'hujjat.muddat_otdi' else 'hujjat.muddat_yaqin' end;
    perform public.t2_outbox_yoz(r.kompaniya_id, v_mavzu, 't2_hujjat_zanjir', r.id, jsonb_build_object('zanjir_id', r.id, 'muddat', r.muddat), null,
      md5('zan:' || r.id || ':' || v_mavzu || ':' || current_date)::uuid, r.obyekt_id, null,
      case when r.muddat < current_date then array[r.qk, r.kompaniya_id] else array[r.qk] end, '{}'::bigint[]);
    v_n := v_n + 1;
  end loop;
  -- Pretenziya: javob muddati (20270303164200).
  v_n := v_n + public._t2_shartnoma_pretenziya_eslatma(v_oldin);
  return jsonb_build_object('ok', true, 'hodisa', v_n);
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as imzo, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prokind = 'f' and (p.proname like 't2\_shartnoma\_pretenziya\_%' or p.proname like '\_t2\_shartnoma\_pretenziya\_%' or p.proname = 't2_hujjat_eslatma_v1') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.imzo);
    execute format('grant execute on function %s to service_role', f.imzo);
    if f.proname <> 't2_hujjat_eslatma_v1' then
      execute format('comment on function %s is %L', f.imzo, 'versiya: texnik (smeta qatorlari o''qilmaydi). Shartnoma pretenziyalari (20270303164200).');
    end if;
  end loop;
end $$;
-- Saqlash siyosati reyestri (yagona ro'yxat: functions/_shared/arxiv-siyosat.ts): pretenziya tarixi huquqiy dalil, o'chirilmaydi.
do $$ begin
  if to_regclass('public.t2_arxiv_siyosat') is not null then
    insert into public.t2_arxiv_siyosat (jadval, rejim, saqlash_kun, kalit, kalit_tur, vaqt, shart_ustun, shart_emas, format, tiklash, izoh) values
    ('t2_shartnoma_pretenziya_tarix', 'saqlanadi', null, null, null, null, null, null, '-', '-', 'pretenziya tarixi: huquqiy dalil, o''chirilmaydi')
    on conflict (jadval) do nothing;
  end if;
end $$;

