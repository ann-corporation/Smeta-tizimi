/**
 * Buyurtmachi bergan (davalcheskiy) kirimlar: belgilanganlari va belgilash mumkin bo'lganlari. Belgi bazada kirim yozuviga qo'yiladi -
 * hamma kompyuterda bir xil ko'rinadi, M-29 va hisobot shundan o'qiydi. Qoidalarni (xarid, bekor, ikki joyda) baza tekshiradi.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { kirimEgasiYoz } from '../../api/t2-ombor';
import { kirimEgasiOl, type EgasiKirim, type KirimEgasi, type KirimJoyi } from '../../api/t2-kirim-egasi';
import { yangiOperationId } from '../../api/supabase';
import { raqamFormatla, t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { omborXatoMatni } from './ombor-xato';

const JOY: Record<KirimJoyi, string> = { obyekt: 'obyekt ombori', berilgan: 'markaziy ombordan berilgan', markaz: 'markaziy omborda' };
const son = (v: number | null) => (v == null ? '—' : raqamFormatla(v, { maximumFractionDigits: 3 }));
const sanaKor = (s: string) => s.slice(0, 10).split('-').reverse().join('.');

function Kirim({ x }: { x: EgasiKirim }) {
  return <span className="min-w-0 break-words">{x.nomi} <b>{son(x.miqdor)}</b> {x.birligi ?? '—'}
    <span className="block text-[11px] text-text-dim">{[sanaKor(x.sana), t(JOY[x.joy]), x.postavshik, x.kim ? t('belgiladi: {kim}', { kim: x.kim }) : null].filter(Boolean).join(' · ')}</span></span>;
}

export function BuyurtmachiKirimlari({ kompaniyaId, obyektId, eskiTanlov, onOzgardi }: { kompaniyaId: number; obyektId: number;
  /** Ilgari shu brauzerda belgilangan material nomlari (eski usul): kirimlari tayyor belgilab ko'rsatiladi, saqlashni odam bosadi. */ eskiTanlov?: (nomi: string, birligi: string | null) => boolean;
  onOzgardi: () => void }) {
  const [r, setR] = useState<KirimEgasi | null>(null);
  const [holat, setHolat] = useState<'yuklanmoqda' | 'tayyor' | 'yoqilmagan' | 'xato'>('yuklanmoqda');
  const [qidir, setQidir] = useState('');
  const [tanlangan, setTanlangan] = useState<ReadonlySet<number>>(new Set());
  const [band, setBand] = useState(false); const [xato, setXato] = useState('');
  const avlod = useRef(0), birinchi = useRef(true);

  const yukla = useCallback(async (q: string) => {
    const g = ++avlod.current;
    const x = await kirimEgasiOl({ kompaniyaId, obyektId, qidir: q });
    if (g !== avlod.current) return;
    if (!x.ok) { setHolat(x.yoqilmagan ? 'yoqilmagan' : 'xato'); setR(null); return; }
    setR(x.natija); setHolat('tayyor');
    if (birinchi.current && eskiTanlov) setTanlangan(new Set(x.natija.tanlov.filter((k) => eskiTanlov(k.nomi, k.birligi)).map((k) => k.harakat_id)));
    birinchi.current = false;
  }, [kompaniyaId, obyektId, eskiTanlov]);
  useEffect(() => { const id = setTimeout(() => void yukla(qidir), qidir ? 300 : 0); return () => clearTimeout(id); }, [yukla, qidir]);

  const yoz = async (ids: number[], egasi: 'buyurtmachi' | 'pudratchi') => {
    if (band || !ids.length) return;
    setBand(true); setXato('');
    const x = await kirimEgasiYoz({ kompaniyaId, obyektId, harakatIds: ids, egasi, operationId: yangiOperationId() });
    setBand(false);
    if (!x.ok) { setXato(omborXatoMatni(x.code)); return; }
    toast(egasi === 'buyurtmachi' ? t('Buyurtmachi bergan deb belgilandi') : t('Belgi olindi'), 'ok');
    setTanlangan(new Set()); await yukla(qidir); onOzgardi();
  };

  if (holat === 'yuklanmoqda') return <p role="status" className="text-xs text-text-dim">{t('Yuklanmoqda…')}</p>;
  if (holat === 'yoqilmagan') return <p role="status" className="text-xs text-danger">{t('Material egasini belgilash serverda hali yoqilmagan.')}</p>;
  if (holat === 'xato' || !r) return <p role="alert" className="text-xs text-danger">{t('Kirimlar ro‘yxati o‘qilmadi.')} <button type="button" className="underline" onClick={() => void yukla(qidir)}>{t('Qayta urinish')}</button></p>;
  const ol = (id: number, bor: boolean) => setTanlangan((s) => { const y = new Set(s); if (bor) y.add(id); else y.delete(id); return y; });
  const narxli = r.belgilangan.filter((x) => x.narxli).length;
  return <div className="space-y-2" data-testid="buyurtmachi-kirimlari">
    <div className="text-xs font-semibold">{t('Buyurtmachi bergan kirimlar')} ({r.belgilangan.length})</div>
    {r.belgilangan.length > 0 && <ul className="space-y-1" aria-label={t('Buyurtmachi bergan kirimlar')}>
      {r.belgilangan.map((x) => <li key={x.harakat_id} className="flex items-start justify-between gap-2 rounded border border-border px-2 py-1 text-xs"><Kirim x={x} />
        {r.yozadi && <button type="button" className="shrink-0 underline disabled:opacity-50" disabled={band} onClick={() => void yoz([x.harakat_id], 'pudratchi')}>{t('Belgini olish')}</button>}</li>)}
    </ul>}
    {r.bekor.length > 0 && <p role="status" className="text-xs text-danger">{t('Belgilangan, lekin kirimi bekor qilingan: {n} ta. Hisobga kirmaydi.', { n: r.bekor.length })}</p>}
    {narxli > 0 && <p role="status" className="text-xs text-warn">{t('{n} ta belgilangan kirimga narx yozilgan: u tannarxda qoladi, belgi pulni o‘zgartirmaydi.', { n: narxli })}</p>}
    {r.yozadi && <div className="space-y-1 rounded border border-border p-2">
      <label className="block text-xs text-text-dim">{t('Kirimni qidirish (markaziy ombordan ham)')}
        <input className="mt-1 block h-[40px] w-full rounded border border-border bg-bg px-2 text-[13px] text-text" value={qidir} maxLength={100} onChange={(e) => setQidir(e.target.value)} placeholder={t('Material nomi')} /></label>
      <ul className="max-h-56 space-y-0.5 overflow-auto" aria-label={t('Belgilash mumkin bo‘lgan kirimlar')}>
        {r.tanlov.map((x) => <li key={x.harakat_id}><label className="flex cursor-pointer items-start gap-2 rounded px-1.5 py-1 text-xs hover:bg-surface-2">
          <input type="checkbox" className="mt-0.5" checked={tanlangan.has(x.harakat_id)} onChange={(e) => ol(x.harakat_id, e.target.checked)} /><Kirim x={x} /></label></li>)}
        {!r.tanlov.length && <li className="px-1.5 py-1 text-xs text-text-dim">{t('Belgilanmagan kirim topilmadi.')}</li>}
      </ul>
      {r.tanlovKesildi && <p className="text-[11px] text-text-dim">{t('Ro‘yxat uzun, hammasi ko‘rinmayapti: nomi bilan qidiring.')}</p>}
      <button type="button" className="fz-btn min-h-[44px]" disabled={band || !tanlangan.size} onClick={() => void yoz([...tanlangan], 'buyurtmachi')}>{t('Buyurtmachi bergan deb belgilash')} ({tanlangan.size})</button>
    </div>}
    {xato && <p role="alert" className="text-xs text-danger">{xato}</p>}
  </div>;
}
