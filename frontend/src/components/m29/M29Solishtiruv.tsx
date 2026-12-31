import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Download, PackageCheck } from 'lucide-react';
import { t, tilLocale } from '../../i18n/til';
import { m29IziOl, type M29IziChiqim } from '../../api/t2-m29';
import { m29Hisobla, type M29Kirish, type M29Natija } from '../../lib/m29';
import { m29Aktlari, m29BittaAktHujjat, m29BittaAktKirish } from '../../lib/oylik-hujjat/m29';
import { kamMateriallar, qolganKerak, materialSolishtir, solishtiruvKirishiQur, type KamSabab } from '../../lib/material-solishtiruv';
import type { ImzoNomlar } from '../../lib/hujjat-yozuvchi';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { toast } from '../../umumiy/ui/Toast';
import { DataTable, LoadingState, Quantity, StatusBadge, type Column } from '../../umumiy/ui/tizim';
import { davrNomi } from '../../lib/f2-hujjat-korinish';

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
type KamQator = ReturnType<typeof kamMateriallar>[number];
type SolishQator = ReturnType<typeof materialSolishtir>[number];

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

  const { kam, normasiz } = useMemo(() => {
    if (!solish || !akt) return { kam: [] as KamQator[], normasiz: 0 };
    const n = m29Hisobla(m29BittaAktKirish(kirish, akt.aktId, true), akt.oy);
    const mats = n.guruhlar.flatMap((g) => g.materiallar);
    // Normasi to'liq bo'lmagan material — kamida ma'lum qismi solishtiriladi, qolgani haqida alohida aytiladi.
    const kerak = mats.map((m) => ({ nomi: m.nom, birligi: m.birlik, miqdor: m.normaOy ?? m.normaMalumOy ?? null }));
    // Shu oy M-29 hujjati bilan yozib bo'lingan sarf qayta talab qilinmaydi.
    const oyKirish = { ...kirish, f2: kirish.f2.map((f) => (f.akt_id === akt.aktId ? { ...f, akt_holat: 'tasdiqlangan' } : f)) };
    const oyKerak = m29Hisobla(oyKirish, akt.oy).guruhlar.flatMap((g) => g.materiallar).map((m) => ({ nomi: m.nom, birligi: m.birlik, miqdor: m.normaOy }));
    const oyYozilgan = (izi ?? []).filter((c) => c.m29_hujjat_id != null && c.sana.slice(0, 7) === akt.oy).map((c) => ({ nomi: c.nomi, birligi: c.birligi, miqdor: c.miqdor }));
    return { kam: kamMateriallar(qolganKerak(kerak, oyKerak, oyYozilgan), solish), normasiz: mats.filter((m) => m.normaOy == null).length };
  }, [solish, akt, kirish, izi]);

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
  const sababSoni = new Map<KamSabab, number>();
  for (const q of kam) sababSoni.set(q.sabab, (sababSoni.get(q.sabab) ?? 0) + 1);
  const kamUstun: Column<KamQator>[] = [
    { key: 'material', header: t('Material'), primary: true, minWidth: 240, value: (q) => q.nomi },
    { key: 'birlik', header: t('Birlik'), value: (q) => q.birligi },
    { key: 'kerak', header: t('Kerak'), type: 'number', value: (q) => q.kerak },
    { key: 'bor', header: t('Ob’ektda'), type: 'number', value: (q) => q.bor },
    { key: 'yetmaydi', header: t('Yetmaydi'), type: 'number', value: (q) => q.yetmaydi,
      render: (q) => (q.yetmaydi != null ? <b className="text-warn"><Quantity value={q.yetmaydi} /></b> : <StatusBadge title={t(SABAB[q.sabab])}>{t('Taqqoslab bo‘lmaydi')}</StatusBadge>) },
  ];
  const solishUstun: Column<SolishQator>[] = [
    { key: 'material', header: t('Material'), primary: true, minWidth: 240, render: (s) => <>{s.nomi}{s.birlikNizo && <span className="ml-1 text-text-mute" title={t(SABAB.BIRLIK_NIZO)}>⚠</span>}</> },
    { key: 'birlik', header: t('Birlik'), value: (s) => s.birligi },
    { key: 'norma', header: t('Smeta normasi'), type: 'number', value: (s) => s.norma },
    { key: 'qabul', header: t('Qabul qilingan'), type: 'number', value: (s) => s.qabul },
    { key: 'chiqarilgan', header: t('Chiqarilgan'), type: 'number', value: (s) => s.chiqarilgan },
    { key: 'm29', header: t('M-29 bilan yozilgan'), type: 'number', value: (s) => s.m29 },
    { key: 'qoldiq', header: t('Ob’ektdagi qoldiq'), headerTitle: t('Ob’ektga yetkazilgan, lekin hali o‘rnatilmagan (qabul − M-29)'), type: 'number', render: (s) => <b><Quantity value={s.obyektQoldiq} /></b> },
  ];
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
          <div role="alert" className="space-y-2" data-testid="kam-signal">
            <div className="fz-note fz-note--warn flex-col !gap-1">
              <p className="m-0 flex items-center gap-1.5 text-[14px] font-semibold"><AlertTriangle size={14} />{t('Bu F-2 uchun {n} ta material yetmaydi', { n: kam.length })}</p>
              <p className="m-0 flex flex-wrap gap-x-4 gap-y-1">{[...sababSoni].map(([sabab, n]) => <span key={sabab}>{t(SABAB[sabab])}: <b className="tabular-nums">{n}</b></span>)}</p>
              <p className="m-0 text-text-mute" data-testid="kam-asos">{t('Asos: tanlangan F-2 ({raqam}, {oy}, {holat}) va obyektdagi qoldiq. Yuqoridagi material soni boshqa asosda: oyning tasdiqlangan F-2 lari.', { raqam: akt.raqam ?? '№' + akt.aktId, oy: davrNomi(akt.oy, tilLocale()) || akt.oy, holat: akt.holat === 'tasdiqlangan' ? t('tasdiqlangan') : t('qoralama') })}</p>
            </div>
            <DataTable<KamQator> label={t('Yetmayotgan materiallar')} columns={kamUstun} rows={kam} rowKey={(q, i) => `${q.nomi}|${i}`} rowTitle={(q) => t(SABAB[q.sabab])} maxHeight="50vh" />
          </div>)
        : normasiz === 0 && <p className="text-text-mute" data-testid="kam-yoq">{t('Bu F-2 uchun materiallar yetarli (ob’ektdagi qoldiq bo‘yicha).')}</p>)}

      {akt && solish && normasiz > 0 && <p className="fz-note fz-note--warn m-0" data-testid="kam-normasiz">{t('{n} ta materialda smeta normasi yo‘q ish bor — kerakli miqdor to‘liq hisoblanmadi, yetarli-yetmasligi noma’lum.', { n: normasiz })}</p>}
      {!solish && <LoadingState rows={4} columns={5} />}
      {solish && !solish.length && <p className="text-text-mute">{t('Solishtirish uchun material yo‘q.')}</p>}
      {solish && solish.length > 0 && (
        <DataTable<SolishQator> label={t('Material solishtiruvi')} columns={solishUstun} rows={solish} rowKey={(s) => s.kalit} maxHeight="50vh" />
      )}
    </section>
  );
}
