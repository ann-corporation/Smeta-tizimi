import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { t } from '../../i18n/til';
import { qatorMuhrFarqOl } from '../../api/t2-qator-muhr';
import { OgirSorovXato } from '../../components/og-ir/OgirSorovXato';
import { muhrXaritasi, muhrXulosa, MUHR_MAYDON_NOMI, type QatorMuhrFarq } from '../../lib/qator-muhr/farq';

/**
 * SMETA CONST (egasi 2026-10-27): obyekt smetasining asl muhridan farqi. O'qish — view `t2_qator_muhr_farq`.
 * `yangilash` o'zgarsa (daraxt qayta yuklangan) — qayta o'qiladi. O'qib bo'lmasa (masalan migratsiya hali qo'llanmagan) —
 * jim: belgi ko'rinmaydi, smeta ishlashda davom etadi.
 */
export function useMuhrFarq(obyektId: number | null, qatorlar: readonly { id?: number | null; versiya?: number | null }[] | null | undefined, yoqilgan = true) {
  const [royxat, setRoyxat] = useState<QatorMuhrFarq[]>([]);
  /** So'rov xatosi (timeout bo'lsa — «og'ir hisoblanmoqda»); `qaytaUrinish` bilan qayta so'raladi. */
  const [xato, setXato] = useState<string | null>(null);
  /* Massiv havolasiga emas, mazmun imzosiga bog'lanadi: har renderda yangi massiv qaytsa ham (masalan bo'sh `[]`)
   * cheksiz qayta o'qish/render bo'lmaydi; qator tahrirlansa versiya o'zgaradi — imzo yangilanadi. */
  const imzo = useMemo(() => {
    const q = qatorlar ?? [];
    let v = 0, maxId = 0;
    for (const r of q) { v += Number(r.versiya) || 0; maxId = Math.max(maxId, Number(r.id) || 0); }
    return `${q.length}:${v}:${maxId}`;
  }, [qatorlar]);
  /* Tezlik (2026-11-15): farq obyektning o'zi bo'yicha o'qiladi (daraxt qatorlariga bog'liq emas) — obyekt ochilishi bilan DARAXT bilan
   * PARALLEL boshlanadi (avval daraxt kelgach alohida to'lqin edi). Qatorlar keyin o'zgarsa (imzo boshqa) — qayta o'qiladi;
   * birinchi qatorlar kelishi (bo'shdan to'lgan) qayta o'qishni talab qilmaydi — ochilishdagi o'qish uni qoplaydi. */
  const sorov = useRef(0);
  const oxirgiImzo = useRef('');
  const oqi = useCallback((id: number, yangi = false) => {
    const n = ++sorov.current;
    void (yangi ? qatorMuhrFarqOl(id, { yangi }) : qatorMuhrFarqOl(id)).then((r) => {
      if (n !== sorov.current) return;
      if (r.ok) { setRoyxat((r.qatorlar || []) as QatorMuhrFarq[]); setXato(null); }
      else setXato(r.error ?? 'xato');
    }).catch((e) => { if (n === sorov.current) setXato(e instanceof Error ? e.message : 'xato'); });
  }, []);
  useEffect(() => {
    setRoyxat((p) => (p.length ? [] : p));
    oxirgiImzo.current = '';
    setXato(null);
    if (obyektId == null || !yoqilgan) { sorov.current++; return; }
    oqi(obyektId);
    const hisob = sorov;
    return () => { hisob.current++; };
  }, [obyektId, oqi, yoqilgan]);
  useEffect(() => {
    const oldingi = oxirgiImzo.current;
    oxirgiImzo.current = imzo;
    if (obyektId == null || !yoqilgan || imzo.startsWith('0:') || oldingi === '' || oldingi.startsWith('0:')) return;
    setRoyxat((p) => (p.length ? [] : p));
    oqi(obyektId, true); // qatorlar o'zgargan — keshsiz
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imzo]);  const xarita = useMemo(() => muhrXaritasi(royxat), [royxat]);
  const qaytaUrinish = useCallback(() => { if (obyektId != null) oqi(obyektId, true); }, [obyektId, oqi]);
  return { royxat, xarita, xato, qaytaUrinish };
}

/** Daraxt ustidagi xulosa: nechta o'zgargan / qo'shilgan / o'chirilgan; o'chirilganlar ro'yxati shu yerda (daraxtda yo'q). */
export function MuhrFarqXulosa({ royxat, xato, onQayta }: { royxat: readonly QatorMuhrFarq[]; xato?: string | null; onQayta?: () => void }) {
  const x = useMemo(() => muhrXulosa(royxat), [royxat]);
  const ochirilgan = useMemo(() => royxat.filter((f) => f.holat === 'ochirilgan'), [royxat]);
  if (xato && onQayta) return <OgirSorovXato nom="muhr" xato={xato} onQayta={onQayta} />;
  if (!x.jami) return null;
  const qismlar = [
    x.ozgargan ? `${x.ozgargan} ${t('ta o‘zgargan')}` : '',
    x.narxQoyildi ? `${x.narxQoyildi} ${t('tasida narx qo‘yilgan')}` : '',
    x.qoshilgan ? `${x.qoshilgan} ${t('ta qo‘shilgan')}` : '',
    x.ochirilgan ? `${x.ochirilgan} ${t('ta o‘chirilgan')}` : '',
    x.muhrsiz ? `${x.muhrsiz} ${t('ta muhrsiz')}` : '',
  ].filter(Boolean);
  const ton = x.ozgargan || x.ochirilgan ? 'warn' : 'info';
  return (
    <details className={`fz-note fz-note--${ton}`} style={{ display: 'block' }}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1">
        <ShieldAlert size={15} aria-hidden="true" />
        <b>{t('Asl smetadan farq')}:</b>
        <span>{qismlar.join(' · ')}</span>
        {x.jurnalsiz > 0 && <span className="fz-stamp fz-stamp--warn" title={t('O‘zgarishlar jurnalida yozuv yo‘q — o‘zgarish import yoki ommaviy amal orqali qilingan.')}>{x.jurnalsiz} {t('ta jurnalsiz')}</span>}
        {x.ekspertizagacha > 0 && <span className="fz-chip">{t('ekspertizagacha bo‘limda')}: {x.ekspertizagacha}</span>}
        <span className="ml-auto text-[11.5px] text-text-mute">{t('Daraxtda «Asl smetadan farq» filtri')}</span>
      </summary>
      <div className="mt-2 text-[12px]">
        <p className="text-text-mute">{t('Asl smeta qatorlari muhrlangan: har o‘zgarish (hatto bitta vergul) shu yerda va daraxtdagi belgida «avval / endi» bilan ko‘rinadi. Tahrirlash taqiqlanmaydi.')}</p>
        {ochirilgan.length > 0 && <div className="mt-2">
          <p className="fz-panel__h">{t('O‘chirilgan asl qatorlar')}</p>
          <ul className="mt-1 max-h-48 space-y-0.5 overflow-auto">
            {ochirilgan.slice(0, 200).map((f) => <li key={f.qator_id} className="flex gap-2">
              <span className="font-mono text-text-mute">{f.kod || '—'}</span>
              <span className="min-w-0 flex-1 truncate" title={f.nom ?? ''}>{f.nom || t('Nomsiz')}</span>
              <span className="text-text-mute">#{f.qator_id}</span>
            </li>)}
          </ul>
          {ochirilgan.length > 200 && <p className="text-text-mute">… {t('va yana')} {ochirilgan.length - 200}</p>}
        </div>}
        <p className="mt-2 text-[11px] text-text-mute">{t('Kuzatiladigan maydonlar')}: {Object.values(MUHR_MAYDON_NOMI).map((m) => t(m)).join(', ')}.</p>
      </div>
    </details>
  );
}
