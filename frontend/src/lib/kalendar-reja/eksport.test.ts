import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { kalendarRejaHujjat } from './eksport';
import { ishlarniTuz, rejaHisobla, standartBoglanishlar } from './reja';
import { KALENDAR_SUKUT } from './kalendar';

describe('«Календарный план» Excel', () => {
  it('ishlar, sanalar, zaxira va kritik belgisi yoziladi; noma\'lum — bo\'sh', () => {
    const ishlar = ishlarniTuz({
      razdellar: [
        { id: 1, ota_id: null, daraja: 0, tartib: 1, nom: 'Qazish', kod: null, chel_soat: 160, summa: 100, narxsiz: 0, fakt_summa: 50, fakt_birinchi: '2026-12-01', fakt_oxirgi: '2026-12-01' },
        { id: 2, ota_id: null, daraja: 0, tartib: 2, nom: 'Tom', kod: null, chel_soat: 0, summa: 100, narxsiz: 0, fakt_summa: null, fakt_birinchi: null, fakt_oxirgi: null },
      ],
      sozlama: [{ razdel_id: 0, brigada: 10, smena_soat: 8, boshlanish_sana: '2026-12-01', kun: null, versiya: 1 }],
    });
    const n = rejaHisobla({ ishlar, boglanishlar: standartBoglanishlar(ishlar), kalendar: KALENDAR_SUKUT, boshSana: '2026-12-01', bugun: '2026-12-02' });
    if (n.holat !== 'ok') throw new Error(n.holat);
    const { bytes, faylNomi } = kalendarRejaHujjat(n, { obyektNom: 'Obyekt', hafta: 6 });
    expect(faylNomi).toMatch(/Календарный план/);
    const z = unzipSync(bytes);
    const fayllar = Object.keys(z);
    const varaq = strFromU8(z[fayllar.find((f) => /xl\/worksheets\/sheet1\.xml$/.test(f))!]);
    const satrlar = z['xl/sharedStrings.xml'] ? strFromU8(z['xl/sharedStrings.xml']) : varaq;
    const hammasi = varaq + satrlar;
    expect(hammasi).toContain('КАЛЕНДАРНЫЙ ПЛАН ПРОИЗВОДСТВА РАБОТ');
    expect(hammasi).toContain('01.12.2026');
    expect(hammasi).toContain('Продолжительность не определена по 1 поз.');
  });
});
