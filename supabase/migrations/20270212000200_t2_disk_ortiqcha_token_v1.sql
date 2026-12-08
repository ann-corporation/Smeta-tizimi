-- DISK-ORTIQCHA-TOKEN-20261208 — disk AI token kabi hisoblanadi (egasi 05.12, tasdiq 08.12; oylik hisob va qarz qoidasi 08.12): bepul 100 MB shaxsiy /
--   300 MB kompaniya, ortig'i = REAL saqlash xarajati x 2, tokenda. Mavjud yadro qayta ishlatiladi: t2_hm_hisobla_v1 (kunlik GitHub cron), t2_token_harakat (daftar).
-- Hisob tartibi (egasi 08.12): kunlik ortiqcha hajm AYNAN yig'iladi (bayt-kun, kunlik yaxlitlash YO'Q — mayda ortiqcha yo'qolmaydi),
--   oy tugagach kompaniya uchun BITTA daftar qatori (operation_id = md5('hm_xotira_oy:kompaniya:oy')). Oyiga kompaniyaga BITTA yig'ish qatori (t2_hm_xotira_oy).
-- Qarz: oy oxirida balans yetmasa token qarz sifatida qoladi (holat 'qarz', daftar yozilmaydi — balans manfiy bo'lmaydi). Kompaniya balansni to'ldirganda
--   (t2_token_harakat tur='toldirish' trigger) qarz avtomatik yechiladi (idempotent). Qarz > 0 bo'lsa YANGI yuklash bloklanadi (kvota chegarasi 0 ->
--   t2_hm_yuklash_reserve_v1 KVOTA_TUGADI); mavjud fayllar o'qiladi/yuklab olinadi. Shaxsiy foydalanuvchi: hamyon yo'q, 100 MB qat'iy chegara — o'zgarmagan.
-- Nima o'zgaradi:
--   1) t2_token_sozlama.disk_r2_usd_gb_oy (YANGI): real saqlash narxi USD/GB/oy. Default 0.015 = Cloudflare R2 Standard.
--   2) _t2_disk_ortiqcha_token_v1(bayt_kun, oy): sof hisob (HISOB_YADRO_SQL, egasi tasdiqladi 2026-12-08 PR #942). Noma'lum -> NULL (0 emas).
--   3) t2_hm_xotira_oy jadvali, t2_disk_ortiqcha_yech_v1(sana) (yig'ish + oy yopish), _t2_disk_qarz_yech_v1(kompaniya) + trigger.
--   4) t2_hm_hisobla_v1: eski xotira bloki (narxi 0 edi) yadroga topshirildi; trafik/ogohlantirish O'ZGARMAGAN.
--   5) _t2_hm_kvota_v1: javobga ortiqcha_bayt, kunlik_token, oy_token, qarz_token, qarz_blok.
-- Qaytarish: .rollback.sql. Qabul: .acceptance.sql.

alter table public.t2_token_sozlama add column if not exists disk_r2_usd_gb_oy numeric(10,6) not null default 0.015 check (disk_r2_usd_gb_oy > 0);
comment on column public.t2_token_sozlama.disk_r2_usd_gb_oy is
  'REAL saqlash xarajati, USD / GB / oy (Cloudflare R2 Standard = 0.015). Ortiqcha disk narxi = shu x koeff (t2_token_narx_tolovchi disk_ortiqcha, 2) x usd_kurs / token_som. Egasi boshqaradi.';

create table if not exists public.t2_hm_xotira_oy (
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  oy date not null,
  bayt_kun numeric not null default 0 check (bayt_kun >= 0),   -- yig'ilgan ortiqcha: bayt x kun (aniq)
  oxirgi_sana date,                                            -- oxirgi qo'shilgan kun (kunlik takror qo'shilmaydi)
  holat text not null default 'yigilmoqda' check (holat in ('yigilmoqda', 'yechildi', 'qarz', 'bepul')),
  token numeric,                                               -- oy yopilganda: hisoblangan token (qarz holatida = qarz miqdori)
  primary key (kompaniya_id, oy));
alter table public.t2_hm_xotira_oy enable row level security;
revoke all on public.t2_hm_xotira_oy from public, anon, authenticated;

create or replace function public._t2_disk_ortiqcha_token_v1(p_bayt_kun numeric, p_oy date default current_date)
 returns numeric language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $function$
declare s public.t2_token_sozlama%rowtype; v_koeff numeric; v_kun numeric;
begin
  if p_bayt_kun is null or p_oy is null then return null; end if;
  if p_bayt_kun <= 0 then return 0; end if;
  select * into s from public.t2_token_sozlama where id = 1;
  if not found or s.disk_r2_usd_gb_oy is null or s.usd_kurs is null or s.token_som is null or s.token_som <= 0 then return null; end if;
  select n.token into v_koeff from public.t2_token_narx_tolovchi n
   where n.amal_kodi = 'disk_ortiqcha' and n.tolovchi = 'kompaniya' and n.holat = 'tasdiqlangan';
  if v_koeff is null or v_koeff <= 0 then return null; end if;
  v_kun := extract(day from (date_trunc('month', p_oy) + interval '1 month - 1 day'));
  return round(p_bayt_kun / 1073741824.0 * s.disk_r2_usd_gb_oy / v_kun * v_koeff * s.usd_kurs / s.token_som, 2);
end $function$;

create or replace function public._t2_disk_qarz_yech_v1(p_kompaniya bigint)
 returns integer language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare q record; v_n integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('t2_token:' || p_kompaniya, 0));
  for q in select * from public.t2_hm_xotira_oy where kompaniya_id = p_kompaniya and holat = 'qarz' order by oy for update loop
    exit when public.t2_token_balans(p_kompaniya) < q.token;
    insert into public.t2_token_harakat(kompaniya_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
    values (p_kompaniya, -q.token, 'sarf', 'hujjat_xotira', null, jsonb_build_object('oy', q.oy, 'manba', 'disk_ortiqcha_qarz'), md5('hm_xotira_oy:' || p_kompaniya || ':' || q.oy)::uuid)
    on conflict (operation_id) do nothing;
    update public.t2_hm_xotira_oy set holat = 'yechildi' where kompaniya_id = q.kompaniya_id and oy = q.oy;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $function$;

create or replace function public._t2_disk_qarz_trg() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if new.tur = 'toldirish' and new.miqdor > 0 then
    begin perform public._t2_disk_qarz_yech_v1(new.kompaniya_id);
    exception when others then raise warning 'disk qarz yechilmadi: %', sqlerrm; end;   -- to'ldirishni HECH QACHON to'smaydi
  end if;
  return null;
end $$;
drop trigger if exists t2_disk_qarz_yech on public.t2_token_harakat;
create trigger t2_disk_qarz_yech after insert on public.t2_token_harakat for each row execute function public._t2_disk_qarz_trg();

create or replace function public.t2_disk_ortiqcha_yech_v1(p_sana date default current_date)
 returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare k record; q record; v_over bigint; v_tok numeric; v_oy date; v_yopildi integer := 0; v_olindi integer := 0; v_qarz integer := 0; v_bepul integer := 0; v_nomalum integer := 0; v_yigildi integer := 0; v_n integer;
begin
  if p_sana is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK'); end if;
  v_oy := date_trunc('month', p_sana)::date;
  -- 1) yig'ish: bugungi ortiqcha hajm bayt-kun sifatida (har kompaniya/oy BITTA qator; shu kun ikkinchi marta qo'shilmaydi)
  if public._t2_disk_ortiqcha_token_v1(1073741824, p_sana) is null then v_nomalum := 1;   -- narx noma'lum: yig'ilmaydi
  else
    for k in select distinct f.kompaniya_id from public.t2_hm_fayl f where f.kompaniya_id is not null loop
      v_over := greatest((public._t2_hm_kvota_v1(k.kompaniya_id, null)->>'ishlatilgan')::bigint - public._t2_hm_limit_v1(k.kompaniya_id), 0);
      continue when v_over <= 0;
      insert into public.t2_hm_xotira_oy(kompaniya_id, oy, bayt_kun, oxirgi_sana) values (k.kompaniya_id, v_oy, v_over, p_sana)
      on conflict (kompaniya_id, oy) do update set bayt_kun = public.t2_hm_xotira_oy.bayt_kun + excluded.bayt_kun, oxirgi_sana = excluded.oxirgi_sana
        where public.t2_hm_xotira_oy.holat = 'yigilmoqda' and public.t2_hm_xotira_oy.oxirgi_sana < excluded.oxirgi_sana;
      get diagnostics v_n = row_count; v_yigildi := v_yigildi + v_n;
    end loop;
  end if;
  -- 2) oy yopish: o'tgan oylar, bitta daftar qatori / kompaniya / oy
  for q in select * from public.t2_hm_xotira_oy where holat = 'yigilmoqda' and oy < v_oy order by oy, kompaniya_id for update loop
    v_tok := public._t2_disk_ortiqcha_token_v1(q.bayt_kun, q.oy);
    if v_tok is null then v_nomalum := v_nomalum + 1; continue; end if;
    v_yopildi := v_yopildi + 1;
    if v_tok <= 0 then
      update public.t2_hm_xotira_oy set holat = 'bepul', token = 0 where kompaniya_id = q.kompaniya_id and oy = q.oy; v_bepul := v_bepul + 1;
    else
      perform pg_advisory_xact_lock(hashtextextended('t2_token:' || q.kompaniya_id, 0));
      if public.t2_token_balans(q.kompaniya_id) < v_tok then
        update public.t2_hm_xotira_oy set holat = 'qarz', token = v_tok where kompaniya_id = q.kompaniya_id and oy = q.oy; v_qarz := v_qarz + 1;
      else
        insert into public.t2_token_harakat(kompaniya_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
        values (q.kompaniya_id, -v_tok, 'sarf', 'hujjat_xotira', null, jsonb_build_object('oy', q.oy, 'bayt_kun', q.bayt_kun, 'manba', 'disk_ortiqcha_real_x_koeff'),
                md5('hm_xotira_oy:' || q.kompaniya_id || ':' || q.oy)::uuid)
        on conflict (operation_id) do nothing;
        update public.t2_hm_xotira_oy set holat = 'yechildi', token = v_tok where kompaniya_id = q.kompaniya_id and oy = q.oy; v_olindi := v_olindi + 1;
      end if;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'sana', p_sana, 'yigildi', v_yigildi, 'oy_yopildi', v_yopildi, 'olindi', v_olindi, 'qarz', v_qarz, 'bepul', v_bepul, 'narx_nomalum', v_nomalum);
end $function$;

create or replace function public._t2_hm_kvota_v1(p_kompaniya bigint, p_egasi bigint)
 returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $function$
declare v_used bigint; v_lim bigint := public._t2_hm_limit_v1(p_kompaniya); v_chegara bigint; v_ort boolean := false; v_max bigint; v_over bigint; v_qarz numeric := 0; v_oyt numeric;
begin
  select coalesce(sum(v.bayt), 0) into v_used from public.t2_hm_versiya v join public.t2_hm_fayl f on f.id = v.fayl_id
   where (p_kompaniya is not null and f.kompaniya_id = p_kompaniya) or (p_kompaniya is null and f.egasi_foydalanuvchi_id = p_egasi);
  v_chegara := v_lim;
  if p_kompaniya is not null then
    select coalesce(s.ortiqcha, false) into v_ort from public.t2_hm_sozlama s where s.kompaniya_id = p_kompaniya;
    if coalesce(v_ort, false) and public.t2_token_balans(p_kompaniya) > 0 then
      select disk_ortiqcha_max_bayt into v_max from public.t2_token_sozlama where id = 1;
      v_chegara := v_lim + coalesce(v_max, 0);
    end if;
    select coalesce(sum(h.token), 0) into v_qarz from public.t2_hm_xotira_oy h where h.kompaniya_id = p_kompaniya and h.holat = 'qarz';
    if v_qarz > 0 then v_chegara := 0; end if;     -- qarz: YANGI yuklash yopiq (mavjud fayllar o'qiladi)
    select public._t2_disk_ortiqcha_token_v1(h.bayt_kun, h.oy) into v_oyt from public.t2_hm_xotira_oy h where h.kompaniya_id = p_kompaniya and h.oy = date_trunc('month', current_date)::date;
  end if;
  v_over := greatest(v_used - v_lim, 0);
  return jsonb_build_object('ishlatilgan', v_used, 'limit', v_lim, 'chegara', v_chegara, 'ortiqcha', coalesce(v_ort, false),
    'foiz', case when v_lim > 0 then round(v_used * 100.0 / v_lim, 1) end,
    'ortiqcha_narx_kodi', 'disk_ortiqcha',
    'ortiqcha_bayt', v_over,
    -- Bugungi kunlik taxminiy token va shu oyda yig'ilgani. Shaxsiy: hamyon yo'q -> null (noma'lum, 0 emas). Narx noma'lum -> null.
    'kunlik_token', case when p_kompaniya is null then null else public._t2_disk_ortiqcha_token_v1(v_over, current_date) end,
    'oy_token', case when p_kompaniya is null then null else v_oyt end,
    'qarz_token', v_qarz, 'qarz_blok', v_qarz > 0);
end $function$;

create or replace function public.t2_hm_hisobla_v1(p_sana date default current_date)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare k record; v_used bigint; v_lim bigint; v_over bigint; v_h jsonb; v_tok numeric; v_op uuid; v_bal numeric; v_kalit text; v_tr public.t2_hm_trafik%rowtype;
  v_bepul bigint; v_ort_mb bigint; v_delta bigint; v_n integer := 0; v_ogoh integer := 0; v_foiz numeric; v_oy date := date_trunc('month', p_sana)::date; v_ins integer; v_x jsonb;
begin
  select trafik_bepul_oylik_bayt into v_bepul from public.t2_token_sozlama where id = 1;
  v_x := public.t2_disk_ortiqcha_yech_v1(p_sana);   -- ortiqcha xotira tokenda: yagona yadro (haqiqiy R2 xarajat x koeff)
  for k in select distinct f.kompaniya_id from public.t2_hm_fayl f where f.kompaniya_id is not null loop
    v_used := (public._t2_hm_kvota_v1(k.kompaniya_id, null)->>'ishlatilgan')::bigint;
    v_lim := public._t2_hm_limit_v1(k.kompaniya_id);
    v_foiz := case when v_lim > 0 then v_used * 100.0 / v_lim else 0 end;
    -- ogohlantirishlar
    foreach v_tok in array array[95, 80] loop
      if v_foiz >= v_tok then
        insert into public.t2_hm_hisob(kompaniya_id, sana, tur, bayt, holat) values (k.kompaniya_id, v_oy, 'ogoh' || v_tok::integer, v_used, 'ogoh') on conflict do nothing;
        get diagnostics v_ins = row_count;
        if v_ins > 0 then
          insert into public.t2_outbox(kompaniya_id, mavzu, entity_jadval, entity_id, qabul_kompaniya_idlar, payload, operation_id)
          values (k.kompaniya_id, 'fayl.kvota', 't2_kompaniya', k.kompaniya_id, array[k.kompaniya_id], jsonb_build_object('foiz', round(v_foiz, 1), 'chegara', v_tok::integer), md5('hm_ogoh:' || k.kompaniya_id || ':' || v_oy || ':' || v_tok)::uuid) on conflict do nothing;
          v_ogoh := v_ogoh + 1;
        end if;
        exit; -- faqat eng yuqori daraja
      end if;
    end loop;
    -- trafik (oylik bepul chegaradan oshgan, hali to'lanmagan qism)
    v_kalit := 'k' || k.kompaniya_id || ':' || to_char(p_sana, 'YYYY-MM');
    select * into v_tr from public.t2_hm_trafik where kalit = v_kalit;
    if found and v_tr.chiqish > v_bepul then
      v_ort_mb := ceil((v_tr.chiqish - v_bepul) / 1048576.0);
      v_delta := v_ort_mb - v_tr.haq_olingan_mb;
      if v_delta > 0 and not exists (select 1 from public.t2_hm_hisob where kompaniya_id = k.kompaniya_id and sana = p_sana and tur = 'trafik') then
        v_h := public.t2_token_hisobla_v2('hujjat_trafik', v_delta);
        v_tok := coalesce((v_h->>'token')::numeric, 0);
        perform pg_advisory_xact_lock(hashtextextended('t2_token:' || k.kompaniya_id, 0));
        v_bal := public.t2_token_balans(k.kompaniya_id);
        if v_tok <= 0 then
          insert into public.t2_hm_hisob(kompaniya_id, sana, tur, bayt, token, holat) values (k.kompaniya_id, p_sana, 'trafik', v_delta * 1048576, 0, 'bepul') on conflict do nothing;
          update public.t2_hm_trafik set haq_olingan_mb = v_ort_mb where kalit = v_kalit;
        elsif v_bal < v_tok then
          insert into public.t2_hm_hisob(kompaniya_id, sana, tur, bayt, token, holat) values (k.kompaniya_id, p_sana, 'trafik', v_delta * 1048576, v_tok, 'yetmadi') on conflict do nothing;
        else
          insert into public.t2_hm_hisob(kompaniya_id, sana, tur, bayt, token, holat) values (k.kompaniya_id, p_sana, 'trafik', v_delta * 1048576, v_tok, 'olindi') on conflict do nothing;
          insert into public.t2_token_harakat(kompaniya_id, miqdor, tur, amal, birlik_soni, meta, operation_id)
          values (k.kompaniya_id, -v_tok, 'sarf', 'hujjat_trafik', v_delta, jsonb_build_object('sana', p_sana, 'davr', to_char(p_sana, 'YYYY-MM'), 'hisob', v_h), md5('hm_trafik:' || k.kompaniya_id || ':' || p_sana)::uuid) on conflict do nothing;
          update public.t2_hm_trafik set haq_olingan_mb = v_ort_mb where kalit = v_kalit;
          v_n := v_n + 1;
        end if;
      end if;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'sana', p_sana, 'hisoblandi', v_n + coalesce((v_x->>'olindi')::integer, 0), 'ogohlantirish', v_ogoh);
end $$;

revoke all on function public._t2_disk_ortiqcha_token_v1(numeric, date) from public, anon, authenticated;
revoke all on function public._t2_disk_qarz_yech_v1(bigint) from public, anon, authenticated;
revoke all on function public.t2_disk_ortiqcha_yech_v1(date) from public, anon, authenticated;
grant execute on function public.t2_disk_ortiqcha_yech_v1(date) to service_role;
grant execute on function public._t2_disk_ortiqcha_token_v1(numeric, date) to service_role;
