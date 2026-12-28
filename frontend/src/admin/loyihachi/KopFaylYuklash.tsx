/**
 * KopFaylYuklash — bir nechta chizma varag'ini birga (loyihachi): marka/varaq/nom fayl nomidan to'ladi (o'zgartirish ochiq), har asl fayl
 * `aslFaylSaqla` bilan saqlanadi va o'z varag'iga revizya qoralamasi bo'ladi. Varaq bor bo'lsa — unga YANGI REVIZYA.
 * Shu obyektda allaqachon revizya bo'lgan aynan o'sha fayl qayta revizya bo'lmaydi. Chiqarish odam qo'lida.
 */
import { useState } from 'react';
import { aslFaylSaqla } from '../../api/t2-asl-fayl';
import { sbLoyihaUmumiy } from '../../api/t2-loyiha';
import { chizmalarOl, revizyaYarat, toplamSaqla, type ToplamKorinishi } from '../../api/t2-loyihachi';
import { CHIZMA_MARKALARI } from '../../lib/loyihachi/chizma-revizya';
import type { ChizmaBosqich } from '../../lib/loyihachi/chizma-yadro';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { inp, tugma, tugmaAsosiy } from '../zakazchik/tomon-yordam';
import { faylNomidan, reyestrNomi, type FaylNomidan } from './fayl-nomidan';

type Holat = '' | 'fayl' | 'varaq' | 'revizya' | 'tayyor' | 'takror' | 'xato';
type Qator = FaylNomidan & { kalit: number; file: File; holat: Holat; xabar?: string };

const HOLAT_MATNI: Partial<Record<Holat, string>> = { fayl: 'Fayl saqlanmoqda…', varaq: 'Varaq ochilmoqda…', revizya: 'Revizya yozilmoqda…', tayyor: 'tayyor' };
const tugadi = (h: Holat) => h === 'tayyor' || h === 'takror';
const teng = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const son = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;

export function KopFaylYuklash({ kompaniyaId, aloqaId, obyektId, bosqich, borlar, onTayyor }: {
  kompaniyaId: number; aloqaId: number | ''; obyektId: number | ''; bosqich: ChizmaBosqich; borlar: readonly ToplamKorinishi[]; onTayyor: () => void;
}) {
  const [qatorlar, setQatorlar] = useState<Qator[]>([]);
  const [izoh, setIzoh] = useState('');
  const [band, setBand] = useState(false);

  const shuObyekt = (royxat: readonly ToplamKorinishi[]) => royxat.filter((x) => x.egasi && x.obyekt_id === obyektId);
  const borVaraq = (royxat: readonly ToplamKorinishi[], q: Qator) =>
    shuObyekt(royxat).find((x) => x.bosqich === bosqich && teng(x.marka, q.marka) && teng(x.varaq, q.varaq));
  /** Saqlashdan oldingi ogohlantirish: shu nomli fayl shu obyektning amaldagi revizyasida bor. */
  const nomdosh = (q: Qator) => {
    for (const v of shuObyekt(borlar)) {
      const r = (v.revizyalar ?? []).find((x) => x.holat !== 'bekor' && !!x.fayl && reyestrNomi(x.fayl) === reyestrNomi(q.file.name));
      if (r) return { varaq: `${v.marka}-${v.varaq}`, rev: r.revizya };
    }
    return null;
  };
  const kutayotgan = qatorlar.filter((q) => !tugadi(q.holat));
  const ikkiMarta = (q: Qator) => !!q.marka.trim() && !!q.varaq.trim() && kutayotgan.some((x) => x.kalit !== q.kalit && teng(x.marka, q.marka) && teng(x.varaq, q.varaq));
  const izohKerak = kutayotgan.some((q) => !!borVaraq(borlar, q)?.revizyalar?.length);
  const tanlanmagan = aloqaId === '' || obyektId === '';
  const toliq = (q: Qator) => !!q.marka.trim() && !!q.varaq.trim() && !ikkiMarta(q);
  const yuborilmaydi = tanlanmagan || kutayotgan.length === 0 || !kutayotgan.every(toliq) || (izohKerak && izoh.trim().length < 3);

  const ozgartir = (kalit: number, p: Partial<Qator>) => setQatorlar((x) => x.map((q) => (q.kalit === kalit ? { ...q, ...p } : q)));

  const yubor = async (nishon: Qator[]) => {
    if (aloqaId === '' || obyektId === '') return;
    setBand(true);
    let soni = 0;
    const xato = (q: Qator, xabar: string) => ozgartir(q.kalit, { holat: 'xato', xabar });
    /* Ro'yxat har yuborishda yangidan o'qiladi: avvalgi urinishda javobi yo'qolgan yozuv ikki marta yaratilmasin. */
    const [royxat, loyiha] = await Promise.all([chizmalarOl(kompaniyaId, obyektId), sbLoyihaUmumiy(kompaniyaId)]);
    if (!royxat.ok || !loyiha.ok || !loyiha.id) {
      const sabab = !royxat.ok ? royxat.error : loyiha.error || t('Fayl uchun loyiha topilmadi');
      nishon.forEach((q) => xato(q, sabab));
      setBand(false);
      return;
    }
    const yozilgan = new Set<number>();
    for (const q of nishon) {
      ozgartir(q.kalit, { holat: 'fayl', xabar: undefined });
      const asl = await aslFaylSaqla(q.file, { kompaniyaId, loyihaId: loyiha.id, turi: 'asl_boshqa' });
      if (!asl.ok || !son(asl.documentId)) { xato(q, (!asl.ok && asl.xato) || t('Fayl yuklanmadi')); continue; }
      const eski = shuObyekt(royxat.natija.toplamlar).flatMap((v) => (v.revizyalar ?? []).map((r) => ({ v, r })))
        .find(({ r }) => r.holat !== 'bekor' && r.document_id === asl.documentId);
      if (eski) {
        ozgartir(q.kalit, { holat: 'takror', xabar: t('Bu fayl allaqachon yuklangan: {varaq}, rev. {rev}', { varaq: `${eski.v.marka}-${eski.v.varaq}`, rev: eski.r.revizya }) });
        continue;
      }
      if (yozilgan.has(asl.documentId)) { ozgartir(q.kalit, { holat: 'takror', xabar: t('Aynan shu fayl tanlovda ikki marta') }); continue; }
      const bor = borVaraq(royxat.natija.toplamlar, q);
      const qayta = !!bor?.revizyalar?.length;
      if (qayta && izoh.trim().length < 3) { xato(q, t('Bu varaqda revizya bor — «Nima o‘zgardi?» ni yozing')); continue; }
      let toplamId = bor?.id;
      if (toplamId == null) {
        ozgartir(q.kalit, { holat: 'varaq' });
        const v = await toplamSaqla(kompaniyaId, { aloqaId, obyektId, bosqich, marka: q.marka, varaq: q.varaq, nom: q.nom });
        if (!v.ok || !son(v.natija?.id)) { xato(q, v.ok ? t('Server javobi noto‘g‘ri') : v.error); continue; }
        toplamId = v.natija.id;
      }
      ozgartir(q.kalit, { holat: 'revizya' });
      const rv = await revizyaYarat(kompaniyaId, { toplamId, documentId: asl.documentId, ozgarishIzohi: qayta ? izoh : '' });
      if (!rv.ok || !son(rv.natija?.id)) { xato(q, rv.ok ? t('Server javobi noto‘g‘ri') : rv.error); continue; }
      yozilgan.add(asl.documentId);
      ozgartir(q.kalit, { holat: 'tayyor' });
      soni += 1;
    }
    setBand(false);
    if (soni) { toast(t('{n} ta revizya qoralamasi tayyor — tekshirib chiqaring', { n: soni }), 'ok'); onTayyor(); }
  };

  const tanla = (files: FileList | null) => {
    const yangi = Array.from(files ?? []).map((file, kalit): Qator => ({ kalit, file, holat: '', ...faylNomidan(file.name, CHIZMA_MARKALARI) }));
    if (yangi.length) { setQatorlar(yangi); setIzoh(''); }
  };

  return (
    <div className="space-y-2 md:col-span-4" data-testid="kop-fayl">
      <label className="block text-xs text-text-dim">{t('Bir nechta chizma fayli (nomidan o‘zi to‘ladi)')}
        <input type="file" multiple className="mt-1 block max-w-full text-xs" disabled={band} onChange={(e) => { tanla(e.target.files); e.target.value = ''; }} /></label>
      {qatorlar.length > 0 && <>
        {tanlanmagan && <p className="text-xs text-warn">{t('Yuqorida pudratchi va obyektni tanlang')}</p>}
        <ul className="space-y-1.5">
          {qatorlar.map((q) => {
            const yopiq = band || tugadi(q.holat);
            const kutmoqda = !tugadi(q.holat) && !HOLAT_MATNI[q.holat];
            const bor = kutmoqda ? borVaraq(borlar, q) : undefined;
            const nd = kutmoqda ? nomdosh(q) : null;
            const tahrir = (p: Partial<Qator>) => ozgartir(q.kalit, { ...p, holat: '', xabar: undefined });
            return (
              <li key={q.kalit} data-testid="kop-fayl-qator" className="grid grid-cols-2 gap-1.5 rounded border border-border p-1.5 lg:grid-cols-[2fr_1fr_1fr_2fr_auto]">
                <div className="col-span-2 min-w-0 break-words text-xs lg:col-span-1">
                  <div>{q.file.name}</div>
                  {HOLAT_MATNI[q.holat] && <div role="status" className={q.holat === 'tayyor' ? 'text-ok' : 'text-text-dim'}>{t(HOLAT_MATNI[q.holat]!)}</div>}
                  {q.xabar && <div role="alert" className="text-warn">{q.xabar}</div>}
                  {bor && <div className="text-text-mute">{t('mavjud varaqqa yangi revizya')}</div>}
                  {nd && <div className="text-warn">{t('Shu nomdagi fayl bor: {varaq}, rev. {rev} — eski faylni qayta yuklamayotganingizni tekshiring', nd)}</div>}
                  {kutmoqda && ikkiMarta(q) && <div className="text-warn">{t('Bu varaq tanlovda ikki marta')}</div>}
                </div>
                <input aria-label={t('Marka')} placeholder={t('Marka')} list="chizma-markalar" className={`${inp} min-w-0`} disabled={yopiq} value={q.marka} onChange={(e) => tahrir({ marka: e.target.value })} />
                <input aria-label={t('Varaq raqami')} placeholder={t('Varaq raqami')} className={`${inp} min-w-0`} disabled={yopiq} value={q.varaq} onChange={(e) => tahrir({ varaq: e.target.value })} />
                <input aria-label={t('Nomi')} placeholder={t('Nomi')} className={`${inp} col-span-2 min-w-0 lg:col-span-1`} disabled={yopiq} value={q.nom} onChange={(e) => tahrir({ nom: e.target.value })} />
                <div className="col-span-2 flex flex-wrap items-start justify-end gap-1 lg:col-span-1">
                  {q.holat === 'xato' && <button type="button" className={tugma} disabled={band || tanlanmagan || !toliq(q)} onClick={() => void yubor([q])}>{t('Qayta urinish')}</button>}
                  <button type="button" className={tugma} disabled={band} onClick={() => setQatorlar((x) => x.filter((y) => y.kalit !== q.kalit))}>{t('Olib tashlash')}</button>
                </div>
              </li>
            );
          })}
        </ul>
        {izohKerak && <textarea className={`${inp} block h-12 w-full`} value={izoh} disabled={band} onChange={(e) => setIzoh(e.target.value)} placeholder={t('Nima o‘zgardi? (majburiy)')} />}
        <button type="button" className={tugmaAsosiy} disabled={band || yuborilmaydi} onClick={() => void yubor(kutayotgan)}>{t('Hammasiga qoralama yaratish')}</button>
      </>}
    </div>
  );
}
