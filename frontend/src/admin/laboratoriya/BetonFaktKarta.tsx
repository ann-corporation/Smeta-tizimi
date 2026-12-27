/**
 * «Namuna olindimi?» — pudratchi yozgan beton faktidan: obyekt, konstruksiya, klass, sana tayyor; bir bosishda namuna yoziladi
 * (7 va 28 kunlik sinov kuni navbatga o'zi tushadi). Namuna o'zi yaratilmaydi: kub olinganini faqat odam tasdiqlaydi.
 */
import { useEffect, useState } from 'react';
import { labBetonFaktOl, namunaYoz, type BetonFakt } from '../../api/t2-lab-namuna';
import { klassTop } from '../../lib/laboratoriya/kub-statistika';
import { toast } from '../../umumiy/ui/Toast';
import { DateText } from '../../umumiy/ui/tizim';
import { t } from '../../i18n/til';

/** Kublar soni: forma sukuti bilan bir xil (boshqa son bo'lsa «O'zgartirish»). */
const KUB_SONI = 3;

export function BetonFaktKarta({ kompaniyaId, belgi, onYozildi, onOzgartir }: {
  kompaniyaId: number; belgi: number; onYozildi: () => void; onOzgartir: (f: BetonFakt, klass: string) => void;
}) {
  const [royxat, setRoyxat] = useState<BetonFakt[]>([]);
  const [band, setBand] = useState(false);
  useEffect(() => {
    let tirik = true;
    /* Funksiya yo'q yoki o'qilmadi — karta shunchaki chiqmaydi, qo'lda yozish ishlayveradi. */
    void labBetonFaktOl(kompaniyaId).then((r) => { if (tirik) setRoyxat(r.ok ? r.natija : []); }, () => undefined);
    return () => { tirik = false; };
  }, [kompaniyaId, belgi]);
  if (!royxat.length) return null;

  const yoz = async (f: BetonFakt) => {
    setBand(true);
    const r = await namunaYoz(kompaniyaId, { aloqaId: f.aloqa_id, obyektId: f.obyekt_id, obyektNom: f.obyekt_nom ?? undefined, konstruksiya: f.ish_nomi, klass: klassTop([['', f.ish_nomi]])?.klass, quyishSana: f.sana, kubSoni: KUB_SONI });
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    toast(t('Namuna yozildi — sinov kuni navbatda ko‘rinadi'), 'ok');
    setRoyxat((x) => x.filter((y) => !(y.obyekt_id === f.obyekt_id && y.sana === f.sana && y.ish_nomi === f.ish_nomi)));
    onYozildi();
  };

  return (
    <div className="fz-card space-y-2 p-3" data-testid="beton-fakt">
      <h3 className="m-0 text-sm font-semibold">{t('Beton quyildi — namuna olindimi?')} ({royxat.length})</h3>
      <ul className="divide-y divide-border">
        {royxat.map((f) => {
          const klass = klassTop([['', f.ish_nomi]])?.klass ?? '';
          return (
            <li key={`${f.obyekt_id}-${f.sana}-${f.ish_nomi}`} className="flex flex-col gap-1 py-2 text-[13px]">
              <span className="font-medium">{f.ish_nomi}</span>
              <span className="text-text-dim">{f.obyekt_nom ?? '—'} · <DateText value={f.sana} /> · {klass || <span className="text-warn">{t('klass nomda yo‘q')}</span>}</span>
              <span className="flex flex-wrap gap-2">
                <button type="button" className="fz-btn fz-btn--primary min-h-[44px]" disabled={band} onClick={() => void yoz(f)}>{t('Namuna olindi ({n} kub)', { n: KUB_SONI })}</button>
                <button type="button" className="fz-btn min-h-[44px]" disabled={band} onClick={() => onOzgartir(f, klass)}>{t('O‘zgartirish')}</button>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
