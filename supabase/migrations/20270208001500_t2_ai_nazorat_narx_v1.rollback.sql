-- Q3-AI-NAZORAT-QABUL-SAHIFA-20261205 rollback: faqat shu migratsiya qo'shgan qator. Egasi narxni tasdiqlagan bo'lsa o'chirilmaydi.
begin;
set local lock_timeout = '5s';
delete from public.t2_token_narx_tolovchi
 where amal_kodi = 'ai_tahlil_nazorat' and tolovchi = 'qiymat_oluvchi' and holat = 'tasdiqlanmagan' and token = 0;
commit;
