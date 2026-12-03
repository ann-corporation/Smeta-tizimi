// Inventar JSON ni skeletdan yaratadi: node supabase/tests/onboarding-rpc-inventory-build.mjs > supabase/tests/onboarding-rpc-inventory.json
// Qoida: mijoz o'qiydigan maydon ∩ funksiya o'z natija kalitlari; hammasi XULOSA kalitlarida bo'lsa "xavfsiz", aks holda "xavfli".
import { funksiyalar, inventarSkelet } from './onboarding-rpc-inventar.mjs';
export const XULOSA_KALIT = /^(ok|code|holat|status|xato|kod)$|(^|_)id$/;
const fm = new Map(funksiyalar().map((f) => [f.nom, f]));
const out = [];
for (const e of inventarSkelet()) {
  const f = fm.get(e.rpc);
  const natijaKalit = [...new Set([...f.body.matchAll(/'([a-z_][a-z0-9_]*)'\s*,/g)].map((m) => m[1]))].sort();
  const oqiladi = e.mijoz_maydonlari.filter((x) => natijaKalit.includes(x));
  const yoq = oqiladi.filter((x) => !XULOSA_KALIT.test(x));
  let holat; let sabab;
  if (!e.command) { holat = 'xavfli'; sabab = 'command aniqlanmadi (literal emas)'; }
  else if (!e.mijozlar.length) { holat = 'xavfli'; sabab = "mijoz chaqiruvi topilmadi (evristika qoldirgan bolishi mumkin), isbotlanmagan"; }
  else if (!oqiladi.length) { holat = 'xavfli'; sabab = 'mijoz bor, lekin o\'qiladigan maydonlar aniqlanmadi (butun javob uzatilishi mumkin)'; }
  else if (yoq.length) { holat = 'xavfli'; sabab = 'xulosada yo\'q: ' + yoq.join(','); }
  else { holat = 'xavfsiz'; sabab = 'o\'qiladigan maydonlarning hammasi xulosada'; }
  out.push({ rpc: e.rpc, imzo: e.imzo, command: e.command, natija_kalitlari: natijaKalit, mijoz_maydonlari: oqiladi, mijozlar: e.mijozlar, qoida_holat: holat, holat, sabab, pglite: null });
}
process.stdout.write(JSON.stringify(out, null, 1));
