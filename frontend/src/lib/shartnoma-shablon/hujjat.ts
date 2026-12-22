/**
 * shartnoma-shablon/hujjat.ts — hujjat modelini (matn.ts) .xlsx ga yozish: markaziy hujjat dvigateli (`hujjat-yozuvchi`, RasmiyVaraq),
 * yangi bog'liqlik yo'q. Ekrandagi ko'rinish bilan bir xil model — matn ikki joyda yozilmaydi.
 * Yetishmagan joylar hujjat oxirida «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ» sifatida chiqadi.
 */
import { RasmiyVaraq, rasmiyKitob, type RasmiyUstun } from '../hujjat-yozuvchi';
import { CHIZIQ, IMZO_BOLIM, imzoQatori } from './matn';
import type { HujjatModeli } from './turlar';

export type ShartnomaFayl = { bytes: Uint8Array; faylNomi: string; yetishmaydi: number; yacheykalar: number };

const ustun = (sarlavha: string, kenglik: number, tur: RasmiyUstun['tur'] = 'matn'): RasmiyUstun => ({ sarlavha, kenglik, tur });

export function hujjatVaraq(h: HujjatModeli): RasmiyVaraq {
  const vq = new RasmiyVaraq({
    nom: 'Документ', kattaHarf: false, sarlavha: h.sarlavha, yonalish: 'portrait', muzlatma: false,
    ostSarlavha: h.ostSarlavha,
    titul: [['Место и дата:', h.joySana]],
    ustunlar: [ustun('№', 7, 'tartib'), ustun('Содержание', 93)],
  });
  vq.qator('oddiy', [null, h.kirish]);
  h.bolimlar.forEach((b, i) => {
    vq.qator('bolim', [`${i + 1}.`, b.nom]);
    b.bandlar.forEach((x, j) => vq.qator('oddiy', [x.startsWith('— ') ? null : `${i + 1}.${j + 1}`, x]));
  });
  vq.bosh();
  vq.sarlavhaMatn(IMZO_BOLIM);
  for (const s of h.imzolar) {
    vq.bosh();
    vq.blok([{ c1: 0, c2: 1, matn: `${s.rol}: ${s.nom ?? CHIZIQ}`, tur: 'qalin' }]);
    const rek = s.rekvizit.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('; ');
    vq.blok([{ c1: 0, c2: 1, matn: rek || `ИНН, адрес, банковские реквизиты: ${CHIZIQ}`, tur: 'qiymat' }]);
    vq.blok([{ c1: 0, c2: 1, matn: imzoQatori(s), tur: 'imzo' }], 24);
  }
  vq.diqqat(h.yetishmaydi.map((y) => ({ nom: y.nom, sabab: y.sabab })));
  return vq;
}

export function hujjatXlsx(h: HujjatModeli): ShartnomaFayl {
  const r = rasmiyKitob([hujjatVaraq(h)]);
  return { bytes: r.bytes, faylNomi: h.faylNomi, yetishmaydi: h.yetishmaydi.length, yacheykalar: r.yacheykalar };
}
