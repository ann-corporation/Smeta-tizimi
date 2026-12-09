-- T2: ochiq qolgan tranzaksiya qulfni osiltirib qo'ymasin.
--
-- SABAB (2026-12-09): MCP/agent ulanishi (postgres, Supavisor orqali) snapshot yozib,
-- tranzaksiyani yopmay ~40 daqiqa "idle in transaction" turdi va advisory yozish qulfini
-- ushlab qoldi — PTO agent akt yozolmadi ("qulfda"). Server sekinligida tool timeout bo'ladi,
-- lekin bazadagi tranzaksiya yopilmaydi.
--
-- Yechim: to'g'ridan-to'g'ri ulanish roli (postgres) va API roli (authenticator) uchun
-- 2 daqiqa harakatsiz ochiq tranzaksiya avtomatik yopiladi (ROLLBACK). Faol ishlayotgan
-- so'rovga ta'sir qilmaydi (statement_timeout alohida). Yangi ulanishlardan kuchga kiradi.

alter role postgres set idle_in_transaction_session_timeout = '120s';
alter role authenticator set idle_in_transaction_session_timeout = '120s';
