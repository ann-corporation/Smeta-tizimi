-- Qabul 20270212003100.
-- A) Migratsiyadan keyin faqat o'qish: funksiyalar bor, anon/authenticated ga yopiq, trigger bor, qoralama overload bitta.
-- B) DALIL (MagicFun 61 qoralama): obyekt 153 / kompaniya 123 DA BITTA tranzaksiyada bir nechta qoralama yaratiladi va ROLLBACK qilinadi.
--    Faqat obyekt 153 (kompaniya 123); boshqa obyektlar/kompaniyalar (17 ham) o'qilmaydi va yozilmaydi. Hech narsa saqlanmaydi (oxirida rollback;).
--    Obyekt 153 bo'lmagan bazada (masalan sintetik PGlite) B bloki o'tkazib yuboriladi. Fayl: psql -v ON_ERROR_STOP=1 -f ...
--    Og'irlik: har akt uchun 1-2 qatorli o'qish (t2_qator_holat qator_id bo'yicha), jami ~10 akt; sort/hash yo'q.
do $$
declare f text; v_oid oid;
begin
  foreach f in array array[
    'public.t2_aosr_qoralama_v2(bigint,bigint,bigint,jsonb,uuid,text)', 'public.t2_aosr_tahrir_v1(bigint,bigint,bigint,jsonb,integer,boolean,uuid)',
    'public.t2_aosr_seriya_yoz_v1(bigint,bigint,bigint,text,text,text,text,text,uuid)', 'public.t2_aosr_seriya_royxat_v1(bigint,bigint,bigint)',
    'public.t2_aosr_shablon_yoz_v1(bigint,bigint,bigint,text,text,jsonb,boolean,boolean,uuid)', 'public.t2_aosr_sinov_yoz_v1(bigint,bigint,bigint,jsonb,bigint,uuid)',
    'public.t2_aosr_ijro_bogla_v1(bigint,bigint,bigint,jsonb,uuid)', 'public.t2_aosr_ijro_holat_v1(bigint,bigint,bigint,text)',
    'public.t2_aosr_yoz_v2(bigint,bigint,jsonb,bigint,integer,uuid,text)', 'public.t2_aosr_asos_qoralama_v1(bigint,bigint,bigint,bigint[],uuid,text,jsonb,boolean)'
  ] loop
    v_oid := to_regprocedure(f);
    if v_oid is null then raise exception 'AOSR_YADRO_RPC: % yo''q', f; end if;
    if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then raise exception 'AOSR_YADRO_RPC: % anon/authenticated ochiq', f; end if;
    if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'AOSR_YADRO_RPC: % service_role yopiq', f; end if;
  end loop;
  if not exists (select 1 from pg_trigger where tgname = 't2_aosr_bosqich_qorovul' and not tgisinternal) then raise exception 'AOSR_YADRO_RPC: bosqich triggeri yo''q'; end if;
  if (select count(*) from pg_proc where proname = 't2_aosr_asos_qoralama_v1' and pronamespace = 'public'::regnamespace) <> 1 then raise exception 'AOSR_YADRO_RPC: qoralama overload'; end if;
end $$;

begin;
do $$
declare
  v_a bigint; v_op uuid := gen_random_uuid(); r jsonb; v_au4 bigint; v_au5 bigint; v_ii1 bigint; v_a5 bigint; v_a6 bigint; v_ver integer; v_x text; v_n integer;
begin
  if not exists (select 1 from public.t2_obyekt where id = 153 and kompaniya_id = 123) then
    raise notice 'AOSR_YADRO dalil: obyekt 153 (kompaniya 123) bu bazada yo''q - B bloki o''tkazib yuborildi';
    return;
  end if;
  select z.foydalanuvchi_id into v_a from public.t2_azolik z where z.kompaniya_id = 123 and z.holat = 'faol' and z.rol in ('boss', 'rahbar', 'director', 'admin', 'pto') order by z.foydalanuvchi_id limit 1;
  if v_a is null then raise exception 'AOSR_YADRO dalil: kompaniya 123 da yozish huquqli aktor yo''q'; end if;

  -- 1) seriyalar (kichik obyekt/subpudratchi bo'yicha qog'oz raqamlash)
  r := public.t2_aosr_seriya_yoz_v1(v_a, 123, 153, 'MF-AU', 'MagicFun АУ', 'MagicFun', 'ustanovka', null, gen_random_uuid());
  if (r->>'ok')::boolean is not true then raise exception 'seriya MF-AU: %', r; end if;
  r := public.t2_aosr_seriya_yoz_v1(v_a, 123, 153, 'MF-AOSR', 'MagicFun АОСР', 'MagicFun', 'aosr', null, gen_random_uuid());
  if (r->>'ok')::boolean is not true then raise exception 'seriya MF-AOSR: %', r; end if;
  r := public.t2_aosr_seriya_yoz_v1(v_a, 123, 153, 'MF-SINOV', 'MagicFun sinov aktlari', 'MagicFun', 'sinov', null, gen_random_uuid());
  if (r->>'ok')::boolean is not true then raise exception 'seriya MF-SINOV: %', r; end if;

  -- 2) shablon: subpudratchili blank, 4 imzo (subpudratchi, bosh pudratchi, texnadzor, loyihachi)
  r := public.t2_aosr_shablon_yoz_v1(v_a, 123, 153, 'MagicFun', 'subpudratchili',
    '[{"rol":"subpudratchi","tashkilot":"MagicFun"},{"rol":"bosh_pudratchi"},{"rol":"texnadzor"},{"rol":"loyihachi"}]'::jsonb, false, false, gen_random_uuid());
  if (r->>'ok')::boolean is not true or jsonb_array_length(r->'komissiya') <> 4 then raise exception 'shablon: %', r; end if;

  -- 3) ommaviy qoralama: АУ (302 nasosdan 222 tasi, 3 bosqich), 154 forsunka, АОСР ikki bosqich, 2 sinov akti (asosli), takror raqam rad etiladi
  r := public.t2_aosr_qoralama_v2(v_a, 123, 153, $j$[
    {"tur":"ustanovka","seriya":"MF-AU","raqam":"АУ-4","qator_id":950879,"ish_nomi":"Монтаж фонтанных насосов марки 25-25-3.","hajm_natural":100,"jami_natural":302,"birlik":"dona"},
    {"tur":"ustanovka","seriya":"MF-AU","raqam":"АУ-5","qator_id":950879,"ish_nomi":"Монтаж фонтанных насосов марки 40-8-1.5.","hajm_natural":80},
    {"tur":"ustanovka","seriya":"MF-AU","raqam":"АУ-6","qator_id":950879,"ish_nomi":"Монтаж фонтанных насосов марки 100-12-5.5.","hajm_natural":42},
    {"tur":"ustanovka","seriya":"MF-AU","raqam":"АУ-8","qator_id":950876,"ish_nomi":"Монтаж фонтанных форсунок, сопел, пушек и спецэффектов.","hajm_natural":154,"jami_natural":154,"birlik":"forsunka"},
    {"seriya":"MF-AOSR","raqam":"5","qator_id":950884,"ish_nomi":"Установка донных сливов 800×1000 мм в чаше фонтана.",
      "materiallar":[{"nomi":"Донный слив 800×1000","marka":"MF-DS","xarakteristika":"нерж. сталь","soni":4,"birlik":"шт"}]},
    {"seriya":"MF-AOSR","raqam":"6","qator_id":950884,"ish_nomi":"Установка донных форсунок в чаше фонтана."},
    {"tur":"sinov","seriya":"MF-SINOV","raqam":"1","ish_nomi":"Индивидуальное испытание фонтанных насосов (302 шт.).","asos":{"seriya":"MF-AU","raqam":"АУ-4"},
      "sinov":{"sinov_turi":"uskuna_alohida","manometr_no":"M-17"}},
    {"tur":"sinov","seriya":"MF-SINOV","raqam":"2","ish_nomi":"Гидравлическое испытание линии подачи воды музыкального фонтана.","asos":{"seriya":"MF-AOSR","raqam":"5"},
      "sinov":{"sinov_turi":"gidravlik","r_ishchi":0.6,"r_sinov":0.9,"ushlab_turish_daq":30,"bosim_tushishi":0.01,"manometr_no":"M-17","qiyoslash_muddati":"2027-06-30","natija":"ushladi"},
      "sxema":[{"varaq_kod":"ИС-ТХ-1","pozitsiya":"1","hajm_natural":1,"birlik":"liniya"}]},
    {"tur":"ustanovka","seriya":"MF-AU","raqam":"АУ-4","ish_nomi":"takror raqam - rad etilishi shart"}
  ]$j$::jsonb, v_op, 'dalil');
  if (r->>'ok')::boolean is not true then raise exception 'qoralama_v2: %', r; end if;
  if jsonb_array_length(r->'yaratildi') <> 8 then raise exception 'qoralama_v2: 8 akt kutilgan edi: %', r; end if;
  if jsonb_array_length(r->'otkazildi') <> 1 or r->'otkazildi'->0->>'sabab' <> 'RAQAM_BAND' then raise exception 'qoralama_v2: takror raqam rad etilishi kerak edi: %', r->'otkazildi'; end if;

  -- 4) natural hajm: 100 + 80 + 42 = 222 / 302
  if (select sum(b.hajm_natural) from public.t2_aosr_bog b join public.t2_aosr a on a.id = b.aosr_id and a.holat <> 'bekor' where b.qator_id = 950879) <> 222 then raise exception 'natural yig''indi 222 emas'; end if;
  if (select matn from public.t2_aosr_natural_qamrov_v1 where qator_id = 950879) <> '222/302 dona yopildi' then raise exception 'qamrov matni noto''g''ri'; end if;
  select a.id into v_au4 from public.t2_aosr a where a.obyekt_id = 153 and a.raqam = 'АУ-4' and a.holat <> 'bekor';
  select a.id into v_au5 from public.t2_aosr a where a.obyekt_id = 153 and a.raqam = 'АУ-5' and a.holat <> 'bekor';
  select a.id into v_a5 from public.t2_aosr a where a.obyekt_id = 153 and a.raqam = '5' and a.tur = 'aosr' and a.seriya_id is not null;
  select a.id into v_a6 from public.t2_aosr a where a.obyekt_id = 153 and a.raqam = '6' and a.tur = 'aosr' and a.seriya_id is not null;
  select a.id into v_ii1 from public.t2_aosr a where a.obyekt_id = 153 and a.raqam = '1' and a.tur = 'sinov' and a.seriya_id is not null;
  -- bitta qatorga ketma-ket 2 akt (950884): 2-akt RAD ETILMAGAN, bosqich 1 va 2
  if (select array_agg(b.bosqich order by b.bosqich) from public.t2_aosr_bog b where b.qator_id = 950884 and b.aosr_id in (v_a5, v_a6)) <> array[1, 2] then raise exception 'bosqichlar 1,2 emas'; end if;

  -- 5) ketma-ketlik: keyingi bosqichni avvalgisidan oldin yopib bo'lmaydi; avvalgi yopilgach mumkin
  begin
    update public.t2_aosr set holat = 'qogoz' where id = v_a6;
    raise exception 'AOSR_YADRO dalil: bosqich tartibi buzilishi rad etilmadi';
  exception when others then
    if sqlerrm not like 'AOSR_BOSQICH_KETMA%' then raise; end if;
  end;
  update public.t2_aosr set holat = 'qogoz' where id = v_a5;
  update public.t2_aosr set holat = 'qogoz' where id = v_a6;
  begin
    update public.t2_aosr set holat = 'qogoz' where id = v_au5;
    raise exception 'AOSR_YADRO dalil: АУ-5 АУ-4 dan oldin yopilmasligi kerak edi';
  exception when others then
    if sqlerrm not like 'AOSR_BOSQICH_KETMA%' then raise; end if;
  end;
  update public.t2_aosr set holat = 'qogoz' where id = v_au4;
  update public.t2_aosr set holat = 'qogoz' where id = v_au5;

  -- 6) sinov aktini natijasiz yopib bo'lmaydi; natija kiritilgach yopiladi
  begin
    update public.t2_aosr set holat = 'qogoz' where id = v_ii1;
    raise exception 'AOSR_YADRO dalil: natijasiz sinov akti yopildi';
  exception when others then
    if sqlerrm not like 'SINOV_NATIJA_USHLAMADI%' then raise; end if;
  end;
  r := public.t2_aosr_sinov_yoz_v1(v_a, 123, v_ii1, '{"natija":"ushladi","qiyoslash_muddati":"2027-03-01"}'::jsonb, null, gen_random_uuid());
  if (r->>'ok')::boolean is not true then raise exception 'sinov_yoz: %', r; end if;
  update public.t2_aosr set holat = 'qogoz' where id = v_ii1;

  -- 7) tahrir: dry_run hech narsa yozmaydi; haqiqiy tahrir materiallar matnini ham yangilaydi
  select versiya into v_ver from public.t2_aosr where id = v_a6;
  r := public.t2_aosr_tahrir_v1(v_a, 123, v_au4, '{"ish_tavsifi":"Монтаж насосов","keyingi_ishlar":"Обвязка","materiallar":[{"nomi":"Насос","marka":"25-25-3","soni":100,"birlik":"шт"}]}'::jsonb, null, true, null);
  if (r->>'ok')::boolean is not true or (r->>'ozgargan_soni')::int <> 3 or (r->>'dry_run')::boolean is not true then raise exception 'tahrir dry_run: %', r; end if;
  if (select ish_tavsifi from public.t2_aosr where id = v_au4) is not null then raise exception 'dry_run yozib yubordi'; end if;
  r := public.t2_aosr_tahrir_v1(v_a, 123, v_au4, '{"ish_tavsifi":"Монтаж насосов","materiallar":[{"nomi":"Насос","marka":"25-25-3","soni":100,"birlik":"шт"}]}'::jsonb, null, false, gen_random_uuid());
  if (r->>'ok')::boolean is not true or (r->>'ozgargan_soni')::int <> 2 then raise exception 'tahrir: %', r; end if;
  if (select materiallar from public.t2_aosr where id = v_au4) <> 'Насос, 25-25-3 - 100 шт' then raise exception 'materiallar matni: %', (select materiallar from public.t2_aosr where id = v_au4); end if;

  -- 8) ИС varag'i: ИС-ТХ-1 ni yopgan aktlar ko'rinadi; seriya raqam bo'shliqlari
  r := public.t2_aosr_ijro_holat_v1(v_a, 123, 153, 'ИС-ТХ-1');
  if (r->'varaqlar'->0->>'akt_soni')::int <> 1 or (r->'varaqlar'->0->>'yopilgan_soni')::int <> 0 then raise exception 'ИС holati: %', r; end if;
  r := public.t2_aosr_seriya_royxat_v1(v_a, 123, 153);
  select x->>'keyingi_raqam' into v_x from jsonb_array_elements(r->'seriyalar') x where x->>'kod' = 'MF-AOSR';
  if v_x <> '7' then raise exception 'MF-AOSR keyingi raqam 7 bo''lishi kerak edi, %', v_x; end if;
  select jsonb_array_length(x->'boshliqlar') into v_n from jsonb_array_elements(r->'seriyalar') x where x->>'kod' = 'MF-AOSR';
  if v_n <> 4 then raise exception 'MF-AOSR bo''shliqlari 4 ta (1-4) bo''lishi kerak edi: %', v_n; end if;
  raise notice 'AOSR_YADRO dalil: OK (8 akt yaratildi, 1 takror raqam rad etildi, hammasi rollback qilinadi)';
end $$;
rollback;
