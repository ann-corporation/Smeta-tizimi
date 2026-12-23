// Audit chegarasi — prod bilan bir xil: t2_audit_log.obyekt_id HAQIQIY FK bilan (supabase/baseline/inventory/constraints.json, columns.json).
// Oddiy stub (`select $$`) FK ni yashirardi: obyekt bo'lmagan id audit yozuvini prodda yiqitardi, testda esa o'tib ketardi.
// Talab: public.t2_kompaniya(id) va public.t2_obyekt(id) unique bo'lsin (obyekt jadvali yo'q bo'lsa yaratiladi).
// nusxa: testning eski kuzatuv jadvali uchun qo'shimcha SQL, masalan 'insert into public.audit_fix values (p_amal_turi)'.
export const auditFkSql = ({ nusxa = '' } = {}) => `
  create table if not exists public.t2_obyekt(id bigint primary key, kompaniya_id bigint);
  create table public.t2_audit_log(id bigint generated always as identity primary key,
    kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
    obyekt_id bigint references public.t2_obyekt(id) on delete set null,
    kim text, amal_turi text not null, modul text not null, tafsilot text, ip_manzil text, yaratilgan_vaqt timestamptz default now());
  drop function if exists public.t2_audit_yoz(bigint, text, text, bigint, text, text, text);
  create function public.t2_audit_yoz(p_kompaniya_id bigint, p_amal_turi text, p_modul text, p_obyekt_id bigint, p_tafsilot text, p_kim text, p_ip text)
  returns void language sql security definer as $audit$
    insert into public.t2_audit_log(kompaniya_id, amal_turi, modul, obyekt_id, tafsilot, kim, ip_manzil)
      values (p_kompaniya_id, p_amal_turi, p_modul, p_obyekt_id, p_tafsilot, p_kim, p_ip);
    ${nusxa}
  $audit$;`;
export const AUDIT_FK_MIGRATSIYA = '../migrations/20270215130000_t2_audit_obyekt_id_v1';
