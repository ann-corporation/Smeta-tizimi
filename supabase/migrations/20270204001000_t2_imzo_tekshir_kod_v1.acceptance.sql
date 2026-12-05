-- Acceptance: imzo tekshiruv kodi + boshqa kompaniya nomidan imzolash taqiqi (20270204001000). BEGIN ... ROLLBACK - hech narsa saqlanmaydi.
-- Sintetik ma'lumot; pul raqami YO'Q. Har qadam xatosi `IMZO-KOD qadam [<nom>]` bilan ko'tariladi.
-- Kod vektorlari frontend/src/lib/imzo/yadro.test.ts dagi qisqaKod() qiymatlari bilan bir xil (TS va SQL siljimasligi uchun).
begin;
create or replace function pg_temp._k(p_ok boolean, p_qadam text) returns void language plpgsql as $$
begin if p_ok is distinct from true then raise exception 'IMZO-KOD qadam [%]', p_qadam; end if; end $$;

do $t$
begin
  perform pg_temp._k(public._t2_imzo_kod_v1(repeat('0', 64)) = '00000-00000', 'kod nol');
  perform pg_temp._k(public._t2_imzo_kod_v1(repeat('f', 64)) = 'ZZZZZ-ZZZZZ', 'kod hammasi f');
  perform pg_temp._k(public._t2_imzo_kod_v1(repeat('0123456789abcdef', 4)) = '04HMA-SW9NF', 'kod vektor 1');
  perform pg_temp._k(public._t2_imzo_kod_v1(repeat('a1b2c3d4e5f60718293a4b5c6d7e8f90', 2)) = 'M6SC7-N75YR', 'kod vektor 2');
  perform pg_temp._k(public._t2_imzo_kod_v1('8' || repeat('0', 63)) = 'G0000-00000', 'kod yuqori bit');
  perform pg_temp._k(public._t2_imzo_kod_v1('xyz') is null, 'noto''g''ri xesh - null');
  -- ochiq kirish: noto'g'ri shakl va mavjud bo'lmagan kod bir xil javob
  perform pg_temp._k(public.t2_imzo_kod_ochiq_v1('abc')->>'code' = 'TOPILMADI', 'kod shakli');
  perform pg_temp._k(public.t2_imzo_kod_ochiq_v1('00000-00000')->>'code' = 'TOPILMADI', 'kod topilmadi');
  perform pg_temp._k(public.t2_imzo_kod_ochiq_v1(null)->>'code' = 'TOPILMADI', 'kod null');
  -- boshqa kompaniya nomidan imzo: ma'lumotga qaramasdan, hatto mavjud bo'lmagan hujjatda ham aniq kod
  perform pg_temp._k(public.t2_imzo_manba_v1(-1, -1, gen_random_uuid(), null, 'texnadzor', 1)->>'code' in ('ACTOR_NOT_FOUND', 'KALIT_YOQ', 'IMZO_BOSHQA_KOMPANIYA'), 'nomidan ishlovi');
  -- huquqlar
  perform pg_temp._k(not has_function_privilege('anon', 'public.t2_imzo_kod_ochiq_v1(text)', 'execute')
    and not has_function_privilege('authenticated', 'public.t2_imzo_kod_ochiq_v1(text)', 'execute'), 'huquq: anon/authenticated yo''q');
end $t$;
rollback;
