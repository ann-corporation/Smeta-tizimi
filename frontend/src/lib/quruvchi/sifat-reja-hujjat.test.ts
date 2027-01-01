import { describe, expect, it } from 'vitest';
import { hujjatKorinishi } from '../hujjat-yozuvchi/korinish';
import { sifatRejaVaragi } from './sifat-reja-hujjat';
import type { NuqtaYozuv, PprYozuv } from './sifat-reja';

const N: NuqtaYozuv = { id: 1, qatorId: 5, ishKod: 'Е1-1', ishNom: 'Бетонирование', ishFaol: true, tur: 'laboratoriya', nima: 'Прочность бетона', masul: 'Sinov Usta', dalil: 'lab', talab: 'B25', davriylik: null, versiya: 1, bajarilish: 'kutilmoqda', dalilSoni: 1, dalilRaqamlar: '12', belgiFio: null, belgiSana: null, belgiIzoh: null };
const P: PprYozuv = { id: 2, tur: 'ppr', nom: 'ППР на монолит', raqam: '7', reviziya: null, holat: 'tasdiqlangan', tasdiqladi: 'Sinov Boshliq', tasdiqSana: '2026-11-01', amalBoshi: '2026-11-01', amalTugash: null, oldingiId: null, documentId: null, fayl: null, izoh: null, versiya: 1, ishlar: [5], eskiIshlar: 0 };
const matn = (b: Uint8Array) => JSON.stringify(hujjatKorinishi(b));

describe('sifat rejasining chop shakli', () => {
  it('nuqta, dalil raqami, holat va PPR chiqadi; hujjatsiz ish ro‘yxatda', () => {
    const m0 = matn(sifatRejaVaragi({ tashkilot: 'Sinov', obyekt: 'Sinov obyekt', bugun: '2026-12-31', reja: { nuqtalar: [N], pprlar: [P] }, ishlar: [{ id: 5, nom: 'Бетонирование', razdelId: null, razdel: '', material: true }, { id: 6, nom: 'Кладка', razdelId: null, razdel: '', material: true }] }));
    for (const x of ['Прочность бетона', 'Протокол лаборатории № 12', 'ожидается подпись или результат', 'ППР на монолит', '31.12.2026', 'без действующего утверждённого документа: 1 из 2', 'Кладка']) expect(m0.toLowerCase()).toContain(x.toLowerCase());
  });
  it('ishlar ro‘yxati o‘qilmagan bo‘lsa «hammasi yopilgan» deb yozilmaydi', () => {
    const m = matn(sifatRejaVaragi({ obyekt: 'X', bugun: '2026-12-31', reja: { nuqtalar: [], pprlar: [P] }, ishlar: [] }));
    expect(m.toLowerCase()).toContain('точки контроля не назначены'); expect(m.toLowerCase()).not.toContain('на все работы');
  });
});
