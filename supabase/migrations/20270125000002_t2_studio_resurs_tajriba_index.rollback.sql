-- pg-delta: transaction=false
-- Roll this back before 20270125000001. A failed concurrent build may leave an invalid index.
drop index concurrently if exists public.t2_studio_resurs_tajriba_kod_idx;
