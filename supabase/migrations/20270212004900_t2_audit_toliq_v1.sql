-- 20270212004900 — AUDIT TO'LIQ v1 (pre-launch audit): t2_audit_log ga oldin/keyin (o'zgargan kalitlar), BITTA umumiy trigger funksiya.
-- Eski holat-only t2_audit_trigger (akt, zayavka=t2_erp_taminot, shartnoma, tolov) shu migratsiyada yangisi bilan ALMASHTIRILADI (ikki marta yozilmaydi).
-- Aktor: mavjud sessiya sozlamasi t2.kim (+ qatorning kim/actor ustuni zaxirasi). Kompaniya: kompaniya_id | egasi_kompaniya_id | obyekt orqali.
-- Yengillik (Nano): UPDATE da FAQAT o'zgargan kalitlar, shovqin kalitlari (versiya/yangilandi...) hisobga olinmaydi (faqat ular o'zgarsa yozuv yo'q);
--   katta matn/jsonb qirqiladi, butun oldin/keyin 6000 belgidan oshsa faqat kalitlar ro'yxati; hisob/kesh jadvallariga trigger QO'YILMAYDI;
--   (kompaniya_id, yaratilgan_vaqt) indeksi. Append-only daftarlar (t2_bux_provodka, t2_token_harakat) ga trigger qo'yilmaydi (qatorlarning o'zi daftar).
-- Audit asosiy amalni YIQITMAYDI (xato yutiladi). Hech qanday real ma'lumot yozilmaydi. Prodga faqat L0 qo'llaydi.
set local lock_timeout = '5s';

alter table public.t2_audit_log add column if not exists oldin jsonb;
alter table public.t2_audit_log add column if not exists keyin jsonb;
comment on column public.t2_audit_log.oldin is 'Amaldan oldingi qiymatlar (UPDATE: faqat o''zgargan kalitlar; DELETE: butun qator, qirqilgan).';
comment on column public.t2_audit_log.keyin is 'Amaldan keyingi qiymatlar (UPDATE: faqat o''zgargan kalitlar; INSERT: butun qator, qirqilgan).';

create index if not exists t2_audit_log_komp_vaqt_idx on public.t2_audit_log (kompaniya_id, yaratilgan_vaqt desc);

-- Katta qiymatlarni qirqish (jsonb hajmi chegaralangan).
create or replace function public._t2_audit_qisqa_v1(p jsonb) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if p is null then return null; end if;
  select coalesce(jsonb_object_agg(e.k, case
           when jsonb_typeof(e.v) = 'string' and length(e.v #>> '{}') > 300 then to_jsonb(left(e.v #>> '{}', 300) || '…[qirqildi]')
           when jsonb_typeof(e.v) in ('object', 'array') and length(e.v::text) > 500 then to_jsonb('[katta ' || jsonb_typeof(e.v) || ': ' || length(e.v::text) || ' belgi]')
           else e.v end), '{}'::jsonb)
    into r from jsonb_each(p) e(k, v);
  if length(r::text) > 6000 then
    r := jsonb_build_object('_qirqildi', true, '_kalitlar', (select jsonb_agg(k) from jsonb_object_keys(r) k));
  end if;
  return r;
end $$;

-- Yagona umumiy audit trigger (AFTER INSERT OR UPDATE OR DELETE, FOR EACH ROW; tg_argv[0] = modul nomi).
create or replace function public.t2_audit_toliq_trigger() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_old jsonb; v_new jsonb; v_r jsonb; v_komp bigint; v_ob bigint; v_modul text; v_amal text; v_taf text; v_kim text;
  v_oldin jsonb; v_keyin jsonb; v_kalitlar text[];
  c_shovqin constant text[] := array['version', 'versiya', 'updated_at', 'yangilandi', 'lifecycle_updated_at', 'generator_sinx', 'f2_manba_versiya', 'esf_yangilandi'];
begin
  v_modul := coalesce(tg_argv[0], tg_table_name);
  if tg_op <> 'INSERT' then v_old := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;
  v_r := coalesce(v_new, v_old);

  if tg_op = 'UPDATE' then
    select array_agg(k order by k), jsonb_object_agg(k, v_old -> k), jsonb_object_agg(k, v_new -> k)
      into v_kalitlar, v_oldin, v_keyin
      from jsonb_object_keys(v_new) k
     where not (k = any (c_shovqin)) and (v_new -> k) is distinct from (v_old -> k);
    if v_kalitlar is null then return null; end if;      -- faqat shovqin o'zgargan: yozuv yo'q
  elsif tg_op = 'INSERT' then v_keyin := v_new;
  else v_oldin := v_old; end if;

  begin v_komp := coalesce(nullif(v_r ->> 'kompaniya_id', '')::bigint, nullif(v_r ->> 'egasi_kompaniya_id', '')::bigint);
  exception when others then v_komp := null; end;
  begin v_ob := nullif(v_r ->> 'obyekt_id', '')::bigint; exception when others then v_ob := null; end;
  if v_komp is null and v_ob is not null then select kompaniya_id into v_komp from public.t2_obyekt where id = v_ob; end if;
  if v_komp is null then return null; end if;           -- kompaniyasiz yozuv qoldirilmaydi

  v_kim := coalesce(nullif(current_setting('t2.kim', true), ''), nullif(v_r ->> 'kim', ''),
                    case when nullif(v_r ->> 'actor_id', '') is not null then 'actor:' || (v_r ->> 'actor_id')
                         when nullif(v_r ->> 'aktor_id', '') is not null then 'actor:' || (v_r ->> 'aktor_id')
                         when nullif(v_r ->> 'yaratdi_actor_id', '') is not null then 'actor:' || (v_r ->> 'yaratdi_actor_id') end);

  if tg_op = 'INSERT' then v_amal := 'yaratildi';
  elsif tg_op = 'DELETE' then v_amal := 'ochirildi';
  elsif 'holat' = any (v_kalitlar) then v_amal := 'holat: ' || coalesce(v_old ->> 'holat', '?') || ' → ' || coalesce(v_new ->> 'holat', '?');
  else v_amal := 'ozgardi'; end if;

  v_taf := case v_modul
    when 'akt' then upper(coalesce(v_r ->> 'tur', '?')) || ' ' || coalesce(v_r ->> 'raqam', '(raqamsiz)')
                    || coalesce(' · ' || to_char(nullif(v_r ->> 'hujjat_jami', '')::numeric, 'FM999,999,999,999') || ' so''m', '')
    when 'zayavka' then coalesce(v_r ->> 'buyurtma_raqami', '') || ' · ' || coalesce(v_r ->> 'maxsulot', '') || ' — ' || coalesce(v_r ->> 'miqdor', '') || ' ' || coalesce(v_r ->> 'birlik', '')
    when 'shartnoma' then coalesce(v_r ->> 'raqam', v_r ->> 'nom', 'shartnoma') || coalesce(' · ' || (v_r ->> 'taraf'), '')
    when 'tolov' then coalesce(to_char(nullif(v_r ->> 'summa', '')::numeric, 'FM999,999,999,999') || ' so''m', '') || coalesce(' · ' || (v_r ->> 'tur'), '')
    else v_modul || ' #' || coalesce(v_r ->> 'id', '?') || coalesce(' · ' || nullif(v_r ->> 'raqam', ''), '') end;
  if tg_op = 'UPDATE' then v_taf := left(v_taf || ' · o''zgargan: ' || array_to_string(v_kalitlar, ', '), 400); end if;

  insert into public.t2_audit_log (kompaniya_id, obyekt_id, kim, amal_turi, modul, tafsilot, oldin, keyin)
  values (v_komp, v_ob, v_kim, v_amal, v_modul, v_taf, public._t2_audit_qisqa_v1(v_oldin), public._t2_audit_qisqa_v1(v_keyin));
  return null;
exception when others then
  -- Audit ASOSIY AMALNI YIQITMASIN.
  return null;
end $$;
revoke all on function public.t2_audit_toliq_trigger() from public, anon, authenticated;
revoke all on function public._t2_audit_qisqa_v1(jsonb) from public, anon, authenticated;

-- Triggerlarni ulash: eski 4 trigger olib tashlanadi, yangisi qo'yiladi (jadval yo'q bo'lsa — o'tkaziladi).
do $do$
declare x record;
begin
  -- eski holat-only triggerlar (qo'sh yozuv bo'lmasin)
  for x in select * from (values ('t2_akt', 't2_audit_akt'), ('t2_erp_taminot', 't2_audit_zayavka'), ('t2_shartnoma', 't2_audit_shartnoma'), ('t2_tolov', 't2_audit_tolov')) v(t, g) loop
    if to_regclass('public.' || x.t) is not null then execute format('drop trigger if exists %I on public.%I', x.g, x.t); end if;
  end loop;
  for x in select * from (values
      ('t2_akt', 'akt'), ('t2_erp_taminot', 'zayavka'), ('t2_shartnoma', 'shartnoma'), ('t2_tolov', 'tolov'),
      ('t2_azolik', 'azolik'), ('t2_forma3', 'forma3'), ('t2_bitim', 'bitim'), ('t2_aosr', 'aosr'),
      ('t2_tolov_sorov', 'tolov_sorov'), ('t2_hr_oylik', 'hr_oylik'),
      ('t2_bux_bank_qator', 'bux_bank_qator'), ('t2_bux_davr', 'bux_davr'), ('t2_bux_ish_haqi_hujjat', 'bux_ish_haqi_hujjat'),
      ('t2_bux_kassa_order', 'bux_kassa_order'), ('t2_bux_os', 'bux_os'), ('t2_bux_sozlama', 'bux_sozlama')) v(t, m) loop
    if to_regclass('public.' || x.t) is not null then
      execute format('drop trigger if exists t2_audit_toliq on public.%I', x.t);
      execute format('create trigger t2_audit_toliq after insert or update or delete on public.%I for each row execute function public.t2_audit_toliq_trigger(%L)', x.t, x.m);
    end if;
  end loop;
end $do$;

-- Superadmin audit ko'rinishi: oldin/keyin ham qaytadi (imzo o'zgarmaydi).
create or replace function public.t2_boshqaruv_audit_v1(p_actor_id bigint, p_qidiruv text default null, p_kompaniya_id bigint default null, p_oldin_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_q text := nullif(btrim(coalesce(p_qidiruv, '')), '');
begin
  perform public._t2_boshqaruv_tekshir(p_actor_id);
  return (select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]') from (
    select jsonb_build_object('id', a.id, 'vaqt', a.yaratilgan_vaqt, 'kompaniya_id', a.kompaniya_id, 'kompaniya', k.nom, 'obyekt_id', a.obyekt_id,
        'kim', a.kim, 'amal', a.amal_turi, 'modul', a.modul, 'tafsilot', left(a.tafsilot, 500), 'oldin', a.oldin, 'keyin', a.keyin) x
      from t2_audit_log a left join t2_kompaniya k on k.id = a.kompaniya_id
     where (p_kompaniya_id is null or a.kompaniya_id = p_kompaniya_id)
       and (p_oldin_id is null or a.id < p_oldin_id)
       and (v_q is null or a.amal_turi ilike '%' || v_q || '%' or a.modul ilike '%' || v_q || '%' or a.tafsilot ilike '%' || v_q || '%' or a.kim ilike '%' || v_q || '%')
     order by a.id desc limit 200) q);
end $$;
