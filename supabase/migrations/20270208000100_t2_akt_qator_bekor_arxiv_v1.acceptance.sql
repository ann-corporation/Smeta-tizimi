-- ACCEPTANCE 20270208000100_t2_akt_qator_bekor_arxiv_v1 (migratsiyadan keyin; faqat o'qish). Real ma'lumot yozilmaydi.
do $$
declare v jsonb; v_sh text := public._t2_arxiv_shart_v1('t2_akt_qator');
begin
  if (select rejim from public.t2_arxiv_siyosat where jadval = 't2_akt_qator') is distinct from 'qator-arxiv'
     or (select saqlash_kun from public.t2_arxiv_siyosat where jadval = 't2_akt_qator') is distinct from 21 then
    raise exception 'ACC1: t2_akt_qator qator-arxiv 21 kun bo''lishi kerak';
  end if;
  if v_sh not like '%a.tur = ''f2''%' or v_sh not like '%a.holat = ''bekor''%' or v_sh not like '%replaces_line_id%'
     or v_sh not like '%manba_akt_qator_id%' or v_sh not like '%t2_akt_correction_link%' then
    raise exception 'ACC2: t2_akt_qator sharti to''liq emas';
  end if;
  -- avvalgi jadvallar sharti o'zgarmagan
  if public._t2_arxiv_shart_v1('t2_signal') not like '%resolved%' or public._t2_arxiv_shart_v1('t2_ozgarish') not like '%asos_vaqt%'
     or public._t2_arxiv_shart_v1('t2_audit_log') <> '' then
    raise exception 'ACC3: boshqa jadval shartlari o''zgarib qolgan';
  end if;
  -- nomzodlar orasida bekor bo'lmagan F-2 yoki fakt akt qatori HECH QACHON yo'q
  v := public.t2_arxiv_batch_v1('t2_akt_qator', 2000, null);
  if exists (select 1 from jsonb_array_elements(v) e join public.t2_akt a on a.id = (e->'r'->>'akt_id')::bigint
              where not (a.tur = 'f2' and a.holat = 'bekor')) then
    raise exception 'ACC4: bekor F-2 dan boshqa akt qatori nomzod bo''lib qoldi';
  end if;
  -- havola qilingan qator nomzod emas
  if exists (select 1 from jsonb_array_elements(v) e join public.t2_akt_qator r
              on (r.replaces_line_id = (e->>'k')::bigint or r.manba_akt_qator_id = (e->>'k')::bigint) and r.id <> (e->>'k')::bigint) then
    raise exception 'ACC5: havola qilingan qator nomzod bo''lib qoldi';
  end if;
  -- foydalanuvchi triggerlari yoqilgan holda qolgan (migratsiya ularni o'chirib qoldirmagan)
  if exists (select 1 from pg_trigger where tgrelid = 'public.t2_akt_qator'::regclass and not tgisinternal and tgenabled = 'D') then
    raise exception 'ACC6: t2_akt_qator da o''chirilgan trigger qolgan';
  end if;
  if has_function_privilege('anon', 'public.t2_arxiv_tikla_v1(text,text,jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.t2_arxiv_ochir_v1(text,text,text[])', 'execute') then
    raise exception 'ACC7: anon/authenticated ruxsati bor';
  end if;
end $$;
