-- 20270212010100_t2_akt_tasdiq_limit_v1
--
-- MUAMMO (aniqlik, buzish h3.mjs, nuqson 1 va 6): _t2_akt_tasdiqlash_yadro_v1 F-2 limitini t2_qator_holat.f2_hajm bilan
-- tekshiradi. f2_hajm FAQAT allaqachon TASDIQLANGAN aktlarni sanaydi, tasdiqlanayotgan akt o'zini sanamaydi: fakt=10 da
-- 10 + 10 hajmli ikki F-2 qoralama ikkalasi ham tasdiqlanadi (jami 20 > 10). Qatorlar qulflanmaydi (faqat akt sarlavhasi):
-- bir qatordagi ikki akt parallel tasdiqlansa ikkalasi ham ikkinchisini ko'rmaydi; tekshiruvdan keyin fakt o'zgarishi mumkin.
-- Shuningdek t2_akt_yarat: bir xil operation_id bir vaqtda ikki marta kelsa, ikkinchisi «takror» o'rniga 23505 oladi.
--
-- DALIL (t2_qator_holat ning haqiqiy ta'rifi, 20270209000100, pglite testida):
--   * fakt_hajm: tur='fakt' va holat<>'bekor' aktlar (QORALAMA ham) -> tasdiqlanayotgan fakt akt O'ZINI sanaydi.
--   * f2_hajm: tur='f2' va holat='tasdiqlangan' (coalesce(certified_quantity,hajm)) -> qoralama F-2 O'ZINI sanamaydi.
--   * minus akt: hajm<0 qatorlari f2_hajm ga ishorasi bilan kiradi; tuzatish (correction_of_akt_id): asl akt tasdiqlangan
--     qolsa ikkalasi f2_hajm ga kiradi (ikki baravar) — shuning uchun tuzatish asl aktlarning hajmini ayiradi.
--   * almashtirish (zamena) qatorlari alohida t2_qator qatori — o'z fakt/f2 hajmi bilan; bir aktning bir qatorga bir necha
--     qatori ko'rinishda yig'iladi, lekin eski yadro ularni JOIN da alohida ko'rardi (har biri o'z-o'zidan, yig'indisiz).
--
-- TUZATISH:
--   1) _t2_akt_tasdiqlash_yadro_v1 (imzo, grant, javob kalitlari o'zgarmaydi):
--      a) tegishli t2_qator qatorlari id TARTIBIDA FOR NO KEY UPDATE bilan qulflanadi (bir xil qatorlardagi ikki tasdiq
--         ketma-ket bajariladi; tartib bir xil -> deadlock yo'q; FK kiritishlarini (KEY SHARE) bloklamaydi);
--         tekshiruv qulfdan KEYIN, alohida so'rovda (READ COMMITTED yangi snapshot) o'qiladi;
--      b) F-2: qator bo'yicha jami = tasdiqlangan f2_hajm - (asl aktlarning tasdiqlangan hajmi, tuzatish bo'lsa)
--         + SHU aktning o'z hajmi (qator bo'yicha yig'indi); jami fakt_hajm dan oshsa yoki ishorasi qarama-qarshi bo'lsa RAD;
--         lekin akt qatorni limitga YAQINLASHTIRSA (|jami| <= |oldingi|; minus akt, tuzatish) — o'tadi:
--         mavjud tasdiqlangan aktlar (tarixiy oshiq) bekor qilish/tuzatish/minus qilishni bloklamaydi;
--      c) xabar qatorlarni nomi bilan aytadi; sabab='invariant', kalitlar: ok, sabab, xabar, buzilish, maslahat (avvalgidek).
--      d) tur='fakt': avvalgi qoida (fakt_hajm qoralamani o'zi ham sanaydi) o'zgarmadi, faqat qator bo'yicha takrorsiz.
--   2) _t2_akt_asl_aktlar_v1(akt) — tuzatish zanjiri (correction_of_akt_id + t2_akt_correction_link), faqat ichki.
--   3) t2_akt_yarat (prod ta'rifi 20261114200000 + 2 ta qo'shimcha): operation_id bo'yicha advisory xact lock
--      (bir xil operatsiya ketma-ket) va unique_violation (operation_id uchun) -> mavjud aktni «takror» qaytarish.
--   4) Fakt UMUMAN kiritilmagan qator (fakt aktlarida qator yo'q): birinchi F-2 rad etilmaydi, javobga 'ogohlantirish' (fakt kiritilmagan;
--      smetadan oshsa shuni ham) yoziladi; tasdiqlangan F-2 bor bo'lsa eski qoida bo'yicha rad. Fakt ataylab 0 qatorda qat'iy qoida.
--   5) Tuzatishda asl akt hali tasdiqlangan: DB da asl aktni superseded/bekor qiladigan kod YO'Q (approved->superseded o'tishi ham yo'q;
--      prodda 14 tuzatishdan 11 tasining asli qo'lda bekor qilingan, 3 tasida tasdiqlangan qolgan) -> rad etilmaydi (jarayon buzilmasin),
--      hajm ayiriladi va ogohlantirish: «asl akt hali tasdiqlangan, hajm ikki marta sanaladi».
-- Pul formulasi o'zgarmadi. Mavjud aktlar o'zgarmaydi. Yangi jadval/indeks yo'q.
-- Qo'llashdan oldin prod tanasi (md5) tekshiriladi; mos kelmasa to'xtaydi.
-- Rollback: .rollback.sql (eski tanalar aynan).

begin;

do $pre$
declare
  v_h text;
begin
  select md5(regexp_replace(substring(pg_get_functiondef(p.oid) from '\$[a-z_]*\$(.*)\$[a-z_]*\$'), '\s+', '', 'g')) into v_h
    from pg_proc p where p.oid = to_regprocedure('public._t2_akt_tasdiqlash_yadro_v1(bigint,integer,text,uuid)');
  if v_h is distinct from '7e4357c42da1c4b6b2bce5a3252645c0' then
    raise exception 'AKT_TASDIQ_LIMIT: _t2_akt_tasdiqlash_yadro_v1 kutilgan ta''rifda emas (%) — rollback ni yangilamasdan qo''llanmaydi', v_h;
  end if;
  select md5(regexp_replace(substring(pg_get_functiondef(p.oid) from '\$[a-z_]*\$(.*)\$[a-z_]*\$'), '\s+', '', 'g')) into v_h
    from pg_proc p where p.oid = to_regprocedure('public.t2_akt_yarat(bigint,text,date,jsonb,text,uuid,text,text,boolean)');
  if v_h is distinct from 'f844b87bae5593628bdd70fa891ace1d' then
    raise exception 'AKT_TASDIQ_LIMIT: t2_akt_yarat kutilgan ta''rifda emas (%) — rollback ni yangilamasdan qo''llanmaydi', v_h;
  end if;
end $pre$;

-- ───────────── 1. Tuzatish zanjiri (ichki) ─────────────
create or replace function public._t2_akt_asl_aktlar_v1(p_akt_id bigint) returns setof bigint
language sql stable security definer set search_path = public, pg_temp as $$
  with recursive anc(id) as (
    select x.id from (
      select a.correction_of_akt_id as id from public.t2_akt a where a.id = p_akt_id
      union
      select l.original_akt_id from public.t2_akt_correction_link l where l.replacement_akt_id = p_akt_id) x
     where x.id is not null
    union
    select y.id from anc
      cross join lateral (
        select a2.correction_of_akt_id as id from public.t2_akt a2 where a2.id = anc.id
        union
        select l2.original_akt_id from public.t2_akt_correction_link l2 where l2.replacement_akt_id = anc.id) y
     where y.id is not null)
  select id from anc where id <> p_akt_id
$$;
revoke all on function public._t2_akt_asl_aktlar_v1(bigint) from public, anon, authenticated;
-- yadro bilan bir xil ACL (prodda yadro: postgres + service_role): service_role to'g'ridan-to'g'ri chaqirsa ham ruxsat xatosi chiqmasin.
grant execute on function public._t2_akt_asl_aktlar_v1(bigint) to service_role;

-- ───────────── 2. Tasdiqlash yadrosi ─────────────
create or replace function public._t2_akt_tasdiqlash_yadro_v1(p_akt_id bigint, p_kutilgan_versiya integer, p_kim text, p_operation_id uuid)
returns jsonb language plpgsql set search_path to 'public', 'pg_temp' as $function$
declare
  v_akt t2_akt%rowtype; v_buzilish jsonb; v_narxsiz int;
  v_qatorlar bigint[]; v_son int; v_matn text[]; v_fy text[]; v_sm text[]; v_as text[]; v_ogoh jsonb; v_asl_ids bigint[]; v_hs text[];
begin
  select * into v_akt from t2_akt where id = p_akt_id for update;
  if not found then
    return jsonb_build_object('ok',false,'sabab','yoq','xabar','Hujjat topilmadi: '||p_akt_id);
  end if;
  if v_akt.holat = 'tasdiqlangan' then
    return jsonb_build_object('ok',true,'takror',true,'akt_id',p_akt_id,
      'holat','tasdiqlangan','izoh','Hujjat allaqachon tasdiqlangan.');
  end if;
  if v_akt.holat = 'bekor' then
    return jsonb_build_object('ok',false,'sabab','bekor',
      'xabar','Bekor qilingan hujjatni tasdiqlab bo''lmaydi.');
  end if;
  if p_kutilgan_versiya is not null and v_akt.versiya <> p_kutilgan_versiya then
    return jsonb_build_object('ok',false,'sabab','ziddiyat',
      'xabar','Hujjat oradan o''zgargan. Yangilang va qayta urinib ko''ring.',
      'sizning_versiya',p_kutilgan_versiya,'bazadagi_versiya',v_akt.versiya);
  end if;

  -- Hujjat qatorlarini id TARTIBIDA qulflash: bir xil qatorlardagi ikki tasdiq ketma-ket bajariladi, tartib bir xil
  -- bo'lgani uchun deadlock bo'lmaydi. NO KEY UPDATE — fakt kiritish (FK KEY SHARE) ni bloklamaydi.
  select coalesce(array_agg(distinct aq.qator_id order by aq.qator_id), '{}') into v_qatorlar
    from t2_akt_qator aq where aq.akt_id = p_akt_id and aq.qator_id is not null;
  perform 1 from t2_qator q where q.id = any(v_qatorlar) order by q.id for no key update;

  -- Tekshiruv qulfdan KEYIN alohida so'rovda (yangi snapshot): boshqa aktning shu paytgacha commit qilingan tasdig'i ko'rinadi.
  if v_akt.tur = 'fakt' then
    -- Fakt: t2_qator_holat.fakt_hajm qoralamani (shu aktni) o'zi sanaydi — avvalgi qoida, qator bo'yicha takrorsiz.
    select jsonb_agg(jsonb_build_object('qator_id',t.qator_id,'nom',t.nom,'jami',t.bor,'chegara',t.chegara) order by t.qator_id),
           count(*), array_agg(format('«%s» (№%s)', left(coalesce(t.nom,'?'),60), t.qator_id) order by t.qator_id)
      into v_buzilish, v_son, v_matn
    from (
      select h.id as qator_id, h.nom, h.fakt_hajm bor, h.smeta_hajm chegara
      from t2_qator_holat h
      where h.id = any(v_qatorlar) and h.obyekt_id = v_akt.obyekt_id
    ) t
    where t.chegara is not null
      and (abs(t.bor) > abs(t.chegara)+0.000001 or t.bor*t.chegara < 0);
    if v_buzilish is not null then
      return jsonb_build_object('ok',false,'sabab','invariant',
        'xabar','Faktni tasdiqlab bo''lmaydi: '||v_son||' qatorda fakt smeta hajmidan oshadi yoki ishorasi qarama-qarshi: '
                ||array_to_string(v_matn[1:5], '; ')||case when v_son>5 then '; yana '||(v_son-5)||' ta' else '' end||'.',
        'buzilish',v_buzilish,
        'maslahat','Hajmlarni kamaytiring yoki hujjatni bekor qiling.');
    end if;
  else
    -- F-2: jami = tasdiqlangan (asl aktlarsiz) + SHU aktning o'z hajmi, qator bo'yicha yig'indi. Fakt dan oshsa rad;
    -- lekin akt qatorni limitga yaqinlashtirsa (minus akt, tuzatish) o'tadi — tarixiy oshiq qatorlar bloklanmaydi.
    -- FAKT UMUMAN KIRITILMAGAN qator (fakt aktlarida bitta ham qator yo'q, hosila emas): tasdiqlangan F-2 bor bo'lsa avvalgidek RAD;
    -- yo'q bo'lsa birinchi F-2 o'tadi, lekin javobga 'ogohlantirish' yoziladi (egasi qarorigacha qattiqlashtirilmaydi).
    -- Fakt 0 deb ATAYLAB kiritilgan qator (fakt qatorlari bor) — faktli qator: qat'iy qoida.
    -- Tuzatishda asl akt hali tasdiqlangan bo'lsa: hajm ayiriladi (haqiqiy almashtirish), lekin ogohlantiriladi.
    -- HOSILA fakt (fakt_manbasi <> 'DIRECT', ish normasidan): RAD YO'Q. Tasdiqlangan F-2 allaqachon chegaradan oshgan bo'lsa eski qoida bo'yicha rad;
    -- aks holda jami hosila faktdan 0,005% (5e-5) + 0,000001 dan ortiq oshsa 'ogohlantirish' (yaxlitlash qoldig'i jim o'tadi).
    -- Chegara dalili (prod qoralamalari): yaxlitlash qoldig'i eng ko'pi 1,78e-5 (828-akt, 94 qator), haqiqiy oshiq eng kami 0,866.
    -- Rad etilgan ish (bl) ning resurs qatorlari xabarda ikki marta sanalmaydi ('ish_orqali' belgisi, buzilishda saqlanadi).
    select jsonb_agg(jsonb_build_object('qator_id',t.qator_id,'nom',t.nom,'jami',t.keyin,'chegara',t.chegara,
                                        'tasdiqlangan',t.oldin,'shu_hujjat',t.own,'ish_orqali',t.ish_orqali) order by t.qator_id) filter (where t.rad),
           count(*) filter (where t.rad and not t.ish_orqali),
           array_agg(format('«%s» (№%s): tasdiqlangan %s + shu hujjat %s = %s, fakt %s', left(coalesce(t.nom,'?'),60), t.qator_id,
                  trim_scale(round(t.oldin,4)), trim_scale(round(t.own,4)), trim_scale(round(t.keyin,4)), trim_scale(round(t.chegara,4)))
                  order by t.qator_id) filter (where t.rad and not t.ish_orqali),
           array_agg(format('«%s» (№%s)', left(coalesce(t.nom,'?'),60), t.qator_id) order by t.qator_id) filter (where t.w_fakt),
           array_agg(format('«%s» (№%s): jami %s, smeta %s', left(coalesce(t.nom,'?'),60), t.qator_id,
                  trim_scale(round(t.keyin,4)), trim_scale(round(t.smeta,4))) order by t.qator_id) filter (where t.w_smeta),
           array_agg(format('«%s» (№%s)', left(coalesce(t.nom,'?'),60), t.qator_id) order by t.qator_id) filter (where t.w_asl),
           jsonb_agg(jsonb_build_object('qator_id',t.qator_id,'nom',t.nom,'jami',t.keyin,'smeta',t.smeta,'hosila_fakt',t.chegara,
                       'farq', case when t.w_hosila then t.keyin - t.chegara end,
                       'foiz', case when t.w_hosila and t.chegara <> 0 then round((t.keyin - t.chegara) / abs(t.chegara) * 100, 4) end,
                       'sabablar', to_jsonb(array_remove(array[case when t.w_fakt then 'fakt_kiritilmagan' end,
                                                               case when t.w_smeta then 'smetadan_oshadi' end,
                                                               case when t.w_asl then 'asl_akt_tasdiqlangan' end,
                                                               case when t.w_hosila then 'hosila_fakt_oshadi' end], null))) order by t.qator_id)
                  filter (where t.w_fakt or t.w_asl or t.w_hosila),
           array_agg(format('«%s» (№%s): F-2 %s, hosila fakt %s, farq %s%s', left(coalesce(t.nom,'?'),60), t.qator_id, trim_scale(round(t.keyin,4)),
                  trim_scale(round(t.chegara,4)), trim_scale(round(t.keyin - t.chegara,4)),
                  case when t.chegara <> 0 then ' ('||trim_scale(round((t.keyin - t.chegara) / abs(t.chegara) * 100, 2))||'%)' else '' end)
                  order by t.qator_id) filter (where t.w_hosila)
      into v_buzilish, v_son, v_matn, v_fy, v_sm, v_as, v_ogoh, v_hs
    from (
      select y.*,
             (not y.rad and y.fakt_yoq and y.own <> 0) as w_fakt,
             (not y.rad and y.fakt_yoq and y.own <> 0 and y.smeta is not null
                and (abs(y.keyin) > abs(y.smeta)+0.000001 or y.keyin*y.smeta < 0)) as w_smeta,
             (not y.rad and y.asl_q <> 0) as w_asl,
             (not y.rad and y.derived and y.own <> 0 and y.chegara is not null
                and (abs(y.keyin) > abs(y.chegara) * 1.00005 + 0.000001 or y.keyin*y.chegara < 0)) as w_hosila,
             coalesce(y.rad and y.ota_id is not null and y.ota_id = any(array_agg(case when y.rad then y.qator_id end) over ()), false) as ish_orqali -- massivda NULL bor: coalesce siz natija NULL, xabar bo'sh qolardi
        from (
          select x.*,
                 case when x.fakt_yoq then abs(x.f2raw) > 0.000001
                      when x.derived then coalesce(x.chegara is not null and (abs(x.f2raw) > abs(x.chegara)+0.000001 or x.f2raw*x.chegara < 0), false)
                      else coalesce(x.chegara is not null
                           and (abs(x.keyin) > abs(x.chegara)+0.000001 or x.keyin*x.chegara < 0)
                           and not ((abs(x.oldin) > abs(x.chegara)+0.000001 or x.oldin*x.chegara < 0) and abs(x.keyin) <= abs(x.oldin)+0.000001), false)
                 end as rad
            from (
              select h.id as qator_id, h.nom, h.fakt_hajm chegara, h.smeta_hajm smeta, o.own, h.f2_hajm f2raw,
                     h.f2_hajm - coalesce(r.q,0) as oldin, h.f2_hajm - coalesce(r.q,0) + o.own as keyin, coalesce(r.q,0) as asl_q, (h.fakt_manbasi <> 'DIRECT') as derived, h.ota_id,
                     (h.fakt_manbasi = 'DIRECT' and not exists (select 1 from t2_akt_qator fq join t2_akt fa on fa.id = fq.akt_id
                                                                   where fq.qator_id = h.id and fa.tur = 'fakt' and fa.holat <> 'bekor')) as fakt_yoq
                from (select aq.qator_id, coalesce(sum(coalesce(aq.certified_quantity, aq.hajm)),0) own
                        from t2_akt_qator aq where aq.akt_id = p_akt_id and aq.qator_id is not null group by aq.qator_id) o
                join t2_qator_holat h on h.id = o.qator_id and h.obyekt_id = v_akt.obyekt_id
                left join (select aq.qator_id, sum(coalesce(aq.certified_quantity, aq.hajm)) q
                             from t2_akt_qator aq join t2_akt a on a.id = aq.akt_id
                            where aq.akt_id in (select public._t2_akt_asl_aktlar_v1(p_akt_id))
                              and a.tur = 'f2' and a.holat = 'tasdiqlangan' group by aq.qator_id) r on r.qator_id = o.qator_id
            ) x
        ) y
    ) t;
    if v_buzilish is not null then
      return jsonb_build_object('ok',false,'sabab','invariant',
        'xabar','F-2 ni tasdiqlab bo''lmaydi: '||v_son||' qatorda F-2 hajmi faktdan oshadi (shu hujjat bilan birga): '
                ||array_to_string(v_matn[1:5], '; ')||case when v_son>5 then '; yana '||(v_son-5)||' ta' else '' end||'.',
        'buzilish',v_buzilish,
        'maslahat','Hujjatdagi hajmni kamaytiring, avval faktni kiriting yoki ortiqcha F-2 ni bekor qiling.');
    end if;
    if v_ogoh is not null then
      select coalesce(array_agg(a.id order by a.id), '{}') into v_asl_ids
        from t2_akt a where a.id in (select public._t2_akt_asl_aktlar_v1(p_akt_id)) and a.tur = 'f2' and a.holat = 'tasdiqlangan';
      v_ogoh := jsonb_build_object('qatorlar', v_ogoh, 'xabar', trim(both ' ' from
        case when v_fy is not null then 'Fakt kiritilmagan, solishtirib bo''lmadi ('||array_length(v_fy,1)||' qator: '
                ||array_to_string(v_fy[1:5], '; ')||case when array_length(v_fy,1)>5 then '; yana '||(array_length(v_fy,1)-5)||' ta' else '' end||'). ' else '' end
        || case when v_sm is not null then 'Fakt yo''q qatorda jami F-2 smeta hajmidan oshadi ('||array_length(v_sm,1)||' qator: '
                ||array_to_string(v_sm[1:5], '; ')||case when array_length(v_sm,1)>5 then '; yana '||(array_length(v_sm,1)-5)||' ta' else '' end||'). ' else '' end
        || case when v_as is not null then 'Asl akt (№'||array_to_string(v_asl_ids, ', №')||') hali tasdiqlangan: hajm ikki marta sanaladi ('||array_length(v_as,1)
                ||' qator: '||array_to_string(v_as[1:5], '; ')||case when array_length(v_as,1)>5 then '; yana '||(array_length(v_as,1)-5)||' ta' else '' end
                ||'). Asl aktni bekor qiling. ' else '' end
        || case when v_hs is not null then 'Hosila fakt (ish normasidan) dan oshadi, yaxlitlashdan katta ('||array_length(v_hs,1)||' qator: '
                ||array_to_string(v_hs[1:5], '; ')||case when array_length(v_hs,1)>5 then '; yana '||(array_length(v_hs,1)-5)||' ta' else '' end
                ||'). Qoralama eskirgan bo''lishi mumkin: ish faktini yangilab, qatorlarni qayta hisoblang. ' else '' end));
    end if;
  end if;

  select count(*) filter (where summa is null) into v_narxsiz
  from t2_akt_qator where akt_id = p_akt_id;
  update t2_akt
     set holat='tasdiqlangan',
         kim = coalesce(p_kim, kim),
         operation_id = coalesce(operation_id, p_operation_id)
   where id = p_akt_id;
  return jsonb_build_object('ok',true,'takror',false,'akt_id',p_akt_id,
    'holat','tasdiqlangan','jami',v_akt.hujjat_jami,'narxsiz',v_narxsiz,
    'toliq',(v_narxsiz=0),
    'izoh', case when v_narxsiz>0
                 then v_narxsiz||' qatorda narx yo''q — JAMI TO''LIQ EMAS, lekin hujjat tasdiqlandi.'
                 else 'Tasdiqlandi.' end)
    || case when v_ogoh is not null then jsonb_build_object('ogohlantirish', v_ogoh) else '{}'::jsonb end;
end $function$;
revoke all on function public._t2_akt_tasdiqlash_yadro_v1(bigint, integer, text, uuid) from public, anon, authenticated;
grant execute on function public._t2_akt_tasdiqlash_yadro_v1(bigint, integer, text, uuid) to service_role; -- prod ACL bilan bir xil

-- ───────────── 3. t2_akt_yarat: bir xil operation_id poygasi ─────────────
CREATE OR REPLACE FUNCTION public.t2_akt_yarat(p_obyekt_id bigint, p_tur text, p_oy date, p_qatorlar jsonb, p_raqam text DEFAULT NULL::text, p_operation_id uuid DEFAULT NULL::uuid, p_manba text DEFAULT 'frontend'::text, p_kim text DEFAULT NULL::text, p_majburiy boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_akt_id bigint; v_bor bigint; v_komp bigint;
  v_jami numeric; v_soni int; v_narxsiz int; v_buzilish jsonb;
  v_ogoh_soni int := 0; v_izoh text; v_rev bigint; v_actor bigint;
begin
  if p_operation_id is not null then
    -- Bir xil operation_id bir vaqtda ikki marta kelsa ketma-ket bajariladi: ikkinchisi birinchisi commit qilgandan
    -- keyin pastdagi tekshiruvda uni ko'radi (takror), unique_violation olmaydi.
    perform pg_advisory_xact_lock(hashtextextended('t2_akt_yarat:' || p_operation_id::text, 0));
    select id into v_bor from t2_akt where operation_id = p_operation_id;
    if found then
      return jsonb_build_object('ok',true,'takror',true,'akt_id',v_bor,
        'izoh','Bu operatsiya allaqachon bajarilgan — yangi hujjat yaratilmadi.');
    end if;
  end if;
  if p_tur not in ('fakt','f2') then
    return jsonb_build_object('ok',false,'sabab','tur',
      'xabar','tur faqat «fakt» yoki «f2» bo''ladi, berilgani: '||coalesce(p_tur,'(bo''sh)'));
  end if;
  if p_oy is null then
    return jsonb_build_object('ok',false,'sabab','oy','xabar','Oy ko''rsatilmagan');
  end if;
  if p_qatorlar is null or jsonb_array_length(p_qatorlar)=0 then
    return jsonb_build_object('ok',false,'sabab','bosh','xabar','Hujjatda bironta qator yo''q');
  end if;
  select kompaniya_id into v_komp from t2_obyekt where id=p_obyekt_id;
  if not found then
    return jsonb_build_object('ok',false,'sabab','obyekt','xabar','Obyekt topilmadi: '||p_obyekt_id);
  end if;

  v_actor := (regexp_match(coalesce(p_kim,''), '^actor:(\d+)$'))[1]::bigint;
  perform public.t2_smeta_baseline_kafolat_v1(p_obyekt_id, v_actor);
  select id into v_rev from public.t2_smeta_revision where obyekt_id = p_obyekt_id order by seq desc limit 1;

  drop table if exists _kir;
  create temp table _kir on commit drop as
  select (x->>'qator_id')::bigint qator_id, t2_son(x->>'hajm') hajm,
         case when x ? 'narx' then t2_son(x->>'narx') end narx_kir,
         coalesce((x->>'narx_yoq')::boolean, false) narx_yoq,
         nullif(btrim(coalesce(x->>'narx_manba','')),'') narx_manba_kir,
         case when x ? 'actual_narx' then t2_son(x->>'actual_narx') end actual_kir,
         nullif(x->>'narx_manba_id','')::bigint narx_manba_id_kir,
         nullif(btrim(coalesce(x->>'narx_izoh','')),'') narx_izoh_kir,
         nullif(btrim(coalesce(x->>'izoh','')),'') izoh,
         -- T2-FAKT-F2-RS-001: «Fakt = F2» qatorma-qator nusxa — manba F2 akt qatori va uning aynan summasi
         -- (faqat t2_fakt_yoz_v2 manbadan to'ldiradi; boshqa chaqiruvchilar bu kalitlarni yubormaydi).
         nullif(x->>'manba_akt_qator_id','')::bigint manba_akt_qator_id_kir,
         case when x ? 'summa_aynan' then t2_son(x->>'summa_aynan') end summa_aynan_kir
  from jsonb_array_elements(p_qatorlar) x;

  if exists (select 1 from _kir k left join t2_qator q
             on q.id=k.qator_id and q.obyekt_id=p_obyekt_id where q.id is null) then
    return jsonb_build_object('ok',false,'sabab','qator',
      'xabar','Ba''zi qatorlar bu obyektga tegishli emas',
      'qatorlar',(select jsonb_agg(k.qator_id) from _kir k left join t2_qator q
                  on q.id=k.qator_id and q.obyekt_id=p_obyekt_id where q.id is null));
  end if;
  if exists (select 1 from _kir where hajm is null) then
    return jsonb_build_object('ok',false,'sabab','hajm',
      'xabar','Ba''zi qatorlarda hajm son emas',
      'qatorlar',(select jsonb_agg(qator_id) from _kir where hajm is null));
  end if;

  select jsonb_agg(jsonb_build_object('qator_id',t.qator_id,'nom',t.nom,
           'bor',t.bor,'qoshilmoqda',t.qosh,'chegara',t.chegara))
    into v_buzilish
  from (select k.qator_id, h.nom,
               case when p_tur='fakt' then h.fakt_hajm else h.f2_hajm end bor,
               k.hajm qosh,
               case when p_tur='fakt' then h.smeta_hajm else h.fakt_hajm end chegara
        from _kir k join t2_qator_holat h on h.id=k.qator_id and h.obyekt_id=p_obyekt_id) t
  where t.chegara is not null
    and (abs(t.bor+t.qosh) > abs(t.chegara)+0.000001 or (t.bor+t.qosh)*t.chegara < 0);

  v_ogoh_soni := coalesce(jsonb_array_length(v_buzilish), 0);

  begin
    insert into t2_akt (obyekt_id,kompaniya_id,tur,raqam,oy,holat,operation_id,manba,kim,revision_id)
    values (p_obyekt_id,v_komp,p_tur,p_raqam,date_trunc('month',p_oy)::date,
            'qoralama',p_operation_id,p_manba,p_kim,v_rev)
    returning id into v_akt_id;
  exception when unique_violation then
    -- Zaxira: agar poyga baribir bo'lsa va to'qnashuv operation_id bo'yicha bo'lsa — saqlangan natijani qaytaramiz.
    if p_operation_id is not null then
      select id into v_bor from t2_akt where operation_id = p_operation_id;
      if found then
        return jsonb_build_object('ok',true,'takror',true,'akt_id',v_bor,
          'izoh','Bu operatsiya allaqachon bajarilgan — yangi hujjat yaratilmadi.');
      end if;
    end if;
    raise;
  end;

  insert into t2_akt_qator (akt_id,qator_id,obyekt_id,kompaniya_id,hajm,narx,izoh,
                            baseline_narx,baseline_summa,actual_narx,narx_manba,narx_manba_id,narx_izoh,revision_id,
                            manba_akt_qator_id,certified_amount)
  select v_akt_id,k.qator_id,p_obyekt_id,v_komp,k.hajm,
         case when k.narx_yoq then null else coalesce(k.narx_kir,q.narx) end,
         k.izoh,
         q.narx,
         case when k.hajm is not null and q.narx is not null then k.hajm * q.narx end,
         k.actual_kir,
         coalesce(k.narx_manba_kir,
                  case when k.actual_kir is not null then 'qol_nomalum'
                       when k.narx_yoq then 'smeta'
                       when k.narx_kir is not null and q.narx is not null and k.narx_kir <> q.narx then 'qol_nomalum'
                       else 'smeta' end),
         k.narx_manba_id_kir,
         k.narx_izoh_kir,
         v_rev,
         k.manba_akt_qator_id_kir,
         case when k.manba_akt_qator_id_kir is not null then k.summa_aynan_kir end
  from _kir k join t2_qator q on q.id=k.qator_id;

  select count(*),count(*) filter (where summa is null),sum(summa)
    into v_soni,v_narxsiz,v_jami from t2_akt_qator where akt_id=v_akt_id;
  update t2_akt set hujjat_jami=v_jami where id=v_akt_id;

  if v_ogoh_soni > 0 then
    v_izoh := v_ogoh_soni || ' qatorda ' ||
              case when p_tur='fakt' then 'FAKT smetadan' else 'Ф2 FAKTdan' end ||
              ' oshadi — tekshiring';
    update t2_akt set izoh = coalesce(izoh||' | ','') || v_izoh where id = v_akt_id;
  end if;

  return jsonb_build_object('ok',true,'takror',false,'akt_id',v_akt_id,'tur',p_tur,
    'holat','qoralama','oy',to_char(date_trunc('month',p_oy),'YYYY-MM'),'revision_id',v_rev,
    'qator_soni',v_soni,'narxsiz',v_narxsiz,'jami',v_jami,
    'toliq',(v_narxsiz=0),
    'ogohlantirish',v_buzilish,
    'ogohlantirish_soni',v_ogoh_soni,
    'izoh', trim(both ' |' from
      case when v_narxsiz>0 then v_narxsiz||' qatorda narx yo''q — JAMI TO''LIQ EMAS.' else '' end
      || case when v_ogoh_soni>0 then ' | '||v_izoh else '' end
      || case when v_narxsiz=0 and v_ogoh_soni=0 then 'Barcha qator narxlangan, ogohlantirish yo''q.' else '' end));
end $function$;

comment on function public._t2_akt_tasdiqlash_yadro_v1(bigint, integer, text, uuid) is
  'versiya: tarix - akt qatorlari id bo''yicha. F-2 chegarasi: tasdiqlangan hajm + shu aktning hajmi faktdan oshmaydi; qatorlar id tartibida qulflanadi.';
comment on function public.t2_akt_yarat(bigint, text, date, jsonb, text, uuid, text, text, boolean) is
  'Ф2/ФАКТ hujjati yaratadi. Invariant (f2<=fakt<=smeta) buzilsa TO''SMAYDI — hujjat yoziladi va `ogohlantirish` qaytadi (foydalanuvchi qarori 2026-08-28). versiya: tarix - akt qatorlari id bo''yicha yoziladi. Bir xil operation_id takror kelsa, saqlangan akt qaytadi.';
commit;
