/**
 * chiqish.ts — YAGONA tizimdan chiqish. Sessiya cookie serverda o'chiriladi (`/api/chiqish` — HttpOnly cookie ni
 * JavaScript o'chira olmaydi), keyin kompaniya konteksti va kesh tozalanadi. Har qanday qobiq shu funksiyani ishlatsin —
 * aks holda keyingi foydalanuvchi oldingi kompaniya kontekstini ko'radi.
 */
import { qoralamaHammasiniOchir } from '../../lib/fakt-jurnal-qoralama';
import { menKeshTozala } from '../../api/men-kesh';

const KONTEKST_KALITLAR = ['t2_kompaniya_kontekst', 't2_active_kompaniya', 't2_global_rejim', 't2_kompaniya_id'];

export async function tizimdanChiq() {
  try { await fetch('/api/chiqish', { method: 'POST', credentials: 'same-origin' }); } catch { /* tarmoq bo'lmasa ham kontekst tozalanadi */ }
  try {
    document.cookie = 'sess=; Max-Age=0; path=/';
    for (const k of KONTEKST_KALITLAR) localStorage.removeItem(k);
    for (let i = sessionStorage.length - 1; i >= 0; i--) { const k = sessionStorage.key(i); if (k && k.startsWith('fz-ruxsat-ok:')) sessionStorage.removeItem(k); }
    qoralamaHammasiniOchir(localStorage); // saqlanmagan fakt qoralamalari keyingi hisobga o'tib ketmasin
    menKeshTozala(); // qobiqning saqlangan sessiya/profil nusxasi
  } catch { /* private mode */ }
  window.location.href = '/';
}
