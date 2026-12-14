-- 20270212003800 t2_korzinka_30kun_v1
-- Korzinka: 30 kunlik saqlash + avto-tozalash + «kim o'chirgan» (foydalanuvchi bo'yicha ko'rinish).
-- F4 (Sozlama 3 qatlam, §2.1 #1-#2): Men -> Korzinka (shaxsiy) va Kompaniya -> Korzinka (kompaniya).
--
-- Nima o'zgaradi (hammasi qo'shimcha, mavjud mexanizm buzilmaydi):
--  1) t2_korzinka ko'rinishiga OXIRGI ustun `ochirgan_id` (t2_arxiv_yozuv.kim_id; 5 turda: loyiha, shartnoma, kontragent,
--     AOSR qoralama, F2 qoralama). Eski 3 tur (obyekt, shaxsiy smeta, sklad harakati) uchun null: ularni o'chirgan
--     funksiya (t2_korzinkaga_tashlash) aktorni yozmaydi — QOLGAN ISH (ro'yxatda).
--  2) t2_arxiv_yozuv.tozalash_urinish: bog'liq yozuv sababli o'chmagan qator har tickda qayta urinilmasin (IO og'irlik qoidasi).
--  3) t2_korzinka_tozala_v1(p_kun, p_limit, p_kompaniya_id): 30 kundan eski arxiv yozuvlarini butunlay o'chiradi
--     (mavjud nomli t2_arxiv_butunlay_v1 orqali). O'chirishdan OLDIN pg_constraint orqali shu jadvalga FK bilan bog'langan HAR QANDAY bola qator (NO ACTION/CASCADE/SET NULL - farqsiz) tekshiriladi: bor bo'lsa o'chirilmaydi, qoladi (7 kunda qayta uriniladi).
--     Har qator alohida subtransaksiya: bitta xato partiyani to'xtatmaydi. F2/AOSR faqat qoralama (oldingi_holat) bo'lsa o'chiriladi.
--     Faqat service_role (kunlik /api/arxiv-tick amal='korzinka'). Eski 3 tur (obyekt/smeta/sklad) AVTO O'CHIRILMAYDI
--     (obyektda smeta/F2/pul bor — egasi qarori kerak).
-- Og'irlik: bitta partiya <= p_limit (500 dan oshmaydi), faqat o'zgargan qatorga yozadi, temp/sort yo'q (kichik jadval).

alter table public.t2_arxiv_yozuv add column if not exists tozalash_urinish timestamptz;
alter table public.t2_arxiv_yozuv add column if not exists tozalash_xato text;

-- Korzinka ko'rinishi: ustunlar tartibi o'zgarmaydi, oxiriga `ochirgan_id` qo'shiladi.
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

-- Bola-qator tekshiruvi (umumiy): p_jadval ga FK bilan bog'langan HAR QANDAY jadvalda p_id ga ishora qiluvchi qator bormi?
-- ON DELETE CASCADE / SET NULL / NO ACTION farqsiz (t2_arxiv_butunlay_v1 faqat foreign_key_violation ni ushlaydi - CASCADE jimgina o'chirardi).
-- Birinchi topilgan bola jadval nomini qaytaradi, yo'q bo'lsa null. Faqat o'qiydi.
create or replace function public.t2_korzinka_bogliq_v1(p_jadval regclass, p_id bigint)
returns text
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare c record; v_shart text; v_bor boolean;
begin
  for c in select con.oid, con.conrelid, con.confrelid, con.conkey, con.confkey
             from pg_constraint con where con.contype = 'f' and con.confrelid = p_jadval
  loop
    select string_agg(format('c.%I = p.%I', ca.attname, pa.attname), ' and ' order by u.n) into v_shart
      from unnest(c.conkey, c.confkey) with ordinality as u(ck, fk, n)
      join pg_attribute ca on ca.attrelid = c.conrelid and ca.attnum = u.ck
      join pg_attribute pa on pa.attrelid = c.confrelid and pa.attnum = u.fk;
    if v_shart is null then return c.conrelid::regclass::text; end if;  -- tushunib bo'lmadi -> xavfsiz tomon: bog'liq deb hisoblaymiz
    execute format('select exists (select 1 from %s c join %s p on p.id = $1 and %s)', c.conrelid::regclass, c.confrelid::regclass, v_shart)
      into v_bor using p_id;
    if v_bor then return c.conrelid::regclass::text; end if;
  end loop;
  return null;
end $$;

-- Avto-tozalash: 30 kundan eski arxiv yozuvlari. Idempotent; takror chaqirish zarar qilmaydi.
-- Boshqa domen jadvallariga TO'G'RIDAN yozilmaydi (domen qo'riqchisi): o'chirish mavjud nomli t2_arxiv_butunlay_v1 orqali
-- (kompaniyaning FAOL admin/superadmin a'zosi nomidan, a'zo ham, foydalanuvchi ham, kompaniya ham faol bo'lishi shart).
create or replace function public.t2_korzinka_tozala_v1(p_kun integer default 30, p_limit integer default 100, p_kompaniya_id bigint default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  r record; v_admin bigint; v_res jsonb; v_jadval text; v_bola text;
  v_kun integer := greatest(coalesce(p_kun, 30), 7);
  v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 500);
  v_tozalandi integer := 0; v_bogliq integer := 0; v_xato integer := 0;
begin
  for r in
    select y.id, y.tur, y.rid, y.kompaniya_id, y.oldingi_holat
      from t2_arxiv_yozuv y
     where y.vaqt < now() - make_interval(days => v_kun)
       and (y.tozalash_urinish is null or y.tozalash_urinish < now() - interval '7 days')
       and (p_kompaniya_id is null or y.kompaniya_id = p_kompaniya_id)
     order by y.vaqt, y.id
     limit v_lim
  loop
    begin
      -- 1) Tasdiqlangan/qog'oz hujjat HECH QACHON avto-o'chirilmaydi: F2 - faqat qoralama, AOSR - faqat yangi/qoralama.
      if (r.tur = 'akt' and r.oldingi_holat is distinct from 'qoralama')
         or (r.tur = 'aosr' and r.oldingi_holat not in ('yangi', 'qoralama')) then
        update t2_arxiv_yozuv set tozalash_urinish = now(), tozalash_xato = 'HOLAT_QORALAMA_EMAS' where id = r.id;
        v_bogliq := v_bogliq + 1; continue;
      end if;
      -- 2) Har qanday FK bola qator (CASCADE/SET NULL ham) bo'lsa - qoladi.
      v_jadval := case r.tur when 'loyiha' then 't2_loyiha' when 'shartnoma' then 't2_shartnoma' when 'kontragent' then 't2_kontragent'
                             when 'aosr' then 't2_aosr' when 'akt' then 't2_akt' end;
      v_bola := public.t2_korzinka_bogliq_v1(('public.' || v_jadval)::regclass, r.rid);
      if v_bola is not null then
        update t2_arxiv_yozuv set tozalash_urinish = now(), tozalash_xato = left('BOGLIQ_BOR: ' || v_bola, 300) where id = r.id;
        v_bogliq := v_bogliq + 1; continue;
      end if;
      -- 3) Tizim nomidan: faol a'zo + faol foydalanuvchi + faol kompaniya admini.
      select a.foydalanuvchi_id into v_admin
        from t2_azolik a
        join t2_foydalanuvchi f on f.id = a.foydalanuvchi_id and f.holat = 'faol'
        join t2_kompaniya k on k.id = a.kompaniya_id and k.faol = true
       where a.kompaniya_id = r.kompaniya_id and a.holat = 'faol' and a.rol in ('admin', 'superadmin')
       order by a.id limit 1;
      if v_admin is null then
        update t2_arxiv_yozuv set tozalash_urinish = now(), tozalash_xato = 'ADMIN_YOQ' where id = r.id;
        v_bogliq := v_bogliq + 1; continue;
      end if;
      v_res := public.t2_arxiv_butunlay_v1(v_admin, r.tur, r.rid);
      if coalesce((v_res->>'ok')::boolean, false) then
        perform public.t2_audit_yoz(r.kompaniya_id, 'korzinka_avto_tozalandi', r.tur, null,
          format('Avtomatik %s kunlik korzinka tozalash: %s=%s', v_kun, r.tur, r.rid), 'tizim:avto-korzinka-30kun', null);
        v_tozalandi := v_tozalandi + 1;
      elsif v_res->>'code' = 'ARXIVDA_YOQ' then
        delete from t2_arxiv_yozuv where id = r.id;   -- yozuv boshqa yo'l bilan tiklangan: qoldiq arxiv qatori ortiqcha
      else
        update t2_arxiv_yozuv set tozalash_urinish = now(), tozalash_xato = left(coalesce(v_res->>'code', 'NOMALUM'), 300) where id = r.id;
        v_bogliq := v_bogliq + 1;
      end if;
    exception when others then
      -- Bitta yomon qator navbatni to'sib qo'ymasin: subtransaksiya qaytadi, xato yoziladi, 7 kunda qayta uriniladi.
      update t2_arxiv_yozuv set tozalash_urinish = now(), tozalash_xato = left('XATO: ' || sqlerrm, 300) where id = r.id;
      v_xato := v_xato + 1;
    end;
  end loop;
  return jsonb_build_object('ok', true, 'kun', v_kun, 'tozalandi', v_tozalandi, 'bogliq_qoldi', v_bogliq, 'xato', v_xato);
end $$;

revoke all on function public.t2_korzinka_bogliq_v1(regclass, bigint) from public, anon, authenticated;
grant execute on function public.t2_korzinka_bogliq_v1(regclass, bigint) to service_role;
revoke all on function public.t2_korzinka_tozala_v1(integer, integer, bigint) from public, anon, authenticated;
grant execute on function public.t2_korzinka_tozala_v1(integer, integer, bigint) to service_role;