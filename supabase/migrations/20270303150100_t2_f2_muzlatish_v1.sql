-- 20270303150100_t2_f2_muzlatish_v1: qabul qilingan F-2 summasi muzlaydi (egasi 2026-12-31: «F-2 qabul qilingach, summasi o'zgarmasin»).
--
-- Sabab: F-2 o'z ustama foizini t2_akt_podval da saqlaydi, lekin yozuv faqat SMETA PODVALI bor obyektda ochilardi. Podvali yo'q obyektda tasdiqlangan
-- F-2 har o'qilganda joriy shartnoma foizidan qayta hisoblanardi: foiz o'zgarsa eski F-2, nakopitelniy, pult va buyurtmachi ko'radigan jami ham o'zgarardi.
-- Endi foiz tasdiqlash onida shu mavjud jadvalga yoziladi; hamma o'quvchi (SQL paketi va ekranlar) uni allaqachon o'sha jadvaldan oladi. Hisob formulasi o'zgarmaydi.
-- Usul 20270303150000 bilan bir xil: joriy ta'rifdagi langar parcha almashadi, langar bitta bo'lmasa hammasi bekor. Idempotent.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '300s';

-- 1a) Tasdiqlangan F-2 (p_akt_id) o'z qatorlarining qaytarilgani: uni nishonga olgan tasdiqlangan stornolar. Yangi usul: qatorda stornoOf. Eski usul: belgisiz minus akt, correction_of_akt_id bilan.
create or replace function public._t2_f2_qaytim_v1(p_akt_id bigint)
returns table(akt_id bigint, blok text, qator_id bigint, manba_qator_id bigint, hajm numeric, summa numeric) language sql stable security definer set search_path = public, pg_temp as $f$
  select q.akt_id, x.blok, q.qator_id, case when q.raw_snapshot->>'manba_akt_qator_id' ~ '^[1-9][0-9]{0,17}$' then (q.raw_snapshot->>'manba_akt_qator_id')::bigint end,
         coalesce(q.certified_quantity, q.hajm), coalesce(q.certified_amount, q.summa)
    from public.t2_akt m join public.t2_akt s on s.obyekt_id = m.obyekt_id and s.tur = 'f2' and s.holat = 'tasdiqlangan' and s.id <> m.id
    join public.t2_akt_qator q on q.akt_id = s.id cross join lateral (select coalesce(q.raw_snapshot->>'stornoOf', '') as blok) x
   where m.id = p_akt_id and (x.blok = m.id::text or (x.blok = '' and s.correction_of_akt_id = m.id and (select sum(coalesce(z.certified_amount, z.summa)) from public.t2_akt_qator z where z.akt_id = s.id and coalesce(z.raw_snapshot->>'stornoOf', '') = '') < 0));
$f$;
revoke all on function public._t2_f2_qaytim_v1(bigint) from public, anon, authenticated;
comment on function public._t2_f2_qaytim_v1(bigint) is 'versiya: tarix (tasdiqlangan F-2 qatorlari t2_akt_qator orqali).';

-- 1b) Bitta F-2 ni muzlatish: aktdagi har qism (o'z qatorlari '' va storno bloklari) uchun foiz yozuvi bo'lmasa, HOZIR ishlatilayotgan foizlar yoziladi.
--    Smeta podvali bor obyektda bu yozuv qoralamada allaqachon bor; bu yer smeta podvali YO'Q obyektni (shartnoma/kompaniya/standart foiz) yopadi.
--    Storno bloki tasdiqlash onida DOIM manba aktning muzlagan foizini oladi, qoralamada nima yozilgani hisobga olinmaydi: storno asl summani aynan qaytaradi.
--    Manbasi shu obyektning tasdiqlangan F-2 si bo'lmagan yoki manbadan ortiq qaytaradigan storno tasdiqlanmaydi (bir F-2 ikki marta qaytarilmaydi).
create or replace function public._t2_akt_podval_muzlat_v1(p_akt_id bigint, p_toldirish boolean default false)
returns integer language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_a public.t2_akt%rowtype; v_x jsonb; v_nk jsonb; v_src bigint; r record; v_n integer := 0; v_ortiq text;
begin
  select * into v_a from public.t2_akt where id = p_akt_id;
  if not found or v_a.tur <> 'f2' or v_a.holat <> 'tasdiqlangan' or v_a.kompaniya_id is null or v_a.obyekt_id is null then return 0; end if;
  for r in
    select b.blok from (select distinct coalesce(q.raw_snapshot->>'stornoOf', '') as blok from public.t2_akt_qator q where q.akt_id = p_akt_id
                        union select '' where not exists (select 1 from public.t2_akt_qator q where q.akt_id = p_akt_id)) b
     where (b.blok <> '' and not p_toldirish) or not exists (select 1 from public.t2_akt_podval p where p.akt_id = p_akt_id and p.blok = b.blok) order by 1
  loop
    v_nk := null; v_src := null;
    if r.blok ~ '^[1-9][0-9]{0,17}$' then
      select a.id, p.nk into v_src, v_nk from public.t2_akt a left join public.t2_akt_podval p on p.akt_id = a.id and p.blok = ''
       where a.id = r.blok::bigint and a.kompaniya_id = v_a.kompaniya_id and a.obyekt_id = v_a.obyekt_id and a.tur = 'f2' and a.holat = 'tasdiqlangan';
      if p_toldirish then v_nk := null; end if; -- eski aktda BUGUN ko'rinib turgan summa muzlaydi: u joriy foizdan
    end if;
    if r.blok <> '' and not p_toldirish then
      if v_src is null then raise exception 'STORNO_MANBA_NOTOGRI: %', r.blok using errcode = 'P0001'; end if;
      -- Bir F-2 ning ikki stornosi bir vaqtda tasdiqlansa ikkinchisi birinchisini kutadi va quyida uning qatorlarini ko'radi.
      perform 1 from public.t2_akt m where m.id = v_src and m.holat = 'tasdiqlangan' for update;
      if not found then raise exception 'STORNO_MANBA_NOTOGRI: %', r.blok using errcode = 'P0001'; end if; -- kutib turganda manba bekor qilingan
      if not exists (select 1 from public.t2_akt_qator m where m.akt_id = v_src and coalesce(m.raw_snapshot->>'stornoOf', '') = '') then
        raise exception 'STORNO_MANBA_NOTOGRI: storno %', r.blok using errcode = 'P0001'; -- stornoning stornosi yo'q: u bekor qilinadi
      end if;
      select left(coalesce(nullif(btrim(q.nom), ''), '#' || q.id), 120) || ' (F-2 № ' || coalesce(nullif(m.raqam, ''), '#' || m.id) || ')' into v_ortiq
        from (select k.qator_id, sum(k.hajm) as h, sum(k.summa) as s from public._t2_f2_qaytim_v1(v_src) k group by k.qator_id) k
        left join (select a.qator_id, sum(coalesce(a.certified_quantity, a.hajm)) as h, sum(coalesce(a.certified_amount, a.summa)) as s from public.t2_akt_qator a
                    where a.akt_id = v_src and coalesce(a.raw_snapshot->>'stornoOf', '') = '' group by a.qator_id) y on y.qator_id = k.qator_id
        join public.t2_qator q on q.id = k.qator_id join public.t2_akt m on m.id = v_src
       where exists (select 1 from public.t2_akt_qator z where z.akt_id = p_akt_id and z.qator_id = k.qator_id and z.raw_snapshot->>'stornoOf' = r.blok)
         and (abs(coalesce(k.h, 0)) > abs(coalesce(y.h, 0)) + 0.000001 or abs(coalesce(k.s, 0)) > abs(coalesce(y.s, 0)) + 0.05) limit 1;
      if v_ortiq is not null then raise exception 'STORNO_ORTIQCHA: %', v_ortiq using errcode = 'P0001'; end if;
    end if;
    v_x := coalesce(v_x, public._t2_obyekt_nk_v1(v_a.obyekt_id));
    if v_x is null or jsonb_typeof(v_x->'nk') is distinct from 'object' then return v_n; end if;
    -- Manbaning o'z foizi hali muzlamagan (summasi egasini kutyapti): storno bugungi foizda qotib qolsa, keyin asl F-2 ga teng chiqmay qoldiq qoladi.
    if r.blok <> '' and not p_toldirish and v_nk is null then raise exception 'F2_SUMMA_ANIQLANMAGAN: akt %', v_src using errcode = 'P0001'; end if;
    insert into public.t2_akt_podval as t (akt_id, blok, kompaniya_id, obyekt_id, manba, manba_akt_id, ishora, nk, qatorlar, nds_foiz, masshtab, tekshiruv, actor_id)
    values (p_akt_id, r.blok, v_a.kompaniya_id, v_a.obyekt_id, case when r.blok = '' then 'smeta' else 'storno' end, v_src, case when r.blok = '' then 1 else -1 end,
            coalesce(v_nk, v_x->'nk'), '[]'::jsonb, (coalesce(v_nk, v_x->'nk')->>'НДС')::numeric, 1,
            jsonb_build_object('muzlatildi', true, 'avto', case when v_nk is not null then 'manba_akt' else v_x->>'nk_manba' end, 'smeta_podval_id', v_x->'podval_id')
              || case when p_toldirish then '{"toldirildi": true}'::jsonb else '{}'::jsonb end, null)
    on conflict (akt_id, blok) do update set manba = excluded.manba, manba_akt_id = excluded.manba_akt_id, ishora = excluded.ishora, nk = excluded.nk, qatorlar = excluded.qatorlar,
           itogo1 = null, itogo2 = null, itogo3 = null, itogo4 = null, nds_foiz = excluded.nds_foiz, hujjat_pryamye = null, hujjat_itogo4 = null, hujjat_nds = null, hujjat_vsego = null,
           masshtab = excluded.masshtab, tekshiruv = excluded.tekshiruv, versiya = t.versiya + 1, yangilandi = now()
     where not p_toldirish and t.blok <> '' and (t.manba, t.manba_akt_id, t.ishora, t.nk) is distinct from (excluded.manba, excluded.manba_akt_id, excluded.ishora, excluded.nk);
    v_n := v_n + 1;
  end loop;
  if v_n > 0 then
    perform public.t2_audit_yoz(v_a.kompaniya_id, 'akt_podval_yoz', 'f2', v_a.obyekt_id,
      jsonb_build_object('akt_id', p_akt_id, 'muzlatildi', v_n, 'nk_manba', v_x->>'nk_manba', 'toldirish', p_toldirish)::text, 'avto:podval', null);
  end if;
  return v_n;
end $f$;
revoke all on function public._t2_akt_podval_muzlat_v1(bigint, boolean) from public, anon, authenticated;
comment on function public._t2_akt_podval_muzlat_v1(bigint, boolean) is 'versiya: tarix (storno rad javobidagi qator nomi; F-2 dagi qator qaysi versiyada bo''lsa ham).';

-- 2) F-2 yig'indisi aktlarning o'z foizidan. p_cats: hamma F-2 ning kategoriya jamisi; foizi joriy (p_nk) dan farq qiladigan aktlar alohida hisoblanadi.
create or replace function public._t2_f2_foiz_farqli_v1(p_a jsonb, p_b jsonb) returns boolean language sql immutable set search_path = public, pg_temp as $f$
  select exists (select 1 from jsonb_object_keys(public.t2_nakrutka_default_v1()) k(k) where k.k <> 'ЗТР_СОЦСТРАХ'
                   and coalesce((p_a->>k.k)::numeric, 0) is distinct from coalesce((p_b->>k.k)::numeric, 0));
$f$;
revoke all on function public._t2_f2_foiz_farqli_v1(jsonb, jsonb) from public, anon, authenticated;

create or replace function public._t2_f2_ustama_aktlar_v1(p_obyekt_id bigint, p_cats jsonb, p_nk jsonb, p_dan date, p_gacha date, p_kk text, p_faqat_resurs boolean)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare g record; v_qol jsonb := p_cats; v_jam jsonb; v_h jsonb; v_a bigint[];
begin
  -- Avval foizi joriydan farq qiladigan aktlar (odatda yo'q): bo'lmasa akt qatorlari umuman o'qilmaydi.
  select array_agg(distinct a.id) into v_a from public.t2_akt a join public.t2_akt_podval p on p.akt_id = a.id
   where a.obyekt_id = p_obyekt_id and a.tur = 'f2' and a.holat = 'tasdiqlangan' and (p_dan is null or a.oy >= p_dan) and (p_gacha is null or a.oy <= p_gacha)
     and public._t2_f2_foiz_farqli_v1(p.nk, p_nk);
  if v_a is null then return public.t2_nakrutka_hisobla_v1(p_cats, p_nk); end if;
  for g in
    with f as materialized (select p.akt_id, p.blok, p.nk from public.t2_akt_podval p where p.akt_id = any(v_a) and public._t2_f2_foiz_farqli_v1(p.nk, p_nk))
    select x.nk, jsonb_build_object('chel', coalesce(sum(x.s) filter (where x.kk = 'ЧЕЛ'), 0), 'mash', coalesce(sum(x.s) filter (where x.kk = 'МАШ'), 0),
             'mat', coalesce(sum(x.s) filter (where x.kk in ('МАТ_ODDIY', 'М/К', 'КАБ', 'БЕЗСКЛАД')), 0), 'ob', coalesce(sum(x.s) filter (where x.kk = 'ОБ'), 0),
             'mk', coalesce(sum(x.s) filter (where x.kk = 'М/К'), 0), 'kab', coalesce(sum(x.s) filter (where x.kk = 'КАБ'), 0), 'bez', coalesce(sum(x.s) filter (where x.kk = 'БЕЗСКЛАД'), 0)) as cats
      from (select f.nk, coalesce(aq.certified_amount, aq.summa) as s, case when q.kat = 'МАТ' then 'МАТ_ODDIY' else q.kat end as kk
              from f join public.t2_akt_qator aq on aq.akt_id = f.akt_id and coalesce(aq.raw_snapshot->>'stornoOf', '') = f.blok
              join public.t2_qator q on q.id = aq.qator_id and q.obyekt_id = p_obyekt_id and (not p_faqat_resurs or q.tur in ('rs', 'mat', 'ob'))) x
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

-- 3) Summa foizdan tashqari qatorning transport usuli, kategoriyasi va bo'lim belgisiga ham bog'liq. Himoyadagi F-2 da bor qatorda bular o'zgarmaydi
--    (bitta material = bitta transport usuli). Faqat summaga ta'sir qiladigan o'zgarish to'xtatiladi; tuzatish: storno yoki korrektirovka F-2.
--    Himoyada: summasi muzlagan HAR QANDAY TASDIQLANGAN F-2, buyurtmachi tizimda bo'lmasa ham (egasi 2026-12-31, 7-qoida: «Tavsiya bo'yicha qil»).
--    Summasi hali aniqlanmagan (podval yozuvi yo'q, reestr farqi egasini kutayotgan) akt ochiq qoladi: noto'g'ri raqam qulflanmaydi.
--    Faqat QABUL QILINGANLARNI himoyalashga qaytish: t2_platforma_sozlama da 'f2_himoya_tasdiqlangan' = false.
create or replace function public._t2_f2_himoyada_v1(p_akt_id bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $f$
  select exists (select 1 from public.t2_akt a where a.id = p_akt_id and a.tur = 'f2' and a.holat = 'tasdiqlangan'
     and (exists (select 1 from public.t2_tomon_taqdim q where q.manba_jadval = 't2_akt' and q.manba_id = a.id and q.holat = 'qabul')
          or (exists (select 1 from public.t2_akt_podval p where p.akt_id = a.id)
              and not exists (select 1 from public.t2_platforma_sozlama z where z.kalit = 'f2_himoya_tasdiqlangan' and z.qiymat = 'false'::jsonb))));
$f$;
revoke all on function public._t2_f2_himoyada_v1(bigint) from public, anon, authenticated;

-- Himoyadagi F-2 larda shu qator (yoki uning avlodi) puli bormi: bo'lsa «nom (F-2 № raqam)», yo'q bo'lsa null. p_ochilsin: 20270303150200 da to'liq qaytarilgan F-2 uchun ishlatiladi.
create or replace function public._t2_f2_himoya_tosiq_v1(p_qator_id bigint, p_ochilsin boolean) returns text language plpgsql security definer set search_path = public, pg_temp as $f$
begin
  return (with recursive t as (select p_qator_id as id union select q.id from public.t2_qator q join t on q.ota_id = t.id)
    select left(coalesce(nullif(btrim(x.nom), ''), '#' || x.id), 120) || ' (F-2 № ' || coalesce(nullif(a.raqam, ''), '#' || a.id) || ')'
      from t join public.t2_qator x on x.id = t.id join public.t2_akt_qator aq on aq.qator_id = t.id and coalesce(aq.certified_amount, aq.summa, 0) <> 0
      join public.t2_akt a on a.id = aq.akt_id and a.tur = 'f2' and a.holat = 'tasdiqlangan' where public._t2_f2_himoyada_v1(a.id) limit 1);
end $f$;
revoke all on function public._t2_f2_himoya_tosiq_v1(bigint, boolean) from public, anon, authenticated;
comment on function public._t2_f2_himoya_tosiq_v1(bigint, boolean) is 'versiya: tarix (F-2 dagi qator qaysi versiyada bo''lsa ham himoyalanadi).';

-- Yuborilgan/tekshirilgan (hali tasdiqlanmagan) F-2: summasini o'zgartiradigan smeta tahriri TO'XTATILMAYDI, lekin akt versiyasi oshadi. Tasdiqlovchi eski raqamni ko'rib
-- turgan bo'lsa tasdiq STALE_VERSION bilan qaytadi va u yangi summani ko'radi. Versiyani t2_akt_versiya triggeri oshiradi, bitta tranzaksiyada bir marta (now()).
-- Akt qatori shu yerda qulflanadi: bir vaqtda ketayotgan tasdiqni kutadi, shuning uchun himoya tekshiruvidan OLDIN chaqiriladi.
create or replace function public._t2_f2_korilgan_eskirt_v1(p_qator_id bigint) returns void language sql volatile security definer set search_path = public, pg_temp as $f$
  update public.t2_akt a set yangilandi = now()
   where a.tur = 'f2' and a.lifecycle_status in ('submitted', 'checked')
     and a.id in (with recursive t as (select p_qator_id as id union select q.id from public.t2_qator q join t on q.ota_id = t.id)
                  select aq.akt_id from t join public.t2_akt_qator aq on aq.qator_id = t.id and coalesce(aq.certified_amount, aq.summa, 0) <> 0);
$f$;
revoke all on function public._t2_f2_korilgan_eskirt_v1(bigint) from public, anon, authenticated;
comment on function public._t2_f2_korilgan_eskirt_v1(bigint) is 'versiya: tarix (F-2 dagi qator qaysi versiyada bo''lsa ham).';

-- Foiz ham shunday: o'z podval yozuvi yo'q F-2 tasdiqqacha shartnoma/kompaniya foizidan hisoblanadi, tasdiqlovchi ko'rgandan keyin foiz almashsa versiya oshadi.
create or replace function public._t2_f2_foiz_eskirt_v1() returns trigger language plpgsql security definer set search_path = public, pg_temp as $f$
declare v jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
begin
  if tg_op = 'UPDATE' and (to_jsonb(new) - array['yangilandi', 'versiya']) is not distinct from (to_jsonb(old) - array['yangilandi', 'versiya']) then return null; end if;
  update public.t2_akt a set yangilandi = now()
   where a.kompaniya_id = (v->>'kompaniya_id')::bigint and a.tur = 'f2' and a.lifecycle_status in ('submitted', 'checked')
     and not exists (select 1 from public.t2_akt_podval p where p.akt_id = a.id and p.blok = '')
     and ((v->>'obyekt_id') is null or a.obyekt_id = (v->>'obyekt_id')::bigint)
     and ((v->>'shartnoma_id') is null or exists (select 1 from public.t2_shartnoma_bog b where b.obyekt_id = a.obyekt_id and b.shartnoma_id = (v->>'shartnoma_id')::bigint and b.holat = 'faol'));
  return null;
end $f$;
revoke all on function public._t2_f2_foiz_eskirt_v1() from public, anon, authenticated;
drop trigger if exists t2_nakrutka_koef_f2_eskirt_trg on public.t2_nakrutka_koef;
create trigger t2_nakrutka_koef_f2_eskirt_trg after insert or update or delete on public.t2_nakrutka_koef for each row execute function public._t2_f2_foiz_eskirt_v1();
drop trigger if exists t2_nakrutka_podval_f2_eskirt_trg on public.t2_nakrutka_podval;
create trigger t2_nakrutka_podval_f2_eskirt_trg after insert or update or delete on public.t2_nakrutka_podval for each row execute function public._t2_f2_foiz_eskirt_v1();

create or replace function public._t2_f2_qabul_himoya_v1() returns trigger language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_id bigint; v_raqam text; v_ob bigint; v_b1 bigint[]; v_b2 bigint[];
begin
  -- Bolasi bor ishning puli hisobga kirmaydi (u resurslarida). Oxirgi bolasi o'chsa yoki ko'chsa ish yana «resurssiz» bo'lib, o'z summasi F-2 jamisiga qo'shilib ketadi.
  -- Hisob bolani faqat ishning O'Z obyektidan sanaydi: begona obyektdagi bola sanalmaydi, bolaning boshqa obyektga o'tishi esa o'chirish (qaytishi - qo'shish) bilan teng.
  -- Ishning o'zi o'chayotgandagi kaskadga tegmaydi: u paytda ota qator endi yo'q va _t2_f2_himoya_tosiq_v1 uni topmaydi.
  if tg_table_name = 't2_qator' and tg_op in ('DELETE', 'UPDATE') then
   if old.ota_id is not null and (tg_op = 'DELETE' or (new.ota_id, new.obyekt_id) is distinct from (old.ota_id, old.obyekt_id))
     and exists (select 1 from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id and a.tur = 'f2' and (a.holat = 'tasdiqlangan' or a.lifecycle_status in ('submitted', 'checked'))
                  where aq.qator_id = old.ota_id and coalesce(aq.certified_amount, aq.summa, 0) <> 0)
     and exists (select 1 from public.t2_qator o where o.id = old.ota_id and o.obyekt_id = old.obyekt_id)
     and not exists (select 1 from public.t2_qator b where b.ota_id = old.ota_id and b.id <> old.id and b.obyekt_id = old.obyekt_id) then
    perform public._t2_f2_korilgan_eskirt_v1(old.ota_id);
    v_raqam := public._t2_f2_himoya_tosiq_v1(old.ota_id, false);
    if v_raqam is not null then raise exception 'F2_QABUL_QILINGAN: %', v_raqam using errcode = 'P0001'; end if;
   end if;
   if tg_op = 'DELETE' then return old; end if;
  end if;
  -- Resurssiz ish (yoki material) F-2 da o'z summasi bilan turgan bo'lsa, unga birinchi bola qator qo'shilgach u «ota» bo'ladi va F-2 jamisidan butunlay chiqib ketadi.
  if tg_table_name = 't2_qator' then
   if new.ota_id is not null and (tg_op = 'INSERT' or (new.ota_id, new.obyekt_id) is distinct from (old.ota_id, old.obyekt_id))
     and exists (select 1 from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id and a.tur = 'f2' and (a.holat = 'tasdiqlangan' or a.lifecycle_status in ('submitted', 'checked'))
                  where aq.qator_id = new.ota_id and coalesce(aq.certified_amount, aq.summa, 0) <> 0)
     and exists (select 1 from public.t2_qator o where o.id = new.ota_id and o.obyekt_id = new.obyekt_id)
     and not exists (select 1 from public.t2_qator b where b.ota_id = new.ota_id and b.id <> new.id and b.obyekt_id = new.obyekt_id) then
    perform public._t2_f2_korilgan_eskirt_v1(new.ota_id);
    v_raqam := public._t2_f2_himoya_tosiq_v1(new.ota_id, false);
    if v_raqam is not null then raise exception 'F2_QABUL_QILINGAN: %', v_raqam using errcode = 'P0001'; end if;
   end if;
   if tg_op = 'INSERT' then return new; end if;
  end if;
  v_ob := new.obyekt_id;
  if tg_table_name = 't2_qator' then v_id := old.id; v_ob := old.obyekt_id;
  elsif tg_op = 'INSERT' then
    if not new.faol then return new; end if;
    v_id := new.qator_id;
  else
    if (new.faol, new.turi, new.qator_id) is not distinct from (old.faol, old.turi, old.qator_id) then return new; end if;
    v_id := old.qator_id;
  end if;
  if not exists (select 1 from public.t2_akt a where a.obyekt_id = v_ob and a.tur = 'f2' and (a.lifecycle_status in ('submitted', 'checked') or (a.holat = 'tasdiqlangan' and public._t2_f2_himoyada_v1(a.id)))) then
    return new;
  end if;
  if tg_table_name = 't2_qator' and new.obyekt_id is not distinct from old.obyekt_id then -- boshqa obyektga o'tgan qator F-2 jamisidan butunlay chiqadi: doim tekshiriladi
    if new.kat is not distinct from old.kat and (coalesce(new.transport_usul, '') in ('tkm', 'narx_ichida', 'ish')) = (coalesce(old.transport_usul, '') in ('tkm', 'narx_ichida', 'ish')) then
      if new.ota_id is not distinct from old.ota_id then return new; end if;
      -- Boshqa bo'limga ko'chirish faqat belgili (svod/subpudrat/ustamasiz) bo'limga kirsa yoki undan chiqsa summaga ta'sir qiladi.
      with recursive o as (select old.ota_id as id union select q.ota_id from public.t2_qator q join o on q.id = o.id where q.ota_id is not null)
      select array_agg(y.id order by y.id) into v_b1 from o join public.t2_svod_yaxlit y on y.qator_id = o.id and y.faol;
      with recursive o as (select new.ota_id as id union select q.ota_id from public.t2_qator q join o on q.id = o.id where q.ota_id is not null)
      select array_agg(y.id order by y.id) into v_b2 from o join public.t2_svod_yaxlit y on y.qator_id = o.id and y.faol;
      if v_b1 is not distinct from v_b2 then return new; end if;
    end if;
  end if;
  perform public._t2_f2_korilgan_eskirt_v1(v_id);
  v_raqam := public._t2_f2_himoya_tosiq_v1(v_id, true);
  if v_raqam is not null then raise exception 'F2_QABUL_QILINGAN: %', v_raqam using errcode = 'P0001'; end if;
  return new;
end $f$;
revoke all on function public._t2_f2_qabul_himoya_v1() from public, anon, authenticated;
comment on function public._t2_f2_qabul_himoya_v1() is 'versiya: tarix (qabul qilingan F-2 dagi qator qaysi versiyada bo''lsa ham himoyalanadi).';
drop trigger if exists t2_qator_f2_qabul_trg on public.t2_qator;
create trigger t2_qator_f2_qabul_trg before update of transport_usul, kat, ota_id, obyekt_id on public.t2_qator for each row
  when (old.transport_usul is distinct from new.transport_usul or old.kat is distinct from new.kat or old.ota_id is distinct from new.ota_id or old.obyekt_id is distinct from new.obyekt_id) execute function public._t2_f2_qabul_himoya_v1();
drop trigger if exists t2_qator_f2_qabul_ins_trg on public.t2_qator;
drop trigger if exists t2_qator_f2_qabul_del_trg on public.t2_qator;
create trigger t2_qator_f2_qabul_ins_trg before insert on public.t2_qator for each row when (new.ota_id is not null) execute function public._t2_f2_qabul_himoya_v1();
create trigger t2_qator_f2_qabul_del_trg before delete on public.t2_qator for each row when (old.ota_id is not null) execute function public._t2_f2_qabul_himoya_v1();
drop trigger if exists t2_svod_yaxlit_f2_qabul_trg on public.t2_svod_yaxlit;
create trigger t2_svod_yaxlit_f2_qabul_trg before insert or update of faol, turi, qator_id on public.t2_svod_yaxlit for each row execute function public._t2_f2_qabul_himoya_v1();

-- Tasdiqlangan F-2 ga fayldan foiz tiklash faqat natija reestrda QO'LDA yozilgan imzolangan summaga teng chiqsa mumkin (1 so'm aniqlikda): aks holda tasdiqdan keyin jami o'zgarardi.
create or replace function public._t2_f2_reestrga_mos_v1(p_akt_id bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $f$
  select exists (select 1 from public.t2_akt a join public.t2_f2_reestr_jami j on j.akt_id = a.id and j.holat = 'faol' and j.qqs_bilan is not null and coalesce(j.kim, '') not like 'avto:%'
    cross join lateral public._t2_summa_paket_v1(array[a.obyekt_id], 'aktlar', array[a.id]) x where a.id = p_akt_id and abs((x.paket->>'qqs_bilan')::numeric - j.qqs_bilan) <= 1);
$f$;
revoke all on function public._t2_f2_reestrga_mos_v1(bigint) from public, anon, authenticated;

-- Summasi hali muzlamagan F-2 (4-banddagi 'reestr_farq' yoki 'manba_kutilmoqda') buyurtmachi tomonidan QABUL QILINMAYDI: aks holda qabuldan keyin ham shartnoma
-- foizi bilan o'zgaraverardi. Jim muzlatilmaydi: qaysi raqam to'g'riligini avval pudratchi aytadi. Rad etish va tuzatish so'rash ochiq. Har qabul yo'li (vakil ham) shu yerdan o'tadi.
create or replace function public._t2_f2_qabul_muzlagan_v1() returns trigger language plpgsql security definer set search_path = public, pg_temp as $f$
begin
  if exists (select 1 from public.t2_akt a where a.id = new.manba_id and a.tur = 'f2'
               and (not exists (select 1 from public.t2_akt_podval p where p.akt_id = a.id)
                    or exists (select 1 from public.t2_akt_qator q where q.akt_id = a.id
                                 and not exists (select 1 from public.t2_akt_podval p where p.akt_id = a.id and p.blok = coalesce(q.raw_snapshot->>'stornoOf', ''))))) then
    raise exception 'F2_SUMMA_ANIQLANMAGAN: akt %', new.manba_id using errcode = 'P0001';
  end if;
  return new;
end $f$;
revoke all on function public._t2_f2_qabul_muzlagan_v1() from public, anon, authenticated;
drop trigger if exists t2_tomon_taqdim_f2_muzlagan_trg on public.t2_tomon_taqdim;
create trigger t2_tomon_taqdim_f2_muzlagan_trg before insert or update of holat on public.t2_tomon_taqdim for each row
  when (new.holat = 'qabul' and new.manba_jadval = 't2_akt') execute function public._t2_f2_qabul_muzlagan_v1();

-- 4) Shu ish chiqqunga qadar tasdiqlangan F-2 lar: BUGUN KO'RINIB TURGAN summasi muzlaydi.
--    a) Har akt F-2 reestridagi faol yozuvi bilan solishtiriladi (qo'lda kiritilgani ham, avto ham). 1000 so'mdan ortiq farq qilsa akt MUZLAMAYDI va 'reestr_farq' da
--       ikkala raqami bilan aytiladi: qaysi biri imzolanganini egasi aytadi. Uning stornosi ham birga kutadi ('manba_kutilmoqda').
--       Qaror «hozirgi raqam to'g'ri» bo'lsa: select _t2_f2_muzlat_toldir_v1(null, array[<akt id>]). «Reestrdagi to'g'ri» bo'lsa: 20270303150200 (_t2_f2_imzo_tikla_v1).
--       O'z podvali bor, lekin summasi reestrdan farq qiladigan akt 'podvalli_farq' da aytiladi.
--    b) Kichik farq muzlaydi, 'siljigan' da aytiladi. Reestrda yozuvi yo'q akt muzlaydi, 'reestrsiz' da aytiladi (solishtirishga raqam yo'q).
--    v) Har akt oldin va keyin hisoblanadi: 5 tiyindan ortiq farq chiqsa o'sha akt qaytariladi ('farqli'). Bitta aktda o'z qatori va storno aralash bo'lsa ikki qism
--       alohida yaxlitlanadi, 1-2 tiyin farq shundan (QQS bilan): muzlaydi, 'yaxlitlash' da aytiladi. Qayta chaqirish zararsiz.
create or replace function public._t2_f2_muzlat_toldir_v1(p_kompaniya_id bigint default null, p_tasdiq bigint[] default '{}')
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $f$
declare r record; v_o jsonb; v_k jsonb; v_n integer; v_soni integer := 0; v_bor integer := 0; v_farq jsonb := '[]'::jsonb; v_yax jsonb := '[]'::jsonb; v_pf jsonb := '[]'::jsonb; v_sil jsonb := '[]'::jsonb; v_rf jsonb := '[]'::jsonb; v_kut jsonb := '[]'::jsonb; v_siz jsonb := '[]'::jsonb;
  v_xato text; v_j record; v_bir jsonb; v_f numeric; v_ush bigint[] := '{}';
begin
  for r in select a.id, a.obyekt_id from public.t2_akt a where a.tur = 'f2' and a.holat = 'tasdiqlangan' and a.obyekt_id is not null and (p_kompaniya_id is null or a.kompaniya_id = p_kompaniya_id) order by a.id loop
    if not exists (select 1 from (select distinct coalesce(q.raw_snapshot->>'stornoOf', '') as blok from public.t2_akt_qator q where q.akt_id = r.id) b
                    where not exists (select 1 from public.t2_akt_podval p where p.akt_id = r.id and p.blok = b.blok))
       and exists (select 1 from public.t2_akt_podval p where p.akt_id = r.id) then
      v_bor := v_bor + 1;
      -- O'z podvali bor, lekin hozirgi summasi reestrdagidan boshqa (masalan, bo'limga keyin «svod» belgisi qo'yilgan): tegilmaydi, faqat aytiladi.
      if exists (select 1 from public.t2_f2_reestr_jami j where j.akt_id = r.id and j.holat = 'faol' and j.qqs_bilan is not null)
         and not exists (select 1 from public.t2_akt_podval p where p.akt_id = r.id and (p.tekshiruv ? 'muzlatildi' or p.tekshiruv ? 'imzo')) then
        select v_pf || jsonb_build_object('akt_id', r.id, 'reestrda', j.qqs_bilan, 'hozir', x.paket->'qqs_bilan', 'qqs_bilan', true, 'qolda', coalesce(j.kim, '') not like 'avto:%') into v_o
          from public.t2_f2_reestr_jami j, public._t2_summa_paket_v1(array[r.obyekt_id], 'aktlar', array[r.id]) x
         where j.akt_id = r.id and j.holat = 'faol' and j.qqs_bilan is not null and abs((x.paket->>'qqs_bilan')::numeric - j.qqs_bilan) > 1000 limit 1;
        v_pf := coalesce(v_o, v_pf);
      end if;
      continue;
    end if;
    select x.paket into v_o from public._t2_summa_paket_v1(array[r.obyekt_id], 'aktlar', array[r.id]) x;
    v_f := null; v_bir := null;
    select j.qqs_bilan, j.qqssiz, coalesce(j.kim, '') not like 'avto:%' as qolda into v_j from public.t2_f2_reestr_jami j
     where j.akt_id = r.id and j.holat = 'faol' and (j.qqs_bilan is not null or j.qqssiz is not null) limit 1;
    if found then
      -- QQS bilan jami bo'lmasa QQS siz jami solishtiriladi. Hozirgi summa noma'lum bo'lsa farq ham noma'lum: muzlamaydi.
      v_f := abs(case when v_j.qqs_bilan is not null then (v_o->>'qqs_bilan')::numeric - v_j.qqs_bilan else (v_o->>'ustamali')::numeric - v_j.qqssiz end);
      v_bir := jsonb_build_object('akt_id', r.id, 'reestrda', coalesce(v_j.qqs_bilan, v_j.qqssiz), 'hozir', case when v_j.qqs_bilan is not null then v_o->'qqs_bilan' else v_o->'ustamali' end,
                                  'qqs_bilan', v_j.qqs_bilan is not null, 'qolda', v_j.qolda);
      if (v_f is null or v_f > 1000) and not r.id = any (coalesce(p_tasdiq, '{}')) then v_rf := v_rf || v_bir; v_ush := v_ush || r.id; continue; end if;
    end if;
    if exists (select 1 from public.t2_akt_qator q where q.akt_id = r.id and q.raw_snapshot->>'stornoOf' = any (v_ush::text[])) and not r.id = any (coalesce(p_tasdiq, '{}')) then
      v_kut := v_kut || jsonb_build_object('akt_id', r.id, 'hozir', v_o->'qqs_bilan'); v_ush := v_ush || r.id; continue;
    end if;
    v_xato := null;
    begin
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
    if v_bir is null then v_siz := v_siz || jsonb_build_object('akt_id', r.id, 'hozir', v_o->'qqs_bilan'); elsif v_f is distinct from 0 then v_sil := v_sil || v_bir; end if;
  end loop;
  -- Diqqat talab qiladigan aktlar o'z kompaniyasi auditida ham qoladi (migratsiya xabari yo'qolsa ham).
  for r in select e.value as v, t.tur, a.id, a.kompaniya_id, a.obyekt_id
             from (values ('farqli', v_farq), ('yaxlitlash', v_yax), ('siljigan', v_sil), ('reestr_farq', v_rf), ('podvalli_farq', v_pf), ('manba_kutilmoqda', v_kut)) t(tur, l) cross join lateral jsonb_array_elements(t.l) e join public.t2_akt a on a.id = (e.value->>'akt_id')::bigint loop
    perform public.t2_audit_yoz(r.kompaniya_id, 'f2_muzlatish', 'f2', r.obyekt_id, (r.v || jsonb_build_object('tur', r.tur))::text, 'avto:podval', null);
  end loop;
  return jsonb_build_object('ok', true, 'muzlatildi', v_soni, 'allaqachon', v_bor, 'farqli', v_farq, 'yaxlitlash', v_yax, 'siljigan', v_sil,
    'reestr_farq', v_rf, 'podvalli_farq', v_pf, 'manba_kutilmoqda', v_kut, 'reestrsiz', v_siz);
end $f$;
revoke all on function public._t2_f2_muzlat_toldir_v1(bigint, bigint[]) from public, anon, authenticated;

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

-- Snapshotga qaytarish: t2_akt_podval nusxada yo'q, shuning uchun keyin tuzilgan akt o'chirilganda uning foiz yozuvi yetim qolib, qaytarish FK tekshiruvida butunlay bekor
-- bo'lardi (tasdiq endi foiz yozgani uchun bu har obyektga tegishli bo'lib qoldi). Akt bilan foizi ham ketadi (FK ON DELETE CASCADE bilan bir xil; triggerlar o'chiq payt).
-- Nusxada hali qoralama bo'lgan akt qoralamaga qaytsa, tasdiq onida muzlagan foizi ham ketadi: u yana joriy foizdan hisoblanadi.
select pg_temp.muz_yama('snapshot.qaytar(bigint,text,text)', array[
  array[$eski$  execute format('set local session_replication_role = %s', v_srr);
  perform public._t2_kesh_belgila_v1($eski$, $yangi$  delete from public.t2_akt_podval p where p.obyekt_id = v_s.obyekt_id
     and not exists (select 1 from public.t2_akt a where a.id = p.akt_id and not (a.holat = 'qoralama' and p.blok = '' and coalesce(p.tekshiruv->>'muzlatildi', '') = 'true'));
  execute format('set local session_replication_role = %s', v_srr);
  perform public._t2_kesh_belgila_v1($yangi$]]);

-- Tasdiqlash onida muzlatish: reestr yozuvidan OLDIN, shartnoma bor-yo'qligiga qaramay. Muzlatib bo'lmasa tasdiq ham bekor bo'ladi (yarim holat qolmaydi).
select pg_temp.muz_yama('public._t2_akt_reestr_avto_trg_v1()', array[
  array[$eski$  if new.holat = 'tasdiqlangan' then v_r :=$eski$, $yangi$  if new.holat = 'tasdiqlangan' then perform public._t2_akt_podval_muzlat_v1(new.id, false); v_r :=$yangi$]]);

-- Ochiq fayldan podval tiklash himoyadagi F-2 summasiga endi tegmaydi (tuzatish: storno yoki korrektirovka F-2). Istisno: 'toldirildi' (eski aktda bugungi summa vaqtincha muzlagan, qabul qilinmagan) asl fayldan tiklanadi.
select pg_temp.muz_yama('public.t2_akt_podval_yoz_v1', array[
  array[$eski$    if v_akt.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'AKT_BEKOR'); end if;
$eski$, $yangi$    if v_akt.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'AKT_BEKOR'); end if;
    if public._t2_f2_himoyada_v1(p_akt_id) and (exists (select 1 from public.t2_tomon_taqdim q where q.manba_jadval = 't2_akt' and q.manba_id = p_akt_id and q.holat = 'qabul')
         or exists (select 1 from public.t2_akt_podval p where p.akt_id = p_akt_id and p.blok = v_blok and not p.tekshiruv ? 'toldirildi')) then
      return jsonb_build_object('ok', false, 'code', 'F2_QABUL_QILINGAN', 'xabar', 'Tasdiqlangan F-2 summasi o''zgarmaydi. Tuzatish uchun storno yoki korrektirovka F-2 tuzing.');
    end if;
$yangi$],
  array[$eski$  if p_manba = 'storno' then
    if p_manba_akt_id is null then return jsonb_build_object('ok', false, 'code', 'MANBA_AKT_YOQ'); end if;
    if v_blok = '' then v_blok := p_manba_akt_id::text; end if;
$eski$, $yangi$  -- «Smetadan» degan foizni server o'zi yozadi, yuborilgani olinmaydi. Storno bloki foizi faqat o'zi qaytarayotgan tasdiqlangan F-2 dan.
  if p_manba = 'smeta' then return public._t2_akt_podval_smeta_v1(p_akt_id); end if;
  if p_manba <> 'storno' and v_blok <> '' then return jsonb_build_object('ok', false, 'code', 'STORNO_MANBA_NOTOGRI', 'xabar', 'Storno bloki foizi faqat manba F-2 dan olinadi.'); end if;
  if p_manba = 'storno' then
    if p_manba_akt_id is null then return jsonb_build_object('ok', false, 'code', 'MANBA_AKT_YOQ'); end if;
    if v_blok = '' then v_blok := p_manba_akt_id::text; end if;
    if v_blok <> p_manba_akt_id::text or not exists (select 1 from public.t2_akt m where m.id = p_manba_akt_id and m.kompaniya_id = p_kompaniya_id and m.obyekt_id = v_akt.obyekt_id
         and m.id <> p_akt_id and m.tur = 'f2' and m.holat = 'tasdiqlangan') then
      return jsonb_build_object('ok', false, 'code', 'STORNO_MANBA_NOTOGRI', 'xabar', 'Storno faqat shu obyektning tasdiqlangan F-2 sidan qilinadi.');
    end if;
$yangi$],
  array[$eski$v_src.tekshiruv || jsonb_build_object('storno_manba', p_manba_akt_id)$eski$, $yangi$(v_src.tekshiruv - 'toldirildi') || jsonb_build_object('storno_manba', p_manba_akt_id)$yangi$],
  array[$eski$v_tek := v_tek || jsonb_build_object('yoq_kodlar', to_jsonb(v_yoq));$eski$, $yangi$v_tek := (v_tek - array['imzo', 'toldirildi', 'muzlatildi', 'svod_qoida', 'avto', 'storno_manba', 'hujjat_asl']) || jsonb_build_object('yoq_kodlar', to_jsonb(v_yoq)); -- xizmat belgilari faqat server ichida qo'yiladi$yangi$],
  array[$eski$  perform public.t2_audit_yoz(p_kompaniya_id, 'akt_podval_yoz', 'f2', v_akt.obyekt_id,
    jsonb_build_object('akt_id', p_akt_id, 'blok', v_blok, 'manba', p_manba, 'yoq_kodlar',$eski$, $yangi$  if v_akt.holat = 'tasdiqlangan' and not public._t2_f2_reestrga_mos_v1(p_akt_id) then raise exception 'F2_REESTRGA_MOS_EMAS: %', p_akt_id using errcode = 'P0001'; end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'akt_podval_yoz', 'f2', v_akt.obyekt_id,
    jsonb_build_object('akt_id', p_akt_id, 'blok', v_blok, 'manba', p_manba, 'yoq_kodlar',$yangi$]]);

-- Qatordagi `stornoOf` pulni belgilaydi (qaysi F-2 foizi olinishini), shuning uchun u bor qator doim storno sifatida tekshiriladi.
select pg_temp.muz_yama('public._t2_f2_storno_qatormi(jsonb)', array[
  array[$eski$coalesce(x->'raw_snapshot'->>'source', '') = 'storno' or nullif(x->>'manba_akt_qator_id', '') is not null$eski$, $yangi$coalesce(x->'raw_snapshot'->>'source', '') = 'storno' or nullif(x->>'manba_akt_qator_id', '') is not null or nullif(x->'raw_snapshot'->>'stornoOf', '') is not null$yangi$]]);

-- Storno qatori: manba F-2 ko'rsatilishi shart, summasi manba summasining aynan shu ulushi, oldingi tasdiqlangan stornolar bilan birga manbadan oshmaydi.
select pg_temp.muz_yama('public._t2_f2_storno_qator_xato(jsonb,bigint)', array[
  array[$eski$then (x->>'certified_unit_price')::numeric end as p
$eski$, $yangi$then (x->>'certified_unit_price')::numeric end as p,
             case when coalesce(x->>'certified_amount', '') ~ '^\s*-?[0-9]+(\.[0-9]+)?([eE][-+]?[0-9]+)?\s*$' then (x->>'certified_amount')::numeric end as s
$yangi$],
  array[$eski$        and (s.m is not null or s.sof is not null)
        and (s.m is null or aq.id = s.m)
        and (s.sof is null or aq.akt_id = s.sof)
$eski$, $yangi$        and (s.m is null or aq.id = s.m) and aq.akt_id = s.sof
$yangi$],
  array[$eski$             or abs(s.p - coalesce(aq.certified_unit_price, aq.narx)) <= 0.01))$eski$, $yangi$             or abs(s.p - coalesce(aq.certified_unit_price, aq.narx)) <= 0.01)
        and (s.p is null or exists (select 1 from (select coalesce(aq.certified_quantity, aq.hajm) as h, coalesce(aq.certified_amount, aq.summa) as sm
                   union all select sum(coalesce(n.certified_quantity, n.hajm)), sum(coalesce(n.certified_amount, n.summa)) from public.t2_akt_qator n where n.akt_id = aq.akt_id and n.qator_id = aq.qator_id) u
                 where u.h <> 0 and abs(s.s - u.sm * s.h / u.h) <= 0.011))
        and abs(s.h + coalesce((select sum(k.hajm) from public._t2_f2_qaytim_v1(aq.akt_id) k where case when k.manba_qator_id is null then k.qator_id = aq.qator_id else k.manba_qator_id = aq.id end), 0))
              <= abs(coalesce(aq.certified_quantity, aq.hajm)) + 0.000001)$yangi$]]);

-- Muzlatilgan foiz hujjatdan o'qilgan podval EMAS: tiklash oynasida nomzod bo'lib, solishtirish qutisida «podvali yo'q» bo'lib qolaveradi.
select pg_temp.muz_yama('public.t2_akt_podval_nomzod_v1', array[
  array[$eski$(select p.manba from public.t2_akt_podval p where p.akt_id = a.id and p.blok = '')$eski$, $yangi$(select p.manba from public.t2_akt_podval p where p.akt_id = a.id and p.blok = '' and not (p.tekshiruv ? 'muzlatildi' and (p.tekshiruv ? 'toldirildi' or not public._t2_f2_himoyada_v1(a.id))))$yangi$]]);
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

-- Natija bazaning o'zida ko'rinadi: nechta F-2 muzladi, farqli, yaxlitlangan, siljigan va reestrdagi raqami boshqa (muzlamagan) lari, raqamlari bilan.
do $t$ declare v jsonb; begin v := public._t2_f2_muzlat_toldir_v1(null); raise notice 'F2_MUZLATISH: %', v; end $t$;

notify pgrst, 'reload schema';
commit;
