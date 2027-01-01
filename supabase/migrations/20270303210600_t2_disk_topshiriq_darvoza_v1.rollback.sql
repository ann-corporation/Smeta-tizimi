-- ROLLBACK 20270303210600: yamalgan eshiklar va daraja avvalgi ta'rifiga aynan qaytadi, yordamchi funksiyalar va indeks o'chadi. Ma'lumot o'zgarmaydi.
-- DIQQAT: qaytarilgach kompaniya diski va topshiriqlar yana (deyarli) har rolga ochiq bo'ladi.
begin;
set local lock_timeout = '3s';
do $do$
declare r record; v_oid oid; d text; a text; b text; v_n integer;
begin
  for r in select * from (values
    ('_t2_kutilmoqda_asos', 5, $y$where t.kompaniya_id = p_kompaniya_id and t.holat = 'bajarildi' and not v_dala$y$,
      $y$where t.kompaniya_id = p_kompaniya_id and t.holat = 'bajarildi' and not v_dala
        and ((select public._t2_topshiriq_hammasi_v1(p_actor_id, p_kompaniya_id)) or p_actor_id in (t.yaratdi_actor_id, t.kutayotgan_foydalanuvchi_id))$y$),
    ('_t2_kutilmoqda_asos', 5, $y$        and t.holat in ('berildi','qabul_qilindi','bajarilmoqda','qaytarildi')$y$,
      $y$        and t.holat in ('berildi','qabul_qilindi','bajarilmoqda','qaytarildi')
        and ((select public._t2_topshiriq_hammasi_v1(p_actor_id, p_kompaniya_id)) or public._t2_topshiriq_ijrochi_v1(p_actor_id, p_kompaniya_id, t.ijrochi_foydalanuvchi_id, t.bolim_id))$y$),
    ('t2_topshiriq_otish_v1', 8, $y$    if t.ijrochi_foydalanuvchi_id is not null and t.ijrochi_foydalanuvchi_id <> p_actor_id$y$,
      $y$    -- ijrochi harakati: faqat ijrochining o'zi, topshiriq berilgan bo'lim a'zosi yoki rahbarlik
    if not public._t2_topshiriq_ijrochi_v1(p_actor_id, p_kompaniya_id, t.ijrochi_foydalanuvchi_id, t.bolim_id) and not public._t2_topshiriq_hammasi_v1(p_actor_id, p_kompaniya_id) then
      return jsonb_build_object('ok', false, 'code', 'IJROCHI_EMAS');
    end if;
    if t.ijrochi_foydalanuvchi_id is not null and t.ijrochi_foydalanuvchi_id <> p_actor_id$y$),
    ('t2_ochiq_savollar_v1', 4, $y$or t.ijrochi_foydalanuvchi_id = p_actor_id or t.kutayotgan_foydalanuvchi_id = p_actor_id)$y$,
      $y$or t.ijrochi_foydalanuvchi_id = p_actor_id or t.kutayotgan_foydalanuvchi_id = p_actor_id)
       and ((select public._t2_topshiriq_hammasi_v1(p_actor_id, p_kompaniya_id))
            or public._t2_topshiriq_meniki_v1(p_actor_id, p_kompaniya_id, t.ijrochi_foydalanuvchi_id, t.yaratdi_actor_id, t.kutayotgan_foydalanuvchi_id, t.bolim_id))$y$),
    ('t2_topshiriqlar_bolim_v1', 9, $y$else t.kompaniya_id = p_kompaniya_id end)$y$,
      $y$else t.kompaniya_id = p_kompaniya_id end)
       and ((select public._t2_topshiriq_hammasi_v1(p_actor_id, p_kompaniya_id))
            or public._t2_topshiriq_meniki_v1(p_actor_id, p_kompaniya_id, t.ijrochi_foydalanuvchi_id, t.yaratdi_actor_id, t.kutayotgan_foydalanuvchi_id, t.bolim_id))$y$),
    ('t2_topshiriqlar_v1', 7, $y$else t.kompaniya_id = p_kompaniya_id end)$y$,
      $y$else t.kompaniya_id = p_kompaniya_id end)
       and ((select public._t2_topshiriq_hammasi_v1(p_actor_id, p_kompaniya_id))
            or public._t2_topshiriq_meniki_v1(p_actor_id, p_kompaniya_id, t.ijrochi_foydalanuvchi_id, t.yaratdi_actor_id, t.kutayotgan_foydalanuvchi_id, t.bolim_id))$y$),
    ('t2_fayl_amal_v1', 7, $y$  if p_document_id is not null and not exists (select 1 from public.t2_document_registry where id = p_document_id and kompaniya_id = p_kompaniya_id) then$y$,
      $y$  if p_document_id is not null and exists (select 1 from public.t2_document_registry d where d.id = p_document_id and d.kompaniya_id = p_kompaniya_id
      and public._t2_hujjat_yopiq_v1(d.id, d.document_type, d.original_filename, public._t2_hm_yopiq_v1(p_actor_id, p_kompaniya_id, null))) then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  if p_document_id is not null and not exists (select 1 from public.t2_document_registry where id = p_document_id and kompaniya_id = p_kompaniya_id) then$y$),
    ('t2_fayl_explorer_v1', 2, $y$        and d.canonical_storage_status = 'stored'$y$,
      $y$        and d.canonical_storage_status = 'stored'
        and not public._t2_hujjat_yopiq_v1(d.id, d.document_type, d.original_filename, (select public._t2_hm_yopiq_v1(p_actor_id, p_kompaniya_id, null)))$y$),
    ('t2_boss_documents_v1', 7, $y$   and d.status<>'superseded' and (p_loyiha_id is null or d.loyiha_id=p_loyiha_id)$y$,
      $y$   and d.status<>'superseded' and (p_loyiha_id is null or d.loyiha_id=p_loyiha_id)
   and not public._t2_hujjat_yopiq_v1(d.id,d.document_type,d.original_filename,(select public._t2_hm_yopiq_v1(p_actor_id,p_kompaniya_id,null)))$y$),
    ('t2_document_registry_v1', 5, $y$      and d.status <> 'superseded'$y$,
      $y$      and d.status <> 'superseded'
      and not public._t2_hujjat_yopiq_v1(d.id, d.document_type, d.original_filename, (select public._t2_hm_yopiq_v1(p_actor_id, p_kompaniya_id, null)))$y$),
    ('t2_document_canonical_get_v1', 2, $y$  perform public.t2_actor_kompaniya_azo_tekshir(d.kompaniya_id,p_actor_id);$y$,
      $y$  perform public.t2_actor_kompaniya_azo_tekshir(d.kompaniya_id,p_actor_id);
  if public._t2_hujjat_yopiq_v1(d.id, d.document_type, d.original_filename, case when d.actor_id = p_actor_id then public._t2_hm_ozi_yopiq_v1(public._t2_hm_yopiq_v1(p_actor_id, d.kompaniya_id, null)) else public._t2_hm_yopiq_v1(p_actor_id, d.kompaniya_id, null) end) then
    return jsonb_build_object('ok',false,'code','DOCUMENT_FORBIDDEN','message','Bu hujjatni ko‘rish uchun ruxsatingiz yo‘q.'); end if;$y$),
    ('t2_disk_tizim_yoz_v1', 8, $y$  return public._t2_disk_tizim_yoz_ich_v1($y$,
      $y$  -- ish haqi / kadr / buxgalteriya hujjati faylining ustiga uni ko'ra olmaydigan odam versiya yozmaydi
  if array[public._t2_hm_tur_asos_v1(p_manba_turi), public._t2_hm_tur_asos_v1(split_part(p_hujjat_kalit, ':', 1))] && public._t2_hm_yopiq_v1(p_actor, p_kompaniya, null) then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  return public._t2_disk_tizim_yoz_ich_v1($y$),
    ('t2_hm_taqdim_yarat_v1', 6, $y$  if v_soni > 200 then return jsonb_build_object('ok', false, 'code', 'TAQDIM_KO_P'); end if;$y$,
      $y$  if v_soni > 200 then return jsonb_build_object('ok', false, 'code', 'TAQDIM_KO_P'); end if;
  if exists (select 1 from public._t2_hm_taqdim_yig_v1(p_nishon_turi, p_nishon_id) y where public._t2_hm_fayl_daraja_v1(p_actor, y.fayl_id) < 1) then
    return jsonb_build_object('ok', false, 'code', 'TAQDIM_MAXFIY'); end if;$y$),
    ('t2_hm_yuklash_reserve_v1', 9, $y$and lower(nom) = lower(v_nom) and savatda is null for update;$y$,
      $y$and lower(nom) = lower(v_nom) and savatda is null for update;
    -- shu nomli fayl boshqaniki (yoki yopiq turdagi hujjat): uning ustiga versiya yozilmaydi
    if f.id is not null and v_k is not null and public._t2_hm_fayl_daraja_v1(p_actor, f.id) < 3 then return jsonb_build_object('ok', false, 'code', 'NOM_BAND'); end if;$y$),
    ('t2_hm_yuklash_reserve_v1', 9, $y$    if public._t2_hm_daraja_v1(p_actor, v_k, v_e, p_papka, null) < 3 then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;$y$,
      $y$    v_d := public._t2_hm_daraja_v1(p_actor, v_k, v_e, p_papka, null);
    if v_d < 1 or (v_d < 3 and not public._t2_hm_qosha_oladi_v1(p_actor, v_k)) then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;$y$),
    ('t2_hm_yuklash_reserve_v1', 9, $y$v_kv jsonb; v_raqam integer;$y$,
      $y$v_d integer; v_kv jsonb; v_raqam integer;$y$),
    ('t2_disk_yetim_royxat_v1', 3, $y$where f.kompaniya_id = p_kompaniya and f.papka_id = v_p and f.savatda is null$y$,
      $y$where f.kompaniya_id = p_kompaniya and f.papka_id = v_p and f.savatda is null
       and not public._t2_hm_fayl_yashirin_v1(p_actor, f.id, (select public._t2_hm_yopiq_v1(p_actor, p_kompaniya, v_p)), false)$y$),
    ('t2_hm_tizim_hujjat_v1', 3, $y$where d.kompaniya_id = p_kompaniya and d.canonical_storage_status = 'stored'$y$,
      $y$where d.kompaniya_id = p_kompaniya and d.canonical_storage_status = 'stored'
               and not public._t2_hujjat_yopiq_v1(d.id, d.document_type, d.original_filename, (select public._t2_hm_yopiq_v1(p_actor, p_kompaniya, null)))$y$),
    ('t2_hm_faoliyat_v1', 4, $y$and p_kompaniya is not null and h.kompaniya_id = p_kompaniya)$y$,
      $y$and p_kompaniya is not null and h.kompaniya_id = p_kompaniya
                    and (cardinality(v_yopiq) = 0 or h.fayl_id is null or not public._t2_hm_fayl_yashirin_v1(p_actor, h.fayl_id, v_yopiq, true)))$y$),
    ('t2_hm_faoliyat_v1', 4, $y$declare f public.t2_hm_fayl%rowtype;$y$,
      $y$declare f public.t2_hm_fayl%rowtype; v_yopiq text[] := public._t2_hm_yopiq_v1(p_actor, p_kompaniya, null);$y$),
    ('t2_hm_qidir_v1', 4, $y$or m.fayl_id is not null)$y$,
      $y$or m.fayl_id is not null)
               and not (cardinality(v_yopiq) > 0 and public._t2_hm_fayl_yashirin_v1(p_actor, f.id, v_yopiq, true))$y$),
    ('t2_hm_qidir_v1', 4, $y$v_w text[]; v_tsq tsquery;$y$,
      $y$v_w text[]; v_tsq tsquery; v_yopiq text[] := public._t2_hm_yopiq_v1(p_actor, p_kompaniya, null);$y$),
    ('t2_hm_royxat_v1', 4, $y$'daraja', v_d, 'kompaniya_id', v_k,$y$,
      $y$'daraja', v_d, 'yuklay_oladi', v_d >= 3 or v_qosh, 'cheklangan', cardinality(v_yopiq) > 0, 'kompaniya_id', v_k,$y$),
    ('t2_hm_royxat_v1', 4, $y$and (p_savat or f.papka_id is not distinct from p_papka);$y$,
      $y$and (p_savat or f.papka_id is not distinct from p_papka)
     and (not p_savat or v_d >= 3 or f.yaratdi_id = p_actor)
     and not (cardinality(v_yopiq) > 0 and public._t2_hm_fayl_yashirin_v1(p_actor, f.id, v_yopiq, p_savat));$y$),
    ('t2_hm_royxat_v1', 4, $y$'izohlar', (select count(*) from public.t2_hm_izoh z where z.fayl_id = f.id))$y$,
      $y$'daraja', case when v_qosh and f.yaratdi_id = p_actor and f.hujjat_kalit is null then 3 else v_d end,
      'izohlar', (select count(*) from public.t2_hm_izoh z where z.fayl_id = f.id))$y$),
    ('t2_hm_royxat_v1', 4, $y$p.ota_id is not distinct from p_papka;$y$,
      $y$p.ota_id is not distinct from p_papka
       and not public._t2_hm_kalit_yopiq_v1(p.tizim_kalit, v_yopiq);$y$),
    ('t2_hm_royxat_v1', 4, $y$  if p_papka is not null then
    with recursive z(id, ota_id, nom, d) as ($y$,
      $y$  v_yopiq := public._t2_hm_yopiq_v1(p_actor, v_k, p_papka); v_qosh := v_d < 3 and public._t2_hm_qosha_oladi_v1(p_actor, v_k);
  if p_papka is not null then
    with recursive z(id, ota_id, nom, d) as ($y$),
    ('t2_hm_royxat_v1', 4, $y$v_yol jsonb; v_pap jsonb; v_fay jsonb;$y$,
      $y$v_yol jsonb; v_pap jsonb; v_fay jsonb; v_yopiq text[]; v_qosh boolean;$y$)
  ) z(nom, arg, eski, yangi) loop
    select count(*), max(p.oid) into v_n, v_oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nom and p.pronargs = r.arg;
    continue when v_n = 0;
    a := r.yangi; b := r.eski;
    d := pg_get_functiondef(v_oid);
    if position(a in d) = 0 then continue; end if;
    if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'KUTILMAGAN_TANA: %/% - langar 1 marta emas', r.nom, r.arg; end if;
    execute replace(d, a, b);
  end loop;
end $do$;

create or replace function public._t2_hm_daraja_v1(p_actor bigint, p_kompaniya bigint, p_egasi bigint, p_papka bigint, p_fayl bigint)
returns integer language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v integer := 0; v_rol text; v_g integer;
begin
  if p_actor is null or p_actor <= 0 then return 0; end if;
  if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor and holat = 'faol') then return 0; end if;
  if p_egasi is not null and p_egasi = p_actor then return 4; end if;
  if p_kompaniya is not null then
    select a.rol into v_rol from public.t2_azolik a
     where a.kompaniya_id = p_kompaniya and a.foydalanuvchi_id = p_actor and a.holat = 'faol';
    if found then
      v := case when v_rol in ('kuzatuvchi', 'buyurtmachi', 'pudratchi') then 1
                when v_rol in ('boss', 'admin', 'rahbar', 'director', 'superadmin') then 4 else 3 end;
    end if;
  end if;
  if v >= 4 then return v; end if;
  with recursive z(id, ota_id) as (
    select p.id, p.ota_id from public.t2_fayl_papka p where p.id = p_papka
    union all
    select p.id, p.ota_id from public.t2_fayl_papka p join z on p.id = z.ota_id
  )
  select coalesce(max(case u.daraja when 'korish' then 1 when 'izoh' then 2 when 'tahrir' then 3 end), 0) into v_g
    from public.t2_hm_ulashish u
   where u.bekor is null and (u.tugaydi is null or u.tugaydi > now()) and u.subyekt_turi <> 'havola'
     and ((u.nishon_turi = 'papka' and u.nishon_id in (select id from z))
          or (u.nishon_turi = 'fayl' and p_fayl is not null and u.nishon_id = p_fayl))
     and ((u.subyekt_turi = 'foydalanuvchi' and u.subyekt_id = p_actor)
          or (u.subyekt_turi = 'kompaniya' and exists (select 1 from public.t2_azolik a
                where a.kompaniya_id = u.subyekt_id and a.foydalanuvchi_id = p_actor and a.holat = 'faol'))
          or (u.subyekt_turi = 'rol' and exists (select 1 from public.t2_azolik a
                where a.kompaniya_id = u.subyekt_id and a.foydalanuvchi_id = p_actor and a.holat = 'faol' and a.rol = u.rol)));
  return greatest(v, v_g);
end $$;
drop function if exists public._t2_topshiriq_meniki_v1(bigint,bigint,bigint,bigint,bigint,bigint);
drop function if exists public._t2_topshiriq_ijrochi_v1(bigint,bigint,bigint,bigint);
drop function if exists public._t2_topshiriq_hammasi_v1(bigint,bigint);
drop function if exists public._t2_hm_fayl_yashirin_v1(bigint,bigint,text[],boolean);
drop function if exists public._t2_hm_qosha_oladi_v1(bigint,bigint);
drop function if exists public._t2_hm_yopiq_v1(bigint,bigint,bigint);
drop function if exists public._t2_hm_fayl_yopiq_v1(bigint,text[],boolean);
drop function if exists public._t2_hm_fayl_tursiz_v1(bigint);
drop function if exists public._t2_hujjat_yopiq_v1(bigint,text,text,text[]);
drop function if exists public._t2_hm_papka_yopiq_v1(bigint,text[]);
drop function if exists public._t2_hm_kalit_yopiq_v1(text,text[]);
drop function if exists public._t2_hm_azo_ruxsat_v1(bigint,bigint);
drop function if exists public._t2_hm_tur_yopiq_v1(text, text[]);
drop function if exists public._t2_hm_ozi_yopiq_v1(text[]);
drop function if exists public._t2_hm_ochiq_tur_v1(text);
drop function if exists public._t2_hm_maxfiy_turlar_v1(text[]);
drop function if exists public._t2_hm_nom_tur_v1(text);
drop function if exists public._t2_hm_tur_asos_v1(text);
drop index if exists public.t2_nashr_hujjat_ix;
commit;
