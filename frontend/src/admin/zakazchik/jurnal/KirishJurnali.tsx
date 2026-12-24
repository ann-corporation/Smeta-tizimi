/**
 * Kirish nazorati jurnali — YAGONA manba: ombor kirimi ustidagi kirish nazorati yozuvi (t2_sklad_kirish_nazorat).
 * Bu yerda ikkinchi nusxa yozilmaydi: faqat ko'rish va rasmiy hujjat. Tekshiruvni kiritish — ombordagi kirim qatorida.
 */
import { useEffect, useState } from 'react';
import { t } from '../../../i18n/til';
import { nazoratRoyxatOl } from '../../../api/t2-sifat';
import { hujjatYuklabOlishUrl } from '../../../api/t2-hujjat-canonical';
import { KorishTugma } from '../../../umumiy/koruvchi/useKoruvchi';
import { NAZORAT_NOMI, type NazoratYozuv } from '../../../lib/quruvchi/sifat';
import { kirishJurnalHujjat } from '../../../lib/quruvchi/sifat-hujjat';
import type { TitulKirish } from '../../../lib/jurnallar/hujjat';
import { HujjatTugmalari } from './HujjatTugmalari';

export type KirishHolat = { yozuvlar: NazoratYozuv[] } | { xato: string } | null;

export function useKirishNazorati(kompaniyaId: number, obyektId: number | null, faol: boolean): KirishHolat {
  const [h, setH] = useState<KirishHolat>(null);
  useEffect(() => {
    setH(null);
    if (!faol || obyektId == null) return;
    let b = false;
    nazoratRoyxatOl(kompaniyaId, obyektId)
      .then((r) => { if (!b) setH(r.ok ? { yozuvlar: r.data.yozuvlar } : { xato: r.sabab }); })
      .catch(() => { if (!b) setH({ xato: t('Kirish nazorati o‘qilmadi') }); });
    return () => { b = true; };
  }, [kompaniyaId, obyektId, faol]);
  return h;
}

export function KirishJurnali({ holat, dan, gacha, kompaniyaId, obyektId, obyekt, titul }: {
  holat: KirishHolat; dan: string; gacha: string; kompaniyaId: number; obyektId: number; obyekt: string; titul: TitulKirish;
}) {
  if (!holat) return <p className="mt-3 text-sm text-text-dim" role="status">{t('Yuklanmoqda…')}</p>;
  if ('xato' in holat) return <p className="mt-3 rounded border border-border bg-surface-2 p-2 text-sm" role="status">{t(holat.xato)}</p>;
  const yozuvlar = holat.yozuvlar.filter((y) => y.kirimSana.slice(0, 10) >= dan && y.kirimSana.slice(0, 10) <= gacha);
  const yasa = async () => {
    const { kirishJurnalYoz } = await import('../../../lib/jurnallar/hujjat');
    return kirishJurnalYoz(kirishJurnalHujjat({ obyekt, yozuvlar }), yozuvlar.map((y) => y.kirimSana.slice(0, 10)), titul);
  };
  return (
    <section className="mt-3 space-y-3" aria-label={t('Kirish nazorati')} data-testid="jurnal-kirish">
      <p className="text-xs text-text-dim">{t('Tekshiruv ombordagi kirim qatorida kiritiladi — shu yerda o‘zi ko‘rinadi.')}</p>
      <ul className="space-y-2">
        {yozuvlar.map((y) => (
          <li key={y.id} className="flex items-start justify-between gap-2 rounded border border-border p-2 text-sm" data-testid="jurnal-yozuv">
            <div className="min-w-0 break-words">
              <b>{y.kirimSana.slice(0, 10).split('-').reverse().join('.')}</b> · {y.nomi}{y.miqdor != null ? ` · ${y.miqdor} ${y.birligi ?? ''}` : ''}
              <div className="text-xs text-text-dim">{t(NAZORAT_NOMI[y.natija])}{y.yetkazuvchi ? ` · ${y.yetkazuvchi}` : ''}{y.sertifikatRaqam ? ` · № ${y.sertifikatRaqam}` : ''}{y.labRaqam ? ` · ${t('protokol')} ${y.labRaqam}` : ''}</div>
            </div>
            {y.documentId != null && <KorishTugma url={hujjatYuklabOlishUrl(y.documentId)} nom={y.fayl} kalit={`doc:${y.documentId}`} />}
          </li>
        ))}
        {!yozuvlar.length && <li className="text-sm text-text-dim">{t('Bu davrda tekshirilgan kirim yo‘q.')}</li>}
      </ul>
      <HujjatTugmalari kalit="kirish_nazorat_jurnal" yasa={yasa} kompaniyaId={kompaniyaId} obyektId={obyektId} sabab={`Журнал входного контроля · ${obyekt} · ${dan} - ${gacha}`} />
    </section>
  );
}
