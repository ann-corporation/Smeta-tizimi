-- Qabul (faqat o'qish): Q1-TARIF-OBUNA-YOQ-20261205 (2-migratsiya). Bepul disk 100 MB shaxsiy / 300 MB kompaniya; kvota javobida narx kodi.
do $$
declare v_s bigint; v_k bigint; v_kv jsonb;
begin
  select disk_bepul_shaxsiy_bayt, disk_bepul_kompaniya_bayt into v_s, v_k from public.t2_token_sozlama where id = 1;
  if v_s is distinct from 104857600 then raise exception 'DISK_KVOTA: disk_bepul_shaxsiy_bayt=% (kutilgan 104857600)', v_s; end if;
  if v_k is distinct from 314572800 then raise exception 'DISK_KVOTA: disk_bepul_kompaniya_bayt=% (kutilgan 314572800)', v_k; end if;
  if public._t2_hm_limit_v1(null) <> 104857600 then raise exception 'DISK_KVOTA: shaxsiy limit %', public._t2_hm_limit_v1(null); end if;
  -- Fallback (sozlama qatori bo'lmasa) ham yangi qiymatlar.
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = '_t2_hm_limit_v1'
                 and p.prosrc like '%104857600%' and p.prosrc like '%314572800%' and p.prosrc not like '%209715200%' and p.prosrc not like '%1073741824%') then
    raise exception 'DISK_KVOTA: _t2_hm_limit_v1 fallback eski'; end if;
  v_kv := public._t2_hm_kvota_v1(null, -1);
  if v_kv->>'ortiqcha_narx_kodi' is distinct from 'disk_ortiqcha' then raise exception 'DISK_KVOTA: ortiqcha_narx_kodi yo''q: %', v_kv; end if;
  if (v_kv->>'limit')::bigint <> 104857600 then raise exception 'DISK_KVOTA: kvota limit %', v_kv; end if;
  -- Yuklash majburlashi joyida: yangi yuklash kvotadan oshsa KVOTA_TUGADI (mavjud fayllarga tegilmaydi).
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 't2_hm_yuklash_reserve_v1' and p.prosrc like '%KVOTA_TUGADI%') then
    raise exception 'DISK_KVOTA: t2_hm_yuklash_reserve_v1 KVOTA_TUGADI qaytarmaydi'; end if;
end $$;
