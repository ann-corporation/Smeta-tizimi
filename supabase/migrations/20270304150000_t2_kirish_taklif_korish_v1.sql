-- 20270304150000 - TAKLIFNI QABUL QILISHDAN OLDIN KO'RISH: kim taklif qildi va qaysi lavozimga (faqat o'qish).
-- MUAMMO: /qoshil/:kod va /taklif/:token sahifalari kompaniya nomini ham, lavozimni ham ko'rsatmasdi: taklif qilingan odam kim chaqirganini bilmay ro'yxatdan o'tishi kerak edi;
--   /kompaniya-taklif/:kod esa faqat kirgan odamga ko'rsatardi (t2_kompaniya_taklif_korish_v1 aktor so'raydi - o'zgarmaydi).
-- YECHIM: bitta o'qish funksiyasi. Xesh egasi (havolani olgan odam) kompaniya nomi va lavozimini ko'radi; obyekt, summa, telefon, ism, a'zolar QAYTMAYDI.
--   Sirni topib bo'lmaydi: 12-15 belgili kod yoki 24 baytli token xeshi; urinish IP bo'yicha soatiga 60 ta (mavjud _t2_kirish_limit_v1). Topilmagan taklif sababi aytilmaydi
--   (faqat /qoshil havolasida: muddati o'tgan / joylar tugagan - t2_ish_joyi_qoshil_v1 ham aynan shuni aytadi).
-- Domen: kirish / a'zolik. Yangi jadval yo'q, ma'lumot o'zgarmaydi (faqat limit hisoblagichi). Applied: YO'Q (L0 qo'llaydi; avval acceptance).
begin;
set local lock_timeout = '3s';

create or replace function public.t2_kirish_taklif_korish_v1(p_tur text, p_xesh text, p_ip_belgi text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_nom text; v_rol text; v_h public.t2_ish_joyi_taklif%rowtype;
begin
  if p_tur is null or p_tur not in ('havola', 'telefon', 'kompaniya') or coalesce(p_xesh, '') !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('ok', false, 'code', 'TAKLIF_YAROQSIZ');
  end if;
  if not public._t2_kirish_limit_v1('taklif_ip', 'korish:' || coalesce(p_ip_belgi, '-'), interval '1 hour', 60) then
    return jsonb_build_object('ok', false, 'code', 'LIMIT');
  end if;
  if p_tur = 'havola' then
    select * into v_h from public.t2_ish_joyi_taklif where kod_xesh = p_xesh;
    if not found or v_h.holat <> 'faol' then return jsonb_build_object('ok', false, 'code', 'TAKLIF_YAROQSIZ'); end if;
    if v_h.muddat < now() then return jsonb_build_object('ok', false, 'code', 'TAKLIF_MUDDATI_OTGAN'); end if;
    if v_h.foydalanildi >= v_h.max_soni then return jsonb_build_object('ok', false, 'code', 'TAKLIF_TOLDI'); end if;
    select k.nom, v_h.rol into v_nom, v_rol from public.t2_kompaniya k where k.id = v_h.kompaniya_id and k.faol;
  elsif p_tur = 'telefon' then
    select k.nom, t.rol into v_nom, v_rol from public.t2_kirish_taklif t join public.t2_kompaniya k on k.id = t.kompaniya_id and k.faol
     where t.token_xesh = p_xesh and t.holat = 'kutmoqda' and t.tugaydi > now() and t.urinishlar < 5;
  else
    select k.nom, a.qabul_rol into v_nom, v_rol from public.t2_tomon_aloqa a join public.t2_kompaniya k on k.id = a.taklif_kompaniya_id and k.faol
     where a.kod_xesh = p_xesh and a.holat = 'taklif' and a.havola_holat = 'ochiq' and a.qabul_kompaniya_id is null and a.kod_muddati > now();
  end if;
  if v_nom is null then return jsonb_build_object('ok', false, 'code', 'TAKLIF_YAROQSIZ'); end if;
  return jsonb_build_object('ok', true, 'kompaniya', v_nom, 'rol', v_rol);
end $f$;
comment on function public.t2_kirish_taklif_korish_v1(text, text, text) is 'taklif_korish_v1: taklif egasi qabul qilishdan oldin kompaniya nomi va lavozimini ko''radi (kirmasdan). Faqat o''qish.';
revoke all on function public.t2_kirish_taklif_korish_v1(text, text, text) from public, anon, authenticated;
grant execute on function public.t2_kirish_taklif_korish_v1(text, text, text) to service_role;

notify pgrst, 'reload schema';
commit;
