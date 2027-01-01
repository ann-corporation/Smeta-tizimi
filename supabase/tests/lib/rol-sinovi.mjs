// Rol sinovi yozish uchun kichik asbob. Har tekshiruv HAQIQIY shlyuz + SQL dan o'tadi (rol-sahna.mjs). Uch tur:
//   mumkin — rol buni QILA OLISHI shart;  taqiq — rolga RAD etilishi shart (xato, 5xx yoki «maydon yetishmaydi» rad hisoblanmaydi);
//   raqam — hujjat va pul raqami qo'lda hisoblanganiga teng.
// { nuqson, yopadi: '<migratsiya raqami>' } — tuzatish boshqa PR da: o'sha migratsiya repoga tushgan zahoti belgi o'z-o'zidan kuchini yo'qotadi va tekshiruv qat'iy bo'ladi (birlashtirish tartibiga bog'liq emas).
// Ma'lum nuqson: { nuqson: 'R-xx sabab' } — hozir yiqilishi kutiladi va hisobotda alohida turadi; tuzalib qolsa TUZALGAN deb aytiladi (belgi olib tashlansin).
import { readdirSync } from 'node:fs';
import { sahnaOch } from './rol-sahna.mjs';

const RUXSAT_KOD = /PERMISSION|RUXSAT|ROL_YETARLI|AZO_EMAS|DENIED|FORBIDDEN|WRITE_ROLE|TARGET_SCOPE|BEGONA|BIRIKTIRILMAGAN|TOPILMADI|NOT_FOUND|TOMON_EMAS|DOIRA|OBYEKT_YOQ|ALOQA_YOQ|ROLE|AKTOR|ACTOR|SCOPE|SOD_/i;
const qisqa = (x) => { const s = typeof x === 'string' ? x : JSON.stringify(x); return (s ?? 'undefined').slice(0, 420); };

const MIG = readdirSync(new URL('../../migrations/', import.meta.url)); const tushgan = (raqam) => MIG.some((f) => f.startsWith(raqam + '_'));
export async function rolSinovi(rol, fn) {
  const c = await sahnaOch(); const { G, S } = c; const natija = [];
  G.env.HAMKOR_YOZISH = '1'; // rollar to'liq (ochiq) holatda yuradi; yopiq holat va saytdagi sukut: rollar/hamkor-kalit.mjs
  const yoz = (tur, nom, ok, tafsil, { nuqson: belgi, yopadi } = {}) => {
    const nuqson = yopadi && tushgan(yopadi) ? undefined : belgi;
    const holat = nuqson ? (ok ? 'TUZALGAN' : 'MALUM') : ok ? 'PASS' : 'FAIL';
    natija.push({ rol, tur, nom, holat, ...(ok && !nuqson ? {} : { tafsil: qisqa(tafsil), ...(nuqson ? { nuqson } : {}) }) }); return ok;
  };
  /** /api/sb RPC javobini `natija` ichiga o'raydi: ichki rad ham rad. */
  const ich = (r) => (r.j?.ok !== false && r.j?.natija && r.j.natija.ok === false ? r.j.natija : r.j);
  const okmi = (r) => r.status >= 200 && r.status < 300 && ich(r)?.ok !== false;
  /** Rad: 401/403, yoki 200/4xx da ruxsat/egalik ma'nosidagi kod. Server yiqilishi (5xx) va shakl xatosi (400, kodsiz) rad EMAS. */
  const radmi = (r) => r.status === 401 || r.status === 403 || (r.status < 500 && ich(r)?.ok === false && (RUXSAT_KOD.test(String(ich(r).code ?? '') + ' ' + String(ich(r).kod ?? '')) || /\(40[13]\)|ruxsat yo|huquqingiz yo/i.test(String(ich(r).error ?? ''))));

  /** kim('K', 'omborchi') — shu odam nomidan so'rovlar. kompaniya_id va operation_id o'zi qo'yiladi (berilsa — berilgani). */
  const kim = (komp, r) => {
    const id = typeof komp === 'number' ? komp : S[komp].u[r]; const kid = typeof komp === 'number' ? r : S[komp].id;
    if (!id) throw new Error(`sahnada yo'q: ${komp}/${r}`);
    const t = (b, opid) => ({ kompaniya_id: kid, ...(opid ? { operation_id: crypto.randomUUID() } : {}), ...b });
    return { id, kid, nom: `${komp}/${r}`,
      /** /api/sb-yoz {amal} — yozish buyrug'i */ yoz: (amal, b = {}) => G.chaqir(id, '/api/sb-yoz', { body: { amal, ...t(b, true) } }),
      /** /api/sb {soro} — o'qish RPC */ soro: (soro, b = {}) => G.chaqir(id, '/api/sb', { body: { soro, ...t(b) } }),
      /** /api/sb {jadval, filtr} — jadval o'qish */ jadval: (jadval, filtr, b = {}) => G.chaqir(id, '/api/sb', { body: { jadval, filtr, ...t(b) } }),
      /** istalgan yo'l: GET (query ob'ekti) */ ol: (yol, q = {}) => G.chaqir(id, yol + '?' + new URLSearchParams(Object.entries(t(q)).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)]))),
      /** istalgan yo'l: POST */ yubor: (yol, b = {}) => G.chaqir(id, yol, { body: t(b, true) }) };
  };
  const qadam = async (nom, f) => { try { await f(); } catch (e) { yoz('qadam', nom, false, 'KUTILMAGAN: ' + (e.stack ?? e).toString().split('\n').slice(0, 3).join(' / ')); } };
  await fn({ ...c, kim, qadam,
    mumkin: (nom, r, o) => { yoz('mumkin', nom, okmi(r), { status: r.status, j: r.j }, o); return r.j; },
    taqiq: (nom, r, o) => { yoz('taqiq', nom, radmi(r), okmi(r) ? { XAVF: 'QABUL QILINDI', status: r.status, j: r.j } : { status: r.status, j: r.j }, o); return r.j; },
    /** aniq biznes rad (masalan qoldiq yetmaydi): kod mos bo'lishi shart */ radKod: (nom, r, kod, o) => { const x = ich(r); const k = String(x?.code ?? x?.kod ?? x?.sabab ?? ''); yoz('mumkin', nom, r.status < 500 && !okmi(r) && (kod instanceof RegExp ? kod.test(k + ' ' + (x?.error ?? x?.xabar ?? '')) : k === kod), { status: r.status, j: r.j, kutilgan: String(kod) }, o); return r.j; },
    teng: (nom, a, b, o) => yoz('raqam', nom, JSON.stringify(a) === JSON.stringify(b), { haqiqiy: a, kutilgan: b }, o),
    rost: (nom, shart, tafsil, o) => yoz('raqam', nom, !!shart, tafsil ?? 'shart bajarilmadi', o),
    otkazildi: (nom, sabab) => natija.push({ rol, tur: 'sinalmadi', nom, holat: 'SINALMADI', tafsil: sabab }) });
  if (G.tashqi.length) yoz('qadam', 'tashqi tarmoqqa chiqilmagan', true); // chiqishga urinish bloklangan; ro'yxat hisobotda
  process.stdout.write('\n@@ROL ' + JSON.stringify({ rol, natija, tashqi: [...new Set(G.tashqi)] }) + '\n');
  if (!process.env.SINOV_YIGMA) chop({ rol, natija });
  process.exit(natija.some((n) => n.holat === 'FAIL') ? 1 : 0);
}
const BELGI = { PASS: '  ok  ', FAIL: 'XATO  ', MALUM: 'nuqson', TUZALGAN: 'TUZALGAN', SINALMADI: 'sinalmadi' };
export function chop({ rol, natija }, { qisqa: q = false } = {}) {
  console.log(`\n── ${rol}`);
  for (const n of natija) if (!q || n.holat !== 'PASS') console.log(`${BELGI[n.holat]} [${n.tur}] ${n.nom}${n.nuqson ? `  {${n.nuqson}}` : ''}${n.tafsil ? '\n         ' + n.tafsil : ''}`);
}
