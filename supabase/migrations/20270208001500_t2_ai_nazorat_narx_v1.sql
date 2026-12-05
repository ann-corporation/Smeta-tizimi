-- Q3-AI-NAZORAT-QABUL-SAHIFA-20261205 — AI tahlil narx qatori: nazorat / qabul sahifalari AI yordamchisi (P15).
-- QO'LLANMAYDI (egasi tasdiqlaydi). Prod yozuvi yo'q; tungi poezd bilan, egasi tasdig'idan keyin.
-- BOG'LIQLIK: #886 (20270208000300_t2_token_narx_v2) — t2_token_narx_tolovchi jadvali. Usiz qo'llanmaydi (aniq xato).
-- Pul modeli v3: tahlil/AI PULLIK (#886 §b). Narx UYDIRILMAYDI: token 0, holat 'tasdiqlanmagan' (jadval sukuti);
-- yechish nuqtasi YO'Q. Narx kodi AI_TAHLIL_NAZORAT (amal_kodi kichik harf: jadval CHECK ^[a-z0-9_]+$).
-- Hisob kodlari (aiHisobli, profil smeta_ai): nazorat_yordam, qabul_yordam -> parametr.ai_amal_kodlari.
-- Eski t2_token_narx ga QO'SHILMAYDI: t2_token_sarfla_v1 u yerdagi faol amalni jonli narx deb oladi (#886 izohi).
-- Token yechadigan kod o'zgarmaydi (AI sarfi avvalgidek t2_agent_sarf_yoz_v1 orqali o'lchanadi).
begin;
set local lock_timeout = '5s';

do $$ begin
  if to_regclass('public.t2_token_narx_tolovchi') is null then
    raise exception 'BOGLIQLIK: t2_token_narx_tolovchi yo''q - avval 20270208000300_t2_token_narx_v2 (#886) qo''llansin';
  end if;
end $$;

insert into public.t2_token_narx_tolovchi (amal_kodi, tolovchi, toifa, birlik, komissiya_turi, token, holat, pul_oqimi, parametr, izoh) values
  ('ai_tahlil_nazorat', 'qiymat_oluvchi', 'pullik', 'amal', 'qatiy', 0, 'tasdiqlanmagan', 'ai_tahlil_nazorat',
   '{"narx_kodi": "AI_TAHLIL_NAZORAT", "ai_amal_kodlari": ["nazorat_yordam", "qabul_yordam"], "profil": "smeta_ai"}'::jsonb,
   'AI_TAHLIL_NAZORAT: nazorat/qabul sahifasi AI izoh va tekshiruvi (faqat o''qish). tasdiqlanmagan - narxni egasi belgilaydi')
on conflict (amal_kodi, tolovchi) do nothing;

commit;
