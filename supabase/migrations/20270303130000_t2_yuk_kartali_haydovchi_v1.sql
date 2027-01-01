-- LOGISTIKA: akkauntsiz haydovchi (kartochka) birja reysida va tashuvchining «menga qarz» ro'yxati.
-- 1) t2_yb_bron.haydovchi_karta_id: dispetcher qabul qilingan reysga login-siz haydovchini (t2_yb_haydovchi kartochkasi) va mashinani biriktiradi.
-- 2) Qadamlar (keldi, yuklandi, yolda, yetkazdi) haydovchi NOMIDAN: qoida va tekshiruv — mavjud t2_yb_p2_qadam_v1 (nusxa yo'q); kim belgilagani hodisa jurnaliga
--    alohida yoziladi ('karta_qadam': actor_id = dispetcher, meta = kartochka va qadam). Foto isboti — mavjud t2_yb_p2_dalil_v1 (yaratuvchi_id = dispetcher).
-- 3) O'qish: firmaning kartali reyslari; bitta reysning kartali haydovchisi (hujjat uchun, reys ishtirokchisiga); yetkazilgan reyslar mijoz bo'yicha (yig'indi YO'Q —
--    frontend hisob-yadro bilan qo'shadi; to'lov tushgani faqat t2_yb_tolov ko'zgusi bor reysda ma'lum, qolganida NULL = noma'lum).
-- 4) Kartochka nomi va guvohnomasi reysga NUSXALANADI: ochiq reysda kartochka tuzatilsa nusxa yangilanadi, yopilgan reys hujjati o'zgarmaydi. Yo'lda kartochka
--    akkauntga bog'lansa — ochiq reys o'sha haydovchiga o'tadi.
-- 5) Bitta firma — bitta profil: ikkinchi dispetcher mavjud firma profilida ishlaydi (mashina qo'shadi, yuk topadi), takror profil ochilmaydi; reysi bor yakka profil firmaga
--    aylanmaydi, reysi, mashinasi, haydovchisi yoki taklifi bor firma profili yakkaga yoki boshqa kompaniyaga o'tmaydi. Profilni ochgan odam firmadan chiqsa, profil
--    hozirgi dispetcherga topshiriladi, u ham bo'lmasa egasiz qoladi (_t2_yb_profil_topshir; t2_azolik ga 2 trigger, foydalanuvchi_id NOT NULL emas): bildirishnoma ketgan odamga bormaydi,
--    u o'ziga yakka yoki boshqa firmada yangi profil ocha oladi.
-- QAYTA YOZILGAN MAVJUD FUNKSIYALAR (4 ta, imzo va javob shakli o'sha; .rollback.sql avvalgi matnini qaytaradi):
--   _t2_yb_tashuvchi_ruxsat — firma profili faqat hozirgi logistics.dispatch ruxsati bilan (profilni ochgan odam firmadan chiqsa ko'rmaydi);
--   _t2_yb_tashuvchi_tanla — o'z profili yo'q dispetcher yagona firmasining profilini oladi; t2_yb_p2_reys_v1 — firmadan chiqqan odamga reyslar ko'rinmaydi;
--   t2_yb_bosh_v1 — reysdagi kartali haydovchi «bo'sh» deb sanalmaydi.
-- JOYIDA YAMALGAN FUNKSIYALAR (12 ta: joriy ta'rifi pg_get_functiondef bilan olinib, faqat langar parcha almashtiriladi; .rollback.sql teskarisini qiladi):
--   profil «kim ochgan» bo'yicha emas, hozirgi huquq bo'yicha tanlanadi (_t2_yb_tashuvchi_ozim) — t2_yb_tashuvchi_ol_v1, t2_yb_p1_reys_v1, t2_yb_p1_yaqin_v1, t2_yb_p2_qabul_v1,
--   t2_yb_p3_menga_taklif_v1, t2_yb_p5_takliflarim_v1, t2_yb_p5_taklif_javob_v1, t2_yb_p5_baho_ol_v1, t2_yb_p5_yuk_egalari_v1, t2_yb_narx_belgi_v1, t2_lg_bekat_ol_v1 (bo'lsa);
--   t2_yb_tashuvchi_saqla_v1 — firmaning istalgan dispetcheri mavjud firma profiliga mashina qo'shadi (nomi va telefoni o'zgarmaydi).
-- Qolganlari o'zgarmaydi: kartochka biriktirilganda haydovchi_id = NULL, shuning uchun eski yo'llarda reys firma dispetcheriniki.
-- Akkauntli haydovchi tayinlansa (t2_yb_p2_tayinla_v1) kartochka bog'i trigger bilan olinadi. Pul harakati yo'q. Hamma RPC faqat service_role. Qaytarish: .rollback.sql
begin;
set local lock_timeout = '5s';

alter table public.t2_yb_bron add column if not exists haydovchi_karta_id bigint references public.t2_yb_haydovchi(id) on delete set null;
-- Tayinlangan paytdagi nusxa (hujjat uchun); kartochka keyin o'zgarsa yopilgan reysda eskisi qoladi.
alter table public.t2_yb_bron add column if not exists karta_ism text;
alter table public.t2_yb_bron add column if not exists karta_guvohnoma text;
alter table public.t2_yb_bron add column if not exists karta_telefon text;
create index if not exists t2_yb_bron_karta_idx on public.t2_yb_bron (haydovchi_karta_id) where haydovchi_karta_id is not null;
create index if not exists t2_yb_bron_tashuvchi_idx on public.t2_yb_bron (tashuvchi_id, id);

-- Reysda bitta haydovchi: akkauntli haydovchi tayinlansa kartochka bog'i olinadi.
create or replace function public._t2_yb_karta_trg() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  new.haydovchi_karta_id := null; new.karta_ism := null; new.karta_guvohnoma := null; new.karta_telefon := null;
  return new;
end $$;
drop trigger if exists t2_yb_karta_tozala on public.t2_yb_bron;
create trigger t2_yb_karta_tozala before update of haydovchi_id on public.t2_yb_bron for each row
  when (new.haydovchi_id is not null and new.haydovchi_karta_id is not null) execute function public._t2_yb_karta_trg();

-- Kartochka o'zgardi: ochiq reyslardagi nusxa yangilanadi; akkauntga bog'landi — ochiq reyslar o'sha haydovchiga o'tadi (aks holda u o'z reysini ko'rmay qolardi).
create or replace function public._t2_yb_karta_surat_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare b record;
begin
  if new.foydalanuvchi_id is not null and old.foydalanuvchi_id is null then
    for b in update public.t2_yb_bron set haydovchi_id = new.foydalanuvchi_id where haydovchi_karta_id = new.id and haydovchi_id is null and holat in ('bron', 'yolda') returning id, yuk_id loop
      perform public._t2_yb_hodisa(b.yuk_id, b.id, 'tayinlandi', null, jsonb_build_object('haydovchi_id', new.foydalanuvchi_id, 'oldingi_karta_id', new.id, 'sabab', 'akkaunt_boglandi'));
    end loop;
  else
    update public.t2_yb_bron set karta_ism = new.ism, karta_guvohnoma = new.guvohnoma_raqam, karta_telefon = new.telefon where haydovchi_karta_id = new.id and haydovchi_id is null and holat in ('bron', 'yolda');
  end if;
  return null;
end $$;
drop trigger if exists t2_yb_karta_surat on public.t2_yb_haydovchi;
create trigger t2_yb_karta_surat after update of ism, telefon, guvohnoma_raqam, foydalanuvchi_id on public.t2_yb_haydovchi for each row
  when (old.ism is distinct from new.ism or old.telefon is distinct from new.telefon or old.guvohnoma_raqam is distinct from new.guvohnoma_raqam
     or old.foydalanuvchi_id is distinct from new.foydalanuvchi_id) execute function public._t2_yb_karta_surat_trg();

-- Profil qo'riqchisi: bitta kompaniyaga bitta firma profili; reysi bor profil turini (yakka <-> firma) yoki kompaniyasini o'zgartirmaydi — birovning reyslari boshqaga o'tib ketardi.
-- Firma profilida mashina, haydovchi yoki taklif bo'lsa ham: aks holda profilni ochgan odam firma parkini o'zi bilan olib ketardi.
create or replace function public._t2_yb_profil_qoriq_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' then
    if exists (select 1 from public.t2_yb_bron where tashuvchi_id = old.id) or (old.tur = 'firma' and (exists (select 1 from public.t2_yb_mashina where tashuvchi_id = old.id)
        or exists (select 1 from public.t2_yb_haydovchi where tashuvchi_id = old.id) or exists (select 1 from public.t2_yb_taklif where tashuvchi_id = old.id))) then
      raise exception 'YB_PROFIL_REYSLI' using errcode = 'P0001'; end if;
  end if;
  if new.tur = 'firma' then
    perform pg_advisory_xact_lock(hashtextextended('t2_yb_firma|' || new.kompaniya_id, 0));
    if exists (select 1 from public.t2_yb_tashuvchi t where t.kompaniya_id = new.kompaniya_id and t.tur = 'firma' and t.id is distinct from new.id) then
      raise exception 'YB_FIRMA_BOR' using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
drop trigger if exists t2_yb_profil_qoriq_ins on public.t2_yb_tashuvchi;
create trigger t2_yb_profil_qoriq_ins before insert on public.t2_yb_tashuvchi for each row when (new.tur = 'firma') execute function public._t2_yb_profil_qoriq_trg();
drop trigger if exists t2_yb_profil_qoriq_upd on public.t2_yb_tashuvchi;
-- Kompaniya o'chirilganda FK kompaniya_id ni NULL qiladi — bunga to'sqinlik qilinmaydi.
create trigger t2_yb_profil_qoriq_upd before update of tur, kompaniya_id on public.t2_yb_tashuvchi for each row
  when (old.tur is distinct from new.tur or (old.kompaniya_id is distinct from new.kompaniya_id and new.kompaniya_id is not null)) execute function public._t2_yb_profil_qoriq_trg();

-- Firma profili — faqat hozirgi ruxsat bilan; yakka profil — egasiniki.
create or replace function public._t2_yb_tashuvchi_ruxsat(p_t public.t2_yb_tashuvchi, p_actor bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p_t.holat = 'faol' and case when p_t.tur = 'yakka' then p_t.foydalanuvchi_id = p_actor
    else p_t.kompaniya_id is not null and public.t2_permission_allowed_v2(p_t.kompaniya_id, p_actor, 'logistics.dispatch') end
$$;

-- tashuvchi_id berilsa o'sha; aks holda o'z profili; u ham bo'lmasa (yoki u eski firmasiniki bo'lsa) — aktor dispetcher bo'lgan YAGONA firma profili. Bir nechta bo'lsa taxmin qilinmaydi.
create or replace function public._t2_yb_tashuvchi_tanla(p_actor bigint, p_data jsonb) returns public.t2_yb_tashuvchi
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v public.t2_yb_tashuvchi; v_oz public.t2_yb_tashuvchi; v_id bigint := public._t2_yb_son(p_data, 'tashuvchi_id')::bigint; v_ids bigint[];
begin
  if v_id is null then
    select * into v_oz from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor;
    if v_oz.id is not null and public._t2_yb_tashuvchi_ruxsat(v_oz, p_actor) then return v_oz; end if;
    select array_agg(t.id) into v_ids from public.t2_azolik a join public.t2_yb_tashuvchi t on t.kompaniya_id = a.kompaniya_id and t.tur = 'firma'
     where a.foydalanuvchi_id = p_actor and a.holat = 'faol' and public._t2_yb_tashuvchi_ruxsat(t, p_actor);
    v_id := case when cardinality(v_ids) = 1 then v_ids[1] else v_oz.id end;
  end if;
  select * into v from public.t2_yb_tashuvchi where id = v_id;
  if not found then raise exception 'YB_TASHUVCHI_YOQ' using errcode = 'P0002'; end if;
  if not public._t2_yb_tashuvchi_ruxsat(v, p_actor) then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  return v;
end $$;

-- Aktorning profili: o'ziniki (yakka, yoki firmada HOZIR dispetcher bo'lsa), aks holda u dispetcher bo'lgan yagona firma profili. Yo'q yoki noaniq bo'lsa NULL qator (xato emas).
create or replace function public._t2_yb_tashuvchi_ozim(p_actor bigint) returns public.t2_yb_tashuvchi
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v public.t2_yb_tashuvchi; v_ids bigint[];
begin
  select * into v from public.t2_yb_tashuvchi t where t.foydalanuvchi_id = p_actor
     and (t.tur = 'yakka' or (t.kompaniya_id is not null and public.t2_permission_allowed_v2(t.kompaniya_id, p_actor, 'logistics.dispatch')));
  if found then return v; end if;
  select array_agg(t.id) into v_ids from public.t2_azolik a join public.t2_yb_tashuvchi t on t.kompaniya_id = a.kompaniya_id and t.tur = 'firma'
   where a.foydalanuvchi_id = p_actor and a.holat = 'faol' and public._t2_yb_tashuvchi_ruxsat(t, p_actor);
  if cardinality(v_ids) = 1 then select * into v from public.t2_yb_tashuvchi where id = v_ids[1]; end if;
  return v;
end $$;

-- Egasi ketgan firma profili vaqtincha egasiz bo'lishi mumkin; yakka profil doim odamniki.
alter table public.t2_yb_tashuvchi alter column foydalanuvchi_id drop not null;
alter table public.t2_yb_tashuvchi drop constraint if exists t2_yb_tashuvchi_yakka_egasi_ck;
alter table public.t2_yb_tashuvchi add constraint t2_yb_tashuvchi_yakka_egasi_ck check (tur = 'firma' or foydalanuvchi_id is not null);

-- Firma profilini ochgan odam endi dispetcher bo'lmasa, profil p_kimga ga (NULL — firmaning profilsiz dispetcherlaridan biriga) topshiriladi. Mashina, haydovchi, reyslarga tegilmaydi.
create or replace function public._t2_yb_profil_topshir(p_tashuvchi_id bigint, p_kimga bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v public.t2_yb_tashuvchi; v_k bigint;
begin
  select * into v from public.t2_yb_tashuvchi where id = p_tashuvchi_id and tur = 'firma' and kompaniya_id is not null for update;
  if not found or (v.foydalanuvchi_id is not null and public.t2_permission_allowed_v2(v.kompaniya_id, v.foydalanuvchi_id, 'logistics.dispatch')) then return; end if;
  select a.foydalanuvchi_id into v_k from public.t2_azolik a
   where a.kompaniya_id = v.kompaniya_id and a.holat = 'faol' and (p_kimga is null or a.foydalanuvchi_id = p_kimga)
     and public.t2_permission_allowed_v2(v.kompaniya_id, a.foydalanuvchi_id, 'logistics.dispatch')
     and not exists (select 1 from public.t2_yb_tashuvchi x where x.foydalanuvchi_id = a.foydalanuvchi_id)
   order by a.foydalanuvchi_id limit 1;
  -- Mos dispetcher yo'q: profil egasiz qoladi (xabar hech kimga bormaydi), firmaning birinchi dispetcheri mashina saqlaganda unga o'tadi. Joy belgisi ketgan odamniki edi.
  if v_k is not null or v.foydalanuvchi_id is not null then
    update public.t2_yb_tashuvchi set foydalanuvchi_id = v_k, onlayn = false, joy_lat = null, joy_lng = null, joy_vaqt = null, versiya = versiya + 1 where id = v.id; end if;
end $$;

-- A'zolik to'xtasa yoki roli o'zgarsa darhol topshiriladi: yuk xabarlari ketgan odamga bormasin. Xato a'zolik amalini to'xtatmaydi.
create or replace function public._t2_yb_azolik_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_yb_profil_topshir(t.id, null) from public.t2_yb_tashuvchi t where t.foydalanuvchi_id = old.foydalanuvchi_id and t.tur = 'firma' and t.kompaniya_id = old.kompaniya_id;
  return null;
exception when others then
  raise warning 't2_yb profil topshirish xatosi: %', sqlerrm;
  return null;
end $$;
drop trigger if exists t2_yb_azolik_upd on public.t2_azolik;
create trigger t2_yb_azolik_upd after update on public.t2_azolik for each row when (to_jsonb(old) is distinct from to_jsonb(new)) execute function public._t2_yb_azolik_trg();
drop trigger if exists t2_yb_azolik_del on public.t2_azolik;
create trigger t2_yb_azolik_del after delete on public.t2_azolik for each row execute function public._t2_yb_azolik_trg();

-- Reyslar: tayinlangan haydovchi, yakka egasi yoki firmaning hozirgi dispetcheri.
-- Narx: yakka egasi va firma dispetcheriga. Firma tayinlagan haydovchiga NULL va pul_korinadi=false (docs/YUK_TAKSI.md; reys hujjati t2_yb_hujjat_ol_v1 bilan bir xil qoida).
create or replace function public.t2_yb_p2_reys_v1(p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  return jsonb_build_object('ok', true, 'bronlar', coalesce((select jsonb_agg(z order by z.id desc) from (
    select b.id, b.yuk_id, b.holat, b.qadam, case when p.kor then b.narx_qqs_siz end as narx_qqs_siz, p.kor as pul_korinadi,
      y.nom as yuk, y.a_nom, y.b_nom, y.a_lat, y.a_lng, y.b_lat, y.b_lng, b.yetkazildi_vaqt, b.haydovchi_id,
      (select f.ism from public.t2_foydalanuvchi f where f.id = b.haydovchi_id) as haydovchi, y.buyurtma_id,
      public._t2_yb_p2_bron_ruxsat(b, p_actor_id) as mening,
      exists (select 1 from public.t2_yb_baho h where h.bron_id = b.id and h.kimdan_turi = 'tashuvchi') as baholangan
    from public.t2_yb_bron b join public.t2_yb_yuk y on y.id = b.yuk_id join public.t2_yb_tashuvchi t on t.id = b.tashuvchi_id
      cross join lateral (select public._t2_yb_tashuvchi_ruxsat(t, p_actor_id) as kor) p
    where b.holat <> 'bekor' and (b.haydovchi_id = p_actor_id or (t.tur = 'yakka' and t.foydalanuvchi_id = p_actor_id)
      or (t.kompaniya_id is not null and public.t2_permission_allowed_v2(t.kompaniya_id, p_actor_id, 'logistics.dispatch')))
    order by b.id desc limit 50) z), '[]'::jsonb));
end $$;

-- Hozir bo'sh mashina va haydovchilar: reysdagi kartali haydovchi ham band.
create or replace function public.t2_yb_bosh_v1(p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare tsh public.t2_yb_tashuvchi; v jsonb;
begin
  tsh := public._t2_yb_tashuvchi_tanla(p_actor_id, p_data);
  with band as (select b.mashina_id, b.haydovchi_id, b.haydovchi_karta_id from public.t2_yb_bron b where b.tashuvchi_id = tsh.id and b.holat in ('bron', 'yolda')),
  m as (select x.id, x.davlat_raqami from public.t2_yb_mashina x where x.tashuvchi_id = tsh.id and x.holat = 'faol'),
  h as (select x.id, x.foydalanuvchi_id, coalesce(x.dam, false) as dam from public.t2_yb_haydovchi x where x.tashuvchi_id = tsh.id and x.holat = 'faol'),
  bm as (select m.id, m.davlat_raqami from m where not exists (select 1 from band where band.mashina_id = m.id))
  select jsonb_build_object('ok', true, 'tashuvchi_id', tsh.id,
    'jami_mashina', (select count(*) from m), 'bosh_mashina', (select count(*) from bm),
    'raqamlar', (select coalesce(jsonb_agg(z.davlat_raqami order by z.id), '[]'::jsonb) from (select * from bm order by id limit 5) z),
    'jami_haydovchi', (select count(*) from h),
    'bosh_haydovchi', (select count(*) from h where not h.dam and not exists (select 1 from band where band.haydovchi_id = h.foydalanuvchi_id or band.haydovchi_karta_id = h.id)),
    'dam_haydovchi', (select count(*) from h where h.dam))
    into v;
  return v;
end $$;

-- Profil «kim ochgan» bo'yicha emas, hozirgi huquq bo'yicha: firmadan ketgan odam firma summalari, takliflari va yuklarini o'qimaydi, qolgan dispetcher esa ko'radi va mashina qo'shadi.
create or replace function pg_temp.yb_yama(p_fn text, p_juft text[]) returns void language plpgsql as $y$
declare v_fn oid := to_regprocedure(p_fn); d text; i integer;
begin
  if v_fn is null then raise exception 'YB_YAMA_DRIFT: % topilmadi', p_fn; end if;
  d := replace(pg_get_functiondef(v_fn), chr(13), '');
  for i in 1 .. array_length(p_juft, 1) loop
    if position(p_juft[i][2] in d) > 0 and (position(p_juft[i][1] in p_juft[i][2]) > 0 or position(p_juft[i][1] in d) = 0) then continue; end if; -- allaqachon shu holatda
    if length(d) - length(replace(d, p_juft[i][1], '')) <> length(p_juft[i][1]) then
      raise exception 'YB_YAMA_DRIFT: % - langar bitta emas: %', p_fn, left(p_juft[i][1], 120); end if;
    d := replace(d, p_juft[i][1], p_juft[i][2]);
  end loop;
  execute d;
end $y$;
select pg_temp.yb_yama('public.t2_yb_tashuvchi_ol_v1(bigint,text,jsonb)', array[
  array[$e$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id;
    if not found then return jsonb_build_object('ok', true, 'bolim', 'profil'$e$, $n$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
    if tsh.id is null then return jsonb_build_object('ok', true, 'bolim', 'profil'$n$],
  array[$e$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id;
    if not found then return jsonb_build_object('ok', true, 'bolim', 'meniki'$e$, $n$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
    if tsh.id is null then return jsonb_build_object('ok', true, 'bolim', 'meniki'$n$]]);
select pg_temp.yb_yama('public.t2_yb_p1_reys_v1(bigint)', array[
  array[$e$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id;
  if not found then$e$, $n$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
  if tsh.id is null then$n$]]);
select pg_temp.yb_yama('public.t2_yb_p3_menga_taklif_v1(bigint)', array[
  array[$e$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id;
  if not found then$e$, $n$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
  if tsh.id is null then$n$]]);
select pg_temp.yb_yama('public.t2_yb_p5_takliflarim_v1(bigint)', array[
  array[$e$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id;
  if not found then$e$, $n$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
  if tsh.id is null then$n$]]);
select pg_temp.yb_yama('public.t2_yb_p5_baho_ol_v1(bigint)', array[
  array[$e$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id;$e$, $n$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);$n$]]);
select pg_temp.yb_yama('public.t2_yb_p1_yaqin_v1(bigint,jsonb)', array[
  array[$e$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id and holat = 'faol';
  if not found then$e$, $n$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
  if tsh.id is null or tsh.holat <> 'faol' then$n$]]);
select pg_temp.yb_yama('public.t2_yb_narx_belgi_v1(bigint,jsonb)', array[
  array[$e$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id and holat = 'faol';
  if not found then$e$, $n$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
  if tsh.id is null or tsh.holat <> 'faol' then$n$]]);
select pg_temp.yb_yama('public.t2_yb_p5_yuk_egalari_v1(bigint,jsonb)', array[
  array[$e$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id and holat = 'faol';
  if not found then$e$, $n$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
  if tsh.id is null or tsh.holat <> 'faol' then$n$]]);
select pg_temp.yb_yama('public.t2_yb_p5_taklif_javob_v1(bigint,uuid,jsonb)', array[
  array[$e$select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id and holat = 'faol';
  if not found then$e$, $n$tsh := public._t2_yb_tashuvchi_ozim(p_actor_id);
  if tsh.id is null or tsh.holat <> 'faol' then$n$]]);
select pg_temp.yb_yama('public.t2_yb_p2_qabul_v1(bigint,uuid,jsonb)', array[
  array[$e$select id into v_tid from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id;$e$, $n$v_tid := (public._t2_yb_tashuvchi_ozim(p_actor_id)).id;$n$]]);
select pg_temp.yb_yama('public.t2_yb_tashuvchi_saqla_v1(bigint,uuid,jsonb)', array[
  array[$e$  select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id for update;
  if not found then
    insert$e$, $n$  -- Eski firmasidan ketgan odam yakka profil yoki boshqa firmada profil ochyapti: eski firma profili eski firmada qoladi.
  perform public._t2_yb_profil_topshir(t.id, null) from public.t2_yb_tashuvchi t where t.foydalanuvchi_id = p_actor_id and t.tur = 'firma' and t.kompaniya_id is distinct from v_kid;
  -- Firma profili allaqachon bor: shu firmaning dispetcheri unga mashina qo'shadi (nomi, telefoni o'zgarmaydi); profilni ochgan odam ketgan bo'lsa profil shu dispetcherga o'tadi.
  if v_kid is not null then
    select * into tsh from public.t2_yb_tashuvchi where kompaniya_id = v_kid and tur = 'firma' order by (foydalanuvchi_id = p_actor_id) desc nulls last, id limit 1 for update;
  end if;
  if tsh.id is not null and tsh.foydalanuvchi_id is distinct from p_actor_id then
    perform public._t2_yb_profil_topshir(tsh.id, p_actor_id);
  else
  select * into tsh from public.t2_yb_tashuvchi where foydalanuvchi_id = p_actor_id for update;
  if not found then
    insert$n$],
  array[$e$      versiya = versiya + 1 where id = tsh.id returning * into tsh;
  end if;
$e$, $n$      versiya = versiya + 1 where id = tsh.id returning * into tsh;
  end if;
  end if;
$n$]]);
do $b$ begin if to_regprocedure('public.t2_lg_bekat_ol_v1(bigint,jsonb)') is not null then -- logistika markazi (20270219160000) qo'llanmagan bazada yo'q
  perform pg_temp.yb_yama('public.t2_lg_bekat_ol_v1(bigint,jsonb)', array[array[$e$v_tsh := exists (select 1 from public.t2_yb_tashuvchi t where t.foydalanuvchi_id = p_actor_id)$e$, $n$v_tsh := (public._t2_yb_tashuvchi_ozim(p_actor_id)).id is not null$n$]]); end if; end $b$;

-- Kartochkani (va ixtiyoriy mashinani) reysga biriktirish: yuk ortilguncha, faqat o'z firmasining faol kartochkasi va mashinasi.
create or replace function public.t2_yb_karta_tayinla_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; tsh public.t2_yb_tashuvchi; b public.t2_yb_bron; h public.t2_yb_haydovchi; m public.t2_yb_mashina; v_tonna numeric;
  v_m bigint := public._t2_yb_son(p_data, 'mashina_id')::bigint;
begin
  tsh := public._t2_yb_oz_firma(p_actor_id, p_data);
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'karta_tayinla'); if v_t is not null then return v_t; end if;
  select * into b from public.t2_yb_bron where id = public._t2_yb_son(p_data, 'bron_id')::bigint and tashuvchi_id = tsh.id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  if b.holat <> 'bron' or b.qadam not in ('bron', 'keldi') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', b.holat, 'qadam', b.qadam); end if;
  select * into h from public.t2_yb_haydovchi where id = public._t2_yb_son(p_data, 'haydovchi_karta_id')::bigint and tashuvchi_id = tsh.id and holat = 'faol';
  if not found then return jsonb_build_object('ok', false, 'code', 'HAYDOVCHI_FIRMANIKI_EMAS'); end if;
  -- Akkaunti bor haydovchi qadamlarni o'zi bajaradi: u mavjud t2_yb_p2_tayinla_v1 bilan tayinlanadi.
  if h.foydalanuvchi_id is not null then return jsonb_build_object('ok', false, 'code', 'HAYDOVCHI_AKKAUNTLI', 'haydovchi_id', h.foydalanuvchi_id); end if;
  if v_m is not null then
    select * into m from public.t2_yb_mashina where id = v_m and tashuvchi_id = tsh.id and holat = 'faol';
    if not found then return jsonb_build_object('ok', false, 'code', 'MASHINA_FIRMANIKI_EMAS'); end if;
    select tonna into v_tonna from public.t2_yb_yuk where id = b.yuk_id;
    -- Noma'lum sig'im yoki og'irlik to'siq emas (NULL — noma'lum); bron yaratishdagi qoida bilan bir xil.
    if m.yuk_t is not null and v_tonna is not null and m.yuk_t < v_tonna then return jsonb_build_object('ok', false, 'code', 'SIGIM_YETMAYDI'); end if;
  end if;
  update public.t2_yb_bron set haydovchi_id = null, haydovchi_karta_id = h.id, karta_ism = h.ism, karta_guvohnoma = h.guvohnoma_raqam, karta_telefon = h.telefon,
    mashina_id = coalesce(v_m, mashina_id), tayinlandi_vaqt = now() where id = b.id;
  -- Bildirishnoma yo'q: kartochkaning akkaunti yo'q, xabar oladigan odam yo'q.
  perform public._t2_yb_hodisa(b.yuk_id, b.id, 'tayinlandi', p_actor_id, jsonb_strip_nulls(jsonb_build_object('haydovchi_karta_id', h.id, 'mashina_id', v_m, 'oldingi_haydovchi_id', b.haydovchi_id)));
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'karta_tayinla', jsonb_build_object('ok', true, 'bron_id', b.id, 'haydovchi_karta_id', h.id));
end $$;

-- Haydovchi nomidan qadam: faqat kartochka biriktirilgan reysda. Tartib, foto va qabul qiluvchi qoidalari — t2_yb_p2_qadam_v1 ning o'zida.
create or replace function public.t2_yb_karta_qadam_v1(p_actor_id bigint, p_operation_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_t jsonb; v_r jsonb; tsh public.t2_yb_tashuvchi; b public.t2_yb_bron;
begin
  tsh := public._t2_yb_oz_firma(p_actor_id, p_data);
  v_t := public._t2_yb_takror(p_actor_id, p_operation_id, 'karta_qadam'); if v_t is not null then return v_t; end if;
  select * into b from public.t2_yb_bron where id = public._t2_yb_son(p_data, 'bron_id')::bigint and tashuvchi_id = tsh.id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  if b.haydovchi_karta_id is null or b.haydovchi_id is not null then return jsonb_build_object('ok', false, 'code', 'KARTA_BIRIKTIRILMAGAN'); end if;
  v_r := public.t2_yb_p2_qadam_v1(p_actor_id, md5(p_operation_id::text || ':karta_qadam')::uuid, p_data);
  if not coalesce((v_r ->> 'ok')::boolean, false) then return v_r; end if;
  perform public._t2_yb_hodisa(b.yuk_id, b.id, 'karta_qadam', p_actor_id, jsonb_build_object('haydovchi_karta_id', b.haydovchi_karta_id, 'qadam', v_r ->> 'qadam'));
  return public._t2_yb_saqla_op(p_actor_id, p_operation_id, 'karta_qadam', jsonb_build_object('ok', true, 'bron_id', b.id, 'qadam', v_r ->> 'qadam', 'haydovchi_karta_id', b.haydovchi_karta_id));
end $$;

-- Firmaning kartali reyslari (t2_yb_p2_reys_v1 ro'yxatiga qo'shib o'qiladi).
create or replace function public.t2_yb_karta_reys_ol_v1(p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare tsh public.t2_yb_tashuvchi;
begin
  tsh := public._t2_yb_oz_firma(p_actor_id, p_data);
  return jsonb_build_object('ok', true, 'reyslar', coalesce((select jsonb_agg(to_jsonb(z) order by z.bron_id desc) from (
    select b.id as bron_id, b.haydovchi_karta_id, b.karta_ism as ism, b.karta_telefon as telefon
      from public.t2_yb_bron b
     where b.tashuvchi_id = tsh.id and b.haydovchi_karta_id is not null and b.haydovchi_id is null and b.holat <> 'bekor' order by b.id desc limit 50) z), '[]'::jsonb));
end $$;

-- Bitta reysning kartali haydovchisi (TTN, yo'l varag'i) va qadamlarni kim belgilagani. Reys ishtirokchisiga; telefon — faqat tashuvchi tomonga.
create or replace function public.t2_yb_karta_haydovchi_ol_v1(p_actor_id bigint, p_bron_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b public.t2_yb_bron; v_rol text;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  select * into b from public.t2_yb_bron where id = p_bron_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  v_rol := public._t2_yb_reys_rol_v1(b, p_actor_id);
  if v_rol is null then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  return jsonb_build_object('ok', true, 'bron_id', b.id,
    'haydovchi', case when b.haydovchi_karta_id is null or b.haydovchi_id is not null then null else jsonb_build_object('haydovchi_karta_id', b.haydovchi_karta_id,
      'ism', b.karta_ism, 'guvohnoma_raqam', b.karta_guvohnoma, 'telefon', case when v_rol = 'tashuvchi' then b.karta_telefon end) end,
    'qadamlar', coalesce((select jsonb_agg(jsonb_build_object('qadam', x.meta ->> 'qadam', 'kim', f.ism, 'vaqt', x.yaratildi) order by x.id)
      from public.t2_yb_hodisa x left join public.t2_foydalanuvchi f on f.id = x.actor_id
     where x.yuk_id = b.yuk_id and x.bron_id = b.id and x.tur = 'karta_qadam'), '[]'::jsonb));
end $$;

-- Yetkazilgan reyslar (menga kim qancha): kelishilgan narx QQS siz, QQS foizi, to'lov shakli, sana. Summa bu yerda QO'SHILMAYDI.
-- tolov_holat: faqat t2_yb_tolov ko'zgusi bor reysda; aks holda NULL — to'lov tushgan-tushmagani noma'lum (0 yoki «qarz» deb ko'rsatilmaydi).
create or replace function public.t2_yb_haqim_v1(p_actor_id bigint, p_data jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare tsh public.t2_yb_tashuvchi; v_jami bigint;
begin
  tsh := public._t2_yb_tashuvchi_tanla(p_actor_id, p_data);
  select count(*) into v_jami from public.t2_yb_bron b where b.tashuvchi_id = tsh.id and b.holat in ('yetkazildi', 'yopildi', 'nizo');
  return jsonb_build_object('ok', true, 'tashuvchi_id', tsh.id, 'toliq', v_jami <= 500,
    'reyslar', coalesce((select jsonb_agg(to_jsonb(z) order by z.bron_id) from (
      select b.id as bron_id, y.kompaniya_id, k.nom as mijoz, y.nom as yuk, b.holat, b.narx_qqs_siz, b.qqs_foiz, b.tolov_shakli, b.yetkazildi_vaqt, p.holat as tolov_holat
        from public.t2_yb_bron b join public.t2_yb_yuk y on y.id = b.yuk_id left join public.t2_kompaniya k on k.id = y.kompaniya_id
        left join public.t2_yb_tolov p on p.bron_id = b.id
       where b.tashuvchi_id = tsh.id and b.holat in ('yetkazildi', 'yopildi', 'nizo') order by b.id desc limit 500) z), '[]'::jsonb));
end $$;

do $g$ declare f text; begin
  foreach f in array array['_t2_yb_karta_trg()', '_t2_yb_karta_surat_trg()', '_t2_yb_profil_qoriq_trg()', '_t2_yb_tashuvchi_ozim(bigint)', '_t2_yb_profil_topshir(bigint,bigint)', '_t2_yb_azolik_trg()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['t2_yb_karta_tayinla_v1(bigint,uuid,jsonb)', 't2_yb_karta_qadam_v1(bigint,uuid,jsonb)', 't2_yb_karta_reys_ol_v1(bigint,jsonb)',
    't2_yb_karta_haydovchi_ol_v1(bigint,bigint)', 't2_yb_haqim_v1(bigint,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $g$;

notify pgrst, 'reload schema';
commit;
