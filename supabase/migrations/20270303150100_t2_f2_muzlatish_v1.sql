-- 20270303150100_t2_f2_muzlatish_v1: qabul qilingan F-2 summasi muzlaydi (egasi 2026-12-31: «F-2 qabul qilingach, summasi o'zgarmasin»).
--
-- Sabab: F-2 o'z ustama foizini t2_akt_podval da saqlaydi, lekin yozuv faqat SMETA PODVALI bor obyektda ochilardi. Podvali yo'q obyektda tasdiqlangan
-- F-2 har o'qilganda joriy shartnoma foizidan qayta hisoblanardi: foiz o'zgarsa eski F-2, nakopitelniy, pult va buyurtmachi ko'radigan jami ham o'zgarardi.
-- Endi foiz tasdiqlash onida shu mavjud jadvalga yoziladi; hamma o'quvchi (SQL paketi va ekranlar) uni allaqachon o'sha jadvaldan oladi. Hisob formulasi o'zgarmaydi.
-- Usul 20270303150000 bilan bir xil: joriy ta'rifdagi langar parcha almashadi, langar bitta bo'lmasa hammasi bekor. Idempotent.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '300s';

-- 1) Bitta F-2 ni muzlatish: aktdagi har qism (o'z qatorlari '' va storno bloklari) uchun foiz yozuvi bo'lmasa, HOZIR ishlatilayotgan foizlar yoziladi.
--    Smeta podvali bor obyektda bu yozuv qoralamada allaqachon bor; bu yer smeta podvali YO'Q obyektni (shartnoma/kompaniya/standart foiz) yopadi.
--    Storno bloki manba aktning muzlagan foizini oladi: storno asl summani aynan qaytaradi. Mavjud yozuvga tegilmaydi.
create or replace function public._t2_akt_podval_muzlat_v1(p_akt_id bigint, p_toldirish boolean default false)
returns integer language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_a public.t2_akt%rowtype; v_x jsonb; v_nk jsonb; v_src bigint; r record; v_n integer := 0;
begin
  select * into v_a from public.t2_akt where id = p_akt_id;
  if not found or v_a.tur <> 'f2' or v_a.holat <> 'tasdiqlangan' or v_a.kompaniya_id is null or v_a.obyekt_id is null then return 0; end if;
  for r in
    select b.blok from (select distinct coalesce(q.raw_snapshot->>'stornoOf', '') as blok from public.t2_akt_qator q where q.akt_id = p_akt_id
                        union select '' where not exists (select 1 from public.t2_akt_qator q where q.akt_id = p_akt_id)) b
     where not exists (select 1 from public.t2_akt_podval p where p.akt_id = p_akt_id and p.blok = b.blok) order by 1
  loop
    v_x := coalesce(v_x, public._t2_obyekt_nk_v1(v_a.obyekt_id));
    if v_x is null or jsonb_typeof(v_x->'nk') is distinct from 'object' then return v_n; end if;
    v_nk := null; v_src := null;
    if r.blok ~ '^[0-9]{1,18}$' then
      select a.id, p.nk into v_src, v_nk from public.t2_akt a left join public.t2_akt_podval p on p.akt_id = a.id and p.blok = ''
       where a.id = r.blok::bigint and a.kompaniya_id = v_a.kompaniya_id;
      if p_toldirish then v_nk := null; end if; -- eski aktda BUGUN ko'rinib turgan summa muzlaydi: u joriy foizdan
    end if;
    insert into public.t2_akt_podval (akt_id, blok, kompaniya_id, obyekt_id, manba, manba_akt_id, ishora, nk, qatorlar, nds_foiz, masshtab, tekshiruv, actor_id)
    values (p_akt_id, r.blok, v_a.kompaniya_id, v_a.obyekt_id, case when r.blok = '' then 'smeta' else 'storno' end, v_src, case when r.blok = '' then 1 else -1 end,
            coalesce(v_nk, v_x->'nk'), '[]'::jsonb, (coalesce(v_nk, v_x->'nk')->>'НДС')::numeric, 1,
            jsonb_build_object('muzlatildi', true, 'avto', case when v_nk is not null then 'manba_akt' else v_x->>'nk_manba' end, 'smeta_podval_id', v_x->'podval_id')
              || case when p_toldirish then '{"toldirildi": true}'::jsonb else '{}'::jsonb end, null)
    on conflict (akt_id, blok) do nothing;
    v_n := v_n + 1;
  end loop;
  if v_n > 0 then
    perform public.t2_audit_yoz(v_a.kompaniya_id, 'akt_podval_yoz', 'f2', v_a.obyekt_id,
      jsonb_build_object('akt_id', p_akt_id, 'muzlatildi', v_n, 'nk_manba', v_x->>'nk_manba', 'toldirish', p_toldirish)::text, 'avto:podval', null);
  end if;
  return v_n;
end $f$;
revoke all on function public._t2_akt_podval_muzlat_v1(bigint, boolean) from public, anon, authenticated;

-- 2) F-2 yig'indisi aktlarning o'z foizidan. p_cats: hamma F-2 ning kategoriya jamisi; foizi joriy (p_nk) dan farq qiladigan aktlar alohida hisoblanadi.
create or replace function public._t2_f2_ustama_aktlar_v1(p_obyekt_id bigint, p_cats jsonb, p_nk jsonb, p_dan date, p_gacha date, p_kk text, p_faqat_resurs boolean)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare g record; v_qol jsonb := p_cats; v_jam jsonb; v_h jsonb;
begin
  for g in
    select x.nk, jsonb_build_object('chel', coalesce(sum(x.s) filter (where x.kk = 'ЧЕЛ'), 0), 'mash', coalesce(sum(x.s) filter (where x.kk = 'МАШ'), 0),
             'mat', coalesce(sum(x.s) filter (where x.kk in ('МАТ_ODDIY', 'М/К', 'КАБ', 'БЕЗСКЛАД')), 0), 'ob', coalesce(sum(x.s) filter (where x.kk = 'ОБ'), 0),
             'mk', coalesce(sum(x.s) filter (where x.kk = 'М/К'), 0), 'kab', coalesce(sum(x.s) filter (where x.kk = 'КАБ'), 0), 'bez', coalesce(sum(x.s) filter (where x.kk = 'БЕЗСКЛАД'), 0)) as cats
      from (select p.nk, coalesce(aq.certified_amount, aq.summa) as s, case when q.kat = 'МАТ' then 'МАТ_ODDIY' else q.kat end as kk
              from public.t2_akt a
              join public.t2_akt_qator aq on aq.akt_id = a.id
              join public.t2_qator q on q.id = aq.qator_id and q.obyekt_id = p_obyekt_id and (not p_faqat_resurs or q.tur in ('rs', 'mat', 'ob'))
              join public.t2_akt_podval p on p.akt_id = a.id and p.blok = coalesce(aq.raw_snapshot->>'stornoOf', '')
             where a.obyekt_id = p_obyekt_id and a.tur = 'f2' and a.holat = 'tasdiqlangan' and (p_dan is null or a.oy >= p_dan) and (p_gacha is null or a.oy <= p_gacha)
               and exists (select 1 from jsonb_object_keys(public.t2_nakrutka_default_v1()) k(k) where k.k <> 'ЗТР_СОЦСТРАХ'
                            and coalesce((p.nk->>k.k)::numeric, 0) is distinct from coalesce((p_nk->>k.k)::numeric, 0))) x
     where p_kk is null or x.kk = p_kk
     group by x.nk
  loop
    select jsonb_object_agg(e.key, e.value::numeric - coalesce((g.cats->>e.key)::numeric, 0)) into v_qol from jsonb_each_text(v_qol) e;
    v_h := public.t2_nakrutka_hisobla_v1(g.cats, g.nk);
    if v_jam is null then v_jam := v_h;
    else select jsonb_object_agg(e.key, e.value::numeric + coalesce((v_h->>e.key)::numeric, 0)) into v_jam from jsonb_each_text(v_jam) e; end if;
  end loop;
  v_h := public.t2_nakrutka_hisobla_v1(v_qol, p_nk);
  if v_jam is null then return v_h; end if;
  return (select jsonb_object_agg(e.key, e.value::numeric + coalesce((v_h->>e.key)::numeric, 0)) from jsonb_each_text(v_jam) e);
end $f$;
revoke all on function public._t2_f2_ustama_aktlar_v1(bigint, jsonb, jsonb, date, date, text, boolean) from public, anon, authenticated;
comment on function public._t2_f2_ustama_aktlar_v1(bigint, jsonb, jsonb, date, date, text, boolean) is 'versiya: tarix (tasdiqlangan F-2 qatorlari t2_akt_qator orqali: almashtirilgan smeta qatori ham hisobda qoladi).';

-- 3) Summa foizdan tashqari qatorning transport usuli, kategoriyasi va bo'lim belgisiga ham bog'liq. Buyurtmachi QABUL QILGAN F-2 da bor qatorda bular
--    endi o'zgarmaydi (bitta material = bitta transport usuli). Faqat summaga ta'sir qiladigan o'zgarish to'xtatiladi; tuzatish: storno yoki korrektirovka F-2.
create or replace function public._t2_f2_qabul_himoya_v1() returns trigger language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_id bigint; v_raqam text;
begin
  if tg_table_name = 't2_qator' then
    if new.kat is not distinct from old.kat and (coalesce(new.transport_usul, '') in ('tkm', 'narx_ichida', 'ish')) = (coalesce(old.transport_usul, '') in ('tkm', 'narx_ichida', 'ish')) then return new; end if;
    v_id := old.id;
  elsif tg_op = 'INSERT' then
    if not new.faol then return new; end if;
    v_id := new.qator_id;
  else
    if (new.faol, new.turi, new.qator_id) is not distinct from (old.faol, old.turi, old.qator_id) then return new; end if;
    v_id := old.qator_id;
  end if;
  with recursive t as (select v_id as id union select q.id from public.t2_qator q join t on q.ota_id = t.id)
  select coalesce(nullif(a.raqam, ''), '#' || a.id) into v_raqam
    from t join public.t2_akt_qator aq on aq.qator_id = t.id and coalesce(aq.certified_amount, aq.summa, 0) <> 0
    join public.t2_akt a on a.id = aq.akt_id and a.tur = 'f2' and a.holat = 'tasdiqlangan'
   where exists (select 1 from public.t2_tomon_taqdim q where q.manba_jadval = 't2_akt' and q.manba_id = a.id and q.holat = 'qabul') limit 1;
  if v_raqam is not null then
    raise exception 'F2_QABUL_QILINGAN: qator % buyurtmachi qabul qilgan F-2 (%) da bor, summasi o''zgarib ketadi', v_id, v_raqam using errcode = 'P0001';
  end if;
  return new;
end $f$;
revoke all on function public._t2_f2_qabul_himoya_v1() from public, anon, authenticated;
comment on function public._t2_f2_qabul_himoya_v1() is 'versiya: tarix (qabul qilingan F-2 dagi qator qaysi versiyada bo''lsa ham himoyalanadi).';
drop trigger if exists t2_qator_f2_qabul_trg on public.t2_qator;
create trigger t2_qator_f2_qabul_trg before update of transport_usul, kat on public.t2_qator for each row
  when (old.transport_usul is distinct from new.transport_usul or old.kat is distinct from new.kat) execute function public._t2_f2_qabul_himoya_v1();
drop trigger if exists t2_svod_yaxlit_f2_qabul_trg on public.t2_svod_yaxlit;
create trigger t2_svod_yaxlit_f2_qabul_trg before insert or update of faol, turi, qator_id on public.t2_svod_yaxlit for each row execute function public._t2_f2_qabul_himoya_v1();

-- 4) Shu ish chiqqunga qadar tasdiqlangan F-2 lar: BUGUN KO'RINIB TURGAN summasi muzlaydi.
--    Har akt oldin va keyin hisoblanadi: 5 tiyindan ortiq farq chiqsa o'sha akt qaytariladi va 'farqli' da aytiladi. Bitta aktda o'z qatori va storno aralash
--    bo'lsa ikki qism alohida yaxlitlanadi, 1-2 tiyin farq shundan (QQS bilan): muzlaydi va 'yaxlitlash' da ikkala raqami bilan aytiladi. Tasdiq onidagi avto reestr summasidan
--    allaqachon siljib ketgan akt ham bugungi summasida to'xtaydi va 'siljigan' da aytiladi (qaysi biri to'g'ri: egasi hal qiladi). Qayta chaqirish zararsiz.
create or replace function public._t2_f2_muzlat_toldir_v1(p_kompaniya_id bigint default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $f$
declare r record; v_o jsonb; v_k jsonb; v_n integer; v_soni integer := 0; v_bor integer := 0; v_farq jsonb := '[]'::jsonb; v_yax jsonb := '[]'::jsonb; v_sil jsonb := '[]'::jsonb; v_xato text; v_qb numeric;
begin
  for r in select a.id, a.obyekt_id from public.t2_akt a where a.tur = 'f2' and a.holat = 'tasdiqlangan' and a.obyekt_id is not null and (p_kompaniya_id is null or a.kompaniya_id = p_kompaniya_id) order by a.id loop
    v_xato := null;
    begin
      select x.paket into v_o from public._t2_summa_paket_v1(array[r.obyekt_id], 'aktlar', array[r.id]) x;
      v_n := public._t2_akt_podval_muzlat_v1(r.id, true);
      if v_n > 0 then
        select x.paket into v_k from public._t2_summa_paket_v1(array[r.obyekt_id], 'aktlar', array[r.id]) x;
        if exists (select 1 from unnest(array['ustamasiz', 'ustamali', 'qqs', 'qqs_bilan']) k(k) where (v_o->k.k is null) <> (v_k->k.k is null)
                     or abs(coalesce((v_o->>k.k)::numeric, 0) - coalesce((v_k->>k.k)::numeric, 0)) > 0.05) then
          raise exception 'SUMMA_FARQ % -> %', v_o->>'qqs_bilan', v_k->>'qqs_bilan';
        end if;
      end if;
    exception when others then v_xato := left(sqlerrm, 200); end;
    if v_xato is not null then v_farq := v_farq || jsonb_build_object('akt_id', r.id, 'sabab', v_xato); continue; end if;
    if v_n = 0 then v_bor := v_bor + 1; continue; end if;
    v_soni := v_soni + 1;
    if (v_o->'ustamali', v_o->'qqs_bilan') is distinct from (v_k->'ustamali', v_k->'qqs_bilan') then
      v_yax := v_yax || jsonb_build_object('akt_id', r.id, 'oldin', v_o->'qqs_bilan', 'keyin', v_k->'qqs_bilan');
    end if;
    select j.qqs_bilan into v_qb from public.t2_f2_reestr_jami j where j.akt_id = r.id and j.holat = 'faol' and j.kim like 'avto:%' limit 1;
    if v_qb is not null and v_qb is distinct from (v_o->>'qqs_bilan')::numeric then
      v_sil := v_sil || jsonb_build_object('akt_id', r.id, 'tasdiqda', v_qb, 'hozir', v_o->'qqs_bilan');
    end if;
  end loop;
  -- Diqqat talab qiladigan aktlar o'z kompaniyasi auditida ham qoladi (migratsiya xabari yo'qolsa ham).
  for r in select e.value as v, t.tur, a.id, a.kompaniya_id, a.obyekt_id
             from (values ('farqli', v_farq), ('yaxlitlash', v_yax), ('siljigan', v_sil)) t(tur, l) cross join lateral jsonb_array_elements(t.l) e join public.t2_akt a on a.id = (e.value->>'akt_id')::bigint loop
    perform public.t2_audit_yoz(r.kompaniya_id, 'f2_muzlatish', 'f2', r.obyekt_id, (r.v || jsonb_build_object('tur', r.tur))::text, 'avto:podval', null);
  end loop;
  return jsonb_build_object('ok', true, 'muzlatildi', v_soni, 'allaqachon', v_bor, 'farqli', v_farq, 'yaxlitlash', v_yax, 'siljigan', v_sil);
end $f$;
revoke all on function public._t2_f2_muzlat_toldir_v1(bigint) from public, anon, authenticated;

create or replace function pg_temp.muz_yama(p_fn text, p_juft text[]) returns void language plpgsql as $y$
declare v_fn oid; d text; i integer;
begin
  if position('(' in p_fn) > 0 then v_fn := to_regprocedure(p_fn); else v_fn := to_regproc(p_fn); end if;
  if v_fn is null then raise exception 'F2_MUZLATISH_DRIFT: % topilmadi (yoki bir nechta)', p_fn; end if;
  d := replace(pg_get_functiondef(v_fn), chr(13), '');
  for i in 1 .. array_length(p_juft, 1) loop
    if position(p_juft[i][2] in d) > 0 and (position(p_juft[i][1] in p_juft[i][2]) > 0 or position(p_juft[i][1] in d) = 0) then continue; end if; -- allaqachon shu holatda
    if (length(d) - length(replace(d, p_juft[i][1], ''))) <> length(p_juft[i][1]) then
      raise exception 'F2_MUZLATISH_DRIFT: % - langar bitta emas: %', p_fn, left(p_juft[i][1], 120);
    end if;
    d := replace(d, p_juft[i][1], p_juft[i][2]);
  end loop;
  execute d;
end $y$;

-- Tasdiqlash onida muzlatish: reestr yozuvidan OLDIN, shartnoma bor-yo'qligiga qaramay. Muzlatib bo'lmasa tasdiq ham bekor bo'ladi (yarim holat qolmaydi).
select pg_temp.muz_yama('public._t2_akt_reestr_avto_trg_v1()', array[
  array[$eski$  if new.holat = 'tasdiqlangan' then v_r :=$eski$, $yangi$  if new.holat = 'tasdiqlangan' then perform public._t2_akt_podval_muzlat_v1(new.id, false); v_r :=$yangi$]]);

-- Ochiq fayldan podval tiklash: buyurtmachi QABUL QILGAN F-2 summasiga endi tegmaydi (tuzatish: storno yoki korrektirovka F-2).
select pg_temp.muz_yama('public.t2_akt_podval_yoz_v1', array[
  array[$eski$    if v_akt.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'AKT_BEKOR'); end if;
$eski$, $yangi$    if v_akt.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'AKT_BEKOR'); end if;
    if exists (select 1 from public.t2_tomon_taqdim q where q.manba_jadval = 't2_akt' and q.manba_id = p_akt_id and q.holat = 'qabul') then
      return jsonb_build_object('ok', false, 'code', 'F2_QABUL_QILINGAN', 'xabar', 'Buyurtmachi qabul qilgan F-2 summasi o''zgarmaydi. Tuzatish uchun storno yoki korrektirovka F-2 tuzing.');
    end if;
$yangi$]]);

-- Muzlatilgan foiz hujjatdan o'qilgan podval EMAS: tiklash oynasida nomzod bo'lib, solishtirish qutisida «podvali yo'q» bo'lib qolaveradi.
select pg_temp.muz_yama('public.t2_akt_podval_nomzod_v1', array[
  array[$eski$(select p.manba from public.t2_akt_podval p where p.akt_id = a.id and p.blok = '')$eski$, $yangi$(select p.manba from public.t2_akt_podval p where p.akt_id = a.id and p.blok = '' and not p.tekshiruv ? 'muzlatildi')$yangi$]]);
select pg_temp.muz_yama('public._t2_moslash_hisob_v1', array[
  array[$eski$from public.t2_akt_podval p where p.kompaniya_id = p_kompaniya_id and p.akt_id in (select id from ak) group by p.akt_id$eski$, $yangi$from public.t2_akt_podval p where p.kompaniya_id = p_kompaniya_id and p.akt_id in (select id from ak) and not p.tekshiruv ? 'muzlatildi' group by p.akt_id$yangi$]]);

-- Eski F-2 larni to'ldirish summani o'zgartirmaydi, shuning uchun chop etilgan va QR li hujjatlar «eskirgan» bo'lib qolmaydi.
select pg_temp.muz_yama('public.t2_akt_podval_hujjat_yangila_trg()', array[
  array[$eski$begin
  perform$eski$, $yangi$begin
  if new.tekshiruv ? 'toldirildi' then return null; end if;
  perform$yangi$]]);
select pg_temp.muz_yama('public._t2_nashr_manba_holat_v2', array[
  array[$eski$from public.t2_akt_podval p join public.t2_akt a on a.id = p.akt_id where a.obyekt_id = v_ob and$eski$, $yangi$from public.t2_akt_podval p join public.t2_akt a on a.id = p.akt_id and not p.tekshiruv ? 'toldirildi' where a.obyekt_id = v_ob and$yangi$]]);
select pg_temp.muz_yama('public._t2_nashr_manba_holat_v1', array[
  array[$eski$into v_podval from public.t2_akt_podval p where p.akt_id = a.id;$eski$, $yangi$into v_podval from public.t2_akt_podval p where p.akt_id = a.id and not p.tekshiruv ? 'toldirildi';$yangi$]]);

-- Moliya va pul tahlili: F-2 ustamasi har aktning O'Z foizidan (F-2, nakopitelniy va F-3 bilan bir xil). Hamma aktda foiz hozirgidek bo'lsa natija aynan avvalgi.
select pg_temp.muz_yama('public.t2_moliya_tahlil_v1', array[
  array[$eski$nf := public.t2_nakrutka_hisobla_v1(r.f2c, c);$eski$, $yangi$nf := public._t2_f2_ustama_aktlar_v1(r.oid, r.f2c, c, null, null, null, true);$yangi$]]);
select pg_temp.muz_yama('public.t2_pul_tahlil_v1', array[
  array[$eski$nf := public.t2_nakrutka_hisobla_v1(public.t2_pul_cats_v1(r.kkk, r.f2), c);$eski$, $yangi$nf := public._t2_f2_ustama_aktlar_v1(r.o_id, public.t2_pul_cats_v1(r.kkk, r.f2), c, v_dan, v_gacha, r.kkk, false);$yangi$],
  array[$eski$nf := public.t2_nakrutka_hisobla_v1(v_cf, c);$eski$, $yangi$nf := public._t2_f2_ustama_aktlar_v1(v_n, v_cf, c, v_dan, v_gacha, null, false);$yangi$]]);

-- Natija bazaning o'zida ko'rinadi: nechta F-2 muzladi, farqli, yaxlitlangan va siljiganlari (raqamlari bilan).
do $t$ declare v jsonb; begin v := public._t2_f2_muzlat_toldir_v1(null); raise notice 'F2_MUZLATISH: %', v; end $t$;

notify pgrst, 'reload schema';
commit;
