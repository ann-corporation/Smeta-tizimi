import { expect, it } from 'vitest';
import { kamchilikQatorlari, tayyorlik, tekshiruvlar, type TopshirishManba } from './oy-topshirish';

const manba = (holatlar: string[]): TopshirishManba => ({ tasdiqlangan: true, aosrlar: [], sinov: [], protokollar: [], nazorat: null, ijro: null, oy: '2026-05',
  qamrov: { akt_id: 1, qisqartirilgan: false, xulosa: { fakt_korinadi: true }, qatorlar: holatlar.map((holat, i) => ({ akt_qator_id: i, qator_id: i + 1, kod: null, nom: `Ish ${i + 1}`, birlik: 'м3', f2_hajm: 1, fakt_hajm: 1, yashirin: true, holat, tasdiq_hajm: null, aosrlar: [] })) } as never });
const aosr = (h: string[]) => tekshiruvlar(manba(h)).find((x) => x.kod === 'aosr')!;

it('akt hajmi noma’lum ish «tayyor» deb ko‘rsatilmaydi', () => {
  expect(aosr(['qoplangan', 'hajm_nomalum'])).toEqual({ kod: 'aosr', holat: 'nomalum', soni: 1, namuna: ['Ish 2'] });
  expect(aosr(['yoq', 'hajm_nomalum'])).toMatchObject({ holat: 'kamchilik', soni: 1 });
  expect(aosr(['qoplangan'])).toMatchObject({ holat: 'ok', soni: 0 });
  expect(tayyorlik(tekshiruvlar(manba(['hajm_nomalum']))).bajarildi).toBeLessThan(tayyorlik(tekshiruvlar(manba(['qoplangan']))).bajarildi);
});
it('noma’lum va qisman ish to‘liqlik oynasiga olib boradi', () => {
  expect(kamchilikQatorlari(manba(['hajm_nomalum', 'qisman', 'yoq']), 7).aosr!.map((x) => x.yol)).toEqual(['/admin/maydon?tab=ijro&obyekt=7', '/admin/maydon?tab=ijro&obyekt=7', '/admin/aosr?obyekt=7&oy=2026-05&qator=3&taklif=1']);
});
