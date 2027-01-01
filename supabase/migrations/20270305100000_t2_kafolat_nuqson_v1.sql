-- T2-KAFOLAT-NUQSON-V1: oddiy pudrat (va subpudrat) shartnomasi bo'yicha yakuniy qabuldan keyingi nuqsonlar, ushlanma oldidan ogohlantirish uchun.
-- QO'LLANMAGAN: egasi tasdig'i kerak. Backfill YO'Q. Pul o'qilmaydi, yozilmaydi va hisoblanmaydi.
--
-- Sabab: nuqson ro'yxati (t2_bitim_nuqson, 20270212004985) faqat UK ga topshirish bitimi bilan ishlaydi, yakuniy qabul sanasi esa shartnomada (20270303163000).
--   Shuning uchun oddiy shartnomada kafolat davridagi nuqsonni yozadigan joy yo'q va ushlanma (retention) ochiq nuqson bor-yo'qligini bilmaydi.
-- YANGI JADVAL YO'Q: o'sha t2_bitim_nuqson, o'sha holatlar. Har qator YO bitimniki (avvalgidek), YO shartnomaniki. Bitim funksiyalari shartnoma qatorini ko'rmaydi
--   (bitim_id bo'yicha o'qiydi) va o'zgarmaydi. Qayta ta'riflangan mavjud funksiya BITTA: t2_bitim_eslatma_v1 (kunlik eslatma; kafolat va bitim qismi o'sha).
--
-- Shartnoma qatorida tomonlar: bildirgan = 'buyurtmachi' (shartnoma buyurtmachisi), mas'ul = 'ijrochi' (shartnoma pudratchisi).
--   Yo'nalish t2_qarz_svod_v1 dagi bilan bir xil: asosiy shartnoma -> 'debitor' (biz pudratchimiz, BIZ tuzatamiz, ushlanma bizga qaytadi),
--   qolgani -> 'kreditor' (bizning subpudratchi tuzatadi, ushlanmani BIZ qaytaramiz).
-- Qoidalar:
--   * yakuniy qabul sanasi bo'lmasa nuqson yozilmaydi (YAKUNIY_QABUL_YOQ); qabulgacha topilgani - zamechaniya (SANA_QABULDAN_OLDIN).
--     Sana manbai _t2_akt_hisob_v1 dagidek: shartnomaniki, bo'lmasa obyektniki; kafolat tugashi = sana + shartnomaning kafolat_oy muddati;
--   * kafolat tugagandan keyin topilgan nuqson rad ETILMAYDI, `kafolatdan_keyin` belgisi bilan alohida sanaladi; muddat noma'lum - NULL (0 emas);
--   * holatlar: ochiq -> jarayonda -> bartaraf -> tasdiqlandi; bartaraf -> ochiq (qayta), ochiq|jarayonda -> bekor. «Tasdiqlandi» hujjat asosi bilan,
--     «bekor» va «qayta ochish» sabab bilan. Har o'tish auditda (t2_audit_yoz);
--   * yozadi, tuzatadi, tasdiqlaydi: fakt, F-2 yoki sifat ishi bor lavozim (fakt.write | f2.prepare | quality.decide). «Tuzatildi» degan odam o'zi
--     TASDIQLAMAYDI, agar shuni qila oladigan boshqa faol a'zo bo'lsa (OZI_TUZATGAN; qoida 20270303133000 dagidek, bir kishilik firmada mumkin).
--     document.write va quality.inspect yetmaydi (ular laborant, yurist, ekspert yoki mehnat muhofazasida ham bor). O'qish: company.read + obyekt doirasi, yopiq obyektlar soni aytiladi;
--   * hech narsa TO'SILMAYDI: bu yerda to'lov ham, ushlanma holati ham o'zgarmaydi, faqat ochiq nuqsonlar soni beriladi.
-- Hajm [T, o'lchanmagan]: nuqson ~400 B. versiya: t2_qator o'qilmaydi. Migratsiyada begin/commit yo'q.
set local statement_timeout = '120s';

do $pre$ begin
  if to_regprocedure('public._t2_bitim_nuqson_json_v1(public.t2_bitim_nuqson)') is null then raise exception '20270305100000: avval 20270212004985 qo''llanishi kerak'; end if;
  if to_regprocedure('public._t2_shartnoma_tolov_qabul_doira(bigint,bigint,bigint)') is null then raise exception '20270305100000: avval 20270303163000 qo''llanishi kerak'; end if;
end $pre$;

-- ───────────── 1. Mavjud nuqson jadvali: shartnoma qatori ─────────────
alter table public.t2_bitim_nuqson alter column topshirish_id drop not null;
alter table public.t2_bitim_nuqson alter column bitim_id drop not null;
alter table public.t2_bitim_nuqson add column if not exists kompaniya_id bigint references public.t2_kompaniya(id) on delete cascade;
alter table public.t2_bitim_nuqson add column if not exists shartnoma_id bigint references public.t2_shartnoma(id); -- cascade emas: nuqson tarixi bor shartnoma butunlay o'chirilmaydi
alter table public.t2_bitim_nuqson add column if not exists obyekt_id bigint references public.t2_obyekt(id);
alter table public.t2_bitim_nuqson add column if not exists aniqlangan_sana date;
alter table public.t2_bitim_nuqson add column if not exists asos_ref text;
alter table public.t2_bitim_nuqson add column if not exists yopish_ref text;
alter table public.t2_bitim_nuqson add column if not exists tuzatdi_actor_id bigint references public.t2_foydalanuvchi(id);
do $ck$ begin
  if not exists (select 1 from pg_constraint where conname = 't2_bitim_nuqson_egasi_ck' and conrelid = 'public.t2_bitim_nuqson'::regclass) then
    alter table public.t2_bitim_nuqson add constraint t2_bitim_nuqson_egasi_ck check (
      (bitim_id is not null and topshirish_id is not null and shartnoma_id is null and kompaniya_id is null)
      or (bitim_id is null and topshirish_id is null and shartnoma_id is not null and kompaniya_id is not null and aniqlangan_sana is not null
          and masul_tomon = 'ijrochi' and bildirgan_tomon = 'buyurtmachi'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 't2_bitim_nuqson_asos_ck' and conrelid = 'public.t2_bitim_nuqson'::regclass) then
    alter table public.t2_bitim_nuqson add constraint t2_bitim_nuqson_asos_ck check (
      (asos_ref is null or length(btrim(asos_ref)) between 3 and 300) and (yopish_ref is null or length(btrim(yopish_ref)) between 3 and 300)
      and (shartnoma_id is null or holat <> 'tasdiqlandi' or yopish_ref is not null));
  end if;
end $ck$;
create index if not exists t2_bitim_nuqson_shartnoma_idx on public.t2_bitim_nuqson (shartnoma_id, id desc) where shartnoma_id is not null;
create unique index if not exists t2_bitim_nuqson_shartnoma_op_uidx on public.t2_bitim_nuqson (kompaniya_id, operation_id) where shartnoma_id is not null;
comment on column public.t2_bitim_nuqson.shartnoma_id is 'Oddiy shartnoma nuqsoni (kafolat davri): bitim_id va topshirish_id bo''sh. Yozish: t2_bitim_nuqson_shartnoma_yoz_v1.';
comment on column public.t2_bitim_nuqson.asos_ref is 'Nuqson qaysi xat yoki dalolatnoma bilan bildirilgani. NULL = yozilmagan.';
comment on column public.t2_bitim_nuqson.yopish_ref is 'Bartaraf etilgani tasdiqlangan hujjat (dalolatnoma raqami va sanasi).';

-- ───────────── 2. Ichki yordamchilar ─────────────
-- Kim yozadi (qayd, tuzatish, tasdiq, bekor). Shlyuzdagi egizagi: permission-policy.ts ('bitim', kafolat_nuqson_*).
create or replace function public._t2_bitim_nuqson_shartnoma_yoza_v1(p_kompaniya_id bigint, p_actor_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from unnest(array['fakt.write', 'f2.prepare', 'quality.decide']) r
                  where public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, r))
$$;

-- Shu nuqsonni p_actor_id o'rniga tasdiqlay oladigan boshqa faol a'zolar ismi (obyekt doirasi bilan; platforma egasi hisobga kirmaydi).
create or replace function public._t2_bitim_nuqson_shartnoma_boshqalar_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(f.ism order by f.ism), '[]'::jsonb) from public.t2_foydalanuvchi f
   where f.id <> p_actor_id and f.holat = 'faol' and exists (select 1 from public.t2_azolik a where a.foydalanuvchi_id = f.id and a.kompaniya_id = p_kompaniya_id and a.holat = 'faol' and a.rol <> 'superadmin')
     and public._t2_bitim_nuqson_shartnoma_yoza_v1(p_kompaniya_id, f.id) and public._t2_topshiriq_doira(f.id, p_kompaniya_id, p_obyekt_id)
$$;

-- Kafolat asosi: qabul sanasi (shartnoma, bo'lmasa obyekt), manbai va tugashi. Noma'lum = NULL.
create or replace function public._t2_shartnoma_kafolat_v1(p_shartnoma_id bigint, p_obyekt_id bigint, out qabul date, out manba text, out tugash date)
language sql stable security definer set search_path = public, pg_temp as $$
  select x.q, x.m, case when x.q is not null and x.oy is not null then (x.q + make_interval(months => x.oy))::date end
    from (select coalesce(s.yakuniy_qabul_sana, o.yakuniy_qabul_sana) as q,
                 case when s.yakuniy_qabul_sana is not null then 'shartnoma' when o.yakuniy_qabul_sana is not null then 'obyekt' end as m, s.kafolat_oy as oy
            from public.t2_shartnoma s left join public.t2_obyekt o on o.id = p_obyekt_id and o.kompaniya_id = s.kompaniya_id
           where s.id = p_shartnoma_id) x
$$;

create or replace function public._t2_bitim_nuqson_shartnoma_json_v1(n public.t2_bitim_nuqson) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select public._t2_bitim_nuqson_json_v1(n) || jsonb_build_object('shartnoma_id', n.shartnoma_id, 'shartnoma_raqam', s.raqam, 'shartnoma_nom', s.nom,
      'yonalish', case when s.asosiy then 'debitor' else 'kreditor' end, 'obyekt_id', n.obyekt_id, 'obyekt_nom', o.nom, 'aniqlangan_sana', n.aniqlangan_sana,
      'asos_ref', n.asos_ref, 'yopish_ref', n.yopish_ref,
      'kechikkan', n.holat in ('ochiq', 'jarayonda') and n.muddat < (now() at time zone 'Asia/Tashkent')::date,
      'kafolatdan_keyin', case when k.tugash is not null then n.aniqlangan_sana >= k.tugash end)
    from public.t2_shartnoma s left join public.t2_obyekt o on o.id = n.obyekt_id
    cross join lateral public._t2_shartnoma_kafolat_v1(n.shartnoma_id, n.obyekt_id) k
   where s.id = n.shartnoma_id
$$;

-- Xabar: o'z kompaniyamiz ichida, mavjud outbox ('nuqson.%' mavzusi ruxsatlari bilan).
create or replace function public._t2_bitim_nuqson_shartnoma_xabar_v1(n public.t2_bitim_nuqson, p_mavzu text, p_actor_id bigint, p_op uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.t2_outbox_yoz(n.kompaniya_id, p_mavzu, 't2_bitim_nuqson', n.id,
    jsonb_build_object('nuqson_id', n.id, 'shartnoma_id', n.shartnoma_id, 'obyekt_id', n.obyekt_id, 'holat', n.holat, 'muddat', n.muddat),
    p_actor_id, p_op, n.obyekt_id, null, array[n.kompaniya_id], '{}'::bigint[]);
end $$;

-- ───────────── 3. Yozish ─────────────
create or replace function public.t2_bitim_nuqson_shartnoma_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_shartnoma_id bigint, p_obyekt_id bigint,
  p_sarlavha text, p_tavsif text, p_joy text, p_muddat date, p_aniqlangan_sana date, p_asos_ref text, p_masul_nom text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.t2_shartnoma; n public.t2_bitim_nuqson; v_d record; k record; v_ob bigint := p_obyekt_id; v_nom text;
  v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_sana date; v_asos text := nullif(btrim(coalesce(p_asos_ref, '')), '');
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not public._t2_bitim_nuqson_shartnoma_yoza_v1(p_kompaniya_id, p_actor_id) then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  select * into s from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select * into v_d from public._t2_shartnoma_tolov_qabul_doira(p_actor_id, p_kompaniya_id, p_shartnoma_id);
  if v_ob is null and v_d.jami = 1 and cardinality(v_d.ochiq) = 1 then v_ob := v_d.ochiq[1]; end if;
  if v_ob is null and v_d.jami > 0 then return jsonb_build_object('ok', false, 'code', case when cardinality(v_d.ochiq) = 0 then 'DOIRA_YOQ' else 'OBYEKT_KERAK' end); end if;
  if v_ob is not null and not (v_ob = any (v_d.ochiq)) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_bitim_nuqson_shartnoma:' || p_operation_id, 0));
  select * into n from public.t2_bitim_nuqson where kompaniya_id = p_kompaniya_id and operation_id = p_operation_id and shartnoma_id is not null;
  if found then
    if n.shartnoma_id <> p_shartnoma_id or n.bildirgan_actor_id is distinct from p_actor_id then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND'); end if;
    return jsonb_build_object('ok', true, 'takror', true, 'nuqson_id', n.id, 'versiya', n.versiya);
  end if;
  if s.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_BEKOR'); end if;
  select * into k from public._t2_shartnoma_kafolat_v1(p_shartnoma_id, v_ob);
  if k.qabul is null then return jsonb_build_object('ok', false, 'code', 'YAKUNIY_QABUL_YOQ'); end if;
  if p_sarlavha is null or length(btrim(p_sarlavha)) not between 3 and 200 then return jsonb_build_object('ok', false, 'code', 'SARLAVHA_KERAK'); end if;
  if length(coalesce(p_tavsif, '')) > 2000 then return jsonb_build_object('ok', false, 'code', 'TAVSIF_UZUN'); end if;
  v_sana := coalesce(p_aniqlangan_sana, v_bugun);
  if v_sana > v_bugun then return jsonb_build_object('ok', false, 'code', 'SANA_KELAJAKDA'); end if;
  if v_sana < k.qabul then return jsonb_build_object('ok', false, 'code', 'SANA_QABULDAN_OLDIN', 'qabul', k.qabul); end if;
  if p_muddat is null then return jsonb_build_object('ok', false, 'code', 'MUDDAT_KERAK'); end if;
  if p_muddat < v_sana or p_muddat > v_bugun + 3650 then return jsonb_build_object('ok', false, 'code', 'MUDDAT_NOTOGRI'); end if;
  if v_asos is not null and length(v_asos) not between 3 and 300 then return jsonb_build_object('ok', false, 'code', 'HUJJAT_KERAK'); end if;
  if (select count(*) from public.t2_bitim_nuqson where shartnoma_id = p_shartnoma_id) >= 1000 then return jsonb_build_object('ok', false, 'code', 'LIMIT'); end if;
  -- Kim bildirgani: debitorda shartnomadagi buyurtmachi nomi, kreditorda o'z kompaniyamiz. Qaydni kiritgan odam bildirgan_actor_id da.
  select case when s.asosiy then coalesce(nullif(btrim(s.zakazchik_toliq_nom), ''), (select nullif(btrim(t.nom), '') from public.t2_shartnoma_tomon t
           where t.shartnoma_id = s.id and lower(t.rol) like 'buyurtmachi%' order by t.tartib nulls last, t.id limit 1), 'Buyurtmachi')
         else (select c.nom from public.t2_kompaniya c where c.id = p_kompaniya_id) end into v_nom;
  insert into public.t2_bitim_nuqson (kompaniya_id, shartnoma_id, obyekt_id, sarlavha, tavsif, joy, muddat, aniqlangan_sana, asos_ref, masul_tomon, masul_nom,
                                      bildirgan_tomon, bildirgan_nom, bildirgan_actor_id, operation_id)
  values (p_kompaniya_id, p_shartnoma_id, v_ob, btrim(p_sarlavha), nullif(btrim(coalesce(p_tavsif, '')), ''), left(nullif(btrim(coalesce(p_joy, '')), ''), 200), p_muddat, v_sana, v_asos,
          'ijrochi', left(nullif(btrim(coalesce(p_masul_nom, '')), ''), 120), 'buyurtmachi', left(coalesce(v_nom, 'Buyurtmachi'), 200), p_actor_id, p_operation_id)
  returning * into n;
  perform public.t2_audit_yoz(p_kompaniya_id, 'kafolat_nuqson_yoz', 'shartnoma', null,
    format('shartnoma=%s nuqson=%s obyekt=%s sana=%s muddat=%s', p_shartnoma_id, n.id, coalesce(v_ob::text, '-'), v_sana, p_muddat), 'actor:' || p_actor_id, null);
  perform public._t2_bitim_nuqson_shartnoma_xabar_v1(n, 'nuqson.yangi', p_actor_id, md5('nuq:' || n.id || ':yangi')::uuid);
  return jsonb_build_object('ok', true, 'nuqson_id', n.id, 'versiya', n.versiya, 'kafolatdan_keyin', case when k.tugash is not null then v_sana >= k.tugash end);
end $$;

create or replace function public.t2_bitim_nuqson_shartnoma_otish_v1(p_actor_id bigint, p_kompaniya_id bigint, p_nuqson_id bigint, p_holat text, p_izoh text,
  p_hujjat_ref text, p_kutilgan_versiya integer, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare n public.t2_bitim_nuqson; v_d record; v_izoh text := nullif(btrim(coalesce(p_izoh, '')), ''); v_ref text := nullif(btrim(coalesce(p_hujjat_ref, '')), ''); v_eski text; v_boshqa jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if not public._t2_bitim_nuqson_shartnoma_yoza_v1(p_kompaniya_id, p_actor_id) then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ');
  end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_KERAK'); end if;
  select * into n from public.t2_bitim_nuqson where id = p_nuqson_id and kompaniya_id = p_kompaniya_id and shartnoma_id is not null for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select * into v_d from public._t2_shartnoma_tolov_qabul_doira(p_actor_id, p_kompaniya_id, n.shartnoma_id);
  -- Obyekt shartnomadan keyin ajratilgan bo'lsa ham o'z doirasi tekshiriladi.
  if n.obyekt_id is not null and not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, n.obyekt_id) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  if n.obyekt_id is null and v_d.jami > 0 and cardinality(v_d.ochiq) = 0 then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  if n.oxirgi_op = p_operation_id then return jsonb_build_object('ok', true, 'takror', true, 'versiya', n.versiya, 'holat', n.holat); end if;
  if p_kutilgan_versiya is null or p_kutilgan_versiya <> n.versiya then return jsonb_build_object('ok', false, 'code', 'VERSIYA_ESKIRGAN', 'versiya', n.versiya); end if;
  if not coalesce((n.holat = 'ochiq' and p_holat = 'jarayonda') or (n.holat in ('ochiq', 'jarayonda') and p_holat in ('bartaraf', 'bekor'))
                  or (n.holat = 'bartaraf' and p_holat in ('tasdiqlandi', 'ochiq')), false) then return jsonb_build_object('ok', false, 'code', 'OTISH_NOTOGRI'); end if;
  if length(coalesce(v_izoh, '')) > 1000 then return jsonb_build_object('ok', false, 'code', 'MATN_UZUN'); end if;
  if p_holat in ('bekor', 'ochiq') and length(coalesce(v_izoh, '')) < 3 then return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK'); end if;
  if p_holat = 'tasdiqlandi' and length(coalesce(v_ref, '')) not between 3 and 300 then return jsonb_build_object('ok', false, 'code', 'HUJJAT_KERAK'); end if;
  if p_holat = 'tasdiqlandi' and n.tuzatdi_actor_id = p_actor_id then
    v_boshqa := public._t2_bitim_nuqson_shartnoma_boshqalar_v1(p_kompaniya_id, p_actor_id, n.obyekt_id);
    if jsonb_array_length(v_boshqa) > 0 then return jsonb_build_object('ok', false, 'code', 'OZI_TUZATGAN', 'kimlar', v_boshqa); end if;
  end if;
  v_eski := n.holat;
  update public.t2_bitim_nuqson set holat = p_holat, izoh = coalesce(v_izoh, izoh), yopish_ref = case when p_holat = 'tasdiqlandi' then v_ref end,
         tuzatdi_actor_id = case when p_holat = 'bartaraf' then p_actor_id when p_holat = 'tasdiqlandi' then tuzatdi_actor_id end,
         versiya = versiya + 1, oxirgi_op = p_operation_id, yangilandi = now() where id = n.id returning * into n;
  perform public.t2_audit_yoz(p_kompaniya_id, 'kafolat_nuqson_otish', 'shartnoma', null,
    format('shartnoma=%s nuqson=%s %s->%s hujjat=%s izoh=%s', n.shartnoma_id, n.id, v_eski, n.holat, coalesce(n.yopish_ref, '-'), coalesce(v_izoh, '-')), 'actor:' || p_actor_id, null);
  perform public._t2_bitim_nuqson_shartnoma_xabar_v1(n, 'nuqson.holat', p_actor_id, md5('nuq:' || n.id || ':' || n.holat || ':' || n.versiya)::uuid);
  return jsonb_build_object('ok', true, 'versiya', n.versiya, 'holat', n.holat);
end $$;

-- ───────────── 4. O'qish ─────────────
-- Bitta shartnoma: kafolat asosi, nuqsonlar va ogohlantirish sonlari. Pul yo'q: ushlanma summasi mavjud t2_tolov_zanjir_v1 da (financial.read).
create or replace function public.t2_bitim_nuqson_shartnoma_holat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_shartnoma_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s public.t2_shartnoma; v_d record; v_list jsonb; v_son jsonb; v_ob jsonb; v_esl integer; v_bogsiz integer; k record;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.read');
  select * into s from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select * into v_d from public._t2_shartnoma_tolov_qabul_doira(p_actor_id, p_kompaniya_id, p_shartnoma_id);
  if v_d.jami > 0 and cardinality(v_d.ochiq) = 0 then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  select * into k from public._t2_shartnoma_kafolat_v1(p_shartnoma_id, null);
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom, 'qabul', x.qabul, 'tugash', x.tugash) order by o.id), '[]'::jsonb) into v_ob
    from public.t2_obyekt o cross join lateral public._t2_shartnoma_kafolat_v1(p_shartnoma_id, o.id) x where o.id = any (v_d.ochiq);
  -- Sonlar hamma ko'rinadigan qator bo'yicha, ro'yxat 300 tagacha: avval yopilmaganlari, keyin yangilari. Obyekti bog'dan chiqarilgan nuqson ham yo'qolmaydi (o'z doirasi bilan).
  with n as materialized (
    select x.id, x.holat, public._t2_bitim_nuqson_shartnoma_json_v1(x) as j from public.t2_bitim_nuqson x
     where x.shartnoma_id = p_shartnoma_id and x.kompaniya_id = p_kompaniya_id
       and (x.obyekt_id is null or public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, x.obyekt_id)))
  select coalesce((select jsonb_agg(y.j order by y.yopiq, y.id desc) from (select n.*, n.holat in ('tasdiqlandi', 'bekor') as yopiq from n order by 4, n.id desc limit 300) y), '[]'::jsonb),
         jsonb_build_object('ochiq', count(*) filter (where o and not keyin), 'kechikkan', count(*) filter (where o and not keyin and (j->>'kechikkan')::boolean),
           'tekshiruvda', count(*) filter (where o and not keyin and holat = 'bartaraf'), 'kafolatdan_keyin', count(*) filter (where o and keyin), 'jami', count(*))
    into v_list, v_son
    from (select n.*, n.holat in ('ochiq', 'jarayonda', 'bartaraf') as o, coalesce((n.j->>'kafolatdan_keyin')::boolean, false) as keyin from n) z;
  -- Buyurtmachi, texnazor va boshqalarning bizga yozgan yopilmagan zamechaniya va predpisaniyasi: faqat biz pudratchi bo'lgan shartnomada.
  -- Ular obyektga yozilgan, subpudrat shartnomasiga bog'lanmagan: kreditorda NULL (noma'lum).
  -- Obyektsiz yoki qarshi tomonning o'z obyektiga yozilgani qaysi shartnomaniki ekani noma'lum: alohida son, qo'shib yuborilmaydi.
  if s.asosiy then
    select count(*) filter (where m.obyekt_id = any (v_d.ochiq)),
           count(*) filter (where m.obyekt_id is null or not exists (select 1 from public.t2_obyekt o where o.id = m.obyekt_id and o.kompaniya_id = p_kompaniya_id))
      into v_esl, v_bogsiz from public.t2_tomon_murojaat m join public.t2_tomon_aloqa a on a.id = m.aloqa_id and a.holat = 'faol'
     where m.ijrochi_kompaniya_id = p_kompaniya_id and m.turi in ('remark', 'predpisaniya') and m.holat in ('ochiq', 'bajarildi');
  end if;
  return jsonb_build_object('ok', true, 'shartnoma_id', s.id, 'yonalish', case when s.asosiy then 'debitor' else 'kreditor' end,
    'qabul', k.qabul, 'kafolat_oy', s.kafolat_oy, 'kafolat_tugash', k.tugash, 'bugun', (now() at time zone 'Asia/Tashkent')::date,
    'obyektlar', v_ob, 'yopiq_obyekt_soni', v_d.jami - cardinality(v_d.ochiq),
    'yoza_oladi', public._t2_bitim_nuqson_shartnoma_yoza_v1(p_kompaniya_id, p_actor_id),
    'sonlar', v_son || jsonb_build_object('eslatma', v_esl, 'eslatma_bogsiz', v_bogsiz), 'nuqsonlar', v_list);
end $$;

-- Obyekt bo'yicha yagona kamchilik ro'yxati (lib/nuqson/royxat.ts) uchun: shu obyektning shartnoma nuqsonlari.
create or replace function public.t2_bitim_nuqson_shartnoma_obyekt_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_limit integer default 200) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.read');
  if not public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, p_obyekt_id) then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  select coalesce(jsonb_agg(public._t2_bitim_nuqson_shartnoma_json_v1(x) order by x.id desc), '[]'::jsonb) into v
    from public.t2_bitim_nuqson x where x.id in (
      select y.id from public.t2_bitim_nuqson y where y.kompaniya_id = p_kompaniya_id and y.obyekt_id = p_obyekt_id and y.shartnoma_id is not null
         and exists (select 1 from public.t2_shartnoma s where s.id = y.shartnoma_id and s.holat <> 'bekor')
       order by y.id desc limit least(greatest(coalesce(p_limit, 200), 1), 300));
  return jsonb_build_object('ok', true, 'nuqsonlar', v);
end $$;

-- ───────────── 5. Kunlik eslatma: bank kafolati va bitim nuqsoni o'sha, shartnoma nuqsoni va kafolat tugashi qo'shildi ─────────────
create or replace function public.t2_bitim_eslatma_v1(p_kun_oldin integer default 30) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; v_oldin integer := least(greatest(coalesce(p_kun_oldin, 30), 1), 90); v_n integer := 0; v_chelak integer; v_hafta text := to_char(current_date, 'IYYY-IW');
  v_bugun date := (now() at time zone 'Asia/Tashkent')::date; n public.t2_bitim_nuqson;
begin
  for r in select k.id, k.kompaniya_id, k.obyekt_id, k.turi, k.muddat_tugash from public.t2_bitim_kafolat k
            where k.holat = 'faol' and k.muddat_tugash <= current_date + v_oldin and k.muddat_tugash >= current_date - 30 loop
    if r.muddat_tugash < current_date then
      perform public.t2_outbox_yoz(r.kompaniya_id, 'kafolat.muddat_otdi', 't2_bitim_kafolat', r.id, jsonb_build_object('kafolat_id', r.id, 'turi', r.turi, 'muddat', r.muddat_tugash),
        null, md5('kaf:' || r.id || ':otdi')::uuid, r.obyekt_id, null, array[r.kompaniya_id], '{}'::bigint[]);
    else
      v_chelak := case when r.muddat_tugash - current_date <= 1 then 1 when r.muddat_tugash - current_date <= 7 then 7 when r.muddat_tugash - current_date <= 14 then 14 else 30 end;
      perform public.t2_outbox_yoz(r.kompaniya_id, 'kafolat.muddat_yaqin', 't2_bitim_kafolat', r.id, jsonb_build_object('kafolat_id', r.id, 'turi', r.turi, 'muddat', r.muddat_tugash),
        null, md5('kaf:' || r.id || ':yaqin:' || v_chelak)::uuid, r.obyekt_id, null, array[r.kompaniya_id], '{}'::bigint[]);
    end if;
    v_n := v_n + 1;
  end loop;
  -- Nuqson muddati: ochiq/jarayondagi nuqson muddatiga 3 kun qolgan yoki o'tgan; mas'ul va bildirgan tomon xabardor.
  for r in select n1.id, n1.bitim_id, n1.muddat, n1.holat from public.t2_bitim_nuqson n1
            where n1.bitim_id is not null and n1.holat in ('ochiq', 'jarayonda') and n1.muddat <= current_date + 3 and n1.muddat >= current_date - 90 loop
    perform public._t2_bitim_topshirish_xabar_v1(r.bitim_id, case when r.muddat < current_date then 'nuqson.muddat_otdi' else 'nuqson.muddat_yaqin' end, 't2_bitim_nuqson', r.id,
      jsonb_build_object('nuqson_id', r.id, 'muddat', r.muddat), null,
      md5('nuq:' || r.id || ':' || case when r.muddat < current_date then 'otdi:' || v_hafta else 'yaqin' end)::uuid);
    v_n := v_n + 1;
  end loop;
  -- Shartnoma nuqsoni (kafolat davri): o'sha qoida, xabar o'z kompaniyamizga.
  for n in select x.* from public.t2_bitim_nuqson x join public.t2_shartnoma s on s.id = x.shartnoma_id and s.holat <> 'bekor'
            where x.shartnoma_id is not null and x.holat in ('ochiq', 'jarayonda') and x.muddat <= v_bugun + 3 and x.muddat >= v_bugun - 90 loop
    perform public._t2_bitim_nuqson_shartnoma_xabar_v1(n, case when n.muddat < v_bugun then 'nuqson.muddat_otdi' else 'nuqson.muddat_yaqin' end, null,
      md5('nuq:' || n.id || ':' || case when n.muddat < v_bugun then 'otdi:' || v_hafta else 'yaqin' end)::uuid);
    v_n := v_n + 1;
  end loop;
  -- Kafolat tugashiga 30/14/7/1 kun qoldi va shartnomada yopilmagan nuqson bor: ushlanma qaytishidan oldin bir eslatma (chelakda bitta).
  -- Obyektlar har xil kuni qabul qilingan bo'lsa, har tugash sanasi alohida: erta tugaydigani kechkisining ortida qolib ketmaydi.
  for r in select z.shartnoma_id, z.kompaniya_id, z.tugash, z.soni from (
             select x.shartnoma_id, x.kompaniya_id, kf.tugash, count(*) as soni
               from public.t2_bitim_nuqson x join public.t2_shartnoma s on s.id = x.shartnoma_id and s.holat <> 'bekor' cross join lateral public._t2_shartnoma_kafolat_v1(x.shartnoma_id, x.obyekt_id) kf
              where x.shartnoma_id is not null and x.holat in ('ochiq', 'jarayonda', 'bartaraf') and x.aniqlangan_sana < kf.tugash
              group by x.shartnoma_id, x.kompaniya_id, kf.tugash) z where z.tugash between v_bugun and v_bugun + v_oldin loop
    v_chelak := case when r.tugash - v_bugun <= 1 then 1 when r.tugash - v_bugun <= 7 then 7 when r.tugash - v_bugun <= 14 then 14 else 30 end;
    perform public.t2_outbox_yoz(r.kompaniya_id, 'nuqson.kafolat_tugaydi', 't2_shartnoma', r.shartnoma_id,
      jsonb_build_object('shartnoma_id', r.shartnoma_id, 'muddat', r.tugash, 'soni', r.soni), null,
      md5('nuqkaf:' || r.shartnoma_id || ':' || r.tugash || ':' || v_chelak)::uuid, null, null, array[r.kompaniya_id], '{}'::bigint[]);
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'hodisa', v_n);
end $$;

-- ───────────── 6. Ruxsatlar (faqat service_role) va versiya izohlari ─────────────
do $$
declare f text;
begin
  foreach f in array array[
    'public._t2_bitim_nuqson_shartnoma_yoza_v1(bigint,bigint)',
    'public._t2_bitim_nuqson_shartnoma_boshqalar_v1(bigint,bigint,bigint)',
    'public._t2_shartnoma_kafolat_v1(bigint,bigint)',
    'public._t2_bitim_nuqson_shartnoma_json_v1(public.t2_bitim_nuqson)',
    'public._t2_bitim_nuqson_shartnoma_xabar_v1(public.t2_bitim_nuqson,text,bigint,uuid)',
    'public.t2_bitim_nuqson_shartnoma_yoz_v1(bigint,bigint,bigint,bigint,text,text,text,date,date,text,text,uuid)',
    'public.t2_bitim_nuqson_shartnoma_otish_v1(bigint,bigint,bigint,text,text,text,integer,uuid)',
    'public.t2_bitim_nuqson_shartnoma_holat_v1(bigint,bigint,bigint)',
    'public.t2_bitim_nuqson_shartnoma_obyekt_v1(bigint,bigint,bigint,integer)',
    'public.t2_bitim_eslatma_v1(integer)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
    execute format('comment on function %s is %L', f, 'versiya: texnik. Kafolat davri nuqsoni (T2-KAFOLAT-NUQSON-V1); smeta qatorlariga va pulga tegmaydi.');
  end loop;
end $$;
