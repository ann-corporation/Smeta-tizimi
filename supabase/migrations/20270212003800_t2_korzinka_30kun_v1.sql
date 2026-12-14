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
--     (mavjud nomli t2_arxiv_butunlay_v1 orqali: faqat holat='bekor', bog'liq yozuv bo'lsa rad -> qoladi, 7 kunda qayta uriniladi).
--     Faqat service_role (kunlik /api/arxiv-tick amal='korzinka'). Eski 3 tur (obyekt/smeta/sklad) AVTO O'CHIRILMAYDI
--     (obyektda smeta/F2/pul bor — egasi qarori kerak).
-- Og'irlik: bitta partiya <= p_limit (500 dan oshmaydi), faqat o'zgargan qatorga yozadi, temp/sort yo'q (kichik jadval).

alter table public.t2_arxiv_yozuv add column if not exists tozalash_urinish timestamptz;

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

-- Avto-tozalash: 30 kundan eski arxiv yozuvlari. Idempotent; takror chaqirish zarar qilmaydi.
-- Boshqa domen jadvallariga TO'G'RIDAN yozilmaydi (domen qo'riqchisi): o'chirish mavjud nomli t2_arxiv_butunlay_v1 orqali
-- (kompaniyaning faol admin/superadmin a'zosi nomidan; u FK/bog'liqlik/rol tekshiruvini o'zi bajaradi). Audit: 'tizim' + kim nomidan.
create or replace function public.t2_korzinka_tozala_v1(p_kun integer default 30, p_limit integer default 100, p_kompaniya_id bigint default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  r record; v_admin bigint; v_res jsonb;
  v_kun integer := greatest(coalesce(p_kun, 30), 7);
  v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 500);
  v_tozalandi integer := 0; v_bogliq integer := 0;
begin
  for r in
    select y.id, y.tur, y.rid, y.kompaniya_id
      from t2_arxiv_yozuv y
     where y.vaqt < now() - make_interval(days => v_kun)
       and (y.tozalash_urinish is null or y.tozalash_urinish < now() - interval '7 days')
       and (p_kompaniya_id is null or y.kompaniya_id = p_kompaniya_id)
     order by y.vaqt, y.id
     limit v_lim
  loop
    select a.foydalanuvchi_id into v_admin from t2_azolik a
     where a.kompaniya_id = r.kompaniya_id and a.holat = 'faol' and a.rol in ('admin','superadmin') order by a.id limit 1;
    v_res := case when v_admin is null then jsonb_build_object('ok', false, 'code', 'ADMIN_YOQ')
                  else public.t2_arxiv_butunlay_v1(v_admin, r.tur, r.rid) end;
    if coalesce((v_res->>'ok')::boolean, false) then
      perform public.t2_audit_yoz(r.kompaniya_id, 'korzinka_avto_tozalandi', r.tur, null, format('%s=%s (%s kundan eski)', r.tur, r.rid, v_kun), 'tizim:actor:' || v_admin, null);
      v_tozalandi := v_tozalandi + 1;
    else
      -- ARXIVDA_YOQ: yozuv boshqa yo'l bilan tiklangan -> qoldiq arxiv qatorini olib tashlaymiz; qolganlari (BOGLIQ_BOR, ADMIN_YOQ) 7 kunda qayta urinadi.
      if v_res->>'code' = 'ARXIVDA_YOQ' then delete from t2_arxiv_yozuv where id = r.id;
      else update t2_arxiv_yozuv set tozalash_urinish = now() where id = r.id; v_bogliq := v_bogliq + 1; end if;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'kun', v_kun, 'tozalandi', v_tozalandi, 'bogliq_qoldi', v_bogliq);
end $$;

revoke all on function public.t2_korzinka_tozala_v1(integer, integer, bigint) from public, anon, authenticated;
grant execute on function public.t2_korzinka_tozala_v1(integer, integer, bigint) to service_role;
