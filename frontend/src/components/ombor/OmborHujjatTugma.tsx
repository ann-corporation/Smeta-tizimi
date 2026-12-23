import { useEffect, useMemo, useState } from 'react';
import { Download, FileText, Info } from 'lucide-react';
import { t } from '../../i18n/til';
import { OpsOyna } from '../kompaniya-ops/OpsUi';
import { toast } from '../../umumiy/ui/Toast';
import { f2HujjatKonteksti } from '../../api/f2-hujjat-kontekst';
import { hujjatTuri } from '../../lib/hujjat-dvigatel';
import type { ImzoNomlar } from '../../lib/hujjat-yozuvchi';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import type { NashrManba } from '../../lib/imzo/nashr';
import { ombordaHujjatXlsx, HUJJAT_SARLAVHA } from '../../lib/ombor-hujjat/eksport';
import type { OmborHujjatModeli } from '../../lib/ombor-hujjat/model';
import { OmborHujjatKorinish } from './OmborHujjatKorinish';

/**
 * «Hujjat» tugmasi: hodisaning o'z kartasida 1 bosish → ekranda rasmiy hujjat ko'rinishi (xlsx bilan bir xil model).
 * Yuklab olish FAQAT hujjatTokenBilan orqali; reestrda token kaliti bo'lmasa — o'chirilgan, sababi ekranda (ko'rinish ishlayveradi).
 * Imzochilar: obyekt imzochilar reestri (f2HujjatKonteksti.imzo) — nom o'ylab topilmaydi.
 */
export function OmborHujjatTugma({ kompaniyaId, obyektId, qur, kichik = true, imzoSinov, manba }: {
  kompaniyaId: number; obyektId: number | null; qur: () => OmborHujjatModeli; kichik?: boolean;
  /** QR qaysi yozuvga bog'lanadi (М-4/М-11/М-15: guruhning eng kichik harakati; spisaniya: uning yozuvi). */
  manba?: NashrManba;
  /** Faqat sinov/ko'rsatish: imzo nomlarini tashqaridan berish (tarmoqsiz). */
  imzoSinov?: ImzoNomlar;
}) {
  const [ochiq, setOchiq] = useState(false);
  const model = useMemo(() => (ochiq ? qur() : null), [ochiq, qur]);
  const [imzo, setImzo] = useState<ImzoNomlar | undefined>(imzoSinov);
  const [band, setBand] = useState(false);

  useEffect(() => {
    if (!ochiq || imzoSinov || obyektId == null) return;
    let faol = true;
    void f2HujjatKonteksti(kompaniyaId, obyektId).then((k) => { if (faol) setImzo(k.imzo); }).catch(() => undefined);
    return () => { faol = false; };
  }, [ochiq, kompaniyaId, obyektId, imzoSinov]);

  const tur = model ? hujjatTuri(model.tur) : null;
  const tokenKalit: string | null = tur?.tokenKalit ?? null;

  const yuklab = async () => {
    if (!model || !tokenKalit || band) return;
    setBand(true);
    try {
      const { bytes, faylNomi } = ombordaHujjatXlsx(model, imzo ?? {});
      const r = await hujjatTokenBilan({ kompaniyaId, bytes, hujjat: tokenKalit, sabab: `${HUJJAT_SARLAVHA[model.tur].qisqa} ${model.raqam}`, obyekt: obyektId },
        () => { downloadBlob(new Uint8Array(bytes), faylNomi, undefined, { turi: model.tur, obyektId: obyektId ?? undefined, manba }); });
      toast(r.xabar, r.ok ? 'ok' : 'danger');
    } finally { setBand(false); }
  };

  return (
    <>
      <button type="button" className={`fz-btn ${kichik ? 'fz-btn--sm ' : ''}min-h-[44px]`} onClick={() => setOchiq(true)} data-testid="ombor-hujjat-tugma">
        <FileText />{t('Hujjat')}
      </button>
      {model && (
        <OpsOyna ochiq onYop={() => setOchiq(false)} band={band} kenglik={720} ikon={<FileText />} sarlavha={HUJJAT_SARLAVHA[model.tur].qisqa}
          amallar={<>
            <button type="button" className="fz-btn min-h-[44px]" onClick={() => setOchiq(false)} disabled={band}>{t('Yopish')}</button>
            <button type="button" className="fz-btn fz-btn--primary min-h-[44px]" disabled={!tokenKalit || band} onClick={() => void yuklab()} data-testid="ombor-hujjat-yuklash"><Download />{t('Yuklab olish')}</button>
          </>}>
          {!tokenKalit && (
            <p className="fz-note fz-note--info mb-2 flex items-start gap-2 text-[12px]" role="note" data-testid="ombor-hujjat-yuklash-sabab">
              <Info size={15} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>{t('Faylni yuklab olish bu hujjat turi uchun hali yoqilmagan (tarif ulanmagan). Ekrandagi hujjat to‘liq va yozuvdagi ma’lumotdan tuzilgan.')}</span>
            </p>
          )}
          <OmborHujjatKorinish model={model} imzo={imzo} />
        </OpsOyna>
      )}
    </>
  );
}
