import { describe, expect, it } from 'vitest';
import { faollashtirishFarqi, type FPozitsiya, type VQator } from './faollashtirish-farq';
import type { MoslikQator } from './turlar';

const eski: VQator[] = [
  { id: 1, ota_id: null, tur: 'rz', kat: null, hajm: null, narx: null, summa: 1000 },
  { id: 2, ota_id: 1, tur: 'bl', kat: null, hajm: 10, narx: null, summa: 1000 },
  { id: 3, ota_id: 2, tur: 'rs', kat: 'МАТ', hajm: 10, narx: 100, summa: 1000 },
];
const yangi: VQator[] = [
  { id: 11, ota_id: null, tur: 'rz', kat: null, hajm: null, narx: null, summa: 800 },
  { id: 12, ota_id: 11, tur: 'bl', kat: null, hajm: 8, narx: null, summa: 800 },
  { id: 13, ota_id: 12, tur: 'rs', kat: 'МАТ', hajm: 8, narx: 100, summa: 800 },
];
const poz: FPozitsiya = { id: 101, versiya_id: 9, tartib: 1, ls_kod: null, ls_nom: 'E', razdel: 'R', blok: null, raqam: null, kod: 'K', nom: 'ИШ', birlik: 'М3', hajm: 10, resurslar: null, manba: { qator_id: 2, tur: 'bl' } };
const mos: MoslikQator = { id: 1, versiya_id: 9, pozitsiya_id: 101, qator_id: 12, holat: 'kamaygan', ishonch: 100, usul: 'kod_nom_birlik', birlik_farq: false, eski_hajm: 10, joriy_hajm: 8, joriy_kod: null, joriy_nom: null, joriy_birlik: null, tasdiq: 'avto', qaror: 'kutilmoqda', qurilgan_hajm: null, qaror_izoh: null, qaror_vaqt: null, versiya: 1 };
const run = (f2: { qator_id: number; f2_hajm: number | null; f2_summa: number | null }[]) =>
  faollashtirishFarqi({ pozitsiyalar: [poz], mosliklar: [mos], eskiQatorlar: eski, yangiQatorlar: yangi, f2 });

describe('faollashtirishFarqi: F2 summa noma\'lum 0 bo\'lib yashirilmaydi (eski vs yangi)', () => {
  it('hammasi ma\'lum: raqamlar eski bilan bir xil (f2 {hajm, summa}), f2Nomalum 0', () => {
    const r = run([{ qator_id: 2, f2_hajm: 4, f2_summa: 400 }]);
    expect(r.qatorlar[0].f2).toEqual({ hajm: 4, summa: 400 });
    expect(r.jami.f2Summa).toBe(400);
    expect(r.jami.minus).toBe(400);
    expect(r.jami.f2Nomalum).toBe(0);
  });
  it('F2 summa null: summa 0 qoladi (ma\'lumlar yig\'indisi), lekin bayroq va son ko\'rinadi', () => {
    const r = run([{ qator_id: 3, f2_hajm: null, f2_summa: null }]);
    expect(r.qatorlar[0].f2).toEqual({ hajm: null, summa: 0, summaNomalum: true });
    expect(r.jami.f2Summa).toBe(0);
    expect(r.jami.f2Nomalum).toBe(1);
  });
});
