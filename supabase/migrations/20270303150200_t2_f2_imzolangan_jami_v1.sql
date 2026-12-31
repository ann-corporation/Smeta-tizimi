-- 20270303150200_t2_f2_imzolangan_jami_v1: tasdiqlangan F-2 imzolangan hujjat jamisini ushlaydi (egasi 2026-12-31: imzolangan qog'ozdagi raqam to'g'ri).
--
-- Sabab: F-2 jamisi har o'qilganda akt qatorlari x smeta qatorining HOZIRGI kategoriyasi va HOZIRGI svod belgisi x foizdan yig'iladi. Foizni muzlatish (20270303150100)
-- keyin qo'yilgan svod belgisi, kategoriyasiz qator yoki hujjatdagi alohida shartdan himoya qilmaydi, shuning uchun ayrim eski F-2 imzolanganidan boshqa summa ko'rsatadi.
-- Endi aktga imzolangan jami yoziladi va hamma joyda shu olinadi. Hisob formulasi o'zgarmaydi: belgisiz akt natijasi AYNAN avvalgi.
-- Bu fayl hech bir aktni o'zgartirmaydi: tiklash 3-banddagi funksiya bilan, egasining alohida «ha» sidan keyin. Talab: 20270303150100.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '300s';

-- 1) Belgi: t2_akt_podval.tekshiruv.imzo = {ustamasiz, manba}; summalar mavjud hujjat_itogo4 / hujjat_nds / hujjat_vsego ustunlarida. Yangi ustun yo'q.
--    Imzolangan jami faqat qatorlar o'sha paytdagidek bo'lsa olinadi (to'g'ridan-to'g'ri xarajat 5 tiyin aniqlikda bir xil). Shu shart qisman stornoni ham ajratadi:
--    to'liq storno imzolangan summani aynan qaytaradi, qisman storno esa avvalgidek o'z qatorlari va foizidan hisoblanadi.
create or replace function public._t2_f2_imzo_v1(p_paket jsonb, p_tekshiruv jsonb, p_ishora smallint, p_itogo4 numeric, p_nds numeric, p_vsego numeric)
returns jsonb language sql immutable set search_path = public, pg_temp as $f$
  select case when p_paket is null or jsonb_typeof(p_tekshiruv->'imzo') is distinct from 'object' or p_itogo4 is null or p_nds is null or p_vsego is null
                   or abs((p_paket->>'ustamasiz')::numeric - p_ishora * (p_tekshiruv->'imzo'->>'ustamasiz')::numeric) is null
                   or abs((p_paket->>'ustamasiz')::numeric - p_ishora * (p_tekshiruv->'imzo'->>'ustamasiz')::numeric) > 0.05 then p_paket
              else p_paket || jsonb_build_object('qqs_bilan', p_vsego, 'qqs', p_nds, 'ustamali', p_itogo4,
                     'ustama', coalesce(p_paket->'ustama', '{}'::jsonb) || jsonb_build_object('itogo4', p_itogo4, 'nds', p_nds, 'vsego', p_vsego)) end;
$f$;
revoke all on function public._t2_f2_imzo_v1(jsonb, jsonb, smallint, numeric, numeric, numeric) from public, anon, authenticated;

-- 2) Tahlil yig'indilari kategoriya jamisidan hisoblanadi: imzolangan aktlarning farqi (imzolangan minus hisoblangan) jamiga qo'shiladi.
create or replace function public._t2_f2_imzo_farq_v1(p_obyekt_id bigint, p_h jsonb, p_dan date, p_gacha date, p_kk text, p_faqat_resurs boolean)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare g record; v_h jsonb := p_h; v_c jsonb; v_p jsonb; h jsonb;
begin
  if p_kk is not null or p_h is null then return p_h; end if;
  for g in select p.* from public.t2_akt_podval p join public.t2_akt a on a.id = p.akt_id
            where a.obyekt_id = p_obyekt_id and a.tur = 'f2' and a.holat = 'tasdiqlangan' and (p_dan is null or a.oy >= p_dan) and (p_gacha is null or a.oy <= p_gacha) and p.tekshiruv ? 'imzo' loop
    select public._t2_summa_paket_hisob_v1(x.agg, g.nk) into v_p from public._t2_summa_agg_v1(array[p_obyekt_id], 'aktlar', array[g.akt_id], null, null, 'bor', g.blok) x;
    if v_p is null or public._t2_f2_imzo_v1(v_p, g.tekshiruv, g.ishora, g.hujjat_itogo4, g.hujjat_nds, g.hujjat_vsego)->'qqs_bilan' is distinct from to_jsonb(g.hujjat_vsego) then continue; end if;
    select jsonb_build_object('chel', coalesce(sum(x.s) filter (where x.kat = 'ЧЕЛ'), 0), 'mash', coalesce(sum(x.s) filter (where x.kat = 'МАШ'), 0),
             'mat', coalesce(sum(x.s) filter (where x.kat in ('МАТ', 'М/К', 'КАБ', 'БЕЗСКЛАД')), 0), 'ob', coalesce(sum(x.s) filter (where x.kat = 'ОБ'), 0),
             'mk', coalesce(sum(x.s) filter (where x.kat = 'М/К'), 0), 'kab', coalesce(sum(x.s) filter (where x.kat = 'КАБ'), 0), 'bez', coalesce(sum(x.s) filter (where x.kat = 'БЕЗСКЛАД'), 0)) into v_c
      from (select coalesce(aq.certified_amount, aq.summa) as s, q.kat from public.t2_akt_qator aq
              join public.t2_qator q on q.id = aq.qator_id and q.obyekt_id = p_obyekt_id and (not p_faqat_resurs or q.tur in ('rs', 'mat', 'ob'))
             where aq.akt_id = g.akt_id and coalesce(aq.raw_snapshot->>'stornoOf', '') = g.blok) x;
    h := public.t2_nakrutka_hisobla_v1(v_c, g.nk);
    v_h := v_h || jsonb_build_object('itogo4', (v_h->>'itogo4')::numeric + g.hujjat_itogo4 - (h->>'itogo4')::numeric,
                                     'nds', (v_h->>'nds')::numeric + g.hujjat_nds - (h->>'nds')::numeric, 'vsego', (v_h->>'vsego')::numeric + g.hujjat_vsego - (h->>'vsego')::numeric);
  end loop;
  return v_h;
end $f$;
revoke all on function public._t2_f2_imzo_farq_v1(bigint, jsonb, date, date, text, boolean) from public, anon, authenticated;
comment on function public._t2_f2_imzo_farq_v1(bigint, jsonb, date, date, text, boolean) is 'versiya: tarix (tasdiqlangan F-2 qatorlari t2_akt_qator orqali: almashtirilgan smeta qatori ham hisobda qoladi).';

-- 3) Muhr yordamchilari. Hammasi ichki funksiya, tashqaridan chaqirilmaydi.
create or replace function public._t2_f2_blok_paket_v1(p_akt_id bigint, p_blok text) returns jsonb language sql stable security definer set search_path = public, pg_temp as $f$
  select public._t2_f2_imzo_v1(public._t2_summa_paket_hisob_v1(x.agg, p.nk), p.tekshiruv, p.ishora, p.hujjat_itogo4, p.hujjat_nds, p.hujjat_vsego)
    from public.t2_akt_podval p join public.t2_akt a on a.id = p.akt_id cross join lateral public._t2_summa_agg_v1(array[a.obyekt_id], 'aktlar', array[a.id], null, null, 'bor', p.blok) x
   where p.akt_id = p_akt_id and p.blok = p_blok;
$f$;
revoke all on function public._t2_f2_blok_paket_v1(bigint, text) from public, anon, authenticated;

-- F-2 ning o'z qatorlari to'liq qaytarilganmi (p_akt_id berilsa: shu bitta storno bloki bilan, berilmasa: hamma tasdiqlangan stornolari birga).
create or replace function public._t2_f2_qaytim_toliq_v1(p_manba bigint, p_akt_id bigint default null, p_blok text default null) returns boolean language sql stable security definer set search_path = public, pg_temp as $f$
  select exists (select 1 from public.t2_akt_qator q where q.akt_id = p_manba and coalesce(q.raw_snapshot->>'stornoOf', '') = '')
     and not exists (select 1 from (select q.qator_id, sum(coalesce(q.certified_amount, q.summa)) s from public.t2_akt_qator q where q.akt_id = p_manba and coalesce(q.raw_snapshot->>'stornoOf', '') = '' group by 1) m
                       full join (select k.qator_id, sum(k.summa) s from public._t2_f2_qaytim_v1(p_manba) k where p_akt_id is null or (k.akt_id, k.blok) = (p_akt_id, p_blok) group by 1) t using (qator_id)
                      where abs(coalesce(m.s, 0) + coalesce(t.s, 0)) > 0.005);
$f$;
revoke all on function public._t2_f2_qaytim_toliq_v1(bigint, bigint, text) from public, anon, authenticated;
comment on function public._t2_f2_qaytim_toliq_v1(bigint, bigint, text) is 'versiya: tarix (tasdiqlangan F-2 qatorlari t2_akt_qator orqali).';

-- Blokka jamini yozish. Hujjatdan o'qilgan asl jamilar bo'lsa `tekshiruv.hujjat_asl` da saqlanadi.
create or replace function public._t2_f2_muhr_yoz_v1(p_akt_id bigint, p_blok text, p_itogo4 numeric, p_nds numeric, p_vsego numeric, p_manba text) returns void language sql security definer set search_path = public, pg_temp as $f$
  update public.t2_akt_podval p set hujjat_itogo4 = p_itogo4, hujjat_nds = p_nds, hujjat_vsego = p_vsego, versiya = p.versiya + 1, yangilandi = now(),
         tekshiruv = (p.tekshiruv - 'toldirildi') || jsonb_build_object('imzo', jsonb_build_object('ustamasiz', p.ishora * (public._t2_f2_blok_paket_v1(p_akt_id, p_blok)->>'ustamasiz')::numeric, 'manba', p_manba))
           || case when p.tekshiruv ? 'imzo' or p.tekshiruv ? 'hujjat_asl' or coalesce(p.hujjat_itogo4, p.hujjat_nds, p.hujjat_vsego) is null then '{}'::jsonb
                   else jsonb_build_object('hujjat_asl', jsonb_build_object('itogo4', p.hujjat_itogo4, 'nds', p.hujjat_nds, 'vsego', p.hujjat_vsego)) end
   where p.akt_id = p_akt_id and p.blok = p_blok;
$f$;
revoke all on function public._t2_f2_muhr_yoz_v1(bigint, text, numeric, numeric, numeric, text) from public, anon, authenticated;

-- Muhrlangan F-2 ning storno bloki: bir o'zi to'liq qaytarsa aynan teskarisi; boshqa stornolar bilan birga to'liq qaytarsa qolgani (hammasi birga nol). Aks holda foizdan, muhrsiz.
create or replace function public._t2_f2_storno_muhr_v1(p_manba bigint, p_akt_id bigint, p_blok text) returns boolean language plpgsql security definer set search_path = public, pg_temp as $f$
declare s public.t2_akt_podval%rowtype; v_4 numeric(20,2) := 0; v_n numeric(20,2) := 0; v_v numeric(20,2) := 0;
begin
  select * into s from public.t2_akt_podval p where p.akt_id = p_manba and p.blok = '' and p.tekshiruv ? 'imzo' and p.hujjat_itogo4 is not null and p.hujjat_nds is not null and p.hujjat_vsego is not null;
  if not found then return false; end if;
  if not public._t2_f2_qaytim_toliq_v1(p_manba, p_akt_id, p_blok) then
    if not public._t2_f2_qaytim_toliq_v1(p_manba) then return false; end if;
    select sum((x.p->>'ustamali')::numeric), sum((x.p->>'qqs')::numeric), sum((x.p->>'qqs_bilan')::numeric) into v_4, v_n, v_v
      from (select distinct k.akt_id, k.blok from public._t2_f2_qaytim_v1(p_manba) k where (k.akt_id, k.blok) <> (p_akt_id, p_blok)) b cross join lateral (select public._t2_f2_blok_paket_v1(b.akt_id, b.blok) as p) x;
    if v_4 is null or v_n is null or v_v is null then return false; end if;
  end if;
  perform public._t2_f2_muhr_yoz_v1(p_akt_id, p_blok, -(s.hujjat_itogo4 + v_4), -(s.hujjat_nds + v_n), -(s.hujjat_vsego + v_v), coalesce(s.tekshiruv->'imzo'->>'manba', 'storno'));
  return true;
end $f$;
revoke all on function public._t2_f2_storno_muhr_v1(bigint, bigint, text) from public, anon, authenticated;

-- 4) To'liq qaytarilgan F-2 dagi qator yana ochiladi: avval F-2 va stornolarining hozirgi jamilari muhrlanadi, shuning uchun keyingi o'zgarish ularning summasiga tegmaydi.
--    Bitta bo'lsa ham qaytarilmagan F-2 da puli bor qator yopiq qoladi. Resurssiz ishga bola qo'shish (p_ochilsin = false) ochilmaydi: u to'g'ridan-to'g'ri xarajatni o'zgartiradi.
create or replace function public._t2_f2_himoya_tosiq_v1(p_qator_id bigint, p_ochilsin boolean) returns text language plpgsql security definer set search_path = public, pg_temp as $f$
declare r record; v_b jsonb := '[]'::jsonb; v_p jsonb;
begin
  for r in with recursive t as (select p_qator_id as id union select q.id from public.t2_qator q join t on q.ota_id = t.id)
    select a.id as akt_id, b.blok, case when b.blok ~ '^[1-9][0-9]{0,17}$' then b.blok::bigint when a.correction_of_akt_id is not null and exists (select 1 from public._t2_f2_qaytim_v1(a.correction_of_akt_id) k where k.akt_id = a.id) then a.correction_of_akt_id else a.id end as manba,
           min(left(coalesce(nullif(btrim(x.nom), ''), '#' || x.id), 120) || ' (F-2 № ' || coalesce(nullif(a.raqam, ''), '#' || a.id) || ')') as nom
      from t join public.t2_qator x on x.id = t.id join public.t2_akt_qator aq on aq.qator_id = t.id and coalesce(aq.certified_amount, aq.summa, 0) <> 0
      join public.t2_akt a on a.id = aq.akt_id and a.tur = 'f2' and a.holat = 'tasdiqlangan' cross join lateral (select coalesce(aq.raw_snapshot->>'stornoOf', '') as blok) b
     where public._t2_f2_himoyada_v1(a.id) group by a.id, b.blok loop
    if not p_ochilsin or not public._t2_f2_qaytim_toliq_v1(r.manba) then return r.nom; end if;
    v_b := v_b || jsonb_build_object('a', r.akt_id, 'b', r.blok);
  end loop;
  for r in select (e->>'a')::bigint as akt_id, e->>'b' as blok from jsonb_array_elements(v_b) e loop
    v_p := public._t2_f2_blok_paket_v1(r.akt_id, r.blok);
    if v_p is null or v_p->>'qqs_bilan' is null then return 'F-2 #' || r.akt_id; end if; -- jamisi noma'lum: muhrlab bo'lmaydi, ochilmaydi
    if not exists (select 1 from public.t2_akt_podval p where p.akt_id = r.akt_id and p.blok = r.blok and p.tekshiruv ? 'imzo' and p.hujjat_vsego = (v_p->>'qqs_bilan')::numeric) then
      perform public._t2_f2_muhr_yoz_v1(r.akt_id, r.blok, (v_p->>'ustamali')::numeric, (v_p->>'qqs')::numeric, (v_p->>'qqs_bilan')::numeric, 'qaytarilgan');
    end if;
  end loop;
  return null;
end $f$;
revoke all on function public._t2_f2_himoya_tosiq_v1(bigint, boolean) from public, anon, authenticated;
comment on function public._t2_f2_himoya_tosiq_v1(bigint, boolean) is 'versiya: tarix (F-2 dagi qator qaysi versiyada bo''lsa ham himoyalanadi).';

-- 5) Tiklash: egasi «reestrdagi raqam imzolangan» degan F-2 lar. Summa reestrning qo'lda yozilgan qatoridan olinadi, uning to'liq stornolari ham teskari summada muhrlanadi. Smeta va akt qatorlariga tegilmaydi.
--      ko'rish:  select _t2_f2_imzo_tikla_v1(array[<akt id>, ...]);
--      yozish (faqat egasining alohida «ha» sidan keyin; reestr keyin o'zgargan bo'lsa boshqa raqam yozilib ketmasin deb egasi tasdiqlagan summa qayta beriladi):
--        select _t2_f2_imzo_tikla_v1(array[<akt id>], true, '{"kim": "<kim yurgizdi>", "summa": {"<akt id>": <QQS bilan>}, "tuzatuvchi": [<tuzatuvchi F-2 bo'lsa uning id si>]}');
create or replace function public._t2_f2_imzo_tikla_v1(p_akt_ids bigint[], p_yoz boolean default false, p_tasdiq jsonb default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_id bigint; v_a public.t2_akt%rowtype; v_j record; v_o jsonb; v_k jsonb; v_siz numeric(20,2); v_bilan numeric(20,2); v_nds numeric(20,2); v_s record; v_so jsonb; v_st jsonb; v_natija jsonb := '[]'::jsonb; v_rad jsonb := '[]'::jsonb; v_sabab text; v_bir jsonb; v_ush jsonb; v_yakka boolean; v_birga boolean; v_m boolean;
begin
  p_yoz := coalesce(p_yoz, false);
  if p_yoz and (nullif(btrim(p_tasdiq->>'kim'), '') is null or jsonb_typeof(p_tasdiq->'summa') is distinct from 'object') then raise exception 'IMZO_TASDIQ_KERAK: kim va summa'; end if;
  foreach v_id in array coalesce((select array_agg(distinct x order by x) from unnest(p_akt_ids) x), '{}') loop
    v_sabab := null; v_st := '[]'::jsonb; v_o := null; v_ush := '[]'::jsonb; v_yakka := false;
    select * into v_a from public.t2_akt where id = v_id for update;
    if not found or v_a.tur <> 'f2' or v_a.holat <> 'tasdiqlangan' or v_a.obyekt_id is null then v_sabab := 'TASDIQLANGAN_F2_EMAS';
    elsif exists (select 1 from public.t2_akt_qator q where q.akt_id = v_id and coalesce(q.raw_snapshot->>'stornoOf', '') <> '') then v_sabab := 'ICHIDA_STORNO_BOR';
    elsif exists (select 1 from public.t2_tomon_taqdim q where q.manba_jadval = 't2_akt' and q.manba_id = v_id and q.holat = 'qabul') then v_sabab := 'BUYURTMACHI_QABUL_QILGAN';
    elsif exists (select 1 from public.t2_tomon_taqdim q where q.manba_jadval = 't2_akt' and q.holat = 'qabul' and q.manba_id in (select k.akt_id from public._t2_f2_qaytim_v1(v_id) k)) then v_sabab := 'STORNOSINI_BUYURTMACHI_QABUL_QILGAN';
    else
      select j.qqssiz, j.qqs_bilan into v_j from public.t2_f2_reestr_jami j where j.akt_id = v_id and j.holat = 'faol' and coalesce(j.kim, '') not like 'avto:%' limit 1;
      if not found or v_j.qqssiz is null or v_j.qqs_bilan is null then v_sabab := 'REESTRDA_QOLDA_YOZILGAN_IKKI_JAMI_YOQ';
      else
        select x.paket into v_o from public._t2_summa_paket_v1(array[v_a.obyekt_id], 'aktlar', array[v_id]) x;
        v_siz := v_j.qqssiz; v_bilan := v_j.qqs_bilan; v_nds := v_bilan - v_siz; -- saqlash aniqligi hujjat_* ustunlari bilan bir xil
        if v_o is null or (v_o->>'ustamasiz') is null then v_sabab := 'HOZIRGI_SUMMA_NOMALUM';
        elsif abs(v_bilan - (public._t2_summa_paket_hisob_v1(jsonb_build_object('ustamasiz', v_siz), jsonb_build_object('НДС', v_o->'qqs_foiz'))->>'qqs_bilan')::numeric) > 1 then v_sabab := 'REESTR_QQS_MOS_EMAS';
        elsif p_yoz and v_bilan is distinct from (p_tasdiq->'summa'->>v_id::text)::numeric then v_sabab := 'TASDIQLANGAN_SUMMA_MOS_EMAS';
        -- Tuzatuvchi F-2 ga asl aktning reestr qatori ko'chgan bo'lishi mumkin (hajmi boshqa, summasi eski): alohida ko'rsatib tasdiqlanadi.
        elsif p_yoz and v_a.correction_of_akt_id is not null and not coalesce(p_tasdiq->'tuzatuvchi' @> to_jsonb(v_id), false) then v_sabab := 'TUZATUVCHI_F2_ALOHIDA_TASDIQ'; end if;
      end if;
    end if;
    if v_sabab is not null then v_rad := v_rad || jsonb_build_object('akt_id', v_id, 'sabab', v_sabab); continue; end if;
    begin
      for v_s in select k.akt_id as id, k.blok, public._t2_f2_qaytim_toliq_v1(v_id, k.akt_id, k.blok) as toliq from (select distinct akt_id, blok from public._t2_f2_qaytim_v1(v_id)) k order by 1 loop
        select x.paket into v_so from public._t2_summa_paket_v1(array[v_a.obyekt_id], 'aktlar', array[v_s.id]) x;
        v_ush := v_ush || jsonb_build_object('id', v_s.id, 'blok', v_s.blok, 'toliq', v_s.toliq, 'oldin', v_so->'qqs_bilan'); v_yakka := v_yakka or v_s.toliq;
      end loop;
      perform public._t2_akt_podval_muzlat_v1(v_id, true);
      perform public._t2_f2_muhr_yoz_v1(v_id, '', v_siz, v_nds, v_bilan, 'reestr');
      -- Bir necha qisman storno birga to'liq qaytargan bo'lsa qoldiq oxirgisiga tushadi: F-2 va stornolari birga aynan nol.
      v_birga := not v_yakka and public._t2_f2_qaytim_toliq_v1(v_id);
      if v_birga then perform public._t2_akt_podval_muzlat_v1((e->>'id')::bigint, true) from jsonb_array_elements(v_ush) e; end if;
      for v_s in select (e->>'id')::bigint as id, e->>'blok' as blok, (e->>'toliq')::boolean as toliq, e->'oldin' as oldin, n = jsonb_array_length(v_ush) as oxirgi from jsonb_array_elements(v_ush) with ordinality z(e, n) loop
        v_m := false;
        if v_s.toliq or (v_s.oxirgi and v_birga) then perform public._t2_akt_podval_muzlat_v1(v_s.id, true); v_m := public._t2_f2_storno_muhr_v1(v_id, v_s.id, v_s.blok); end if;
        if not v_m then v_st := v_st || jsonb_build_object('akt_id', v_s.id, 'toliq', false); continue; end if;
        select x.paket into v_so from public._t2_summa_paket_v1(array[v_a.obyekt_id], 'aktlar', array[v_s.id]) x;
        v_st := v_st || jsonb_build_object('akt_id', v_s.id, 'toliq', true, 'oldin', v_s.oldin, 'keyin', v_so->'qqs_bilan');
      end loop;
      select x.paket into v_k from public._t2_summa_paket_v1(array[v_a.obyekt_id], 'aktlar', array[v_id]) x;
      v_bir := jsonb_build_object('akt_id', v_id, 'oldin', v_o->'qqs_bilan', 'keyin', v_k->'qqs_bilan', 'reestrda', v_bilan, 'ustamasiz', v_o->'ustamasiz', 'tuzatuvchi_asli', v_a.correction_of_akt_id, 'storno', v_st,
        -- Hali tasdiqlanmagan stornolar: tasdiqlanganda manbadagi yangi jamini o'zi oladi, faqat xabar uchun.
        'qoralama_storno', coalesce((select jsonb_agg(distinct d.id) from public.t2_akt d join public.t2_akt_qator q on q.akt_id = d.id and q.raw_snapshot->>'stornoOf' = v_id::text where d.obyekt_id = v_a.obyekt_id and d.holat = 'qoralama'), '[]'::jsonb));
      if (v_k->>'qqs_bilan')::numeric is distinct from v_bilan or (v_k->>'ustamali')::numeric is distinct from v_siz then raise exception 'IMZO_MOS_EMAS %', v_bir; end if;
      if not p_yoz then raise exception 'IMZO_KORISH'; end if;
      perform public.t2_audit_yoz(v_a.kompaniya_id, 'f2_imzo_tikla', 'f2', v_a.obyekt_id, (v_bir || jsonb_build_object('baza_foydalanuvchisi', session_user))::text, 'egasi:' || left(btrim(p_tasdiq->>'kim'), 80), null);
    exception when raise_exception then
      if sqlerrm <> 'IMZO_KORISH' then v_rad := v_rad || jsonb_build_object('akt_id', v_id, 'sabab', left(sqlerrm, 300)); continue; end if;
    end;
    v_natija := v_natija || v_bir;
  end loop;
  return jsonb_build_object('ok', jsonb_array_length(v_rad) = 0, 'yozildi', p_yoz, 'aktlar', v_natija, 'rad', v_rad);
end $f$;
revoke all on function public._t2_f2_imzo_tikla_v1(bigint[], boolean, jsonb) from public, anon, authenticated;

create or replace function pg_temp.imzo_yama(p_fn text, p_juft text[]) returns void language plpgsql as $y$
declare v_fn oid; d text; i integer;
begin
  if position('(' in p_fn) > 0 then v_fn := to_regprocedure(p_fn); else v_fn := to_regproc(p_fn); end if;
  if v_fn is null then raise exception 'F2_IMZO_DRIFT: % topilmadi (yoki bir nechta)', p_fn; end if;
  d := replace(pg_get_functiondef(v_fn), chr(13), '');
  for i in 1 .. array_length(p_juft, 1) loop
    if position(p_juft[i][2] in d) > 0 and (position(p_juft[i][1] in p_juft[i][2]) > 0 or position(p_juft[i][1] in d) = 0) then continue; end if; -- allaqachon shu holatda
    if (length(d) - length(replace(d, p_juft[i][1], ''))) <> length(p_juft[i][1]) then
      raise exception 'F2_IMZO_DRIFT: % - langar bitta emas: %', p_fn, left(p_juft[i][1], 120);
    end if;
    d := replace(d, p_juft[i][1], p_juft[i][2]);
  end loop;
  execute d;
end $y$;

-- Yagona hisob: o'z podvali bor (akt, blok) da imzolangan jami bo'lsa shu olinadi. Bitta joy: panel, reestr, F-3, qarz, buyurtmachi va kesh shu paketdan o'qiydi.
select pg_temp.imzo_yama('public._t2_summa_paket_v1(bigint[],text,bigint[],date,date,jsonb)', array[
  array[$eski$select ap.obyekt_id, ap.akt_id, ap.blok, public._t2_summa_paket_hisob_v1(g.agg, ap.nk) as paket$eski$, $yangi$select ap.obyekt_id, ap.akt_id, ap.blok, public._t2_f2_imzo_v1(public._t2_summa_paket_hisob_v1(g.agg, ap.nk), ap.tekshiruv, ap.ishora, ap.hujjat_itogo4, ap.hujjat_nds, ap.hujjat_vsego) as paket$yangi$],
  array[$eski$from (select p.akt_id, p.blok, p.nk, a.obyekt_id$eski$, $yangi$from (select p.akt_id, p.blok, p.nk, p.tekshiruv, p.ishora, p.hujjat_itogo4, p.hujjat_nds, p.hujjat_vsego, a.obyekt_id$yangi$]]);

-- Moliya va pul tahlili jamisi ham imzolangan summadan. Kategoriya kesimi (p_kk) o'zgarmaydi: imzolangan hujjat farqi biror kategoriyaga tegishli emas.
select pg_temp.imzo_yama('public._t2_f2_ustama_aktlar_v1(bigint,jsonb,jsonb,date,date,text,boolean)', array[
  array[$eski$if v_a is null then return public.t2_nakrutka_hisobla_v1(p_cats, p_nk); end if;$eski$, $yangi$if v_a is null then return public._t2_f2_imzo_farq_v1(p_obyekt_id, public.t2_nakrutka_hisobla_v1(p_cats, p_nk), p_dan, p_gacha, p_kk, p_faqat_resurs); end if;$yangi$],
  array[$eski$if v_jam is null then return v_h; end if;
  return (select jsonb_object_agg(e.key, e.value::numeric + coalesce((v_h->>e.key)::numeric, 0)) from jsonb_each_text(v_jam) e);$eski$, $yangi$if v_jam is null then return public._t2_f2_imzo_farq_v1(p_obyekt_id, v_h, p_dan, p_gacha, p_kk, p_faqat_resurs); end if;
  return public._t2_f2_imzo_farq_v1(p_obyekt_id, (select jsonb_object_agg(e.key, e.value::numeric + coalesce((v_h->>e.key)::numeric, 0)) from jsonb_each_text(v_jam) e), p_dan, p_gacha, p_kk, p_faqat_resurs);$yangi$]]);

-- Storno tasdiqlanganda: manba F-2 da imzolangan jami bo'lsa, to'liq storno uning teskarisini, hammasini tugatadigan oxirgi qisman storno esa aynan qolganini oladi.
select pg_temp.imzo_yama('public._t2_akt_podval_muzlat_v1(bigint,boolean)', array[
  array[$eski$    v_n := v_n + 1;$eski$, $yangi$    if r.blok <> '' and not p_toldirish then perform public._t2_f2_storno_muhr_v1(v_src, p_akt_id, r.blok); end if;
    v_n := v_n + 1;$yangi$]]);

-- «Raqam qayerdan» izohi: imzolangan jami ishlatilganini aytadi.
select pg_temp.imzo_yama('public.t2_raqam_hisob_izoh_v1', array[
  array[$eski$      'izoh', case when (v_pk->>'ustamali') is not null and abs(v_kutilgan - (v_pk->>'ustamali')::numeric) > 0.05
$eski$, $yangi$      'izoh', case when v_pv.tekshiruv ? 'imzo' then 'Jami imzolangan hujjatdan olingan: qatorlardan qo''lda yig''indi undan farq qilishi mumkin.'
                   when (v_pk->>'ustamali') is not null and abs(v_kutilgan - (v_pk->>'ustamali')::numeric) > 0.05
$yangi$]]);

notify pgrst, 'reload schema';
commit;
