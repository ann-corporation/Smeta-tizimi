/**
 * Saqlashdan oldingi ogohlantirishlar (kirim/chiqim uchun YAGONA joy): kelajak sana va qoldiq yetmasligi — saqlashni to'sadi;
 * takror hujjat raqami (oldingi yozuvga havola bilan), birlik farqi, narx sakrashi, ortiqcha miqdor — ogohlantiradi.
 */
import { useEffect, useState } from 'react';
import { t, raqamFormatla } from '../../i18n/til';
import { omborQoldiq } from '../../api/t2-ombor';
import { chegaraOl, hujjatQatorlariOl } from '../../api/t2-ombor-tekshiruv';
import { bugunToshkent } from '../../lib/aosr-sana';
import { m4Modeli } from '../../lib/ombor-hujjat/model';
import { OmborHujjatTugma } from './OmborHujjatTugma';
import {
  BOSH_CHEGARA, boshqaBirliklar, kelajakSana, narxSakrashi, ortiqMiqdor, takrorHujjat, yetmaganQoldiq,
  type Chegara, type QoldiqQatori, type TakrorHujjat,
} from '../../lib/ombor-prixod/tekshiruv';

const n = (v: number) => raqamFormatla(v, { maximumFractionDigits: 3 });

export type OgohKirish = {
  kompaniyaId: number; skladId: number | null; tur: 'prixod' | 'chiqim';
  nomi: string; birligi: string; miqdor: number | null; sana: string;
  /** Yangi narx va oxirgi ma'lum narx — ikkalasi ham QQS siz; noma'lum — null. */
  narx?: number | null; oxirgiNarx?: number | null;
  hujjat?: string; yetkazuvchi?: string; kutilgan?: number | null;
};
export type Ogoh = { kod: 'sana' | 'qoldiq' | 'takror' | 'birlik' | 'narx' | 'ortiq'; matn: string; tosadi: boolean; takror?: TakrorHujjat };

/** Kompaniya chegaralari; o'qilmasa — bo'sh (ogohlantirish yo'q). `kerak` — faqat solishtiradigan narsa bo'lganda o'qiladi. */
export function useChegara(kompaniyaId: number, kerak: boolean): Chegara {
  const [c, setC] = useState<Chegara>(BOSH_CHEGARA);
  useEffect(() => {
    if (!kerak) return;
    let faol = true;
    void (async () => { try { const r = await chegaraOl(kompaniyaId); if (faol) setC(r); } catch { if (faol) setC(BOSH_CHEGARA); } })();
    return () => { faol = false; };
  }, [kompaniyaId, kerak]);
  return c;
}

export function useOmborOgohlar(k: OgohKirish | null): { ogohlar: Ogoh[]; tosildi: boolean; tekshirilmadi: boolean } {
  const nomi = k?.nomi.trim() ?? '';
  const hujjat = k?.tur === 'prixod' ? k.hujjat?.trim() ?? '' : '';
  const kompaniyaId = k?.kompaniyaId ?? 0; const skladId = k?.skladId ?? null;
  const chegara = useChegara(kompaniyaId, !!k && ((k.narx ?? null) != null || (k.kutilgan ?? null) != null));
  const [qoldiq, setQoldiq] = useState<{ nom: string; qatorlar: QoldiqQatori[] } | null>(null);
  const [sf, setSf] = useState<{ raqam: string; qatorlar: Parameters<typeof takrorHujjat>[0] | null } | null>(null);

  useEffect(() => {
    if (!nomi || skladId == null) return;
    let faol = true;
    const id = setTimeout(() => {
      void (async () => {
        try {
          const r = await omborQoldiq(kompaniyaId, skladId, { qidir: nomi }, 50, 0);
          if (faol && r.ok && Array.isArray(r.qatorlar)) setQoldiq({ nom: nomi, qatorlar: r.qatorlar });
        } catch { /* tekshiruv bajarilmadi: server yozishda o'zi rad etadi */ }
      })();
    }, 300);
    return () => { faol = false; clearTimeout(id); };
  }, [kompaniyaId, skladId, nomi]);

  useEffect(() => {
    if (!hujjat) return;
    let faol = true;
    const id = setTimeout(() => {
      void (async () => {
        let q: Parameters<typeof takrorHujjat>[0] | null = null;
        try { q = await hujjatQatorlariOl(kompaniyaId, hujjat); } catch { q = null; }
        if (faol) setSf({ raqam: hujjat, qatorlar: q });
      })();
    }, 300);
    return () => { faol = false; clearTimeout(id); };
  }, [kompaniyaId, hujjat]);

  const ogohlar: Ogoh[] = [];
  let tekshirilmadi = false;
  if (!k) return { ogohlar, tosildi: false, tekshirilmadi };
  if (kelajakSana(k.sana, bugunToshkent())) ogohlar.push({ kod: 'sana', tosadi: true, matn: t('Sana kelajakda — bugungi yoki oldingi sanani tanlang.') });
  const q = qoldiq && qoldiq.nom === nomi ? qoldiq.qatorlar : [];
  const boshqa = boshqaBirliklar(q, nomi, k.birligi);
  if (boshqa.length) ogohlar.push({ kod: 'birlik', tosadi: false, matn: t('Birlik farq qiladi: omborda bu material «{b}» da yuritiladi.', { b: boshqa.join(', ') }) });
  if (k.tur === 'chiqim' && k.miqdor != null) {
    const bor = yetmaganQoldiq(q, nomi, k.birligi, k.miqdor);
    if (bor != null) ogohlar.push({ kod: 'qoldiq', tosadi: true, matn: t('Qoldiq manfiy bo‘lib qoladi: omborda {q} {b} bor.', { q: n(bor), b: k.birligi }) });
  }
  if (hujjat && sf && sf.raqam === hujjat) {
    if (sf.qatorlar == null) tekshirilmadi = true;
    else {
      const tk = takrorHujjat(sf.qatorlar, hujjat, k.yetkazuvchi ?? '');
      if (tk) ogohlar.push({ kod: 'takror', tosadi: false, takror: tk, matn: t('Bu hujjat raqami allaqachon kirim qilingan: №{h} · {s} · {nom}{y}.', { h: hujjat, s: tk.sana ?? '—', nom: tk.nomi ?? '—', y: tk.yetkazuvchi ? ` · ${tk.yetkazuvchi}` : '' }) });
    }
  }
  const sakrash = narxSakrashi(k.narx ?? null, k.oxirgiNarx ?? null, chegara.narxFoiz);
  if (sakrash != null) ogohlar.push({ kod: 'narx', tosadi: false, matn: t('Qimmat: narx oxirgisidan {f}% yuqori (chegara {c}%).', { f: n(sakrash), c: n(chegara.narxFoiz!) }) });
  const ortiq = ortiqMiqdor(k.miqdor, k.kutilgan ?? null, chegara.miqdorFoiz);
  if (ortiq != null) ogohlar.push({ kod: 'ortiq', tosadi: false, matn: t('Ortiqcha: kutilgandan {f}% ko‘p (chegara {c}%).', { f: n(ortiq), c: n(chegara.miqdorFoiz!) }) });
  return { ogohlar, tosildi: ogohlar.some((o) => o.tosadi), tekshirilmadi };
}

/** Takror topilgan yozuvning M-4 ko'rinishi (havola). */
function OldingiHujjat({ kompaniyaId, y }: { kompaniyaId: number; y: TakrorHujjat }) {
  return <OmborHujjatTugma kompaniyaId={kompaniyaId} obyektId={null} qur={() => m4Modeli([{ id: y.id, sana: y.sana, nomi: y.nomi, birligi: y.birligi, obyomi: y.obyomi, postavshik: y.yetkazuvchi, qabul_qiluvchi: null, qabul_turi: null, izoh: null, narx: y.narx }])} />;
}

export function OmborOgohlar({ kompaniyaId, ogohlar, tekshirilmadi }: { kompaniyaId: number; ogohlar: Ogoh[]; tekshirilmadi?: boolean }) {
  if (!ogohlar.length && !tekshirilmadi) return null;
  return <div className="flex flex-col gap-1" data-testid="ombor-ogohlar">
    {ogohlar.map((o) => <p key={o.kod} role={o.tosadi ? 'alert' : 'status'} className={`m-0 rounded-md border p-2 text-[13px] ${o.tosadi ? 'border-danger text-danger' : 'border-warn text-warn'}`} data-testid={`ogoh-${o.kod}`}>
      {o.matn}{o.takror && <span className="mt-1 flex items-center gap-2 text-text">{t('Oldingi yozuv')} #{o.takror.id}<OldingiHujjat kompaniyaId={kompaniyaId} y={o.takror} /></span>}
    </p>)}
    {tekshirilmadi && <p className="m-0 text-[12px] text-text-mute">{t('Takror hujjat tekshiruvi bajarilmadi (aloqa yoki ruxsat).')}</p>}
  </div>;
}
