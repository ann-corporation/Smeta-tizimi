/**
 * СПРАВКА о выполненных работах (оказанных услугах) машинами и механизмами (ЭСМ-7) — texnika ijarasi yozuvlaridan:
 * kunlik soat jurnali (`IjaraKun`) + oylik ijara akti (`IjaraAkt`). Raqam = akt raqami (akt.id), davr = akt oyi — YOZUVDAN.
 * Pul: stavka × tarif miqdori = `qatorSumma` (hisob-yadro); akt summasi bilan solishtiriladi (farq bo'lsa hujjatda ogohlantirish);
 * QQS — ijara yozuvidagi stavka orqali `qqsSumma/qqsBilan`. Akt tuzilmagan oyda pul noma'lum (0 emas), faqat soatlar chiqadi.
 */
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob } from '../hujjat-yozuvchi';
import { jami, qatorSumma, qqsBilan, qqsFormulasi, qqsSumma } from '../hisob-yadro';
import { JOYLAR, imzoNomlari, sanaRu, sonOl, toza, yetishmaydiYigish, yetishmaydiYoz, type HujjatNatija } from './umumiy';
import type { IjaraAkt, IjaraKun, IjaraQisqa, IjaraTafsilot } from '../../api/t2-texnika-ijara';
import type { Kontekst } from '../hujjat-aylanish/bir-marta';

export type Esm7Kirish = {
  ijara: IjaraTafsilot['ijara'];
  qisqa: Pick<IjaraQisqa, 'obyekt_nom' | 'mashina_nom' | 'davlat_raqami' | 'ijarachi_nom' | 'egasi_nom'> | null;
  kunlar: readonly IjaraKun[];
  akt: IjaraAkt | null;
  /** Hisobot oyi: «YYYY-MM» yoki «YYYY-MM-DD». */
  oy: string;
  kontekst?: Kontekst | null;
};

export const TARIF_RU: Readonly<Record<string, { birlik: string; nom: string }>> = {
  soat: { birlik: 'маш.-ч', nom: 'машино-час' }, smena: { birlik: 'смена', nom: 'машино-смена' }, kun: { birlik: 'день', nom: 'машино-день' },
};

export type Esm7Model = {
  oy: string; kunSoni: number; soatJami: number; imzosizSoni: number;
  miqdor: number | null; narx: number | null; summa: number | null; qqsFoiz: number | null; qqs: number | null; qqsBilan: number | null;
  /** Akt bilan nomuvofiqliklar (soat yig'indisi / summa) — hujjatga ogohlantirish. */
  nomuvofiq: string[];
};

export const oyKalit = (oy: string) => oy.slice(0, 7);

export function esm7Modeli(k: Esm7Kirish): Esm7Model {
  const oy = oyKalit(k.oy);
  const kunlar = k.kunlar.filter((x) => (x.sana ?? '').slice(0, 7) === oy);
  const soatJami = jami(kunlar.map((x) => x.soat));
  const akt = k.akt && oyKalit(k.akt.oy) === oy ? k.akt : null;
  const miqdor = akt ? sonOl(akt.miqdor) : null;
  const narx = k.ijara.narx;
  const summa = qatorSumma(miqdor, narx);
  const foiz = sonOl(k.ijara.qqs_foiz);
  const nomuvofiq: string[] = [];
  if (akt) {
    if (Math.abs(sonOl(akt.soat_jami)! - soatJami) > 1e-6) nomuvofiq.push(`Сумма часов по журналу (${soatJami}) не равна часам в акте (${akt.soat_jami}).`);
    const saqlangan = sonOl(akt.summa_qqs_siz);
    if (summa != null && saqlangan != null && Math.abs(summa - saqlangan) > 1e-6) nomuvofiq.push(`Сумма в акте (${saqlangan}) не равна произведению количества на ставку (${summa}); в справке указана пересчитанная.`);
  }
  return { oy, kunSoni: kunlar.length, soatJami, imzosizSoni: kunlar.filter((x) => !x.imzolandi).length, miqdor, narx, summa, qqsFoiz: foiz, qqs: qqsSumma(summa, foiz), qqsBilan: qqsBilan(summa, foiz), nomuvofiq };
}

export function esm7Hujjat(k: Esm7Kirish): HujjatNatija & { model: Esm7Model } {
  const m = esm7Modeli(k);
  const y = yetishmaydiYigish();
  const akt = k.akt && oyKalit(k.akt.oy) === m.oy ? k.akt : null;
  const raqam = y.ol(akt ? String(akt.id) : null, 'raqam', 'Номер справки (номер месячного акта аренды техники — акт ещё не составлен)', JOYLAR.yozuv);
  const mashina = toza(k.qisqa?.mashina_nom) ?? toza(k.ijara.mashina_nom);
  y.ol(mashina, 'mashina', 'Наименование машины', JOYLAR.yozuv);
  const egasi = y.ol(toza(k.qisqa?.egasi_nom), 'egasi', 'Исполнитель (владелец техники)', JOYLAR.yozuv);
  const ijarachi = y.ol(toza(k.qisqa?.ijarachi_nom), 'ijarachi', 'Заказчик (арендатор)', JOYLAR.yozuv);
  if (!akt) y.qosh('akt', 'Месячный акт аренды не составлен — стоимость не определена', JOYLAR.yozuv);
  if (m.narx == null) y.qosh('stavka', 'Ставка и стоимость — указывает бухгалтерия', JOYLAR.yozuv);
  if (m.qqsFoiz == null && akt) y.qosh('qqs', 'Ставка НДС аренды', JOYLAR.yozuv);
  const tarif = TARIF_RU[k.ijara.tarif_birlik] ?? { birlik: k.ijara.tarif_birlik, nom: k.ijara.tarif_birlik };
  const [yil, oyRaqam] = m.oy.split('-');
  const davr = `${oyRaqam}.${yil}`;
  const nom = imzoNomlari(k.kontekst);

  const v = new RasmiyVaraq({
    nom: 'ЭСМ-7', kattaHarf: false,
    sarlavha: `СПРАВКА № ${raqam ?? '______'} о выполненных работах (оказанных услугах) машинами и механизмами (форма № ЭСМ-7)`,
    ostSarlavha: [`за период: ${davr}`, 'Подписи ответственного лица заказчика в журнале машино-часов подтверждают объём (колонка «Подписано»)'],
    titul: [
      ['Машина / механизм:', [mashina, toza(k.qisqa?.davlat_raqami) ? `гос. № ${toza(k.qisqa?.davlat_raqami)}` : null].filter(Boolean).join(', ') || null],
      ['Исполнитель (владелец техники):', egasi], ['Заказчик (арендатор):', ijarachi], ['Объект:', toza(k.qisqa?.obyekt_nom) ?? k.kontekst?.obyektNom ?? null],
      ['Аренда с:', sanaRu(k.ijara.boshlanish)], ['Тариф:', `${tarif.nom}`],
    ],
    ustunlar: [
      { sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' }, { sarlavha: 'Дата', kenglik: 28, tur: 'matn' },
      { sarlavha: 'Отработано, маш.-ч', kenglik: 18, tur: 'hajm' }, { sarlavha: 'Подписано заказчиком', kenglik: 22, tur: 'matn' }, { sarlavha: 'Сумма, сум (без НДС)', kenglik: 22, tur: 'pul' },
    ],
  });
  const kunlar = k.kunlar.filter((x) => (x.sana ?? '').slice(0, 7) === m.oy).slice().sort((a, b) => a.sana.localeCompare(b.sana));
  const bosh = v.r;
  kunlar.forEach((x, i) => v.qator('ish', [i + 1, sanaRu(x.sana) ?? x.sana, x.soat, x.imzolandi ? 'да' : 'нет', null], { daraja: 1 }));
  const oxir = v.r - 1;
  v.qator('jami', [null, 'ИТОГО маш.-ч за месяц', kunlar.length ? { f: `SUM(C${bosh}:C${oxir})`, v: m.soatJami } : 0, null, null]);
  const rNarx = v.r;
  v.qator('oddiy', [null, `Ставка за ${tarif.birlik} (без НДС)`, null, null, m.narx]);
  const rMiq = v.r;
  v.qator('oddiy', [null, `Количество (${tarif.birlik}) по акту`, m.miqdor == null ? '' : m.miqdor, null, null]);
  const rSum = v.r;
  v.qator('jami', [null, 'СТОИМОСТЬ услуг (без НДС)', null, null, m.summa == null ? '' : { f: `ROUND(C${rMiq}*E${rNarx},2)`, v: m.summa }]);
  v.qator('oddiy', [null, m.qqsFoiz == null ? 'НДС' : `НДС ${m.qqsFoiz}%`, null, null, m.qqs == null || m.qqsFoiz == null ? '' : { f: qqsFormulasi(`E${rSum}`, m.qqsFoiz), v: m.qqs }]);
  v.qator('vsego', [null, 'ВСЕГО с НДС', null, null, m.qqsBilan == null ? '' : { f: `ROUND(E${rSum}+E${rSum + 1},2)`, v: m.qqsBilan }]);
  v.bosh();
  if (m.imzosizSoni) v.izoh(`Дней без подписи заказчика в журнале: ${m.imzosizSoni}. Акт составляется только по подписанным дням.`);
  if (m.summa == null) v.izoh(m.narx == null ? 'Ставка и стоимость не указаны (это не нуль): заполняет бухгалтерия.' : 'Стоимость не определена (это не нуль): месячный акт аренды не составлен.');
  for (const t of m.nomuvofiq) v.izoh(t);
  v.imzo(imzoTomonlari(['СОСТАВИЛ', 'ЗАКАЗЧИК', 'ПРОВЕРИЛ'], { ...nom, tuzuvchi: egasi ?? nom.tuzuvchi, zakazchik: ijarachi ?? nom.zakazchik }, { СОСТАВИЛ: 'Исполнитель — владелец техники' }));
  yetishmaydiYoz(v, y.royxat);
  const { bytes } = rasmiyKitob([v]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: toza(k.qisqa?.obyekt_nom) ?? k.kontekst?.obyektNom, hujjat: `ЭСМ-7 ${mashina ?? ''}`.trim(), davr: m.oy }), yetishmaydi: y.royxat, model: m };
}
