-- SHARTNOMA-OSHISH-SKLAD-20261208: (4) F-2 jami shartnoma summasidan oshsa tizim ogohlantirmagan va to'xtatmagan; (5) sklad % ikki marta olinishi auditda ko'rinmagan.
-- PTO hisoboti 2026-12-08, kompaniya 123.
--
-- #4 ILDIZ SABAB. Obyekt 153 «Sun'iy ko'l» -> t2_shartnoma_bog -> shartnoma 24 (ЯНШСХК 1/1, jami_nds_bilan 156 053 804 000, DS-2 jami shu);
--   tasdiqlangan F-2 lar (23 ta) yadro bo'yicha (_t2_summa_paket_v1 'f2') QQS bilan 180 318 057 581.27 = shartnomadan 24 264 253 581.27 ortiq.
--   F-2 tasdiqlash (t2_akt_tasdiqlash / t2_akt_lifecycle_transition_v1 -> t2_akt.holat = 'tasdiqlangan') faqat transport xatosi (t2_akt_transport_guard_trg),
--   hajm invarianti va narxsiz/resurs ogohlantirishlarini tekshiradi; SHARTNOMA SUMMASI bilan solishtirish (kumulyativ F-2 vs shartnoma + DS) YO'Q;
--   t2_f2_qoralama_preview_v1 ham limitni ko'rsatmaydi. Faqat t2_shartnoma_svod_v1 ro'yxatda ko'rsatadi (to'sqinlik qilmaydi).
-- #4 TUZATISH. (a) _t2_f2_shartnoma_limit_v1: obyektning faol shartnomasi (t2_shartnoma_bog) + shu shartnomaning BARCHA faol obyektlari bo'yicha
--   tasdiqlangan F-2 jami (YADRO: _t2_summa_paket_v1 'f2' + _t2_summa_paket_jam_v1, QQS bilan) + shu akt (yadro 'aktlar'), shartnoma summasi =
--   oxirgi faol qo'shimcha kelishuv (t2_shartnoma_ds.jami_nds_bilan, kumulyativ jami) yoki, yo'q bo'lsa, t2_shartnoma.jami_nds_bilan; farq - mavjud
--   _t2_pul_farq_v1. NULL summa = tekshirilmaydi (NULL != 0). (b) trigger t2_akt_zz_shartnoma_limit_trg: F-2 tasdiqlanganda limit oshadigan (akt summasi > 0)
--   bo'lsa SHARTNOMA_LIMIT bilan rad etadi - tasdiqlashning BARCHA yo'llari (t2_akt_tasdiqlash, lifecycle_transition, to'g'ridan UPDATE) uchun bitta nuqta.
--   (c) t2_f2_shartnoma_limit_ruxsat_v1: f2.approve huquqi + sabab (>= 10 belgi) bilan 30 daqiqalik ruxsat; sabab t2_audit_log ga yoziladi
--   (amal_turi f2_shartnoma_limit_ruxsat), foydalanilganda f2_shartnoma_limit_otdi. (d) t2_f2_qoralama_preview_v1 javobiga `shartnoma_limit` ogohlantirishi.
--   Musbat bo'lmagan akt (storno/minus) limit oshib turganda ham o'tadi (overlimitni kamaytiradi).
-- #5 ILDIZ SABAB. Yadro kaskadi (_t2_nakrutka_kaskad_v1) sklad % ni BIR marta qo'llaydi (skl_mat = (mat - bez - mk) x %, skl_mk = mk x %, zag_ob = ob x %);
--   F-2 №40 (akt 2130, obyekt 151) bilan tiyingacha tekshirildi: ustamasiz 14 674 017 054.22 / ustamali 16 520 410 854.74 / QQS bilan 18 502 860 157.31,
--   skl_mat 90 697 814.66 + skl_mk 100 245.51 + zag_ob 99 332 853.57. Ikki marta olinish yadroda emas, MA'LUMOT/PODVAL darajasida: (1) podval sklad qatorlari
--   bazasi kesishsa (bazadan o'qiydigan hisobchilar - frontend podval baholovchi, Excel SUMIF - ikki marta oladi; prodda 170/175/237/242/243 obyektlarida
--   skl_mat bazasida М/К va БЕЗ СКЛАД bor, foiz hozir 0); (2) uskuna (tur=ob) qatori kat=МАТ/КАБ - material sklad-% oladi (obyekt 151: 84 ta МАТ, 15 ta КАБ).
--   Transport auditi esa sklad uchun hech narsa tekshirmagan. Tuzatish: _t2_qator_transport_xato_v1 (va u orqali t2_qator_transport_audit_v1 / MCP transport_tekshir):
--   SKLAD_PODVAL_TAKROR, SKLAD_BEZSKLAD_BAZADA (XATO - F-2 tasdiqlashni transport guard orqali to'xtatadi), SKLAD_USKUNA_MATERIAL_KAT (OGOHLANTIRISH).
-- Mavjud MA'LUMOT tuzatishi ALOHIDA: ops/sql/shartnoma_oshish_sklad_data_fix.sql (bu migratsiya ma'lumotga TEGMAYDI). Orqaga qaytarish: .rollback.sql.
begin;

-- ===== 1. Limit hisobi (faqat o'qish; pul arifmetikasi YADRODA: _t2_summa_paket_v1 / _t2_summa_paket_jam_v1 / _t2_pul_farq_v1) =====
create or replace function public._t2_f2_shartnoma_limit_v1(p_obyekt_id bigint, p_akt_id bigint default null, p_ozi_paket jsonb default null)
returns jsonb
language plpgsql stable
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_komp bigint; v_sh bigint; v_sh_summa numeric; v_manba text := 'shartnoma'; v_ds_id bigint;
  v_obyektlar bigint[]; v_ozi jsonb := p_ozi_paket; v_ozi_qqs numeric;
  v_bor jsonb; v_jam jsonb; v_jami numeric; v_oshiq numeric; v_tasdiq numeric;
begin
  select o.kompaniya_id into v_komp from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_komp is null then return jsonb_build_object('tekshirildi', false, 'sabab', 'OBYEKT_YOQ'); end if;
  select b.shartnoma_id into v_sh
    from public.t2_shartnoma_bog b join public.t2_shartnoma s on s.id = b.shartnoma_id and s.kompaniya_id = v_komp
   where b.obyekt_id = p_obyekt_id and b.holat = 'faol' and s.holat <> 'bekor'
   order by b.shartnoma_id limit 1;
  if v_sh is null then return jsonb_build_object('tekshirildi', false, 'sabab', 'SHARTNOMA_BOG_YOQ'); end if;
  select d.jami_nds_bilan, d.id into v_sh_summa, v_ds_id
    from public.t2_shartnoma_ds d
   where d.shartnoma_id = v_sh and d.kompaniya_id = v_komp and d.holat = 'faol' and d.jami_nds_bilan is not null
   order by d.sana desc nulls last, d.id desc limit 1;
  if v_sh_summa is not null then v_manba := 'ds';
  else
    select s.jami_nds_bilan into v_sh_summa from public.t2_shartnoma s where s.id = v_sh;
  end if;
  if v_sh_summa is null then
    return jsonb_build_object('tekshirildi', false, 'sabab', 'SHARTNOMA_SUMMA_YOQ', 'shartnoma_id', v_sh);
  end if;
  select array_agg(distinct b.obyekt_id order by b.obyekt_id) into v_obyektlar
    from public.t2_shartnoma_bog b join public.t2_obyekt o on o.id = b.obyekt_id and o.kompaniya_id = v_komp
   where b.shartnoma_id = v_sh and b.holat = 'faol';
  if not (p_obyekt_id = any (v_obyektlar)) then v_obyektlar := array_append(v_obyektlar, p_obyekt_id); end if;

  -- Tasdiqlangan F-2 lar (shartnomaning hamma obyektlari). Akt hali tasdiqlanmagan bo'lsa u bu yig'indiga kirmaydi.
  select jsonb_agg(s.paket) into v_bor
    from public._t2_summa_paket_v1(v_obyektlar, 'f2') s where s.paket is not null;
  -- Shu akt (yoki preview paketi): faqat hali tasdiqlanmagan akt jamiga qo'shiladi.
  if v_ozi is null and p_akt_id is not null
     and exists (select 1 from public.t2_akt a where a.id = p_akt_id and a.holat is distinct from 'tasdiqlangan') then
    select s.paket into v_ozi from public._t2_summa_paket_v1(array[p_obyekt_id], 'aktlar', array[p_akt_id]) s limit 1;
  end if;
  if v_bor is null then v_bor := '[]'::jsonb; end if;
  v_jam := public._t2_summa_paket_jam_v1(case when v_ozi is null then v_bor else v_bor || jsonb_build_array(v_ozi) end);
  v_tasdiq := (public._t2_summa_paket_jam_v1(v_bor)->>'qqs_bilan')::numeric;
  v_jami := (v_jam->>'qqs_bilan')::numeric;
  v_ozi_qqs := (v_ozi->>'qqs_bilan')::numeric;
  if v_jami is null then
    return jsonb_build_object('tekshirildi', false, 'sabab', 'F2_JAMI_NOMALUM', 'shartnoma_id', v_sh, 'shartnoma_summa_qqs_bilan', v_sh_summa);
  end if;
  v_oshiq := public._t2_pul_farq_v1(v_jami, v_sh_summa);
  return jsonb_build_object(
    'tekshirildi', true, 'shartnoma_id', v_sh, 'manba', v_manba, 'ds_id', v_ds_id, 'obyekt_idlar', to_jsonb(v_obyektlar),
    'shartnoma_summa_qqs_bilan', v_sh_summa,
    'tasdiqlangan_f2_qqs_bilan', v_tasdiq,
    'ozi_qqs_bilan', v_ozi_qqs,
    'jami_qqs_bilan', v_jami,
    'oshiq_qqs_bilan', v_oshiq,
    'qoldiq_qqs_bilan', public._t2_pul_farq_v1(v_sh_summa, v_jami),
    'oshdi', v_oshiq > 0,
    'bloklanadi', v_oshiq > 0 and coalesce(v_ozi_qqs, 0) > 0);
end $fn$;
revoke all on function public._t2_f2_shartnoma_limit_v1(bigint, bigint, jsonb) from public, anon, authenticated;
grant execute on function public._t2_f2_shartnoma_limit_v1(bigint, bigint, jsonb) to service_role;

-- ===== 2. Ruxsat (override): f2.approve + sabab; sabab auditga =====
create or replace function public.t2_f2_shartnoma_limit_ruxsat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_akt_id bigint, p_sabab text, p_operation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare v_akt public.t2_akt; v_sabab text := nullif(btrim(p_sabab), ''); v_lim jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if v_sabab is null or length(v_sabab) < 10 then
    return jsonb_build_object('ok', false, 'code', 'REASON_REQUIRED', 'xabar', 'Shartnoma limitidan oshishga ruxsat uchun sabab (kamida 10 belgi) majburiy.');
  end if;
  if length(v_sabab) > 2000 then return jsonb_build_object('ok', false, 'code', 'REASON_TOO_LONG'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'f2.approve');
  perform pg_advisory_xact_lock(hashtextextended(p_operation_id::text, 0));
  select * into v_akt from public.t2_akt a where a.id = p_akt_id and a.kompaniya_id = p_kompaniya_id and a.tur = 'f2';
  if not found then return jsonb_build_object('ok', false, 'code', 'AKT_NOT_FOUND'); end if;
  if v_akt.holat = 'tasdiqlangan' then return jsonb_build_object('ok', false, 'code', 'AKT_ALLAQACHON_TASDIQLANGAN'); end if;
  if exists (select 1 from public.t2_audit_log l where l.kompaniya_id = p_kompaniya_id and l.amal_turi = 'f2_shartnoma_limit_ruxsat'
               and l.tafsilot like '%op=' || p_operation_id::text || ';%') then
    return jsonb_build_object('ok', true, 'retry', true, 'akt_id', p_akt_id);
  end if;
  v_lim := public._t2_f2_shartnoma_limit_v1(v_akt.obyekt_id, v_akt.id);
  if coalesce((v_lim->>'bloklanadi')::boolean, false) is not true then
    return jsonb_build_object('ok', true, 'kerak', false, 'akt_id', p_akt_id, 'limit', v_lim);
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'f2_shartnoma_limit_ruxsat', 'smeta', v_akt.obyekt_id,
    'akt_id=' || p_akt_id || '; op=' || p_operation_id || '; shartnoma_id=' || (v_lim->>'shartnoma_id') || '; limit=' || (v_lim->>'shartnoma_summa_qqs_bilan')
      || '; jami=' || (v_lim->>'jami_qqs_bilan') || '; oshiq=' || (v_lim->>'oshiq_qqs_bilan') || '; sabab=' || v_sabab,
    'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'kerak', true, 'akt_id', p_akt_id, 'amal_qiladi_daqiqa', 30, 'limit', v_lim);
end $fn$;
revoke all on function public.t2_f2_shartnoma_limit_ruxsat_v1(bigint, bigint, bigint, text, uuid) from public, anon, authenticated;
grant execute on function public.t2_f2_shartnoma_limit_ruxsat_v1(bigint, bigint, bigint, text, uuid) to service_role;

-- ===== 3. Trigger: F-2 tasdiqlanganda limit (barcha yo'llar uchun bitta nuqta) =====
create or replace function public._t2_akt_shartnoma_limit_guard_v1()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $fn$
declare v jsonb; v_ruxsat boolean;
begin
  if new.tur = 'f2' and new.holat = 'tasdiqlangan' and old.holat is distinct from 'tasdiqlangan' then
    v := public._t2_f2_shartnoma_limit_v1(new.obyekt_id, new.id);
    if coalesce((v->>'bloklanadi')::boolean, false) then
      select exists (select 1 from public.t2_audit_log l
                      where l.kompaniya_id = new.kompaniya_id and l.obyekt_id = new.obyekt_id and l.amal_turi = 'f2_shartnoma_limit_ruxsat'
                        and l.tafsilot like 'akt_id=' || new.id || ';%' and l.yaratilgan_vaqt > now() - interval '30 minutes') into v_ruxsat;
      if not v_ruxsat then
        raise exception 'SHARTNOMA_LIMIT: shartnoma % summasi (QQS bilan) %, F-2 jami % - % ga oshadi, tasdiqlanmaydi. Qo''shimcha kelishuv (DS) rasmiylashtiring yoki f2.approve huquqi bilan sabab ko''rsatib ruxsat oling (t2_f2_shartnoma_limit_ruxsat_v1).',
          v->>'shartnoma_id', v->>'shartnoma_summa_qqs_bilan', v->>'jami_qqs_bilan', v->>'oshiq_qqs_bilan'
          using errcode = '23514', detail = v::text;
      end if;
      perform public.t2_audit_yoz(new.kompaniya_id, 'f2_shartnoma_limit_otdi', 'smeta', new.obyekt_id,
        'akt_id=' || new.id || '; shartnoma_id=' || (v->>'shartnoma_id') || '; limit=' || (v->>'shartnoma_summa_qqs_bilan') || '; jami=' || (v->>'jami_qqs_bilan')
          || '; oshiq=' || (v->>'oshiq_qqs_bilan'), coalesce(new.kim, 'tizim'), null);
    end if;
  end if;
  return new;
end $fn$;
drop trigger if exists t2_akt_zz_shartnoma_limit_trg on public.t2_akt;
create trigger t2_akt_zz_shartnoma_limit_trg before update of holat on public.t2_akt
  for each row when (new.tur = 'f2' and new.holat = 'tasdiqlangan' and old.holat is distinct from new.holat)
  execute function public._t2_akt_shartnoma_limit_guard_v1();

-- ===== 4. F-2 qoralama preview: shartnoma_limit ogohlantirishi =====
create or replace function public.t2_f2_qoralama_preview_v1(p_obyekt_id bigint, p_akt_id bigint, p_actor_id bigint, p_qatorlar jsonb)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'pg_temp'
 set statement_timeout to '10s'
as $fn$
declare v_komp bigint; v_p jsonb; v_soni int; v_bor int; v_dub int; v_q jsonb; v_lim jsonb;
begin
  select o.kompaniya_id into v_komp from public.t2_obyekt o where o.id = p_obyekt_id;
  if v_komp is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_YOQ'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);
  perform public.t2_require_permission_v2(v_komp, p_actor_id, 'f2.read');
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' then return jsonb_build_object('ok', false, 'code', 'QATORLAR_MASSIV_EMAS'); end if;
  v_soni := jsonb_array_length(p_qatorlar);
  if v_soni > 20000 then return jsonb_build_object('ok', false, 'code', 'QATOR_KOP'); end if;
  if p_akt_id is not null and not exists (select 1 from public.t2_akt a where a.id = p_akt_id and a.obyekt_id = p_obyekt_id and a.tur = 'f2' and a.holat = 'qoralama') then
    return jsonb_build_object('ok', false, 'code', 'AKT_QORALAMA_EMAS');
  end if;
  select count(*), count(distinct o.qator_id), count(*) filter (where o.qator_id is null or o.qty is null) into v_bor, v_dub, v_soni
    from public._t2_f2_qoralama_qator_v1(p_qatorlar) o;
  if v_soni > 0 then return jsonb_build_object('ok', false, 'code', 'QATOR_MIQDOR_YOQ'); end if;
  if v_dub <> v_bor then return jsonb_build_object('ok', false, 'code', 'QATOR_TAKROR'); end if;
  select count(*) into v_soni from public._t2_f2_qoralama_qator_v1(p_qatorlar) o
   join public.t2_qator q on q.id = o.qator_id and q.obyekt_id = p_obyekt_id;
  if v_soni <> v_bor then return jsonb_build_object('ok', false, 'code', 'QATOR_YOQ'); end if;
  select x.paket into v_p from public._t2_summa_paket_v1(array[p_obyekt_id], case when p_akt_id is null then 'qoralama_yangi' else 'aktlar' end,
         case when p_akt_id is null then null else array[p_akt_id] end, null, null, p_qatorlar) x limit 1;
  select coalesce(jsonb_agg(jsonb_build_object('qator_id', o.qator_id, 'hajm', o.qty, 'narx', o.narx, 'summa', coalesce(o.amt, o.summa)) order by o.ord), '[]'::jsonb)
    into v_q from public._t2_f2_qoralama_qator_v1(p_qatorlar) o;
  -- Shartnoma limiti (ogohlantirish; tasdiqlashda trigger bloklaydi). Xato/timeout preview ni buzmaydi.
  begin
    v_lim := public._t2_f2_shartnoma_limit_v1(p_obyekt_id, p_akt_id, v_p);
  exception when query_canceled then v_lim := null;
            when others then v_lim := null;
  end;
  return jsonb_build_object('ok', true, 'saqlanmagan', true, 'obyekt_id', p_obyekt_id, 'akt_id', p_akt_id, 'qator_soni', v_bor, 'paket', v_p, 'qatorlar', v_q)
         || case when v_lim is null then '{}'::jsonb else jsonb_build_object('shartnoma_limit', v_lim) end;
end;
$fn$;

-- ===== 5. Transport auditi: sklad ikki marta (bitta manba: ichki xato funksiyasi; t2_qator_transport_audit_v1 shuni qaytaradi) =====
create or replace function public._t2_qator_transport_xato_v1(p_obyekt_id bigint)
 returns jsonb
 language plpgsql
 stable
 set search_path to 'public', 'pg_temp'
as $fn$
declare v_xul jsonb; v_mat jsonb; v_xato jsonb; v_ogoh jsonb;
begin
  with m as (
    select q.id, q.kod, q.nom, q.kat, coalesce(q.transport_usul, 'foiz') as usul, q.transport_ish_qator_id as ish_id,
           public._t2_transport_tashish_v1(q.tur, q.kod, q.nom) as o_z_tashish
      from public.t2_qator q
     where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol'
       and q.tur in ('rs', 'mat', 'ob') and q.kat in ('МАТ', 'М/К', 'КАБ', 'БЕЗСКЛАД', 'ОБ')
       and q.transport_manba_qator_id is null
  ),
  tr as (
    select q.id, q.transport_manba_qator_id as m_id, q.kat, q.nom, q.summa, q.transport_zichlik, q.transport_km
      from public.t2_qator q
     where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol' and q.transport_manba_qator_id is not null
  ),
  hx as (
    select q.id, q.nom
      from public.t2_qator q
     where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol' and q.tur in ('bl', 'rs') and q.transport_manba_qator_id is null
       and public._t2_transport_tashish_v1(q.tur, q.kod, q.nom)
  ),
  -- SKLAD (PTO 2026-12-08): faol podvalning sklad-% qatorlari (foiz > 0); bir kategoriya ikki sklad qatorining bazasida bo'lsa - sklad % ikki marta.
  pv as (
    select e
      from public.t2_nakrutka_podval p
      join public.t2_obyekt ob on ob.id = p.obyekt_id and ob.kompaniya_id = p.kompaniya_id
     cross join lateral jsonb_array_elements(case when jsonb_typeof(p.qatorlar) = 'array' then p.qatorlar else '[]'::jsonb end) e
     where p.obyekt_id = p_obyekt_id and p.faol
       and p.id = (select p2.id from public.t2_nakrutka_podval p2 where p2.obyekt_id = p_obyekt_id and p2.faol order by p2.id desc limit 1)
  ),
  sl as (
    select coalesce(e->>'kod', '?') as kod, e->>'koefKod' as koef_kod, (e->>'foiz')::numeric as foiz,
           array(select distinct replace(upper(b->>'kat'), ' ', '') from jsonb_array_elements(case when jsonb_typeof(e->'baza') = 'array' then e->'baza' else '[]'::jsonb end) b where b ? 'kat') as kats
      from pv
     where e->>'tur' = 'foiz' and jsonb_typeof(e->'foiz') = 'number' and (e->>'foiz')::numeric > 0
       and (coalesce(e->>'koefKod', '') ~ 'СКЛАД' or coalesce(e->>'kod', '') ~* '^(skl|zag)')
  ),
  mt as (
    select m.*, coalesce((select jsonb_agg(t.id order by t.id) from tr t where t.m_id = m.id), '[]'::jsonb) as tr_idlar,
           (select count(*) from tr t where t.m_id = m.id) as tr_soni
      from m
  ),
  f as (
    select 'TKM_TRANSPORT_YOQ'::text as kod, mt.id as qator_id, 'tkm materialning t·km transport qatori yo''q'::text as xabar
      from mt where mt.usul = 'tkm' and mt.tr_soni = 0
    union all
    select 'TRANSPORT_MATERIAL_YOQ', t.id, 't·km qatori faol material qatoriga bog''lanmagan (material topilmadi yoki material emas)'
      from tr t where not exists (select 1 from m where m.id = t.m_id)
    union all
    select 'TKM_VA_FOIZ', t.id, 'material ' || m.id || ' t·km bilan tashilgan, lekin usuli ' || m.usul || ' - ikki marta transport xavfi'
      from tr t join m on m.id = t.m_id where m.usul <> 'tkm'
    union all
    select 'IKKITA_TRANSPORT', mt.id, 'bitta materialga ' || mt.tr_soni || ' ta faol t·km qatori'
      from mt where mt.tr_soni > 1
    union all
    select 'TRANSPORT_KAT', t.id, 't·km qatori kategoriyasi МАШ emas'
      from tr t where t.kat is distinct from 'МАШ'
    union all
    select 'ISH_QATOR_YOQ', mt.id, 'material perevozka/avtovozka ishi bilan qoplangan (usul ish), lekin qoplovchi qator ' || coalesce(mt.ish_id::text, '?') || ' faol perevozka qatori emas'
      from mt where mt.usul = 'ish' and not exists (select 1 from hx where hx.id = mt.ish_id)
    union all
    -- bitta kategoriya ikki sklad qatori bazasida (masalan М/К ham skl_mat, ham skl_mk): sklad % ikki marta olinadi.
    select 'SKLAD_PODVAL_TAKROR', null::bigint,
           'podval sklad qatorlari ' || a.kod || ' va ' || b.kod || ' bir xil kategoriyani qamraydi (' || array_to_string(array(select unnest(a.kats) intersect select unnest(b.kats)), ',') || ') - sklad % ikki marta olinadi'
      from sl a join sl b on a.kod < b.kod and a.kats && b.kats
    union all
    select 'SKLAD_PODVAL_TAKROR', null::bigint, 'podvalda sklad qatori ' || s.kod || ' ' || s.soni || ' marta - sklad % ikki marta olinadi'
      from (select kod, count(*) as soni from sl group by kod having count(*) > 1) s
    union all
    -- БЕЗСКЛАД materiallar (sklad orqali o'tmaydi) sklad % bazasida.
    select 'SKLAD_BEZSKLAD_BAZADA', null::bigint, 'podval sklad qatori ' || s.kod || ' bazasida БЕЗСКЛАД kategoriya bor - skladsiz material sklad % oladi'
      from sl s where 'БЕЗСКЛАД' = any (s.kats)
  ),
  w as (
    -- Ogohlantirish (bloklamaydi): nom o'xshashligi taxmini, F-2 tasdiqlashni to'xtatmaydi. Tuzatish: transport_belgila usul = ish.
    select 'FOIZ_VA_PEREVOZKA'::text as kod, mt.id as qator_id,
           'material ' || mt.id || ' podval transport-% bazasida, lekin perevozka/avtovozka qatori ' || (select min(hx.id) from hx where hx.id <> mt.id and public._t2_transport_nom_mos_v1(mt.nom, hx.nom))
             || ' uni qoplashi mumkin - ikki marta transport xavfi (transport_belgila usul=ish, ish_qator_id)' as xabar
      from mt
     where mt.usul = 'foiz' and not mt.o_z_tashish
       and exists (select 1 from hx where hx.id <> mt.id and public._t2_transport_nom_mos_v1(mt.nom, hx.nom))
    union all
    select 'PEREVOZKA_QATORI_FOIZ_BAZADA', mt.id, 'perevozka/avtovozka qatorining o''zi podval transport-% bazasida - transport % qaytadan olinadi (transport_belgila usul=ish, ish_qator_id = o''zi)'
      from mt where mt.usul = 'foiz' and mt.o_z_tashish
    union all
    -- Uskuna (tur=ob) qatori material kategoriyasida (МАТ/КАБ/М/К): material sklad-% (va transport-%) oladi, uskunaning o'z
    -- zag_ob/tr_ob satri esa ОБ qatorlari uchun alohida - bir uskuna sinfiga ikki xil sklad stavkasi. Tuzatish: kat = ОБ (ops/sql/shartnoma_oshish_sklad_data_fix.sql).
    select 'SKLAD_USKUNA_MATERIAL_KAT', q.id,
           'uskuna qatori (tur=ob) kategoriyasi ' || q.kat || ' - material sklad-% oladi; uskuna sklad-% (zag_ob) faqat ОБ qatorlariga qo''llanadi'
      from public.t2_qator q
     where q.obyekt_id = p_obyekt_id and q.versiya_holat = 'faol' and q.tur = 'ob' and q.kat in ('МАТ', 'КАБ', 'М/К')
  )
  select
    jsonb_build_object('material_soni', (select count(*) from m),
                       'foiz', (select count(*) from m where usul = 'foiz'),
                       'tkm', (select count(*) from m where usul = 'tkm'),
                       'narx_ichida', (select count(*) from m where usul = 'narx_ichida'),
                       'ish', (select count(*) from m where usul = 'ish'),
                       'tkm_qator_soni', (select count(*) from tr),
                       'xato_soni', (select count(*) from f),
                       'ogoh_soni', (select count(*) from w),
                       'sklad_xato_soni', (select count(*) from f where f.kod like 'SKLAD\_%'),
                       'sklad_ogoh_soni', (select count(*) from w where w.kod like 'SKLAD\_%')),
    coalesce((select jsonb_agg(jsonb_build_object('qator_id', mt.id, 'kod', mt.kod, 'nom', mt.nom, 'kat', mt.kat, 'usul', mt.usul,
                'foiz_bazada', mt.usul = 'foiz', 'tkm_qatorlar', mt.tr_idlar, 'ish_qator_id', mt.ish_id) order by mt.id)
                from mt where mt.usul <> 'foiz' or mt.tr_soni > 0), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('kod', f.kod, 'qator_id', f.qator_id, 'xabar', f.xabar) order by f.kod, f.qator_id) from f), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('kod', w.kod, 'qator_id', w.qator_id, 'xabar', w.xabar) order by w.kod, w.qator_id) from w), '[]'::jsonb)
    into v_xul, v_mat, v_xato, v_ogoh;
  return jsonb_build_object('xulosa', v_xul, 'materiallar', v_mat, 'xatolar', v_xato, 'ogohlantirishlar', v_ogoh);
end $fn$;

commit;
