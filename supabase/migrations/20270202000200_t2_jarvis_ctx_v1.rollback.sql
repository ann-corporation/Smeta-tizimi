-- Rollback: 20270202000200 — Jarvis suhbat konteksti. Faqat shu migratsiya yaratgan obyektlar o'chadi
-- (saqlangan kontekst yo'qoladi; mijoz xotirasidagi `ctx` va suhbat matni qoladi — «shu akt» faqat joriy sahifa ichida ishlaydi).
drop function if exists public.t2_jarvis_ctx_tozala_v1(integer);
drop function if exists public.t2_jarvis_ctx_yoz_v1(bigint, bigint, text, jsonb);
drop function if exists public.t2_jarvis_ctx_ol_v1(bigint, bigint, text);
drop function if exists public._t2_jarvis_ctx_tozala_v1(bigint, jsonb);
drop table if exists public.t2_jarvis_ctx;
