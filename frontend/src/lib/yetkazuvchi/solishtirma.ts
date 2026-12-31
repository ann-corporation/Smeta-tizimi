/**
 * Xaridor bilan solishtirma (sof): yetkazuvchining o'z qabul qilingan buyurtmalari + xaridor ochgan to'lov holati. Buxgalteriya moduli shart emas.
 * Yangi pul formulasi yo'q: yigindi2Qatiy, ayirma2 (hisob-yadro) va kelishuvJuft (hisob varag'i bilan bitta jami). Noma'lum — null (0 emas); to'langan noma'lum bo'lsa qoldiq ham noma'lum.
 */
import type { QabulQarzi } from '../../api/t2-yetkazuvchi';
import { ayirma2, yigindi2Qatiy } from '../hisob-yadro';
import { kelishuvJuft, pulJuft, type PulJuft } from '../tender/pul';
import type { XaridorQarzi } from './qarz';

/** Bitta buyurtmaning qabul qilingan summasi. Qabul miqdori yozilmagan yoki narx noma'lum — null. QQS stavkasi yozilmagan bo'lsa (to'g'ridan buyurtma) faqat QQSsiz summa ma'lum. */
export const qabulJuft = (x: QabulQarzi): PulJuft => x.qabul_yozilgan
  ? kelishuvJuft(x.qabul.map((s) => ({ miqdor: s.miqdor, narx: s.narx, narxQqsBilan: s.narx_qqs_bilan })), x.qqs_foiz) : pulJuft(null, x.qqs_foiz);
export const qabulSummasi = (x: QabulQarzi): number | null => qabulJuft(x).qqsBilan;

export type SolishtirmaQatori = { buyurtmaId: number; sana: string; holat: QabulQarzi['holat']; summa: number | null; yetkazish: number | null };
export type Solishtirma = {
  kalit: string; xaridorId: number; nom: string; valyuta: string; qatorlar: SolishtirmaQatori[];
  jami: number | null; /** QQS bilan jami noma'lum bo'lsa ham ma'lum bo'lishi mumkin (stavka yozilmagan buyurtma) */ jamiQqssiz: number | null; tolangan: number | null; qoldiq: number | null; /** qoldiq nega yo'q */ sabab: string | null;
  /** xaridor ko'rsatayotgan qarz bizning qoldiqdan farq qilsa (shartnoma boshlang'ich qoldig'i, boshqa yetkazish) */ xaridorQarzi: number | null;
};

/** `tolovlar` null — to'lov holati o'qilmagan. Ro'yxat to'liq bo'lmasa (100 tadan ko'p) qoldiq chiqarilmaydi: jami ham to'liq emas. */
export function solishtirmalar(qatorlar: readonly QabulQarzi[], toliq: boolean, tolovlar: readonly XaridorQarzi[] | null): Solishtirma[] {
  const guruh = new Map<string, QabulQarzi[]>();
  for (const x of qatorlar) { const k = `${x.xaridor_kompaniya_id}|${x.valyuta}`; guruh.set(k, [...(guruh.get(k) ?? []), x]); }
  return [...guruh.entries()].map(([kalit, rs]): Solishtirma => {
    const { xaridor_kompaniya_id: xaridorId, xaridor_nom: nom, valyuta } = rs[0];
    const satrlar = [...rs].sort((a, b) => a.yaratildi.localeCompare(b.yaratildi) || a.buyurtma_id - b.buyurtma_id)
      .map((x) => ({ buyurtmaId: x.buyurtma_id, sana: x.yaratildi, holat: x.holat, summa: qabulSummasi(x), yetkazish: x.yetkazish_narx }));
    const jami = yigindi2Qatiy(satrlar.map((s) => s.summa));
    const jamiQqssiz = yigindi2Qatiy(rs.map((x) => qabulJuft(x).qqsSiz));
    /* To'lov xaridorda so'mda va shartnoma bo'yicha yuritiladi: boshqa valyutadagi yoki aralash valyutali buyurtmalar bilan ayirilmaydi. */
    const aralash = [...guruh.keys()].filter((k) => k.startsWith(`${xaridorId}|`)).length > 1;
    const tl = tolovlar?.find((x) => x.xaridorId === xaridorId) ?? null;
    const tolangan = valyuta === 'UZS' && !aralash ? tl?.tolangan ?? null : null;
    const qoldiq = toliq && jami != null && tolangan != null ? ayirma2(jami, tolangan) : null;
    const sabab = qoldiq != null ? null
      : !toliq ? 'Faqat oxirgi 100 buyurtma ko‘rsatilgan — qoldiq hisoblanmaydi'
        : jami == null ? (jamiQqssiz == null ? 'Ba’zi buyurtmalarda narx yoki qabul miqdori yozilmagan' : 'Ba’zi buyurtmalarda QQS stavkasi yozilmagan — QQS bilan qoldiq hisoblanmaydi')
          : valyuta !== 'UZS' || aralash ? 'To‘lov so‘mda yuritiladi — valyutali buyurtma qoldig‘i hisoblanmaydi'
            : !tolovlar ? 'To‘lov holati o‘qilmadi' : tl?.sabab ?? 'To‘langan summa noma’lum: xaridordan to‘lov holatini ochishni so‘rang';
    return { kalit, xaridorId, nom, valyuta, qatorlar: satrlar, jami, jamiQqssiz, tolangan, qoldiq, sabab, xaridorQarzi: qoldiq != null && tl?.qarz != null && ayirma2(qoldiq, tl.qarz) !== 0 ? tl.qarz : null };
  });
}
