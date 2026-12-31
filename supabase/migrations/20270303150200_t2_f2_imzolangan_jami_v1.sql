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

-- 3) Tiklash: egasi «reestrdagi raqam imzolangan» degan F-2 lar. Summa kiritilmaydi, reestrning qo'lda yozilgan qatoridan olinadi. Uning to'liq stornolari ham teskari
--    summada muhrlanadi. p_yoz = false (sukut): faqat ko'rsatadi, bazada hech narsa o'zgarmaydi. Smeta va akt qatorlariga umuman tegilmaydi.
--      ko'rish:  select _t2_f2_imzo_tikla_v1(array[<akt id>, ...]);       yozish (egasining alohida «ha» sidan keyin):  select _t2_f2_imzo_tikla_v1(array[<akt id>, ...], true);
create or replace function public._t2_f2_imzo_tikla_v1(p_akt_ids bigint[], p_yoz boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_id bigint; v_a public.t2_akt%rowtype; v_j record; v_o jsonb; v_k jsonb; v_siz numeric(20,2); v_bilan numeric(20,2); v_nds numeric(20,2); v_s record; v_so jsonb; v_st jsonb; v_natija jsonb := '[]'::jsonb; v_rad jsonb := '[]'::jsonb; v_sabab text; v_bir jsonb; v_ush jsonb;
begin
  foreach v_id in array coalesce((select array_agg(distinct x order by x) from unnest(p_akt_ids) x), '{}') loop
    v_sabab := null; v_st := '[]'::jsonb; v_o := null; v_ush := '[]'::jsonb;
    select * into v_a from public.t2_akt where id = v_id for update;
    if not found or v_a.tur <> 'f2' or v_a.holat <> 'tasdiqlangan' or v_a.obyekt_id is null then v_sabab := 'TASDIQLANGAN_F2_EMAS';
    elsif exists (select 1 from public.t2_akt_qator q where q.akt_id = v_id and coalesce(q.raw_snapshot->>'stornoOf', '') <> '') then v_sabab := 'ICHIDA_STORNO_BOR';
    elsif exists (select 1 from public.t2_tomon_taqdim q where q.manba_jadval = 't2_akt' and q.manba_id = v_id and q.holat = 'qabul') then v_sabab := 'BUYURTMACHI_QABUL_QILGAN';
    else
      select j.qqssiz, j.qqs_bilan into v_j from public.t2_f2_reestr_jami j where j.akt_id = v_id and j.holat = 'faol' and coalesce(j.kim, '') not like 'avto:%' limit 1;
      if not found or v_j.qqssiz is null or v_j.qqs_bilan is null then v_sabab := 'REESTRDA_QOLDA_YOZILGAN_IKKI_JAMI_YOQ';
      else
        select x.paket into v_o from public._t2_summa_paket_v1(array[v_a.obyekt_id], 'aktlar', array[v_id]) x;
        v_siz := v_j.qqssiz; v_bilan := v_j.qqs_bilan; v_nds := v_bilan - v_siz; -- saqlash aniqligi hujjat_* ustunlari bilan bir xil
        if v_o is null or (v_o->>'ustamasiz') is null then v_sabab := 'HOZIRGI_SUMMA_NOMALUM';
        elsif abs(v_bilan - (public._t2_summa_paket_hisob_v1(jsonb_build_object('ustamasiz', v_siz), jsonb_build_object('НДС', v_o->'qqs_foiz'))->>'qqs_bilan')::numeric) > 1 then v_sabab := 'REESTR_QQS_MOS_EMAS'; end if;
      end if;
    end if;
    if v_sabab is not null then v_rad := v_rad || jsonb_build_object('akt_id', v_id, 'sabab', v_sabab); continue; end if;
    begin
      -- Shu aktning to'liq stornolari MUHRDAN OLDIN topiladi: storno bloki (stornoOf) yoki shu aktni tuzatgan minus akt.
      for v_s in select s.id, s.obyekt_id, b.blok from public.t2_akt s
                   cross join lateral (select distinct coalesce(q.raw_snapshot->>'stornoOf', '') as blok from public.t2_akt_qator q where q.akt_id = s.id) b
                  where s.kompaniya_id = v_a.kompaniya_id and s.id <> v_id and s.tur = 'f2' and s.holat = 'tasdiqlangan' and (b.blok = v_id::text or (b.blok = '' and s.correction_of_akt_id = v_id)) order by s.id loop
        if (select sum(coalesce(q.certified_amount, q.summa)) from public.t2_akt_qator q where q.akt_id = v_s.id and coalesce(q.raw_snapshot->>'stornoOf', '') = v_s.blok) >= 0 then continue; end if;
        -- Storno ekani va to'liqligi qatorma-qator tekshiriladi: har qator manbadagining teskarisi.
        if exists (select 1 from (select q.qator_id, sum(coalesce(q.certified_amount, q.summa)) s from public.t2_akt_qator q where q.akt_id = v_id group by 1) m
                     full join (select q.qator_id, sum(coalesce(q.certified_amount, q.summa)) s from public.t2_akt_qator q where q.akt_id = v_s.id and coalesce(q.raw_snapshot->>'stornoOf', '') = v_s.blok group by 1) t using (qator_id)
                    where abs(coalesce(m.s, 0) + coalesce(t.s, 0)) > 0.005) then
          v_st := v_st || jsonb_build_object('akt_id', v_s.id, 'toliq', false); continue;
        end if;
        select x.paket into v_so from public._t2_summa_paket_v1(array[v_s.obyekt_id], 'aktlar', array[v_s.id]) x;
        v_ush := v_ush || jsonb_build_object('id', v_s.id, 'obyekt_id', v_s.obyekt_id, 'blok', v_s.blok, 'oldin', v_so->'qqs_bilan');
      end loop;
      perform public._t2_akt_podval_muzlat_v1(v_id, true);
      update public.t2_akt_podval p set hujjat_itogo4 = v_siz, hujjat_nds = v_nds, hujjat_vsego = v_bilan, versiya = p.versiya + 1, yangilandi = now(),
             tekshiruv = (p.tekshiruv - 'toldirildi') || jsonb_build_object('imzo', jsonb_build_object('ustamasiz', p.ishora * (v_o->>'ustamasiz')::numeric, 'manba', 'reestr'))
       where p.akt_id = v_id and p.blok = '';
      for v_s in select (e->>'id')::bigint as id, (e->>'obyekt_id')::bigint as obyekt_id, e->>'blok' as blok, e->'oldin' as oldin from jsonb_array_elements(v_ush) e loop
        perform public._t2_akt_podval_muzlat_v1(v_s.id, true);
        update public.t2_akt_podval p set hujjat_itogo4 = -v_siz, hujjat_nds = -v_nds, hujjat_vsego = -v_bilan, versiya = p.versiya + 1, yangilandi = now(),
               tekshiruv = (p.tekshiruv - 'toldirildi') || jsonb_build_object('imzo', jsonb_build_object('ustamasiz', -p.ishora * (v_o->>'ustamasiz')::numeric, 'manba', 'reestr'))
         where p.akt_id = v_s.id and p.blok = v_s.blok;
        select x.paket into v_so from public._t2_summa_paket_v1(array[v_s.obyekt_id], 'aktlar', array[v_s.id]) x;
        v_st := v_st || jsonb_build_object('akt_id', v_s.id, 'toliq', true, 'oldin', v_s.oldin, 'keyin', v_so->'qqs_bilan');
      end loop;
      select x.paket into v_k from public._t2_summa_paket_v1(array[v_a.obyekt_id], 'aktlar', array[v_id]) x;
      v_bir := jsonb_build_object('akt_id', v_id, 'oldin', v_o->'qqs_bilan', 'keyin', v_k->'qqs_bilan', 'reestrda', v_bilan, 'storno', v_st);
      if (v_k->>'qqs_bilan')::numeric is distinct from v_bilan or (v_k->>'ustamali')::numeric is distinct from v_siz then raise exception 'IMZO_MOS_EMAS %', v_bir; end if;
      if not coalesce(p_yoz, false) then raise exception 'IMZO_KORISH'; end if;
      perform public.t2_audit_yoz(v_a.kompaniya_id, 'f2_imzo_tikla', 'f2', v_a.obyekt_id, v_bir::text, 'egasi:reestr', null);
    exception when raise_exception then
      if sqlerrm <> 'IMZO_KORISH' then v_rad := v_rad || jsonb_build_object('akt_id', v_id, 'sabab', left(sqlerrm, 300)); continue; end if;
    end;
    v_natija := v_natija || v_bir;
  end loop;
  return jsonb_build_object('ok', jsonb_array_length(v_rad) = 0, 'yozildi', coalesce(p_yoz, false), 'aktlar', v_natija, 'rad', v_rad);
end $f$;
revoke all on function public._t2_f2_imzo_tikla_v1(bigint[], boolean) from public, anon, authenticated;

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

-- Storno: manba aktda imzolangan jami bo'lsa stornoga uning teskarisi ham ko'chadi (faqat to'liq stornoda ishlaydi, `_t2_f2_imzo_v1` ga qarang).
select pg_temp.imzo_yama('public._t2_akt_podval_muzlat_v1(bigint,boolean)', array[
  array[$eski$    on conflict (akt_id, blok) do nothing;
    v_n := v_n + 1;$eski$, $yangi$    on conflict (akt_id, blok) do nothing;
    if v_src is not null and not p_toldirish then
      update public.t2_akt_podval t set hujjat_pryamye = -s.hujjat_pryamye, hujjat_itogo4 = -s.hujjat_itogo4, hujjat_nds = -s.hujjat_nds, hujjat_vsego = -s.hujjat_vsego,
             tekshiruv = t.tekshiruv || jsonb_build_object('imzo', s.tekshiruv->'imzo')
        from public.t2_akt_podval s where s.akt_id = v_src and s.blok = '' and s.tekshiruv ? 'imzo' and t.akt_id = p_akt_id and t.blok = r.blok;
    end if;
    v_n := v_n + 1;$yangi$]]);

-- Xizmat belgilari (imzo, toldirildi, svod_qoida, avto, muzlatildi) faqat server ichida qo'yiladi: ekrandan yoki API dan kelgan podval bilan F-2 jamisini «imzolangan» qilib bo'lmaydi.
select pg_temp.imzo_yama('public.t2_akt_podval_yoz_v1(bigint,bigint,bigint,text,text,jsonb,bigint)', array[
  array[$eski$v_tek := v_tek || jsonb_build_object('yoq_kodlar', to_jsonb(v_yoq));$eski$, $yangi$v_tek := (v_tek - array['imzo', 'toldirildi', 'svod_qoida', 'avto', 'muzlatildi']) || jsonb_build_object('yoq_kodlar', to_jsonb(v_yoq));$yangi$]]);

-- «Raqam qayerdan» izohi: imzolangan jami ishlatilganini aytadi.
select pg_temp.imzo_yama('public.t2_raqam_hisob_izoh_v1', array[
  array[$eski$      'izoh', case when (v_pk->>'ustamali') is not null and abs(v_kutilgan - (v_pk->>'ustamali')::numeric) > 0.05
$eski$, $yangi$      'izoh', case when v_pv.tekshiruv ? 'imzo' then 'Jami imzolangan hujjatdan olingan: qatorlardan qo''lda yig''indi undan farq qilishi mumkin.'
                   when (v_pk->>'ustamali') is not null and abs(v_kutilgan - (v_pk->>'ustamali')::numeric) > 0.05
$yangi$]]);

notify pgrst, 'reload schema';
commit;
