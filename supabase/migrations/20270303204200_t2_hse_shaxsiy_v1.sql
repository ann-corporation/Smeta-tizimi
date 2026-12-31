-- 20270303204200 — BAXTSIZ HODISA: SHAXSIY MA'LUMOT FAQAT KERAKLI ODAMGA. Mavjud 11 funksiyaga matn yamog'i (HSH belgilar orasida), jadval yo'q.
--
-- NEGA: jabrlanuvchining ismi, tashxisi, mastlik belgisi va hodisa tavsifi document.read bor HAR KIMGA (usta, omborchi, laborant, kuzatuvchi) qaytardi,
--   hodisa surati esa oddiy 'hujjat' turida edi: obyektdagi har qanday usta ocha olardi.
-- QOIDA (_t2_hse_shaxsiy_v1, 20270303204000): mehnat muhofazasi muhandisi, rahbariyat, kadrlar, shu obyekt prorabi va hodisani O'ZI yozgan odam to'liq ko'radi.
--   Qolganlarga hodisaning o'zi qoladi (raqam, sana, joy, turi, og'irligi, sabab kodlari, holat) - xavfsizlik uchun shu yetarli; shaxsiy maydonlar NULL / bo'sh, 'yopiq': true.
--   Yopiq hodisani tahrirlab ham, bekor qilib ham bo'lmaydi (aks holda bo'sh shakl saqlanib, jabrlanuvchi yozuvi o'chib ketardi).
--   Surat turi 'hse_hodisa_surat': hujjatni ochish va hamma ro'yxat (hujjatlar, Fayllar, Disk tizim papkasi) ham shu qoida bilan: ko'ra olmaydigan odam nomini ham ko'rmaydi (hamma yuklab olish yo'li t2_document_canonical_get_v1 dan o'tadi).
--   Hodisa surati DISKKA TUSHMAYDI: har yuklangan hujjat Disk papkasiga ham yozilardi va u yerdagi ro'yxat, qidiruv, yuklab olish faqat papka ruxsatiga qarardi. Surat hodisaning o'zida turadi.
--   Darvoza jurnalida xavf xabarini KIM bergani faqat muhandis, rahbariyat va o'ziga ko'rinadi.
-- Hisob, matn, raqam o'zgarmaydi. Talab: 20270303204000, 20270303204100.

begin;
set local lock_timeout = '3s';

create or replace function public._t2_hse_surat_ochiq_v1(p_kompaniya_id bigint, p_actor_id bigint, p_hujjat_id bigint, p_yuklagan bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p_yuklagan is not distinct from p_actor_id
      or exists (select 1 from public.t2_hse_hodisa_foto f where f.hujjat_id = p_hujjat_id and f.kompaniya_id = p_kompaniya_id and public._t2_hse_hodisa_ochiq_v1(p_kompaniya_id, p_actor_id, f.hodisa_id)) $$;
revoke all on function public._t2_hse_surat_ochiq_v1(bigint, bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public._t2_hse_surat_ochiq_v1(bigint, bigint, bigint, bigint) to service_role;

do $p$
declare r record; d text;
begin
  for r in select * from (values
    -- funksiya, langar, o'rniga
    ('public.t2_hse_kengaytma_v1(bigint,bigint,bigint,text)', $l$'holat', h.holat, 'versiya', h.versiya)$l$,
      $l$'holat', h.holat, 'versiya', h.versiya)/*HSH*/ || case when h.yaratgan = p_actor_id or public._t2_hse_shaxsiy_v1(p_kompaniya_id, p_actor_id) then '{}'::jsonb
        else jsonb_build_object('tavsif', null, 'jabrlanuvchilar', '[]'::jsonb, 'guvohlar', '[]'::jsonb, 'sabab_izoh', null, 'buzilgan_talab', null, 'javobgarlar', '[]'::jsonb, 'komissiya', '[]'::jsonb,
          'sabablar', h.sabablar - 'mast', 'mast', null, 'yopiq', true) end/*/HSH*/$l$),
    ('public.t2_hse_hodisa_yoz_v1(bigint,bigint,uuid,bigint,integer,jsonb)', $l$'code', 'HODISA_YOQ'); end if;$l$,
      $l$'code', 'HODISA_YOQ'); end if;/*HSH*/ if h.yaratgan <> p_actor_id and not public._t2_hse_shaxsiy_v1(p_kompaniya_id, p_actor_id) then return jsonb_build_object('ok', false, 'code', 'HODISA_YOPIQ'); end if;/*/HSH*/$l$),
    ('public.t2_hse_bekor_v1(bigint,bigint,uuid,text,bigint,text)', $l$'code', 'SABAB_KERAK'); end if;$l$,
      $l$'code', 'SABAB_KERAK'); end if;/*HSH*/ if p_jadval = 'hodisa' and exists (select 1 from public.t2_hse_hodisa z where z.id = p_id and z.kompaniya_id = p_kompaniya_id and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, z.obyekt_id))
        and not public._t2_hse_hodisa_ochiq_v1(p_kompaniya_id, p_actor_id, p_id) then return jsonb_build_object('ok', false, 'code', 'HODISA_YOPIQ'); end if;/*/HSH*/$l$),
    ('public.t2_dv_holat_v1(bigint,bigint,jsonb)', $l$'foto', y.foto_r2 is not null, 'kim', f.ism,$l$,
      $l$'foto', y.foto_r2 is not null, 'kim', f.ism,/*HSH*/ 'kim', case when y.tur <> 'hodisa' or y.yaratgan = p_actor_id or public._t2_hse_boshqaruv_v1(p_kompaniya_id, p_actor_id) then f.ism end,/*/HSH*/$l$),
    ('public.t2_document_canonical_get_v1(bigint,bigint)', $l$perform public.t2_actor_kompaniya_azo_tekshir(d.kompaniya_id,p_actor_id);$l$,
      $l$perform public.t2_actor_kompaniya_azo_tekshir(d.kompaniya_id,p_actor_id);/*HSH*/ if d.document_type = 'hse_hodisa_surat' and not public._t2_hse_surat_ochiq_v1(d.kompaniya_id, p_actor_id, d.id, d.actor_id) then return jsonb_build_object('ok', false, 'code', 'DOCUMENT_FORBIDDEN'); end if;/*/HSH*/$l$),
    ('public.t2_document_registry_v1(bigint,bigint,bigint,bigint,integer)', $l$and d.status <> 'superseded'$l$,
      $l$and d.status <> 'superseded'/*HSH*/ and (d.document_type is distinct from 'hse_hodisa_surat' or public._t2_hse_surat_ochiq_v1(p_kompaniya_id, p_actor_id, d.id, d.actor_id))/*/HSH*/$l$),
    ('public.t2_fayl_explorer_v1(bigint,bigint)', $l$and d.canonical_storage_status = 'stored'$l$,
      $l$and d.canonical_storage_status = 'stored'/*HSH*/ and (d.document_type is distinct from 'hse_hodisa_surat' or public._t2_hse_surat_ochiq_v1(p_kompaniya_id, p_actor_id, d.id, d.actor_id))/*/HSH*/$l$),
    ('public.t2_hm_tizim_hujjat_v1(bigint,bigint,integer)', $l$where d.kompaniya_id = p_kompaniya and d.canonical_storage_status = 'stored'$l$,
      $l$where d.kompaniya_id = p_kompaniya and d.canonical_storage_status = 'stored'/*HSH*/ and (d.document_type is distinct from 'hse_hodisa_surat' or public._t2_hse_surat_ochiq_v1(p_kompaniya, p_actor, d.id, d.actor_id))/*/HSH*/$l$),
    ('public.t2_boss_documents_v1(bigint,bigint,bigint,bigint,boolean,bigint,integer)', $l$and d.status<>'superseded' and (p_loyiha_id is null or d.loyiha_id=p_loyiha_id)$l$,
      $l$and d.status<>'superseded' and (p_loyiha_id is null or d.loyiha_id=p_loyiha_id)/*HSH*/ and (d.document_type is distinct from 'hse_hodisa_surat' or public._t2_hse_surat_ochiq_v1(p_kompaniya_id, p_actor_id, d.id, d.actor_id))/*/HSH*/$l$),
    ('public._t2_disk_tizim_yoz_ich_v1(bigint,bigint,bigint,text,bigint,text,bigint,text)', $l$'code', 'HUJJAT_TOPILMADI'); end if;$l$,
      $l$'code', 'HUJJAT_TOPILMADI'); end if;/*HSH*/ if d.document_type = 'hse_hodisa_surat' then return jsonb_build_object('ok', true, 'code', 'DISKKA_TUSHMAYDI', 'fayl_id', null); end if;/*/HSH*/$l$),
    ('public.t2_disk_yetim_ishla_v1(integer,integer)', $l$where d.canonical_storage_status = 'stored'$l$,
      $l$where d.canonical_storage_status = 'stored'/*HSH*/ and d.document_type is distinct from 'hse_hodisa_surat'/*/HSH*/$l$)
  ) v(f, langar, yangi) loop
    d := pg_get_functiondef(r.f::regprocedure);
    if position('/*HSH*/' in d) > 0 then continue; end if;
    if (length(d) - length(replace(d, r.langar, ''))) / length(r.langar) <> 1 then raise exception 'HSH langari bitta emas: %', r.f; end if;
    execute replace(d, r.langar, r.yangi);
  end loop;
end $p$;
commit;
