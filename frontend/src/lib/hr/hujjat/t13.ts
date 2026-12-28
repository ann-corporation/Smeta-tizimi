/**
 * Tabel, oy yarmilariga bo'lingan ko'rinish (Т-13 uslubi): har xodimga ikki qator (1–15 va 16–oxiri), yarim oy va oy jami.
 * Faqat tabel belgilaridan sanaydi: soat ham, stavka ham o'ylab topilmaydi. Shakl tasdiqlanmagan — «namuna».
 */
import { RasmiyVaraq, rasmiyKitob } from '../../hujjat-yozuvchi';
import { NAMUNA } from '../../buxgalteriya/oy-paketi';
import type { TabelKirish } from './yoz';

const BELGI = ['K', 'N', 'O', 'B', 'D'] as const;

export type YarimJami = Record<(typeof BELGI)[number], number>;
export function yarimJami(kunlar: Record<string, string>, dan: number, gacha: number): YarimJami {
  const r: YarimJami = { K: 0, N: 0, O: 0, B: 0, D: 0 };
  for (let k = dan; k <= gacha; k++) { const b = kunlar[String(k)] as keyof YarimJami | undefined; if (b && b in r) r[b] += 1; }
  return r;
}

export function t13Yoz(t: TabelKirish): Uint8Array {
  const [yil, oy] = t.oy.split('-').map(Number);
  const oxir = t.kunlar.length || new Date(yil, oy, 0).getDate();
  const eni = Math.max(15, oxir - 15);
  const v = new RasmiyVaraq({
    nom: 'Т-13', kattaHarf: false, yonalish: 'landscape', sarlavha: 'ТАБЕЛЬ УЧЁТА РАБОЧЕГО ВРЕМЕНИ (по половинам месяца)',
    ostSarlavha: [NAMUNA, 'K — явка; N — неявка; O — отпуск; B — болезнь; D — отгул. Пустая клетка — отметка не внесена.'],
    titul: [['Организация:', t.kompaniyaNom], ['Отчётный период:', `${String(oy).padStart(2, '0')}.${yil}`]],
    ustunlar: [
      { sarlavha: '№', kenglik: 4, tur: 'tartib' }, { sarlavha: 'Ф.И.О.', kenglik: 24, tur: 'matn' }, { sarlavha: 'Дни', kenglik: 7, tur: 'birlik' },
      ...Array.from({ length: eni }, (_, i) => ({ sarlavha: String(i + 1), kenglik: 4, tur: 'birlik' as const })),
      ...BELGI.map((b) => ({ sarlavha: b, kenglik: 4.5, tur: 'tartib' as const })),
      { sarlavha: 'Явок за месяц', kenglik: 9, tur: 'tartib' as const },
    ],
  });
  t.xodimlar.forEach((x, i) => {
    const kn = t.tabel.find((q) => q.kadr_id === x.kadr_id)?.kunlar ?? {};
    const yarim: Array<[string, number, number]> = [['1–15', 1, 15], [`16–${oxir}`, 16, oxir]];
    const oylik = yarimJami(kn, 1, oxir).K;
    yarim.forEach(([nom, dan, gacha], j) => {
      const s = yarimJami(kn, dan, gacha);
      v.qator('oddiy', [
        j === 0 ? i + 1 : null, j === 0 ? x.ism : (x.lavozim ?? ''), nom,
        ...Array.from({ length: eni }, (_, n) => (dan + n <= gacha ? (kn[String(dan + n)] ?? null) : null)),
        ...BELGI.map((b) => s[b]), j === 0 ? oylik : null,
      ]);
    });
  });
  v.bosh();
  v.blok([{ c1: 0, c2: 2 + eni + BELGI.length + 1, matn: `${t.rahbarLavozim ?? 'Руководитель организации'}: ${t.rahbar ?? '________________'}   ____________________ (подпись)`, tur: 'imzo' }], 24);
  return rasmiyKitob([v]).bytes;
}
