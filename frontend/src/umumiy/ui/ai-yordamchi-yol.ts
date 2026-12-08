/**
 * Global AI yordamchi (Jarvis) qaysi yo'llarda umuman yuklanadi. INTRO-TEZLIK-20261203: ommaviy bosh sahifa («/») uchun YUKLANMAYDI —
 * AiHelper ~160 ta qo'shimcha chunk (≈1.4 MB, admin kodi bilan) tortardi va kirmagan mehmonga kerak emas. Admin qobig'i uni o'zi
 * montaj qiladi, shuning uchun u ham bu yerda chiqarib tashlanadi.
 */
export function aiYordamchiKerakmi(pathname: string): boolean {
  if (pathname === '/' || pathname === '') return false;
  /* Qobiq (/q): asbob oynalari (iframe) ichidagi admin qobig'i yordamchini o'zi montaj qiladi. */
  if (pathname === '/q' || pathname.startsWith('/q/')) return false;
  return !(pathname === '/admin' || pathname.startsWith('/admin/'));
}
