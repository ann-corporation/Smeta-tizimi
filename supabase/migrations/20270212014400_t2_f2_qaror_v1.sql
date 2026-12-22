-- 20270212014400_t2_f2_qaror_v1 — egasi tasdiqlagan (22.12.2026) ikki F-2 ish jarayoni tuzatishi.
-- Manba: quruvchi yo'li sinovi (docs/QURUVCHI_YOLI_SINOV.md) va prod tasdig'i (Q-F2, Q-F4; jonli funksiya tanalari 22.12).
--
-- Q-F4. Belgisiz (storno belgisi yo'q) MINUS qator endi tasdiqlangan hajm bilan cheklanadi.
--   Qoida: belgisiz qator (public._t2_f2_storno_qatormi(x) = false) va certified_quantity < 0 bo'lsa,
--     mavjud = shu obyektda shu smeta qatori bo'yicha TASDIQLANGAN F-2 hajmlari yig'indisi
--              (a.tur='f2', a.holat='tasdiqlangan', coalesce(a.lifecycle_status,'approved')='approved',
--               sum(coalesce(certified_quantity, hajm)) — storno tekshiruvi bilan aynan bir xil tanlov)
--            + shu yukdagi markerli storno qatorlari (shu qator_id) hajmi;
--     mavjud + hajm < 0 bo'lsa — rad: code F2_MANFIY_ORTIQ, qatorlar [{qator_id, tartib, soralgan, mavjud}].
--     Natija 0 gacha tushishi mumkin, 0 dan past — yo'q.
--   Markerli storno qatorlari — avvalgi qoida (_t2_f2_storno_qator_xato, STORNO_LINE_INVALID) o'zgarmaydi.
--   Istisno (ataylab): smeta qatorining o'zi manfiy bo'lsa (t2_qator.hajm < 0, «normaga keltirish» minus qatori) —
--     uning manfiy F-2 hajmi oddiy yo'nalish, tekshirilmaydi (avvalgidek).
--   Qayerda: t2_akt_yarat_v2 (yaratish) va t2_f2_qoralama_yangila_v1 (qoralama qatorlarini yozish).
--
-- Q-F2. Obyekt x oy = bitta F-2 (egasi 19.11.2026): t2_akt_yarat_v2 shu obyekt+oy da tirik F-2 bor bo'lsa YANGI qoralama yaratmaydi.
--   Tirik F-2: tur='f2', holat <> 'bekor', lifecycle_status cancelled/superseded emas, storno hujjati emas
--     (storno hujjati = raw_snapshot.source='storno' qatori bor — _t2_f2_oy_takror_v1 bilan bir xil ta'rif). Qoralama ham,
--     tasdiqlangan/yuborilgan ham, tuzatish (korrektirovka) hujjati ham hisoblanadi.
--   Istisno 1: yaratilayotgan hujjatda markerli storno qatori bo'lsa (storno hujjati).
--   Istisno 2: HAMMA qatori tizimning tuzatish (pereraschet) ekranlaridan: raw_snapshot.source 'pereraschet_fakt' yoki 'slichitelniy_tsikl'.
--     «Fakt bo'yicha qayta hisob» shu oyda ataylab IKKI hujjat (-С va -Ф) yaratadi — istisnosiz ikkinchisi doim rad bo'lib, yarim tuzatish qolardi.
--     Storno kabi, bunday hujjat o'zi ham oddiy F-2 ni bloklamaydi. (_t2_f2_oy_takror_v1 — Forma-3/paket — ularni hamon takror sanaydi, o'zgarmaydi.)
--   Bir vaqtdagi ikki yaratish: obyekt+oy bo'yicha advisory lock (tranzaksiya oxirigacha).
--   Istisno 3: tuzatish hujjati (korrektirovka) boshqa funksiyada
--     (t2_akt_correction_create_v1) yaratiladi — u o'zgarmaydi. Bir xil operation_id takrori bu tekshiruvga tushmaydi.
--   Rad: code F2_OY_HUJJAT_BOR, mavjud_akt_id (avval qoralama, so'ng eng kichik id), mavjud {akt_id, raqam, holat, lifecycle_status, oy}.
--   Mavjud dublikatlar (bir oyda bir nechta F-2) O'ZGARTIRILMAYDI — faqat yangi yaratish rad etiladi; soni acceptance da (faqat count).
--   Tartib: yangi tekshiruv mavjud F2_OY_QATOR_TAKROR (qator kesishuvi) dan KEYIN — avval rad etilgan chaqiruvlar o'sha kodni oladi.
--
-- Qamrovdan tashqari (o'zgarmaydi, hisobotda): eski t2_akt_yarat (tur='f2' ni to'g'ridan-to'g'ri yaratuvchi eski yo'l: GAS,
--   /api/sb-yoz akt_yarat, namuna obyekt) — storno belgisini bilmaydi; tasdiqlash vaqtida qayta tekshirish yo'q.
--
-- Usul (20270116000001 dagi langar usuli): jonli tana pg_get_functiondef dan olinadi; tana md5 si (dollar-qo'shtirnoq ichi,
--   bo'shliqsiz — 20270212013900 bilan bir xil o'lchov) ma'lum asoslardan biriga teng bo'lishi SHART, aks holda EXCEPTION:
--     t2_akt_yarat_v2:            c74359b92bf37a2d80b04148f4517a34 (20270212013900_t2_himoya_tuzatish_v1 yaratgan tana; prod'da qo'llangan)
--     t2_f2_qoralama_yangila_v1:  6d080e6bb4c76cc26ddf19baf73ddfe5 (prod 22.12; 20270212013900/014000 unga tegmaydi)
--   Shuning uchun bu migratsiya 20270212013900 dan KEYIN qo'llanadi (undan oldingi e26d459b... tana rad etiladi).
--   Har langar tanada aynan 1 marta bo'lishi shart. Qo'shilgan blok «f2_qaror_20270212014400 BOSH» ... «OXIR» qatorlari orasida;
--   rollback shu blokni olib tashlaydi va md5 asosga qaytganini tekshiradi (aynan avvalgi tana).
--   CREATE OR REPLACE imzo, ega, ACL, SECURITY DEFINER, search_path, work_mem va izohni saqlaydi; oxirida avvalgisiga tengligi tekshiriladi.
-- Jadval/ustun/indeks yo'q. Ma'lumot yozilmaydi. Pul arifmetikasi o'zgarmaydi (faqat qabul chegarasi). Applied: YO'Q (L0 qo'llaydi).

begin;

-- 1. Yordamchilar.
-- Q-F2: yuk aniq storno/tuzatish hujjatimi (bitta bo'lsa ham markerli storno qatori yoki HAMMA qator pereraschet ekranidan).
create or replace function public._t2_f2_tuzatish_hujjatmi_v1(p_qatorlar jsonb)
returns boolean language sql immutable set search_path = public, pg_temp as $$
  select coalesce(bool_or(public._t2_f2_storno_qatormi(x))
               or bool_and(coalesce(x->'raw_snapshot'->>'source', '') in ('pereraschet_fakt', 'slichitelniy_tsikl')), false)
    from jsonb_array_elements(p_qatorlar) x
$$;

-- Q-F2: shu obyekt+oy dagi tirik F-2 (storno hujjatisiz). Yo'q bo'lsa NULL. p_operation_id egasi bo'lgan akt bor bo'lsa — NULL (takror chaqiruv).
create or replace function public._t2_f2_oy_hujjat_bor_v1(p_obyekt_id bigint, p_oy date, p_operation_id uuid)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object('akt_id', a.id, 'raqam', a.raqam, 'holat', a.holat, 'lifecycle_status', a.lifecycle_status,
                            'oy', to_char(date_trunc('month', a.oy), 'YYYY-MM'))
    from public.t2_akt a
   where a.tur = 'f2' and a.obyekt_id = p_obyekt_id
     and date_trunc('month', a.oy) = date_trunc('month', p_oy)
     and coalesce(a.holat, '') <> 'bekor' and coalesce(a.lifecycle_status, '') not in ('cancelled', 'superseded')
     and not exists (select 1 from public.t2_akt_qator s where s.akt_id = a.id and s.raw_snapshot->>'source' = 'storno')
     and not exists (select 1 from public.t2_akt_qator s where s.akt_id = a.id
                      having count(*) > 0 and bool_and(coalesce(s.raw_snapshot->>'source', '') in ('pereraschet_fakt', 'slichitelniy_tsikl')))
     and not exists (select 1 from public.t2_akt o where p_operation_id is not null and o.operation_id = p_operation_id)
   order by (a.holat = 'qoralama') desc, a.id
   limit 1
$$;

-- Q-F4: belgisiz manfiy qator tasdiqlangan hajmdan ko'p kamaytirsa — [{qator_id, tartib, soralgan, mavjud}]; yo'q bo'lsa NULL.
-- Smeta qatori (id bo'yicha) faqat o'z ishorasi uchun o'qiladi: hajm < 0 bo'lgan qator tekshirilmaydi.
create or replace function public._t2_f2_manfiy_ortiq_v1(p_qatorlar jsonb, p_obyekt_id bigint)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select jsonb_agg(jsonb_build_object('qator_id', s.qid, 'tartib', s.n, 'soralgan', s.h, 'mavjud', s.mavjud) order by s.n)
    from (
      select k.qid, k.n, k.h,
             coalesce((select sum(coalesce(aq.certified_quantity, aq.hajm))
                         from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
                        where aq.qator_id = k.qid and a.obyekt_id = p_obyekt_id and a.tur = 'f2' and a.holat = 'tasdiqlangan'
                          and coalesce(a.lifecycle_status, 'approved') = 'approved'), 0)
           + coalesce((select sum(case when coalesce(y->>'certified_quantity', '') ~ '^\s*-?[0-9]+(\.[0-9]+)?([eE][-+]?[0-9]+)?\s*$'
                                       then (y->>'certified_quantity')::numeric end)
                         from jsonb_array_elements(p_qatorlar) y
                        where public._t2_f2_storno_qatormi(y) and y->>'qator_id' = k.qid::text), 0) as mavjud
        from (select case when coalesce(x->>'qator_id', '') ~ '^[1-9][0-9]{0,17}$' then (x->>'qator_id')::bigint end as qid, e.n,
                     case when coalesce(x->>'certified_quantity', '') ~ '^\s*-?[0-9]+(\.[0-9]+)?([eE][-+]?[0-9]+)?\s*$'
                          then (x->>'certified_quantity')::numeric end as h
                from jsonb_array_elements(p_qatorlar) with ordinality e(x, n)
               where not public._t2_f2_storno_qatormi(x)) k
       where k.qid is not null and k.h < 0
         and exists (select 1 from public.t2_qator q where q.id = k.qid and q.obyekt_id = p_obyekt_id and coalesce(q.hajm, 0) >= 0)
    ) s
   where s.mavjud + s.h < -0.000001
$$;

revoke all on function public._t2_f2_tuzatish_hujjatmi_v1(jsonb) from public, anon, authenticated;
revoke all on function public._t2_f2_oy_hujjat_bor_v1(bigint, date, uuid) from public, anon, authenticated;
revoke all on function public._t2_f2_manfiy_ortiq_v1(jsonb, bigint) from public, anon, authenticated;
comment on function public._t2_f2_tuzatish_hujjatmi_v1(jsonb) is 'F-2 yuki storno yoki pereraschet (tuzatish) hujjatimi. f2_qaror_20270212014400';
comment on function public._t2_f2_oy_hujjat_bor_v1(bigint, date, uuid) is 'Obyekt x oy dagi tirik F-2 (storno hujjatisiz; takror operation_id da NULL). f2_qaror_20270212014400';
comment on function public._t2_f2_manfiy_ortiq_v1(jsonb, bigint) is 'Belgisiz manfiy F-2 qatori tasdiqlangan hajmdan ortiq kamaytiradimi. f2_qaror_20270212014400. versiya: texnik (smeta qatori id bo''yicha, faqat ishora)';

-- 2. Langar yamoqlari.
create temp table _f2q_acl on commit drop as
  select p.oid, p.proacl::text as acl, p.proowner, p.prosecdef, p.proconfig::text as cfg, obj_description(p.oid, 'pg_proc') as izoh
    from pg_proc p
   where p.oid in (to_regprocedure('public.t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text)'),
                   to_regprocedure('public.t2_f2_qoralama_yangila_v1(bigint,bigint,bigint,integer,jsonb,uuid,text)'));

do $yamoq$
declare r record; d text; h text; n int;
begin
  for r in select * from (values
    -- (1) t2_akt_yarat_v2 — Q-F2 (qator kesishuvidan keyin, storno manba tekshiruvidan oldin).
    ('public.t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text)',
     array['c74359b92bf37a2d80b04148f4517a34'],
     '  -- 20261203000100: storno manbai faqat shu obyektning tasdiqlangan F2 si.',
     $q$  -- f2_qaror_20270212014400 BOSH (Q-F2): obyekt x oy = bitta F-2 (egasi 19.11.2026); storno/tuzatish hujjati — istisno.
  declare v_f2q jsonb; begin
    if not public._t2_f2_tuzatish_hujjatmi_v1(p_qatorlar) then
      perform pg_advisory_xact_lock(hashtextextended('t2_f2_oy:' || p_obyekt_id || ':' || to_char(p_oy, 'YYYY-MM'), 0));
      v_f2q := public._t2_f2_oy_hujjat_bor_v1(p_obyekt_id, p_oy, p_operation_id);
      if v_f2q is not null then
        return jsonb_build_object('ok', false, 'code', 'F2_OY_HUJJAT_BOR',
          'xabar', format('Bu obyektda %s oy uchun F-2 allaqachon bor (akt #%s). Obyekt x oy = bitta F-2: mavjud hujjatni oching va o''sha yerda tahrirlang (storno yoki tuzatish hujjati bundan mustasno).', v_f2q->>'oy', v_f2q->>'akt_id'),
          'mavjud_akt_id', (v_f2q->>'akt_id')::bigint, 'mavjud', v_f2q);
      end if;
    end if;
  end;
  -- f2_qaror_20270212014400 OXIR
$q$),
    -- (2) t2_akt_yarat_v2 — Q-F4 (storno/almashtirilgan tekshiruvlaridan keyin, storno ruxsati GUC dan oldin).
    ('public.t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text)',
     null,
     '  perform set_config(''t2.f2.storno_qatorlar'', public._t2_f2_storno_ruxsat(p_qatorlar), true);',
     $q$  -- f2_qaror_20270212014400 BOSH (Q-F4): belgisiz minus qator tasdiqlangan hajmdan ko'p kamaytirmaydi (natija 0 dan past emas).
  declare v_f2q jsonb; begin
    v_f2q := public._t2_f2_manfiy_ortiq_v1(p_qatorlar, p_obyekt_id);
    if v_f2q is not null then
      return jsonb_build_object('ok', false, 'code', 'F2_MANFIY_ORTIQ',
        'xabar', format('Belgisiz minus qator tasdiqlangan hajmdan ko''p kamaytiradi: qator #%s, so''ralgan %s, tasdiqlangan %s (natija 0 dan past bo''lmaydi). Storno qiling yoki minusni kamaytiring.', v_f2q->0->>'qator_id', v_f2q->0->>'soralgan', v_f2q->0->>'mavjud'),
        'qatorlar', v_f2q);
    end if;
  end;
  -- f2_qaror_20270212014400 OXIR
$q$),
    -- (3) t2_f2_qoralama_yangila_v1 — Q-F4 (almashtirilgan tekshiruvidan keyin, rejected → draft o'tishidan oldin).
    ('public.t2_f2_qoralama_yangila_v1(bigint,bigint,bigint,integer,jsonb,uuid,text)',
     array['6d080e6bb4c76cc26ddf19baf73ddfe5'],
     '  -- 20261203001500 (C-M4): rad etilgan F2 — avval rejected',
     $q$  -- f2_qaror_20270212014400 BOSH (Q-F4): belgisiz minus qator tasdiqlangan hajmdan ko'p kamaytirmaydi (natija 0 dan past emas).
  declare v_f2q jsonb; begin
    v_f2q := public._t2_f2_manfiy_ortiq_v1(p_qatorlar, v_akt.obyekt_id);
    if v_f2q is not null then
      return jsonb_build_object('ok', false, 'code', 'F2_MANFIY_ORTIQ',
        'xabar', format('Belgisiz minus qator tasdiqlangan hajmdan ko''p kamaytiradi: qator #%s, so''ralgan %s, tasdiqlangan %s (natija 0 dan past bo''lmaydi). Storno qiling yoki minusni kamaytiring.', v_f2q->0->>'qator_id', v_f2q->0->>'soralgan', v_f2q->0->>'mavjud'),
        'qatorlar', v_f2q);
    end if;
  end;
  -- f2_qaror_20270212014400 OXIR
$q$)) t(sig, asos, langar, qosh)
  loop
    if to_regprocedure(r.sig) is null then raise exception 'F2_QAROR: % bazada yo''q', r.sig; end if;
    d := pg_get_functiondef(to_regprocedure(r.sig));
    if position(chr(13) in d) > 0 then raise exception 'F2_QAROR: % tanasida CR bor — langar usuli ishlamaydi', r.sig; end if;
    -- md5 faqat funksiyaga birinchi tegishda (asos berilgan qatorda): shu tranzaksiyadagi oldingi yamoqdan keyin emas.
    if r.asos is not null then
      if position('f2_qaror_20270212014400' in d) > 0 then raise exception 'F2_QAROR: % allaqachon yamalgan', r.sig; end if;
      h := md5(regexp_replace(substring(d from '\$[a-z_]*\$(.*)\$[a-z_]*\$'), '\s+', '', 'g'));
      if not (h = any (r.asos)) then
        raise exception 'F2_QAROR: % jonli tanasi ma''lum asosdan farq qiladi (md5 %, kutilgan %) — migratsiyani yangi tanaga qayta asoslang', r.sig, h, r.asos;
      end if;
    end if;
    n := (length(d) - length(replace(d, r.langar, ''))) / length(r.langar);
    if n <> 1 then raise exception 'F2_QAROR: % langari % marta topildi (1 kutilgan): %', r.sig, n, r.langar; end if;
    execute replace(d, r.langar, replace(r.qosh, chr(13), '') || r.langar);
  end loop;
end $yamoq$;

do $tekshir$
declare v_n int;
begin
  select count(*) into v_n from _f2q_acl o join pg_proc p on p.oid = o.oid
   where p.proacl::text is distinct from o.acl or p.proowner <> o.proowner or p.prosecdef <> o.prosecdef
      or p.proconfig::text is distinct from o.cfg or obj_description(p.oid, 'pg_proc') is distinct from o.izoh;
  if v_n > 0 or (select count(*) from _f2q_acl) <> 2 then
    raise exception 'F2_QAROR: ACL/ega/SECURITY/search_path/izoh o''zgardi yoki funksiya yo''q (% ta)', v_n;
  end if;
end $tekshir$;

commit;
