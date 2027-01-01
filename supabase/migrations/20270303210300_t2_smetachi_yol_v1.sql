-- 20270303210300 — SMETACHI YO'LI v1: smeta.write / narx.write bor, lekin baza eski rol ro'yxati bilan qaytargan 7 eshik + smetachining kunlik navbati.
-- Asos: 20270303210000_t2_idora_rollar_v1 (smetachi roli), docs/HAR_TOMON.md.
--
-- NEGA: smetachi shlyuzdan (smeta.write / narx.write) o'tadi, bazada esa `rol not in ('admin','superadmin','boss','director','pto')` uni qaytarardi:
--   t2_smeta_import_ruxsat              — smeta yuklash (oddiy va paket), bekor qilish, bog'liqlik, versiyani faollashtirish;
--   t2_addrepl_execute_v1               — qo'shimcha ish, zamena, resurs qo'shish (t2_qoshimcha_ish_yarat_v1, t2_zamena_ish_yarat_v1, t2_resurs_bola_qosh_v1,
--                                          t2_ish_resurslar_bilan_yarat_v1, t2_ish_abc_saqla_v1 shuni chaqiradi);
--   t2_zamena_almashtirish_belgila_v1   — zamena aslning qancha hajmini almashtirishi;
--   t2_resurs_kategoriya_belgila_v1     — resurs kategoriyasi (ЧЕЛ/МАШ/МАТ ...);
--   t2_smeta_narxla_res_v3              — RES dan narx qo'yish;
--   t2_smeta_import_bulk_unlocked_v1    — kichik smetani bir so'rovda yuklash;
--   t2_nakrutka_koef_saqla_v1           — ustama koeffitsienti (narx.write).
-- DIQQAT: t2_smeta_import_ruxsat, t2_smeta_import_bulk_unlocked_v1 va t2_nakrutka_koef_saqla_v1 ni 20261017100629 capability ga bog'lagan, undan keyingi sana bilan yozilgan
--   fayllar esa eski ro'yxatni qaytargan: jonli holat qo'llash tartibiga bog'liq. Shuning uchun har ikki holat qabul qilinadi (ochilgan bo'lsa — tegilmaydi).
-- NIMA O'ZGARADI: har birida BITTA shart kengayadi: rol 'smetachi' VA uning capability si amalda (shaxsan yopilgan bo'lsa — yo'q). Boshqa rollar (prorab ham) uchun javob AYNAN avvalgidek.
-- O'ZGARMAYDI: smeta o'zgarishini tasdiqlash (t2_smeta_ozgarish_tasdiqlash_v1), ierarxiya tiklash, F-2, fakt, pul — smetachiga yopiq.
-- YANGI (faqat o'qish): t2_smeta_navbat_v1 — narxsiz yoki asossiz qo'shimcha/zamena, tugallanmagan versiya va yuklash, o'ziga berilgan topshiriq. Pul summasi qaytmaydi.
--   Obyektdagi narxsiz resurs soni bu yerda QAYTA hisoblanmaydi: mavjud t2_obyekt_jami (kesh) dan o'qiladi.
-- QAYTA YOZILGAN FUNKSIYALAR (jonli ta'rifdan yamaladi, langar 1 marta bo'lishi shart): yuqoridagi 7 ta.
-- Prodga QO'LLANMAGAN (egasi tasdiqlaydi). Ma'lumot yozilmaydi; bitta kichik qisman indeks.
begin;
set local lock_timeout = '3s';

do $do$
declare r record; f record; d text; a text; b text; n integer; soni integer;
begin
  for r in select * from (values
    ('t2_smeta_import_ruxsat', 'v_rol', $s$'admin','superadmin','boss','director','pto'$s$, 'p_kompaniya_id, p_actor_id', 'smeta.write'),
    ('t2_addrepl_execute_v1', 'role_name', $s$'admin','superadmin','boss','director','pto'$s$, 'c, a', 'smeta.write'),
    ('t2_zamena_almashtirish_belgila_v1', 'v_rol', $s$'admin','superadmin','boss','director','pto'$s$, 'p_kompaniya_id, p_actor_id', 'smeta.write'),
    ('t2_resurs_kategoriya_belgila_v1', 'v_rol', $s$'admin','superadmin','boss','director','pto'$s$, 'p_kompaniya_id, p_actor_id', 'smeta.write'),
    ('t2_smeta_import_bulk_unlocked_v1', 'v_rol', $s$'admin','superadmin','boss','director','pto'$s$, 'p_kompaniya_id, p_actor_id', 'smeta.write'),
    ('t2_nakrutka_koef_saqla_v1', 'v_rol', $s$'admin','superadmin','boss','director','pto'$s$, 'p_kompaniya_id, p_actor_id', 'narx.write'),
    ('t2_smeta_narxla_res_v3', 'v_rol', $s$'admin', 'superadmin', 'boss', 'director', 'pto'$s$, 'p_kompaniya_id, p_actor_id', 'narx.write')
  ) z(nom, ozg, royxat, arg, cap) loop
    a := format('if %s not in (%s) then', r.ozg, r.royxat);
    b := format('if %s not in (%s) and not (%s = ''smetachi'' and public.t2_permission_allowed_v2(%s, ''%s'')) then', r.ozg, r.royxat, r.ozg, r.arg, r.cap);
    soni := 0;
    for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nom loop
      soni := soni + 1; d := pg_get_functiondef(f.oid);
      -- Allaqachon capability bilan ochilgan (20261017100629 bog'lashi shu bazada kuchda yoki bu migratsiya qayta qo'llanyapti) — tegilmaydi.
      if position('t2_permission_allowed_v2(' in d) > 0 then
        if position('smetachi' in d) = 0 then raise notice 'TEKSHIRING: % allaqachon ruxsat bo''yicha ishlaydi, bu migratsiya unga tegmadi', r.nom; end if;
        continue;
      end if;
      n := (length(d) - length(replace(d, a, ''))) / length(a);
      if n <> 1 then raise exception 'KUTILMAGAN_TANA: % (langar % marta)', r.nom, n; end if;
      execute replace(d, a, b);
    end loop;
    if soni <> 1 then raise exception 'KUTILMAGAN_SONI: % (% ta)', r.nom, soni; end if;
  end loop;
end $do$;

-- Kompaniya bo'yicha faqat qo'shimcha/zamena qatorlari (butun t2_qator ni o'qimaslik uchun).
create index if not exists t2_qator_ozgarish_komp_ix on public.t2_qator (kompaniya_id, obyekt_id)
  where versiya_holat = 'faol' and (change_type is not null or qoshimcha or zamena);

create or replace function public.t2_smeta_navbat_v1(p_kompaniya_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  c_lim constant integer := 12;
  v_sana date := (now() at time zone 'Asia/Tashkent')::date;
  v_oz jsonb; v_ver jsonb; v_yuk jsonb; v_top jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'smeta.read');

  -- 1) Qo'shimcha ish va zamena: narxi yo'q (barg qatorida narx ham, summa ham NULL; 0 — ongli nol) yoki asosi yo'q (sabab, hujjat, akt — hech biri).
  with recursive oz as materialized (
    select q.id, q.obyekt_id, q.ota_id, q.change_id, q.tur from public.t2_qator q
     where q.kompaniya_id = p_kompaniya_id and q.versiya_holat = 'faol' and (q.change_type is not null or q.qoshimcha or q.zamena)),
  ildiz as (
    select oz.*, o.nom as obyekt_nom from oz
      join public.t2_obyekt o on o.id = oz.obyekt_id and o.kompaniya_id = p_kompaniya_id and o.holat = 'faol'
     -- Hisob birligi — ish: qo'shilgan bo'lim (rz) sanalmaydi, ishning o'z resursi alohida sanalmaydi.
     where oz.tur <> 'rz' and not exists (select 1 from oz ota where ota.id = oz.ota_id and ota.tur <> 'rz') and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)),
  tarkib(ildiz_id, id, d) as (
    select i.id, i.id, 0 from ildiz i
    union all
    select t.ildiz_id, c.id, t.d + 1 from tarkib t join public.t2_qator c on c.ota_id = t.id and c.versiya_holat = 'faol' where t.d < 20),
  narxsiz as (
    select distinct t.ildiz_id from tarkib t join public.t2_qator q on q.id = t.id
     where q.narx is null and q.summa is null
       and coalesce(q.nom, '') !~* 'ЗАТРАТЫ\s+ТРУДА\s+МАШИНИСТ'   -- t2_obyekt_jami.narxsiz bilan bir xil istisno
       and not exists (select 1 from public.t2_qator b where b.ota_id = q.id and b.versiya_holat = 'faol')),
  belgi as (
    select i.id, i.obyekt_id, i.obyekt_nom, (n.ildiz_id is not null) as narxsiz,
           (nullif(btrim(coalesce(so.sabab, '')), '') is null and so.evidence_hujjat_id is null
            and not exists (select 1 from public.t2_akt_qator aq join public.t2_akt k on k.id = aq.akt_id
                             where aq.qator_id = i.id and k.holat not in ('bekor', 'rad'))) as asossiz
      from ildiz i left join narxsiz n on n.ildiz_id = i.id left join public.t2_smeta_ozgarish so on so.id = i.change_id),
  guruh as (
    select b.obyekt_id, b.obyekt_nom, count(*) filter (where b.narxsiz) as narxsiz, count(*) filter (where b.asossiz) as asossiz
      from belgi b where b.narxsiz or b.asossiz group by b.obyekt_id, b.obyekt_nom)
  select jsonb_build_object('narxsiz', coalesce(sum(g.narxsiz), 0), 'asossiz', coalesce(sum(g.asossiz), 0), 'obyekt_soni', count(*),
           'obyektlar', (select coalesce(jsonb_agg(to_jsonb(z) order by z.narxsiz desc, z.asossiz desc, z.obyekt_id), '[]'::jsonb)
                           from (select * from guruh order by narxsiz desc, asossiz desc, obyekt_id limit c_lim) z))
    into v_oz from guruh g;

  -- 2) Solishtirish uchun qo'shilgan versiya: yuklanishi tugamagan yoki mosligi tasdiqlanmagan qatorlari bor.
  with v as (
    select v.id, v.obyekt_id, o.nom as obyekt_nom, v.nom, v.holat, v.yangilandi,
           (select count(*) from public.t2_smeta_versiya_moslik m where m.versiya_id = v.id and m.tasdiq = 'kutilmoqda') as kutilmoqda
      from public.t2_smeta_versiya v
      join public.t2_obyekt o on o.id = v.obyekt_id and o.kompaniya_id = p_kompaniya_id and o.holat = 'faol'
     where v.kompaniya_id = p_kompaniya_id and v.holat in ('yuklanmoqda', 'tayyor') and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)),
  k as (select * from v where v.holat = 'yuklanmoqda' or v.kutilmoqda > 0)
  select jsonb_build_object('soni', (select count(*) from k),
           'royxat', (select coalesce(jsonb_agg(to_jsonb(z) order by z.yangilandi desc, z.id desc), '[]'::jsonb) from (select * from k order by yangilandi desc, id desc limit c_lim) z))
    into v_ver;

  -- 3) Boshlangan, lekin yakunlanmagan smeta yuklash (oxirgi 30 kun).
  with s as (
    select 'oddiy'::text as tur, s.id, s.obyekt_id, s.qator_soni, s.yangilandi from public.t2_smeta_import_sessiya s
     where s.kompaniya_id = p_kompaniya_id and s.holat = 'ochiq' and s.yangilandi > now() - interval '30 days'
    union all
    select 'paket', p.id, p.obyekt_id, p.qator_soni, p.yangilandi from public.t2_smeta_paket_import_sessiya p
     where p.kompaniya_id = p_kompaniya_id and p.holat = 'ochiq' and p.yangilandi > now() - interval '30 days'),
  k as (select s.*, o.nom as obyekt_nom from s join public.t2_obyekt o on o.id = s.obyekt_id and o.kompaniya_id = p_kompaniya_id and o.holat = 'faol'
         where public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id))
  select jsonb_build_object('soni', (select count(*) from k),
           'royxat', (select coalesce(jsonb_agg(to_jsonb(z) order by z.yangilandi desc, z.id desc), '[]'::jsonb) from (select * from k order by yangilandi desc, id desc limit c_lim) z))
    into v_yuk;

  -- 4) O'ziga nomma-nom berilgan ochiq topshiriqlar (kompaniyaning qolgan topshiriqlari emas).
  with k as (
    select t.id, t.sarlavha, t.holat, t.muddat, t.obyekt_id, o.nom as obyekt_nom, coalesce(t.muddat < v_sana, false) as kechikdi
      from public.t2_topshiriq t left join public.t2_obyekt o on o.id = t.obyekt_id
     where t.ijrochi_kompaniya_id = p_kompaniya_id and t.ijrochi_foydalanuvchi_id = p_actor_id and t.holat in ('berildi', 'qabul_qilindi', 'bajarilmoqda', 'qaytarildi'))
  select jsonb_build_object('soni', (select count(*) from k),
           'royxat', (select coalesce(jsonb_agg(to_jsonb(z) order by z.muddat nulls last, z.id), '[]'::jsonb) from (select * from k order by muddat nulls last, id limit c_lim) z))
    into v_top;

  return jsonb_build_object('ok', true, 'sana', v_sana, 'ozgarish', v_oz, 'versiya', v_ver, 'yuklash', v_yuk, 'topshiriq', v_top);
end $$;
comment on function public.t2_smeta_navbat_v1(bigint, bigint) is 'Smetachining kunlik navbati (faqat o''qish, pulsiz). t2_qator: versiya_holat = ''faol''.';
revoke all on function public.t2_smeta_navbat_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_smeta_navbat_v1(bigint, bigint) to service_role;

commit;
