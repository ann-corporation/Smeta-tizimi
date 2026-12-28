/**
 * Buyurtmachi portfelining oylik hisoboti — Excel (hujjat-yozuvchi / RasmiyVaraq). Rasmiy hujjat rus tilida.
 * Manba: t2_zakazchik_bugun_v1 (server, grant bo'yicha qirqilgan). Ruxsat yo'q yoki noma'lum summa — bo'sh katak (0 emas).
 * Qarz = F3 − to'langan: ikkalasi ma'lum bo'lganda formula (tizim hisobi). Beriladi: `hujjatTokenBilan` (UI da).
 */
import type { BugunObyekt } from '../api/t2-tomon';
import { yaxlit2 } from './hisob-yadro';
import { PORTFEL_USTUNLAR, portfelJami, ustunQiymati, type PortfelUstun } from '../admin/zakazchik/bugun-yordam';
import { qarzAvansJami } from '../admin/zakazchik/pul-holati';

export type ZakazchikHisobotMeta = { kompaniya: string; sana: string };

/** Ustun tartibi (0 dan): 0 №, 1 Подрядчик, 2 Объект, 3.. summalar (PORTFEL_USTUNLAR tartibida), keyin 2 ta son. */
const SUMMA_BOSHI = 3;
const NOM_RU: Record<PortfelUstun, string> = {
  shartnoma: 'Договор (с НДС)',
  smeta_qqs: 'Смета (с НДС)', smeta_ustamali: 'Смета с накрутками (без НДС)', smeta_ustamasiz: 'Смета, прямые (без НДС)',
  fakt_qqs: 'Факт по отчёту подрядчика (с НДС)', fakt_ustamali: 'Факт с накрутками (без НДС)', fakt_ustamasiz: 'Факт, прямые (без НДС)',
  f2_qqs: 'Ф-2 утверждено (с НДС)', f2_ustamali: 'Ф-2 с накрутками (без НДС)', f2_ustamasiz: 'Ф-2, прямые (без НДС)',
  f3: 'Ф-3 выставлено (с НДС)', tolangan: 'Оплачено (с НДС)', qarz: 'Задолженность (с НДС)',
};
export async function zakazchikOylikHisobot(obyektlar: readonly BugunObyekt[], meta: ZakazchikHisobotMeta): Promise<{ bytes: Uint8Array; faylNomi: string; yacheykalar: number }> {
  const { RasmiyVaraq, rasmiyKitob, sumFormula } = await import('./hujjat-yozuvchi');
  // Manfiy qarz — qarz emas, avans: bo'lsa «Задолженность» 0 dan past tushmaydi va alohida «Аванс» ustuni qo'shiladi (nativeda ham shunday).
  const avansBor = obyektlar.some((o) => (o.qarz ?? 0) < 0);
  const v = new RasmiyVaraq({
    nom: 'Портфель', kattaHarf: false, yonalish: 'landscape',
    sarlavha: 'ЕЖЕМЕСЯЧНЫЙ ОТЧЁТ ЗАКАЗЧИКА ПО ПОРТФЕЛЮ ОБЪЕКТОВ',
    ostSarlavha: ['Данные подрядчиков в пределах предоставленного доступа. Пустая ячейка — значение неизвестно или доступ не предоставлен (не ноль).'],
    titul: [['Заказчик', meta.kompaniya], ['Дата отчёта', meta.sana]],
    ustunlar: [
      { sarlavha: '№', kenglik: 5, tur: 'tartib' }, { sarlavha: 'Подрядчик', kenglik: 26, tur: 'matn' }, { sarlavha: 'Объект', kenglik: 30, tur: 'matn' },
      ...PORTFEL_USTUNLAR.map((u) => ({ sarlavha: NOM_RU[u], kenglik: 18, tur: 'pul' as const })),
      ...(avansBor ? [{ sarlavha: 'Аванс (с НДС)', kenglik: 18, tur: 'pul' as const }] : []),
      { sarlavha: 'Уведомления об оплате — не подтверждены (в долг не входят)', kenglik: 18, tur: 'pul' as const },
      { sarlavha: 'Ожидает решения, док.', kenglik: 12, tur: 'tartib' as const }, { sarlavha: 'Открытые замечания', kenglik: 12, tur: 'tartib' as const },
    ],
  });
  const harf = (u: PortfelUstun) => v.harf(SUMMA_BOSHI + PORTFEL_USTUNLAR.indexOf(u));
  const rows: number[] = [];
  obyektlar.forEach((o, i) => {
    rows.push(v.qator('oddiy', (r) => {
      const qiymatlar = PORTFEL_USTUNLAR.map((u) => {
        const q = ustunQiymati(o, u);
        if (u !== 'qarz' || q == null) return q;
        const formula = o.f3?.summa != null && o.tolangan;
        if (!avansBor) return formula ? { f: `${harf('f3')}${r}-${harf('tolangan')}${r}`, v: q } : q;
        return formula ? { f: `MAX(0,${harf('f3')}${r}-${harf('tolangan')}${r})`, v: Math.max(0, q) } : Math.max(0, q);
      });
      if (avansBor) {
        const q = o.qarz;
        qiymatlar.push(q == null ? null : o.f3?.summa != null && o.tolangan ? { f: `MAX(0,${harf('tolangan')}${r}-${harf('f3')}${r})`, v: Math.max(0, -q) } : Math.max(0, -q));
      }
      return [i + 1, o.qarshi_nom, o.obyekt_nom, ...qiymatlar,o.xabar_kutilmoqda > 0 ? o.xabar_kutilmoqda : null, o.kutayotgan_taqdim, o.ochiq_murojaat];
    }));
  });
  if (rows.length) {
    const j = portfelJami(obyektlar);
    const jk = (u: PortfelUstun) => { const f = sumFormula(harf(u), rows); return f && j[u].summa != null ? { f, v: yaxlit2(j[u].summa as number) } : null; };
    const jamilar: Array<{ f: string; v: number } | null> = PORTFEL_USTUNLAR.map((u) => jk(u));
    if (avansBor) {
      const qa = qarzAvansJami(obyektlar);
      const yig = (harfi: string, qiymat: number | null) => { const f = sumFormula(harfi, rows); return f && qiymat != null ? { f, v: yaxlit2(qiymat) } : null; };
      jamilar[PORTFEL_USTUNLAR.indexOf('qarz')] = yig(harf('qarz'), qa.qarz);
      jamilar.push(yig(v.harf(SUMMA_BOSHI + PORTFEL_USTUNLAR.length), qa.avans));
    }
    v.qator('jami', ['', 'ИТОГО', '', ...jamilar, null, null, null]);
  }
  const k = rasmiyKitob([v]);
  return { bytes: k.bytes, yacheykalar: k.yacheykalar, faylNomi: `ОТЧЁТ_ЗАКАЗЧИКА_${meta.sana}.xlsx` };
}
