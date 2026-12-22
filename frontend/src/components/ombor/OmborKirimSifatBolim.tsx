import { useEffect, useMemo, useState } from 'react';
import { t } from '../../i18n/til';
import { sbKontragentlarOl } from '../../api/t2-kontragent';
import type { KirimRoyxat } from '../../api/t2-sklad-kirim';
import { materialBirliklari } from '../../lib/ombor-import/birlik';
import { eskirishSignali, kontragentTakrorlari } from '../../lib/ombor-import/tahlil';
import type { BirlikNizo, KontragentTakror } from '../../lib/ombor-import/turlar';

const TAKROR_TUR: Record<KontragentTakror['tur'], string> = {
  STIR_BIR_NECHA_NOM: 'Bir STIR — bir necha nom', NOM_BIR_NECHA_STIR: 'Bir nom — bir necha STIR', STIR_XATO: 'STIR noto‘g‘ri uzunlikda',
};

/** Kirim ro'yxati ostidagi yig'iladigan «Ma'lumot sifati» bo'limi (WP-08). Faqat ko'rsatadi; yozmaydi, yetkazuvchi yaratmaydi. */
export function OmborKirimSifatBolim({ kompaniyaId, data, filtrBor, offset }: { kompaniyaId: number; data: KirimRoyxat | null; filtrBor: boolean; offset: number }) {
  const [ochiq, setOchiq] = useState(false);
  const [takrorlar, setTakrorlar] = useState<KontragentTakror[] | null>(null);
  const [takrorXato, setTakrorXato] = useState(false);

  useEffect(() => {
    if (!ochiq || kompaniyaId <= 0) return;
    let tirik = true;
    setTakrorXato(false); setTakrorlar(null);
    void sbKontragentlarOl(kompaniyaId).then((r) => {
      if (!tirik) return;
      if (!r.ok || !r.qatorlar) { setTakrorXato(true); return; }
      setTakrorlar(kontragentTakrorlari(r.qatorlar.map((k) => ({ id: k.id, nomi: k.nom, stir: k.inn }))));
    });
    return () => { tirik = false; };
  }, [ochiq, kompaniyaId]);

  // Ro'yxat sana bo'yicha kamayish tartibida: filtrsiz birinchi sahifaning birinchi (storno bo'lmagan) qatori — eng oxirgi yozuv.
  const signal = useMemo(() => {
    if (!data || filtrBor || offset !== 0) return null;
    const oxirgi = data.qatorlar.find((q) => !q.storno)?.sana ?? null;
    return eskirishSignali(oxirgi, []);
  }, [data, filtrBor, offset]);
  const nizolar = useMemo<BirlikNizo[]>(() => data
    ? [...materialBirliklari(data.jami_materiallar.map((m, indeks) => ({ indeks, nomi: m.nomi, birligi: m.birligi }))).values()].flatMap((m) => (m.nizo ? [m.nizo] : []))
    : [], [data]);
  const tanilmagan = useMemo(() => data
    ? [...materialBirliklari(data.jami_materiallar.map((m, indeks) => ({ indeks, nomi: m.nomi, birligi: m.birligi }))).values()].filter((m) => m.tanilmagan.length > 0)
    : [], [data]);

  return <details className="rounded-md border border-border bg-surface-2 p-3" onToggle={(e) => setOchiq((e.currentTarget as HTMLDetailsElement).open)}>
    <summary className="min-h-[48px] cursor-pointer text-[13px] font-semibold text-text">{t('Ma’lumot sifati')}</summary>
    <div className="mt-2 flex flex-col gap-3 text-[13px]">
      <div aria-label={t('Eskirish signali')}>
        {signal == null && <p className="m-0 text-text-dim">{t('Eskirish signali: filtrsiz birinchi sahifada ko‘rsatiladi.')}</p>}
        {signal?.signal === true && <p role="alert" className="m-0 font-semibold text-[var(--danger)]">{signal.oxirgi_yozuv_sana
          ? t('Oxirgi kirim yozuvi {kun} kun oldin ({sana}) — 7 kundan eski.', { kun: signal.oxirgi_yozuv_kun ?? 0, sana: signal.oxirgi_yozuv_sana })
          : t('Oxirgi kirim yozuvi 7 kundan eski yoki yo‘q.')}</p>}
        {signal?.signal === false && <p className="m-0 text-text">{t('Oxirgi kirim yozuvi {sana} — yangi.', { sana: signal.oxirgi_yozuv_sana ?? '' })}</p>}
        <p className="m-0 text-[12px] text-text-mute">{t('Provodka bo‘yicha tekshiruv mavjud emas: ro‘yxatda provodka ustuni yo‘q.')}</p>
      </div>

      <div aria-label={t('Birlik nizolari')}>
        <h3 className="m-0 text-[13px] font-semibold">{t('Birlik nizolari')}</h3>
        {nizolar.length === 0 && tanilmagan.length === 0 && <p className="m-0 text-text-dim">{t('Birlik nizosi topilmadi.')}</p>}
        <ul className="m-0 list-disc pl-4">
          {nizolar.map((n) => <li key={n.material}>{n.material}: {n.birliklar.join(' / ')}</li>)}
          {tanilmagan.map((m) => <li key={`t-${m.material}`}>{m.material}: {t('notanish birlik')} {m.tanilmagan.join(', ')}</li>)}
        </ul>
      </div>

      <div aria-label={t('STIR takrorlari')}>
        <h3 className="m-0 text-[13px] font-semibold">{t('Yetkazuvchi STIR takrorlari')}</h3>
        {takrorXato && <p role="alert" className="m-0 text-[var(--danger)]">{t('Yetkazuvchilar ro‘yxatini o‘qib bo‘lmadi.')}</p>}
        {!takrorXato && takrorlar == null && <p className="m-0 text-text-dim">{t('Yuklanmoqda…')}</p>}
        {takrorlar && takrorlar.length === 0 && <p className="m-0 text-text-dim">{t('STIR takrori topilmadi.')}</p>}
        {takrorlar && takrorlar.length > 0 && <ul className="m-0 list-disc pl-4">
          {takrorlar.map((x, i) => <li key={`${x.tur}-${x.kalit}-${i}`}>{t(TAKROR_TUR[x.tur])}: {x.kalit} — {x.nomlar.join(' / ')}</li>)}
        </ul>}
        <p className="m-0 text-[12px] text-text-mute">{t('Kirim qatorlarida STIR ustuni yo‘q: tekshiruv yetkazuvchilar ro‘yxati bo‘yicha.')}</p>
      </div>
    </div>
  </details>;
}
