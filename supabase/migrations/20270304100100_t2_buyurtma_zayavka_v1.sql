-- 20270304100100 — ta'minot so'rovi yetkazib beruvchi buyurtmasi bilan birga yurishi. Faqat ADDITIVE, yangi jadval va ustun yo'q.
-- Nega: so'rovdan (yoki shu so'rov tenderidan) buyurtma berilsa ham, mol kelib qabul qilinsa ham so'rov «tasdiqlangan, 0 yetkazildi» bo'lib qolardi, «Sotib olish»
--   navbatida to'liq miqdor turaverardi: bir xil material ikkinchi marta sotib olinishi mumkin edi. Brauzer yurishida topildi (2026-12-31).
-- Qoida:
-- 1. Buyurtma berilganda so'rov «buyurtma berildi» bo'ladi, qabulda yetkazilgani qabul qilingan miqdorga oshadi. Holat faqat t2_procurement_request_transition orqali.
-- 2. «Sotib olish»da qolgani = so'ralgan − xaridlar − buyurtmalar. Rad va bekor buyurtma, shikast qator sanalmaydi; birligi so'rovnikidan boshqa qator hisobga olinmaydi (taxmin yo'q).
-- 3. Bitta so'rovga qolganidan ko'p buyurtma ham, ko'p xarid ham yozilmaydi (MIQDOR_KOP). Begona yoki tasdiqlanmagan so'rovga buyurtma bog'lanmaydi.
-- 4. Kirim so'rovga id bilan bog'lanadi (c11_taminot_id): yetkazuvchiga qaytarish so'rovning yetkazilganini ham kamaytiradi (20270303132000).
-- JONLI TA'RIFGA YAMA (langar aynan bir marta): t2_buyurtma_yarat_v1, _t2_buyurtma_yarat_ichki, t2_buyurtma_qabul_yakunla_v1, t2_zayavka_navbatim_v1, t2_zayavka_xarid_oldim_v1.
begin;
set local lock_timeout = '3s';
create index if not exists t2_buyurtma_qator_zayavka_ix on public.t2_buyurtma_qator (zayavka_id) where zayavka_id is not null;
create index if not exists t2_buyurtma_qator_rfq_ix on public.t2_buyurtma_qator (rfq_qator_id) where rfq_qator_id is not null;
create index if not exists t2_birja_rfq_qator_zayavka_ix on public.t2_birja_rfq_qator (zayavka_id) where zayavka_id is not null;

create or replace function public._t2_zayavka_buyurtma_band_v1(p_zayavka_id bigint) returns numeric
language sql stable security definer set search_path to 'public', 'pg_temp'
as $function$
  select coalesce(sum(case when b.holat in ('qabul_qilindi_yakuniy', 'qisman') then case when coalesce(q.qabul_holat, 'butun') = 'shikast' then 0 else coalesce(q.qabul_miqdor, q.miqdor) end else q.miqdor end), 0)
    from public.t2_erp_taminot z
    join lateral (select s.* from public.t2_buyurtma_qator s where s.zayavka_id = z.id
                  union all select s.* from public.t2_birja_rfq_qator r join public.t2_buyurtma_qator s on s.rfq_qator_id = r.id where r.zayavka_id = z.id and s.zayavka_id is null) q on q.kompaniya_id = z.kompaniya_id
    join public.t2_buyurtma b on b.id = q.buyurtma_id and b.holat not in ('rad', 'bekor')
   where z.id = p_zayavka_id and lower(btrim(coalesce(q.birlik, ''))) = lower(btrim(coalesce(z.unit, '')))
$function$;
comment on function public._t2_zayavka_buyurtma_band_v1(bigint) is 'So''rovning yetkazib beruvchiga buyurtma qilingan qismi: yo''ldagisi buyurtma miqdori, qabul qilingani qabul miqdori. Rad va bekor buyurtma, birligi boshqa qator sanalmaydi. Ichki, STABLE.';

-- To'g'ridan-to'g'ri buyurtma: so'rov shu kompaniyaniki, tasdiqlangan va qolganidan ko'p emas. NULL — hammasi joyida.
create or replace function public._t2_buyurtma_zayavka_tekshir_v1(p_kompaniya_id bigint, p_qatorlar jsonb) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare r record; z public.t2_erp_taminot; v_qolgan numeric;
begin
  for r in select nullif(x->>'zayavka_id', '')::bigint zid, lower(btrim(coalesce(x->>'birlik', ''))) birlik, sum((x->>'miqdor')::numeric) miqdor
             from jsonb_array_elements(p_qatorlar) x where nullif(x->>'zayavka_id', '') is not null group by 1, 2 order by 1, 2 loop
    select * into z from public.t2_erp_taminot where id = r.zid and kompaniya_id = p_kompaniya_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_TOPILMADI'); end if;
    if z.status not in ('approved', 'procurement', 'ordered', 'partially_delivered') then return jsonb_build_object('ok', false, 'code', 'ZAYAVKA_HOLAT', 'holat', z.status); end if;
    if r.birlik <> lower(btrim(coalesce(z.unit, ''))) then continue; end if;
    v_qolgan := z.requested_qty - public._t2_zayavka_buyurtma_band_v1(z.id)
      - coalesce((select sum(x.miqdor) from public.t2_zayavka_xarid x where x.zayavka_id = z.id and x.holat <> 'bekor'), 0);
    if r.miqdor > v_qolgan then return jsonb_build_object('ok', false, 'code', 'MIQDOR_KOP', 'qolgan', greatest(v_qolgan, 0)); end if;
  end loop;
  return null;
end $function$;
comment on function public._t2_buyurtma_zayavka_tekshir_v1(bigint, jsonb) is 'Buyurtma qatorlaridagi so''rovlar: egasi, holati va qolgan miqdori. Ichki.';

-- So'rov holati buyurtma bilan yuradi: berildi -> «buyurtma berildi»; p_harakat_id berilsa shu qator kirimi so'rovga bog'lanadi va yetkazilgani oshadi.
create or replace function public._t2_buyurtma_zayavka_yur_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qator_id bigint, p_harakat_id bigint) returns void
language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare q public.t2_buyurtma_qator; z public.t2_erp_taminot; v_kim text := 'actor:' || p_actor_id; v_holat text; v_ver integer; v_yangi numeric;
begin
  select * into q from public.t2_buyurtma_qator where id = p_qator_id and kompaniya_id = p_kompaniya_id;
  if not found then return; end if;
  select * into z from public.t2_erp_taminot where kompaniya_id = p_kompaniya_id
     and id = coalesce(q.zayavka_id, (select r.zayavka_id from public.t2_birja_rfq_qator r where r.id = q.rfq_qator_id and r.kompaniya_id = p_kompaniya_id)) for update;
  if not found or z.status not in ('approved', 'procurement', 'ordered', 'partially_delivered') then return; end if;
  v_holat := z.status; v_ver := z.version;
  if v_holat = 'approved' then
    perform public.t2_procurement_request_transition(p_kompaniya_id, z.id, v_ver, 'procurement', gen_random_uuid(), v_kim, null); v_holat := 'procurement'; v_ver := v_ver + 1;
  end if;
  if v_holat = 'procurement' then
    perform public.t2_procurement_request_transition(p_kompaniya_id, z.id, v_ver, 'ordered', gen_random_uuid(), v_kim, null); v_ver := v_ver + 1;
  end if;
  if p_harakat_id is null or lower(btrim(coalesce(q.birlik, ''))) <> lower(btrim(coalesce(z.unit, ''))) then return; end if;
  update public.t2_sklad_harakat set c11_taminot_id = z.id where id = p_harakat_id and kompaniya_id = p_kompaniya_id and c11_taminot_id is null;
  v_yangi := least(z.requested_qty, coalesce(z.delivered_qty, 0) + q.qabul_miqdor);
  if v_yangi > coalesce(z.delivered_qty, 0) then
    perform public.t2_procurement_request_transition(p_kompaniya_id, z.id, v_ver, case when v_yangi >= z.requested_qty then 'delivered' else 'partially_delivered' end, gen_random_uuid(), v_kim, v_yangi);
  end if;
end $function$;
comment on function public._t2_buyurtma_zayavka_yur_v1(bigint, bigint, bigint, bigint) is 'Buyurtma qatori -> ta''minot so''rovi holati va yetkazilgan miqdori (t2_procurement_request_transition orqali). Ichki.';
revoke all on function public._t2_zayavka_buyurtma_band_v1(bigint) from public, anon, authenticated;
grant execute on function public._t2_zayavka_buyurtma_band_v1(bigint) to service_role;
revoke all on function public._t2_buyurtma_zayavka_tekshir_v1(bigint, jsonb) from public, anon, authenticated;
grant execute on function public._t2_buyurtma_zayavka_tekshir_v1(bigint, jsonb) to service_role;
revoke all on function public._t2_buyurtma_zayavka_yur_v1(bigint, bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public._t2_buyurtma_zayavka_yur_v1(bigint, bigint, bigint, bigint) to service_role;

do $yama$
declare r record; f oid; d text; k int;
begin
  for r in select * from (values
    (1, 't2_buyurtma_yarat_v1', $a$  if v_aloqa is null then return jsonb_build_object('ok', false, 'code', 'ALOQA_KERAK'); end if;$a$, $a$  if v_aloqa is null then return jsonb_build_object('ok', false, 'code', 'ALOQA_KERAK'); end if;
  v_g := public._t2_buyurtma_zayavka_tekshir_v1(p_kompaniya_id, v_qat); if v_g is not null then return v_g; end if; -- 20270304100100$a$),
    (2, '_t2_buyurtma_yarat_ichki', $a$  perform public._t2_yet_hodisa(p_kompaniya_id, 'buyurtma.yuborildi', 't2_buyurtma', v_b.id,$a$, $a$  perform public._t2_buyurtma_zayavka_yur_v1(p_actor_id, p_kompaniya_id, y.id, null) from (select s.id from public.t2_buyurtma_qator s where s.buyurtma_id = v_b.id order by s.zayavka_id, s.id) y; -- 20270304100100
  perform public._t2_yet_hodisa(p_kompaniya_id, 'buyurtma.yuborildi', 't2_buyurtma', v_b.id,$a$),
    (3, 't2_buyurtma_qabul_yakunla_v1', $a$      v_yangi_h := v_yangi_h + 1;$a$, $a$      v_yangi_h := v_yangi_h + 1; perform public._t2_buyurtma_zayavka_yur_v1(p_actor_id, p_kompaniya_id, v_q.id, v_h); -- 20270304100100$a$),
    (4, 't2_zayavka_navbatim_v1', $a$where x.zayavka_id = z.id and x.holat <> 'bekor'), 0) qolgan$a$, $a$where x.zayavka_id = z.id and x.holat <> 'bekor'), 0) - public._t2_zayavka_buyurtma_band_v1(z.id) qolgan$a$),
    (5, 't2_zayavka_xarid_oldim_v1', $a$  v_qolgan := z.requested_qty - v_olingan;$a$, $a$  v_qolgan := z.requested_qty - v_olingan - public._t2_zayavka_buyurtma_band_v1(z.id);$a$)
  ) as t(n, fn, eski, yangi) order by n loop
    select p.oid into strict f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    d := pg_get_functiondef(f);
    if position(r.yangi in d) > 0 then continue; end if;
    k := (length(d) - length(replace(d, r.eski, ''))) / length(r.eski);
    if k <> 1 then raise exception '20270304100100: % matni kutilgandek emas (% marta)', r.fn, k; end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $yama$;
commit;
