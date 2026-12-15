import { useCallback, useEffect, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import { schetlarOl, schetYarat, SCHET_HOLAT_NOMI, type Schet } from '../../api/t2-schet';
import { aktFaylNomi, aktPdf, pdfYuklab, sanaRu, schetFaylNomi, schetPdf } from '../../lib/schet/schet-hujjat';
import { sonMatn, qqsBilan } from '../../lib/kvitansiya/qqs';
import { t, tilLocale } from '../../i18n/til';

const MUHR: Record<string, string> = { kutilmoqda: 'fz-stamp--warn', tolandi: 'fz-stamp--ok', bekor: '' };
const som = (n: number) => { const q = qqsBilan(n, 0); return q ? sonMatn(q.netto, tilLocale()) : '—'; };

/**
 * «Hisob raqam to'lovi uchun schet» (B2B): tanlangan paket bo'yicha raqamli schet (PDF), mijozning schetlari va holati,
 * to'langan schet uchun «Akt» (PDF). Bizning rekvizitlar kiritilmagan bo'lsa — halol xabar (buzuq hujjat berilmaydi).
 */
export function SchetBolim({ kid, paket, paketNom, onYangila }: { kid: number | null; paket: string; paketNom: string; onYangila?: () => void }) {
  const [royxat, setRoyxat] = useState<Schet[]>([]);
  const [tayyor, setTayyor] = useState<boolean | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const ops = useRef(new Map<string, string>()); // paket bo'yicha operation_id: qayta bosish bir xil schetni qaytaradi

  const yukla = useCallback(async () => {
    if (!kid) return;
    const r = await schetlarOl(kid);
    if (r.ok) { setRoyxat(r.schetlar); setTayyor(r.rekvizitTayyor); setXato(null); } else setXato(r.error);
  }, [kid]);
  useEffect(() => { void yukla(); }, [yukla]);

  async function olish() {
    if (!kid || !paket || band) return;
    setBand(true);
    const kalit = `${kid}:${paket}`;
    const op = ops.current.get(kalit) ?? yangiOperationId(); ops.current.set(kalit, op);
    const r = await schetYarat({ kompaniyaId: kid, paketKod: paket, operationId: op });
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    ops.current.delete(kalit);
    toast(t('Schet tayyor'), 'ok');
    await yukla(); onYangila?.();
  }
  const yuklab = async (s: Schet, akt: boolean) => {
    try { pdfYuklab(await (akt ? aktPdf(s) : schetPdf(s)), akt ? aktFaylNomi(s) : schetFaylNomi(s)); } catch { toast(t('PDF yaratib boʻlmadi'), 'danger'); }
  };

  return (
    <div className="space-y-2 rounded-lg border border-border p-3" data-testid="schet-bolim">
      <div className="flex items-center gap-2 text-[13px] font-semibold text-text"><FileText size={14} className="text-accent" />{t('Hisob raqam orqali toʻlash (schet)')}</div>
      <p className="text-[12px] text-text-dim">{t('Tashkilotlar uchun: tanlangan paketga raqamli schet (PDF) oling va bank orqali oʻtkazing. Toʻlov tasdiqlangach tokenlar yoziladi va hisobot uchun akt beriladi.')}</p>
      {tayyor === false && <p className="fz-note fz-note--warn" role="status" data-testid="schet-rekvizit-yoq">{t('Platforma rekvizitlari hali kiritilmagan — schet berib boʻlmaydi. Administrator bilan bogʻlaning.')}</p>}
      {xato && <p role="alert" className="fz-note fz-note--danger">{xato}</p>}
      <button type="button" className="fz-btn fz-btn--primary" disabled={!kid || !paket || band || tayyor !== true} onClick={() => void olish()}>
        {band ? t('Schet tayyorlanmoqda…') : t('Schet olish: {p}', { p: t(paketNom) })}
      </button>
      {royxat.length > 0 && (
        <div className="fz-table-wrap"><table className="fz-table">
          <thead><tr><th>{t('Schet')}</th><th className="fz-c-num">{t('Token')}</th><th className="fz-c-num">{t('Summa, soʻm')}</th><th>{t('Holat')}</th><th aria-label={t('Hujjatlar')} /></tr></thead>
          <tbody>{royxat.map((s) => (
            <tr key={s.id}>
              <td className="text-text-mute">{s.raqam ?? `#${s.id}`} · {sanaRu(s.yaratildi)}</td>
              <td className="fz-c-num">{som(s.token)}</td>
              <td className="fz-c-num">{som(s.summa_som)}</td>
              <td><span className={`fz-stamp ${MUHR[s.holat] ?? ''}`}>{t(SCHET_HOLAT_NOMI[s.holat])}</span>{s.holat === 'bekor' && s.bekor_sabab ? <span className="ml-2 text-text-mute">{s.bekor_sabab}</span> : null}</td>
              <td className="whitespace-nowrap">
                {s.holat !== 'bekor' && <button type="button" className="text-[12px] text-accent hover:underline" onClick={() => void yuklab(s, false)}>{t('Schet (PDF)')}</button>}
                {s.holat === 'tolandi' && <button type="button" className="ml-3 text-[12px] text-accent hover:underline" onClick={() => void yuklab(s, true)}>{t('Akt (PDF)')}</button>}
              </td>
            </tr>))}</tbody>
        </table></div>
      )}
    </div>
  );
}
