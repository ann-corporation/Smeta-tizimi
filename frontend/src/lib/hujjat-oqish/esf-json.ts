/**
 * ЭСФ (soliq elektron hisob-faktura) JSON faylini AI SIZ va TEKINGA o'qish.
 * Maydon nomlari registr va tizimga qarab farq qiladi (FacturaDoc/facturadoc, ProductList.Products/productlist.products) —
 * shuning uchun kalit qidirish katta-kichik harfga befarq. Hech narsa taxmin qilinmaydi:
 *  - birlik faqat MATN maydondan olinadi (MeasureId — kod, matnga aylantirilmaydi) → yo'q bo'lsa null, foydalanuvchi bir marta kiritadi;
 *  - yo'q son — null (0 emas); hujjatdagi raqamlar o'zgartirilmaydi.
 */
import type { OqilganHujjat, OqilganQator, OqishNatija } from './turlar';

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);

/** Kalitni katta-kichik harf va _ - belgilarsiz solishtirib topadi. */
function kalitTop(o: Obj, ...nomlar: string[]): unknown {
  const norm = (s: string) => s.toLowerCase().replace(/[_\-\s]/g, '');
  const xarita = new Map(Object.keys(o).map((k) => [norm(k), k]));
  for (const n of nomlar) { const k = xarita.get(norm(n)); if (k !== undefined && o[k] != null) return o[k]; }
  return undefined;
}
const matn = (v: unknown): string | null => { if (v == null) return null; const s = String(v).trim(); return s ? s.slice(0, 500) : null; };
function son(v: unknown): number | null {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v).replace(/\u00a0/g, '').replace(/\s/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
const sanaNorm = (v: unknown): string | null => {
  const s = matn(v); if (!s) return null;
  const a = /^(\d{4}-\d{2}-\d{2})/.exec(s); if (a) return a[1];
  const b = /^(\d{2})[./-](\d{2})[./-](\d{4})/.exec(s); if (b) return `${b[3]}-${b[2]}-${b[1]}`;
  return null;
};

function mahsulotlarTop(root: Obj): Obj[] | null {
  const pl = obj(kalitTop(root, 'ProductList', 'Products', 'Items'));
  const cand = pl ? kalitTop(pl, 'Products', 'Product', 'Items') : kalitTop(root, 'Products', 'Items', 'facturaProducts');
  if (Array.isArray(cand)) return cand.map(obj).filter((x): x is Obj => !!x);
  const bevosita = kalitTop(root, 'ProductList');
  return Array.isArray(bevosita) ? bevosita.map(obj).filter((x): x is Obj => !!x) : null;
}

export function esfJsonOqi(matnJson: string): OqishNatija {
  let xom: unknown;
  try { xom = JSON.parse(matnJson); } catch { return { ok: false, xabar: 'JSON fayl o‘qilmadi (format buzilgan).' }; }
  const root0 = obj(xom);
  if (!root0) return { ok: false, xabar: 'Bu ЭСФ JSON emas.' };
  // Ba'zi eksportlarda hammasi bitta qo'shimcha qobiq ichida (masalan { data: {...} }).
  const root = obj(kalitTop(root0, 'data', 'document', 'factura')) && !mahsulotlarTop(root0) ? (obj(kalitTop(root0, 'data', 'document', 'factura')) as Obj) : root0;
  const mahsulot = mahsulotlarTop(root);
  if (!mahsulot || !mahsulot.length) return { ok: false, xabar: 'ЭСФ ichida tovar qatorlari topilmadi.' };

  const qatorlar: OqilganQator[] = [];
  for (const p of mahsulot) {
    const nomi = matn(kalitTop(p, 'Name', 'ProductName', 'nomi'));
    if (!nomi) continue;
    qatorlar.push({
      nomi,
      birligi: matn(kalitTop(p, 'MeasureName', 'Measure', 'Unit', 'PackageName', 'birligi')),
      miqdori: son(kalitTop(p, 'Count', 'Quantity', 'miqdori')),
      narxi: son(kalitTop(p, 'Summa', 'Price', 'UnitPrice', 'narxi')),
      jamiNdsSiz: son(kalitTop(p, 'DeliverySum', 'SumWithoutVat', 'jamiNdsSiz')),
      ndsSummasi: son(kalitTop(p, 'VatSum', 'Vat', 'ndsSummasi')),
      jamiNdsBilan: son(kalitTop(p, 'DeliverySumWithVat', 'TotalSum', 'jamiNdsBilan')),
      ndsStavkasi: son(kalitTop(p, 'VatRate', 'ndsStavkasi')),
    });
  }
  if (!qatorlar.length) return { ok: false, xabar: 'ЭСФ ichida nomli tovar qatori topilmadi.' };

  const hujjatBlok = obj(kalitTop(root, 'FacturaDoc', 'Factura', 'Doc')) ?? root;
  const sotuvchi = obj(kalitTop(root, 'Seller'));
  const h: OqilganHujjat = {
    raqam: matn(kalitTop(hujjatBlok, 'FacturaNo', 'Number', 'DocNo', 'raqam')),
    sana: sanaNorm(kalitTop(hujjatBlok, 'FacturaDate', 'Date', 'DocDate', 'sana')),
    yetkazuvchi: matn(sotuvchi ? kalitTop(sotuvchi, 'Name', 'FullName') : kalitTop(root, 'SellerName')),
    inn: matn(kalitTop(root, 'SellerTin', 'SellerInn', 'Tin') ?? (sotuvchi ? kalitTop(sotuvchi, 'Tin', 'Inn') : undefined)),
    // Hujjat jami: ЭСФ'da bo'lsa o'qiladi, bo'lmasa null (qatorlardan yig'ib «hujjatniki» deb ko'rsatilmaydi).
    jamiNdsSiz: son(kalitTop(root, 'TotalDeliverySum', 'DeliverySum', 'jamiNdsSiz')),
    ndsSummasi: son(kalitTop(root, 'TotalVatSum', 'VatSum', 'ndsSummasi')),
    jamiNdsBilan: son(kalitTop(root, 'TotalDeliverySumWithVat', 'DeliverySumWithVat', 'jamiNdsBilan')),
    qatorlar, manba: 'esf_json',
  };
  return { ok: true, hujjat: h };
}

/** Fayl ЭСФ JSON (AI siz, tekin yo'l)mi: kengaytma yoki MIME bo'yicha. */
export const jsonFaylMi = (f: { name: string; type: string }): boolean => /\.json$/i.test(f.name) || f.type === 'application/json';
