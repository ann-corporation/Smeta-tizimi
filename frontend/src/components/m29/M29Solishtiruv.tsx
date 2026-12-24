import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Download, PackageCheck } from 'lucide-react';
import { t } from '../../i18n/til';
import { m29IziOl, type M29IziChiqim } from '../../api/t2-m29';
import { m29Hisobla, type M29Kirish, type M29Natija } from '../../lib/m29';
import { m29Aktlari, m29BittaAktHujjat, m29BittaAktKirish } from '../../lib/oylik-hujjat/m29';
import { kamMateriallar, materialSolishtir, solishtiruvKirishiQur, type KamSabab } from '../../lib/material-solishtiruv';
import type { ImzoNomlar } from '../../lib/hujjat-yozuvchi';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { toast } from '../../umumiy/ui/Toast';

const fmt = (x: number | null) => (x == null ? '—' : x.toLocaleString('ru-RU', { maximumFractionDigits: 3 }));

/** Kam material sababi (T-13): har kam qatorda nima uchun ekani aytiladi. */
const SABAB: Record<KamSabab, string> = {
  KIRIM_YOQ: 'Ob’ektga bu material uchun kirim kiritilmagan',
  KIRIM_KAM: 'Kirim bor, lekin F-2 uchun yetmaydi',
  BIRLIK_NIZO: 'Birliklar bitta birlikka keltirilmadi — taqqoslab bo‘lmaydi',
  QOLDIQ_NOMA_LUM: 'M-29 chiqimlari o‘qilmadi — qoldiq noma’lum',
};

/**
 * Material solishtiruv (WP-10): 5 ustun (norma / qabul / chiqarilgan / M-29 / ob'ektdagi qoldiq), tanlangan F-2 uchun kam material
 * signali va bitta F-2 uchun to'liq M-29. Hisob — sof funksiyalar; M-29 yozuvlari o'qilmasa ustun noma'lum (null), 0 emas.
 */
export function M29Solishtiruv({ kompaniyaId, obyektId, kirish, natija, obyektNom, pudratchi, imzo, yangilash }: {
  kompaniyaId: number; obyektId: number; kirish: M29Kirish; natija: M29Natija | null; obyektNom: string; pudratchi: string | null; imzo?: ImzoNomlar; yangilash?: number;
}) {
  const [izi, setIzi] = useState<M29IziChiqim[] | null | undefined>(undefined);
  const [aktId, setAktId] = useState<number | null>(null);
  const [band, setBand] = useState(false);

  useEffect(() => {
    let faol = true;
    setIzi(undefined);
    void m29IziOl({ kompaniyaId, obyektId }).then((r) => { if (faol) setIzi(r.ok ? r.natija.chiqimlar : null); }, () => { if (faol) setIzi(null); });
    return () => { faol = false; };
  }, [kompaniyaId, obyektId, yangilash]);

  const aktlar = useMemo(() => m29Aktlari(kirish), [kirish]);
  useEffect(() => { setAktId((old) => (old != null && aktlar.some((a) => a.aktId === old) ? old : aktlar[0]?.aktId ?? null)); }, [aktlar]);
  const akt = aktlar.find((a) => a.aktId === aktId) ?? null;

  const solish = useMemo(() => {
    if (!natija || izi === undefined) return null;
    const hammasi = natija.guruhlar.flatMap((g) => g.materiallar);
    const k = solishtiruvKirishiQur({ norma: hammasi, sklad: kirish.sklad, izi });
    return materialSolishtir(k);
  }, [natija, kirish, izi]);

  const kam = useMemo(() => {
    if (!solish || !akt) return [];
    const n = m29Hisobla(m29BittaAktKirish(kirish, akt.aktId, true), akt.oy);
    const kerak = n.guruhlar.flatMap((g) => g.materiallar).map((m) => ({ nomi: m.nom, birligi: m.birlik, miqdor: m.normaOy }));
    return kamMateriallar(kerak, solish);
  }, [solish, akt, kirish]);

  const yukla = async () => {
    if (!akt) return;
    const h = m29BittaAktHujjat({ kirish, aktId: akt.aktId, obyektNom, pudratchi, imzo });
    if (!h) { toast(t('Faqat tasdiqlangan F-2 uchun rasmiy M-29 tuziladi.'), 'warn'); return; }
    setBand(true);
    try {
      const tk = await hujjatTokenBilan({ kompaniyaId, bytes: h.bytes, hujjat: 'M-29', sabab: `М-29 · ${obyektNom} · ${akt.raqam ?? akt.aktId}`, obyekt: String(obyektId) },
        () => downloadBlob(h.bytes, h.faylNomi));
      if (!tk.ok) toast(tk.xabar, 'danger'); else if (tk.xabar) toast(tk.xabar, 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : t('M-29 tuzilmadi.'), 'danger'); }
    finally { setBand(false); }
  };

  if (!natija) return null;
  return (
    <section className="fz-card space-y-2 p-3 text-[12px]" aria-label={t('Material solishtiruvi')}>
      <div className="flex flex-wrap items-center gap-2">
        <PackageCheck size={16} style={{ color: 'var(--accent-text)' }} />
        <span className="font-semibold text-text">{t('Material solishtiruvi')}</span>
        {izi === null && <span className="fz-stamp fz-stamp--warn">{t('M-29 chiqimlari o‘qilmadi — «M-29 bilan yozilgan» va qoldiq noma’lum.')}</span>}
      </div>

      {aktlar.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[12px] font-medium text-text-dim">{t('F-2 akti')}
            <select aria-label={t('F-2 akti')} value={aktId ?? ''} onChange={(e) => setAktId(Number(e.target.value))} className="mt-1 block h-8 px-2 text-[13px]">
              {aktlar.map((a) => <option key={a.aktId} value={a.aktId}>{`${a.raqam ?? '№' + a.aktId} · ${a.oy}${a.holat === 'tasdiqlangan' ? '' : ' · ' + t('qoralama')}`}</option>)}
            </select>
          </label>
          <button type="button" className="fz-btn fz-btn--sm" disabled={band || akt?.holat !== 'tasdiqlangan'} onClick={() => void yukla()}
            title={akt?.holat !== 'tasdiqlangan' ? t('Faqat tasdiqlangan F-2 uchun rasmiy M-29 tuziladi.') : undefined}><Download />{t('Shu F-2 uchun M-29')}</button>
        </div>
      )}

      {akt && solish && (kam.length > 0
        ? (
          <div role="alert" className="fz-note fz-note--warn space-y-1" data-testid="kam-signal">
            <p className="flex items-center gap-1.5 font-medium"><AlertTriangle size={14} />{t('Bu F-2 uchun {n} ta material yetmaydi', { n: kam.length })}</p>
            <p className="text-text-mute" data-testid="kam-asos">{t('Asos: tanlangan F-2 ({raqam}, {oy}, {holat}) va obyektdagi qoldiq. Yuqoridagi material soni boshqa asosda: oyning tasdiqlangan F-2 lari.', { raqam: akt.raqam ?? '№' + akt.aktId, oy: akt.oy, holat: akt.holat === 'tasdiqlangan' ? t('tasdiqlangan') : t('qoralama') })}</p>
            <ul className="space-y-0.5">
              {kam.map((q) => (
                <li key={q.nomi}>
                  <span className="font-medium">{q.nomi}</span>
                  {`: ${t('kerak')} ${fmt(q.kerak)} ${q.birligi ?? ''}, ${t('ob’ektda')} ${fmt(q.bor)}${q.yetmaydi != null ? `, ${t('yetmaydi')} ${fmt(q.yetmaydi)}` : ''} — `}
                  <span className="text-text-dim">{t(SABAB[q.sabab])}</span>
                </li>
              ))}
            </ul>
          </div>)
        : <p className="text-text-mute" data-testid="kam-yoq">{t('Bu F-2 uchun materiallar yetarli (ob’ektdagi qoldiq bo‘yicha).')}</p>)}

      {!solish && <p className="text-text-mute">{t('Yuklanmoqda…')}</p>}
      {solish && !solish.length && <p className="text-text-mute">{t('Solishtirish uchun material yo‘q.')}</p>}
      {solish && solish.length > 0 && (
            <div className="fz-table-wrap max-h-[50vh]">
              <table className="fz-table">
                <thead>
                  <tr>
                    <th>{t('Material')}</th><th>{t('Birlik')}</th>
                    <th className="fz-c-num">{t('Smeta normasi')}</th><th className="fz-c-num">{t('Qabul qilingan')}</th>
                    <th className="fz-c-num">{t('Chiqarilgan')}</th><th className="fz-c-num">{t('M-29 bilan yozilgan')}</th>
                    <th className="fz-c-num" title={t('Ob’ektga yetkazilgan, lekin hali o‘rnatilmagan (qabul − M-29)')}>{t('Ob’ektdagi qoldiq')}</th>
                  </tr>
                </thead>
                <tbody>
                  {solish.map((s) => (
                    <tr key={s.kalit}>
                      <td>{s.nomi}{s.birlikNizo && <span className="ml-1 text-text-mute" title={t(SABAB.BIRLIK_NIZO)}>⚠</span>}</td>
                      <td className="fz-c-unit">{s.birligi ?? '—'}</td>
                      <td className="fz-c-num">{fmt(s.norma)}</td><td className="fz-c-num">{fmt(s.qabul)}</td>
                      <td className="fz-c-num">{fmt(s.chiqarilgan)}</td><td className="fz-c-num">{fmt(s.m29)}</td>
                      <td className="fz-c-num font-semibold">{fmt(s.obyektQoldiq)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>)}
    </section>
  );
}
