-- LOGISTIKA: akkauntsiz haydovchi (kartochka) birja reysida va tashuvchining «menga qarz» ro'yxati.
-- 1) t2_yb_bron.haydovchi_karta_id: dispetcher qabul qilingan reysga login-siz haydovchini (t2_yb_haydovchi kartochkasi) va mashinani biriktiradi.
-- 2) Qadamlar (keldi, yuklandi, yolda, yetkazdi) haydovchi NOMIDAN: qoida va tekshiruv — mavjud t2_yb_p2_qadam_v1 (nusxa yo'q); kim belgilagani hodisa jurnaliga
--    alohida yoziladi ('karta_qadam': actor_id = dispetcher, meta = kartochka va qadam). Foto isboti — mavjud t2_yb_p2_dalil_v1 (yaratuvchi_id = dispetcher).
-- 3) O'qish: firmaning kartali reyslari; bitta reysning kartali haydovchisi (hujjat uchun, reys ishtirokchisiga); yetkazilgan reyslar mijoz bo'yicha (yig'indi YO'Q —
--    frontend hisob-yadro bilan qo'shadi; to'lov tushgani faqat t2_yb_tolov ko'zgusi bor reysda ma'lum, qolganida NULL = noma'lum).
-- Mavjud funksiyalar va ularning chaqiruvchilari O'ZGARMAYDI: kartochka biriktirilganda haydovchi_id = NULL, shuning uchun eski yo'llarda reys firma dispetcheriniki.
-- Akkauntli haydovchi tayinlansa (t2_yb_p2_tayinla_v1) kartochka bog'i trigger bilan olinadi. Pul harakati yo'q. Hamma RPC faqat service_role. Qaytarish: .rollback.sql
begin;
set local lock_timeout = '5s';

alter table public.t2_yb_bron add column if not exists haydovchi_karta_id bigint references public.t2_yb_haydovchi(id) on delete set null;
create index if not exists t2_yb_bron_karta_idx on public.t2_yb_bron (haydovchi_karta_id) where haydovchi_karta_id is not null;
create index if not exists t2_yb_bron_tashuvchi_idx on public.t2_yb_bron (tashuvchi_id, id);

-- Reysda bitta haydovchi: akkauntli haydovchi tayinlansa kartochka bog'i olinadi.
create or replace function public._t2_yb_karta_trg() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  new.haydovchi_karta_id := null;
  return new;
end $$;
drop trigger if exists t2_yb_karta_tozala on public.t2_yb_bron;
create trigger t2_yb_karta_tozala before update of haydovchi_id on public.t2_yb_bron for each row
  when (new.haydovchi_id is not null and new.haydovchi_karta_id is not null) execute function public._t2_yb_karta_trg();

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
  update public.t2_yb_bron set haydovchi_id = null, haydovchi_karta_id = h.id, mashina_id = coalesce(v_m, mashina_id), tayinlandi_vaqt = now() where id = b.id;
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
    select b.id as bron_id, h.id as haydovchi_karta_id, h.ism, h.telefon
      from public.t2_yb_bron b join public.t2_yb_haydovchi h on h.id = b.haydovchi_karta_id
     where b.tashuvchi_id = tsh.id and b.haydovchi_id is null and b.holat <> 'bekor' order by b.id desc limit 50) z), '[]'::jsonb));
end $$;

-- Bitta reysning kartali haydovchisi (TTN, yo'l varag'i) va qadamlarni kim belgilagani. Reys ishtirokchisiga; telefon — faqat tashuvchi tomonga.
create or replace function public.t2_yb_karta_haydovchi_ol_v1(p_actor_id bigint, p_bron_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b public.t2_yb_bron; h public.t2_yb_haydovchi; v_rol text;
begin
  if p_actor_id is null or not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then raise exception 'PERMISSION_DENIED' using errcode = '42501'; end if;
  select * into b from public.t2_yb_bron where id = p_bron_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  v_rol := public._t2_yb_reys_rol_v1(b, p_actor_id);
  if v_rol is null then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  if b.haydovchi_id is null then select * into h from public.t2_yb_haydovchi where id = b.haydovchi_karta_id; end if;
  return jsonb_build_object('ok', true, 'bron_id', b.id,
    'haydovchi', case when h.id is null then null else jsonb_build_object('haydovchi_karta_id', h.id, 'ism', h.ism, 'guvohnoma_raqam', h.guvohnoma_raqam,
      'telefon', case when v_rol = 'tashuvchi' then h.telefon end) end,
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
  revoke all on function public._t2_yb_karta_trg() from public, anon, authenticated;
  foreach f in array array['t2_yb_karta_tayinla_v1(bigint,uuid,jsonb)', 't2_yb_karta_qadam_v1(bigint,uuid,jsonb)', 't2_yb_karta_reys_ol_v1(bigint,jsonb)',
    't2_yb_karta_haydovchi_ol_v1(bigint,bigint)', 't2_yb_haqim_v1(bigint,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $g$;

notify pgrst, 'reload schema';
commit;
