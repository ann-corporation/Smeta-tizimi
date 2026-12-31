-- ROLLBACK 20270303210900: to'qqiz funksiya avvalgi ta'rifiga aynan qaytadi, yordamchilar o'chadi. Ma'lumot o'zgarmaydi.
-- DIQQAT: qaytarilgach zanjir, xat, taqdim, chizma va QR orqali fayl yana har a'zoga ochiq bo'ladi. 20270303210600 dan OLDIN qaytariladi.
begin;
set local lock_timeout = '3s';
do $do$
declare r record; v_oid oid; d text; v_n integer;
begin
  for r in select * from (values
    ('t2_nashr_nusxa_v1', 3, $y$  -- QR ga faqat o'zi yuklagan nusxani biriktiradi; boshqaning hujjatini - hujjat yozadigan va shu hujjatni o'zi ocha oladigan odam
  if d.actor_id is distinct from p_actor_id and not (public.t2_permission_allowed_v2(d.kompaniya_id, p_actor_id, 'document.write') and public._t2_hujjat_azo_ochiq_v1(p_actor_id, d.kompaniya_id, d.id)) then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  if n.hujjat_id is not null then return$y$,
      $y$  if n.hujjat_id is not null then return$y$),
    ('t2_foto_dalil_hujjat_ol_v1', 2, $y$'foto', 'korish', f.obyekt_id) and public._t2_hujjat_azo_ochiq_v1(p_actor_id, z.kompaniya_id, p_document_id))$y$,
      $y$'foto', 'korish', f.obyekt_id))$y$),
    ('t2_nashr_hujjat_ol_v1', 2, $y$     or not exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = p_actor_id and z.holat = 'faol' and z.kompaniya_id <> d.kompaniya_id
          and public.t2_tomon_ruxsat_bor(z.kompaniya_id, d.kompaniya_id, 'hujjat', 'korish', d.obyekt_id) and public._t2_hujjat_azo_ochiq_v1(p_actor_id, z.kompaniya_id, p_document_id)) then$y$,
      $y$     or not public._t2_imzo_grant_v1(p_actor_id, d.kompaniya_id, d.obyekt_id) then$y$),
    ('t2_chizma_fayl_ol_v1', 2, $y$z.foydalanuvchi_id = p_actor_id and z.holat = 'faol' and public._t2_hujjat_azo_ochiq_v1(p_actor_id, z.kompaniya_id, p_document_id)
$y$,
      $y$z.foydalanuvchi_id = p_actor_id and z.holat = 'faol'
$y$),
    ('t2_chizma_fayl_ol_v1', 2, $y$z.kompaniya_id = t.kompaniya_id and z.holat = 'faol' and public._t2_hujjat_azo_ochiq_v1(p_actor_id, z.kompaniya_id, p_document_id))$y$,
      $y$z.kompaniya_id = t.kompaniya_id and z.holat = 'faol')$y$),
    ('t2_hujjat_aylanish_hujjat_ol_v1', 2, $y$a.holat = 'faol' and a.kompaniya_id = x.qabul_kompaniya_id and public._t2_hujjat_azo_ochiq_v1(p_actor_id, a.kompaniya_id, p_document_id))$y$,
      $y$a.holat = 'faol' and a.kompaniya_id = x.qabul_kompaniya_id)$y$),
    ('t2_hujjat_aylanish_hujjat_ol_v1', 2, $y$a.kompaniya_id = s.kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' and public._t2_hujjat_azo_ochiq_v1(p_actor_id, a.kompaniya_id, p_document_id)$y$,
      $y$a.kompaniya_id = s.kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol'$y$),
    ('t2_tomon_hujjat_ol_v1', 2, $y$  -- Umumiy tekshiruv (murojaat va keyin qo'shiladigan yo'llar uchun ham): hujjat egasiga aloqador kompaniyasida shu odamning fayl ruxsati bo'lsin
  if not public._t2_hujjat_tomon_ochiq_v1(p_actor_id, v_egasi, p_document_id) then return jsonb_build_object('ok', false, 'code', 'DOCUMENT_FORBIDDEN', 'message', 'Bu hujjatni ko‘rish uchun ruxsatingiz yo‘q.'); end if;
  select * into d from public.t2_document_registry where id = p_document_id and kompaniya_id = v_egasi;$y$,
      $y$  select * into d from public.t2_document_registry where id = p_document_id and kompaniya_id = v_egasi;$y$),
    ('t2_tomon_hujjat_ol_v1', 2, $y$and z.kompaniya_id not in (s.kompaniya_id, s.lab_kompaniya_id) and public._t2_hujjat_azo_ochiq_v1(p_actor_id, z.kompaniya_id, p_document_id)$y$,
      $y$and z.kompaniya_id not in (s.kompaniya_id, s.lab_kompaniya_id)$y$),
    ('t2_tomon_hujjat_ol_v1', 2, $y$z.kompaniya_id = q.qabul_qiluvchi_kompaniya_id and z.holat = 'faol' and public._t2_hujjat_azo_ochiq_v1(p_actor_id, z.kompaniya_id, p_document_id))$y$,
      $y$z.kompaniya_id = q.qabul_qiluvchi_kompaniya_id and z.holat = 'faol')$y$),
    ('t2_tomon_hujjat_ol_v1', 2, $y$z.kompaniya_id = t.qabul_qiluvchi_kompaniya_id and z.holat = 'faol' and public._t2_hujjat_azo_ochiq_v1(p_actor_id, z.kompaniya_id, p_document_id))$y$,
      $y$z.kompaniya_id = t.qabul_qiluvchi_kompaniya_id and z.holat = 'faol')$y$)
  ) z(nom, arg, eski, yangi) loop
    select count(*), max(p.oid) into v_n, v_oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nom and p.pronargs = r.arg;
    continue when v_n = 0;
    d := pg_get_functiondef(v_oid);
    if position(r.eski in d) = 0 then continue; end if;
    if (length(d) - length(replace(d, r.eski, ''))) / length(r.eski) <> 1 then raise exception 'KUTILMAGAN_TANA: %/% - langar 1 marta emas', r.nom, r.arg; end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $do$;

create or replace function public.t2_hm_taqdim_royxat_v1(p_actor bigint, p_kompaniya bigint, p_yonalish text default 'kelgan')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_kelgan boolean := coalesce(p_yonalish, 'kelgan') <> 'yuborilgan';
begin
  if public._t2_hm_taqdim_rol_v1(p_actor, p_kompaniya, 'korish') is null then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  return jsonb_build_object('ok', true, 'yonalish', case when v_kelgan then 'kelgan' else 'yuborilgan' end, 'royxat', coalesce((
    select jsonb_agg(jsonb_build_object('id', t.id, 'nom', t.nom, 'nishon_turi', t.nishon_turi, 'fayl_soni', t.fayl_soni, 'jami_bayt', t.jami_bayt, 'izoh', t.izoh,
        'holat', t.holat, 'vaqt', t.taqdim_vaqti, 'kompaniya', q.nom, 'kim', u.ism, 'qaytarildi', t.qaytarildi, 'sabab', t.qaytarish_sababi) order by t.id desc)
      from (select * from public.t2_hm_taqdim x
             where (v_kelgan and x.qabul_kompaniya_id = p_kompaniya) or (not v_kelgan and x.yuboruvchi_kompaniya_id = p_kompaniya)
             order by x.id desc limit 100) t
      join public.t2_kompaniya q on q.id = case when v_kelgan then t.yuboruvchi_kompaniya_id else t.qabul_kompaniya_id end
      left join public.t2_foydalanuvchi u on u.id = t.taqdim_actor_id), '[]'::jsonb));
end $$;

create or replace function public.t2_hm_taqdim_tafsilot_v1(p_actor bigint, p_taqdim_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare t public.t2_hm_taqdim%rowtype; v_oluvchi boolean;
begin
  select * into t from public.t2_hm_taqdim where id = p_taqdim_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TAQDIM_TOPILMADI'); end if;
  if public._t2_hm_taqdim_rol_v1(p_actor, t.yuboruvchi_kompaniya_id, 'korish') is not null then v_oluvchi := false;
  elsif public._t2_hm_taqdim_rol_v1(p_actor, t.qabul_kompaniya_id, 'korish') is not null then v_oluvchi := true;
  else return jsonb_build_object('ok', false, 'code', 'TAQDIM_TOPILMADI'); end if;
  return jsonb_build_object('ok', true, 'id', t.id, 'nom', t.nom, 'nishon_turi', t.nishon_turi, 'izoh', t.izoh, 'holat', t.holat, 'vaqt', t.taqdim_vaqti,
    'fayl_soni', t.fayl_soni, 'jami_bayt', t.jami_bayt, 'oluvchi', v_oluvchi,
    'qaytarish_mumkin', (not v_oluvchi) and t.holat = 'faol' and public._t2_hm_taqdim_rol_v1(p_actor, t.yuboruvchi_kompaniya_id, 'taqdim') is not null,
    'fayllar', case when t.holat = 'faol' and (not v_oluvchi or exists (select 1 from public.t2_tomon_aloqa a where a.id = t.aloqa_id and a.holat = 'faol')) then coalesce((
        select jsonb_agg(jsonb_build_object('id', e.id, 'yol', e.yol, 'nom', e.nom, 'raqam', e.raqam, 'bayt', e.bayt, 'mime', e.mime, 'sha256', e.sha256) order by e.yol, e.nom)
          from public.t2_hm_taqdim_el e where e.taqdim_id = t.id), '[]'::jsonb) else '[]'::jsonb end);
end $$;

create or replace function public.t2_hm_taqdim_yuklab_v1(p_actor bigint, p_taqdim_id bigint, p_el_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare t public.t2_hm_taqdim%rowtype; e public.t2_hm_taqdim_el%rowtype; v_oluvchi boolean;
begin
  select * into t from public.t2_hm_taqdim where id = p_taqdim_id;
  if not found or t.holat <> 'faol' then return jsonb_build_object('ok', false, 'code', 'TAQDIM_TOPILMADI'); end if;
  select * into e from public.t2_hm_taqdim_el where id = p_el_id and taqdim_id = t.id;
  if not found then return jsonb_build_object('ok', false, 'code', 'FAYL_TOPILMADI'); end if;
  if public._t2_hm_taqdim_rol_v1(p_actor, t.yuboruvchi_kompaniya_id, 'korish') is not null then v_oluvchi := false;
  elsif public._t2_hm_taqdim_rol_v1(p_actor, t.qabul_kompaniya_id, 'korish') is not null then v_oluvchi := true;
  else return jsonb_build_object('ok', false, 'code', 'TAQDIM_TOPILMADI'); end if;
  if v_oluvchi and not exists (select 1 from public.t2_tomon_aloqa a where a.id = t.aloqa_id and a.holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'TAQDIM_TOPILMADI'); end if;
  if v_oluvchi then
    perform public._t2_hm_trafik_v1(t.qabul_kompaniya_id, null, 0, e.bayt);
    perform public._t2_hm_log_v1(t.qabul_kompaniya_id, null, null, p_actor, 'taqdim_ochildi', left(e.nom, 200));
    perform public._t2_hm_log_v1(t.yuboruvchi_kompaniya_id, null, e.fayl_id, p_actor, 'taqdim_ochildi', left(e.nom, 200));
  end if;
  return jsonb_build_object('ok', true, 'kalit', e.r2_kalit, 'nom', e.nom, 'mime', e.mime, 'bayt', e.bayt, 'sha256', e.sha256, 'raqam', e.raqam);
end $$;

drop function if exists public._t2_hm_taqdim_fayl_ochiq_v1(bigint,bigint,text,text[],boolean);
drop function if exists public._t2_hm_taqdim_yopiq_v1(bigint,bigint,boolean);
drop function if exists public._t2_hujjat_tomon_ochiq_v1(bigint,bigint,bigint);
drop function if exists public._t2_hujjat_azo_ochiq_v1(bigint,bigint,bigint);
commit;
