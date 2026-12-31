-- AUDIT 2026-12-30 TUZATISHLARI (bitta partiya = bitta schema reload). QO'LLANMAGAN: egasi prodda qo'llaydi.
--
-- 1) QAYTARIM ISHORASI (pul). 20270220160000 qoidasi (egasi 2026-12-24): qaytarilgan pul to'langandan BIR MARTA ayiriladi,
--    o'qishda «-abs(summa)» (forma manfiy, 1C importi musbat saqlaydi). Undan KEYIN yozilgan uchta funksiya yana «-summa» bilan
--    yaratilgan: forma orqali kiritilgan qaytarim qo'shilib ketadi (100 to'landi, 30 qaytarildi = 130; to'g'risi 70).
--      t2_zakazchik_bugun_v1        - 20270227100000 funksiyani eski (yamoqdan oldingi) matndan to'liq qayta yaratgan;
--      t2_sub_qamrov_hisob_kitob_v1 - 20270302110000 (subpudrat hisob-kitobi, ikki tomonga ko'rinadi);
--      t2_zakazchik_sverka_v1       - 20270302150000 (chop etiladigan akt-sverka qatorlari).
--    FAQAT O'QISH yig'indilari: t2_tolov yozuvlari o'zgarmaydi. Ta'rif amaldagisidan olinadi (matn yamog'i), qayta qo'llash zararsiz.
--    Prodda yo'q funksiya (migratsiyasi hali qo'llanmagan) o'tkazib yuboriladi: uning migratsiya fayli ham shu PR da tuzatilgan.
--    Uy sotuvi (t2_sotuv_*) tegilmaydi: boshqa jadval, summa doim musbat.
-- 2) VERSIYA QO'RIQCHISI: t2_versiya_xabardorlik_audit_v1() prodda 6 qator qaytarardi - kesh bekor qilish triggerlari
--    't2_qator' ni faqat yorliq (matn) sifatida uzatadi, jadvalni o'qimaydi. Ruxsat ro'yxatiga «texnik» sabab bilan yoziladi (AGENTS 2c).
-- 3) RUXSAT: t2_f2_resurs_tushgan_royxat_v1 SECURITY DEFINER, p_actor_id ga ishonadi va `authenticated` ga ochiq edi.
--    Sayt faqat service_role orqali chaqiradi; brauzer roli olib tashlanadi.
-- 4) KAMCHILIK TRIAGE: AI xizmati ishlamaganda (balans, o'chirgich, vaqt) olingan hisobotlar urinish sanalmasdan navbatga qaytadi.
--    Avval har hisobot 3 soatda 3 urinishini sarflab butunlay «xato» bo'lardi. Faqat `jarayonda` qatorlarga tegadi (o'zgarganiga yozadi).
--    Idempotentlik: operation_id yo'q - fon (cron) texnik amali, takror chaqiruv hech narsani o'zgartirmaydi (holat endi `jarayonda` emas).

do $p$
declare
  r record; d text; n text;
  naqsh constant text := '(case when (\w+)\.tur = ''qaytarim'' then )-\2\.summa( else \2\.summa end)';
  nomlar constant text[] := array['t2_zakazchik_bugun_v1', 't2_sub_qamrov_hisob_kitob_v1', 't2_zakazchik_sverka_v1'];
begin
  for r in select p.proname, p.oid from pg_proc p
            where p.proname = any (nomlar) and p.pronamespace = 'public'::regnamespace and p.prokind = 'f' loop
    d := pg_get_functiondef(r.oid);
    n := regexp_replace(d, naqsh, '\1-abs(\2.summa)\3', 'g');
    if n <> d then execute n;
    elsif d !~ 'then -abs\(\w+\.summa\) else' then raise exception 'AUDIT_TUZATISH: % qaytarim langari topilmadi', r.proname; end if;
  end loop;
end $p$;

insert into public.t2_versiya_xabardorlik_ruxsat (nom, toifa, sabab) values
  ('_t2_kesh_t2_qator_ins', 'texnik', 'hisob keshi bekor qilish triggeri: t2_qator faqat yorliq, jadval o''qilmaydi'),
  ('_t2_kesh_t2_qator_upd', 'texnik', 'hisob keshi bekor qilish triggeri: t2_qator faqat yorliq, jadval o''qilmaydi'),
  ('_t2_kesh_t2_qator_del', 'texnik', 'hisob keshi bekor qilish triggeri: t2_qator faqat yorliq, jadval o''qilmaydi'),
  ('_t2_narx_kesh_t2_qator_ins', 'texnik', 'narx keshi bekor qilish triggeri: t2_qator faqat yorliq, jadval o''qilmaydi'),
  ('_t2_narx_kesh_t2_qator_upd', 'texnik', 'narx keshi bekor qilish triggeri: t2_qator faqat yorliq, jadval o''qilmaydi'),
  ('_t2_narx_kesh_t2_qator_del', 'texnik', 'narx keshi bekor qilish triggeri: t2_qator faqat yorliq, jadval o''qilmaydi')
on conflict (nom) do update set toifa = excluded.toifa, sabab = excluded.sabab;

do $r$
begin
  if to_regprocedure('public.t2_f2_resurs_tushgan_royxat_v1(bigint,bigint)') is not null then
    revoke execute on function public.t2_f2_resurs_tushgan_royxat_v1(bigint, bigint) from authenticated;
  end if;
end $r$;

create or replace function public.t2_kamchilik_triage_qaytar_v1(p_idlar bigint[]) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_soni integer;
begin
  update public.t2_kamchilik k
     set triage_holat = 'navbat', triage_urinish = greatest(k.triage_urinish - 1, 0), yangilandi = now()
   where k.id = any (coalesce(p_idlar, '{}'::bigint[])) and k.triage_holat = 'jarayonda';
  get diagnostics v_soni = row_count;
  return jsonb_build_object('ok', true, 'qaytarildi', v_soni);
end $$;
comment on function public.t2_kamchilik_triage_qaytar_v1(bigint[]) is
  'Kamchilik triage: AI xizmati ishlamaganda olingan (jarayonda) hisobotlarni urinish sanamasdan navbatga qaytaradi. Faqat fon ishi (service_role).';
revoke all on function public.t2_kamchilik_triage_qaytar_v1(bigint[]) from public, anon, authenticated;
grant execute on function public.t2_kamchilik_triage_qaytar_v1(bigint[]) to service_role;
