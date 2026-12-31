import { useEffect, useRef, useState } from 'react';
import { Calculator, Download, Square } from 'lucide-react';
import { t, tilLocale } from '../../i18n/til';
import type { T2Obyekt } from '../../api/supabase';
import { m29KirishOl } from '../../lib/oylik-hujjat/m29';
import { m29OyXulosalari, type M29OyXulosa } from '../../lib/m29/svod';
import { m29SvodHujjat } from '../../lib/m29/svod-export';
import { OGIR_USTUVOR, ogirRpc, ogirXabar } from '../../lib/og-ir-rpc-navbat';
import { davrNomi } from '../../lib/f2-hujjat-korinish';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { SummaJuft } from '../../umumiy/ui/SummaJuft';
import { TokenNarx } from '../../umumiy/ui/TokenNarx';
import { toast } from '../../umumiy/ui/Toast';
import { DataTable, StatusBadge, type Column } from '../../umumiy/ui/tizim';

type Holat = { tur: 'kutmoqda' | 'yuklanmoqda' } | { tur: 'xato'; xato: string } | { tur: 'tayyor'; oylar: Record<string, M29OyXulosa>; ogoh: string };
type Qator = { id: number; nom: string; holat: Holat; x: M29OyXulosa | null };
type Ustun = Column<Qator>;

const SPISANIYA: Record<string, string> = {
  pto_kutmoqda: 'Spisaniya: PTO tekshiruvida', mjsh_kutmoqda: 'Spisaniya: MJSh imzosi kutilmoqda', bugalter_kutmoqda: 'Spisaniya: bugalterda',
  qabul_qilindi: 'Spisaniya qabul qilingan', rad_etildi: 'Spisaniya qaytarilgan', bugalter_rad: 'Bugalter qaytargan',
};

/**
 * M-29 kompaniya bo'yicha (oy): har obyekt — bitta qator, hammasi o'sha obyektning `m29Hisobla` natijasidan. Og'ir o'qish: smeta va F-2 to'liq
 * kerak, shuning uchun faqat tugma bilan, obyektma-obyekt va mavjud og'ir so'rovlar navbati orqali. Bir marta hisoblangach oy erkin almashadi.
 */
export function M29Kompaniya({ kompaniyaId, kompaniyaNomi, obyektlar, boshOy, onOch }: {
  kompaniyaId: number; kompaniyaNomi: string | null; obyektlar: readonly T2Obyekt[]; boshOy: string; onOch: (obyektId: number, oy: string) => void;
}) {
  const [oy, setOy] = useState(boshOy);
  const [holatlar, setHolatlar] = useState<Record<number, Holat>>({});
  const [ishda, setIshda] = useState(false);
  const [eksportda, setEksportda] = useState(false);
  const toxta = useRef(false);
  useEffect(() => { toxta.current = false; return () => { toxta.current = true; }; }, []);

  const hisobla = async (id: number) => {
    setHolatlar((s) => ({ ...s, [id]: { tur: 'yuklanmoqda' } }));
    try {
      const natija = await ogirRpc(`m29-svod:${kompaniyaId}:${id}`, async () => {
        const y = await m29KirishOl(id, { kompaniyaId });
        return { oylar: await m29OyXulosalari(y.kirish, y.oylar, y.davrlar), ogoh: y.ogoh };
      }, { ustuvor: OGIR_USTUVOR.rahbar, ttlMs: 0 });
      setHolatlar((s) => ({ ...s, [id]: { tur: 'tayyor', ...natija } }));
    } catch (e) { setHolatlar((s) => ({ ...s, [id]: { tur: 'xato', xato: ogirXabar(e, t('Yuklanmadi.')) } })); }
  };
  const hammasi = async () => {
    toxta.current = false; setIshda(true);
    try { for (const o of obyektlar) { if (toxta.current) break; if (holatlar[o.id]?.tur !== 'tayyor') await hisobla(o.id); } }
    finally { setIshda(false); }
  };

  const qatorlar: Qator[] = obyektlar.map((o) => { const holat = holatlar[o.id] ?? { tur: 'kutmoqda' as const }; return { id: o.id, nom: o.nom, holat, x: holat.tur === 'tayyor' ? holat.oylar[oy] ?? null : null }; });
  const tayyor = qatorlar.filter((q) => q.holat.tur === 'tayyor');
  const bor = tayyor.map((q) => q.x).filter((x): x is M29OyXulosa => !!x);
  const oyNomi = davrNomi(oy, tilLocale()) || oy;

  const eksport = async () => {
    if (eksportda) return; // ikki marta bosish — ikki fayl va ikki to'lov so'rovi bo'lmasin
    setEksportda(true);
    try {
      const h = m29SvodHujjat(qatorlar.map((q) => ({ obyekt: q.nom, x: q.holat.tur === 'tayyor' ? q.x ?? undefined : null })), { kompaniya: kompaniyaNomi, davr: oy });
      const tk = await hujjatTokenBilan({ kompaniyaId, bytes: h.bytes, hujjat: 'M-29', sabab: `М-29 свод · ${oy}` }, () => downloadBlob(h.bytes, h.faylNomi));
      if (!tk.ok) toast(tk.xabar, 'danger'); else if (tk.xabar) toast(tk.xabar, 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : t('M-29 tuzilmadi.'), 'danger'); }
    finally { setEksportda(false); }
  };

  const son = (key: string, header: string, f: (x: M29OyXulosa) => number | null, yomon = false): Ustun => ({ key, header, type: 'number', value: (q) => (q.x ? f(q.x) : null),
    ...(yomon ? { render: (q: Qator) => { const v = q.x ? f(q.x) : null; return v == null ? <span className="text-text-mute">—</span> : <span className={v > 0 ? 'font-semibold text-danger' : ''}>{v}</span>; } } : {}) });
  const pul = (key: string, header: string, f: (x: M29OyXulosa) => number | null, kesim: (x: M29OyXulosa) => M29OyXulosa['ortiqchaKesim']): Ustun => ({ key, header, type: 'money', minWidth: 130, value: (q) => (q.x ? f(q.x) : null),
    render: (q) => (q.x && f(q.x) != null ? <SummaJuft rejim="ustamali" kichik obyektId={q.id} ustamasiz={f(q.x)} katKesim={kesim(q.x)} className="items-end text-right" /> : <span className="text-text-mute">—</span>) });
  const ustunlar: Ustun[] = [
    { key: 'obyekt', header: t('Obyekt'), primary: true, minWidth: 220, value: (q) => q.nom,
      render: (q) => <span>{q.nom}
        {q.holat.tur === 'tayyor' && !q.x && <small className="block text-text-mute">{t('bu oyda ma’lumot yo‘q')}</small>}
        {q.holat.tur === 'tayyor' && q.holat.ogoh && <small className="block text-warn">{q.holat.ogoh}</small>}
        {q.holat.tur === 'xato' && <small className="block text-danger">{q.holat.xato}</small>}</span> },
    son('material', t('Materiallar'), (x) => x.materialSoni),
    pul('ortiqcha', t('Ortiqcha sarf'), (x) => x.ortiqchaOy, (x) => x.ortiqchaKesim),
    pul('tejash', t('Tejash'), (x) => x.tejashOy, (x) => x.tejashKesim),
    son('faktyoq', t('Fakti noma’lum'), (x) => x.faktYoqSoni, true),
    son('sababsiz', t('Sabab yozilmagan'), (x) => x.sababsizSoni, true),
    son('smetadayoq', t('Smetada yo‘q'), (x) => x.smetadaYoqSoni, true),
    { key: 'holat', header: t('Akt va spisaniya'), minWidth: 180, render: (q) => (!q.x ? <span className="text-text-mute">—</span> : <span className="flex flex-col gap-0.5 text-[12px]">
      <span>{q.x.f2Tasdiq ? t('F-2 tasdiqlangan: {n}', { n: q.x.f2Tasdiq }) : t('tasdiqlangan F-2 yo‘q')}{q.x.f2Qoralama ? ' · ' + t('qoralama: {n}', { n: q.x.f2Qoralama }) : ''}</span>
      {!q.x.holat ? <span className="text-text-mute">{t('spisaniya holati noma’lum')}</span>
        : <StatusBadge>{q.x.holat.spisaniya ? t(SPISANIYA[q.x.holat.spisaniya] ?? q.x.holat.spisaniya) : q.x.holat.bajarildi ? t('M-29 bajarilgan') : t('M-29 bajarilmagan')}</StatusBadge>}
    </span>) },
    { key: 'amal', header: t('Amal'), type: 'actions', render: (q) => (q.holat.tur === 'tayyor'
      ? <button type="button" className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0" onClick={() => onOch(q.id, oy)}>{t('Ochish')}</button>
      : <button type="button" className="fz-btn fz-btn--sm min-h-[44px] sm:min-h-0" disabled={q.holat.tur === 'yuklanmoqda' || ishda} onClick={() => void hisobla(q.id)}>{q.holat.tur === 'yuklanmoqda' ? t('Hisoblanmoqda…') : t('Hisoblash')}</button>) },
  ];

  return (
    <section className="flex flex-col gap-3" aria-label={t('M-29 kompaniya bo‘yicha')} data-testid="m29-kompaniya">
      <div className="fz-card flex flex-wrap items-end gap-3 p-3">
        <label className="text-[12px] font-medium text-text-dim">{t('Oy')}
          <input type="month" value={oy} onChange={(e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) setOy(e.target.value); }} aria-label={t('Oy')} className="mt-1 block h-11 px-2 text-[14px] sm:h-8 sm:text-[13px]" />
        </label>
        {ishda
          ? <button type="button" className="fz-btn min-h-[44px] sm:min-h-0" onClick={() => { toxta.current = true; }}><Square />{t('To‘xtatish')}</button>
          : <button type="button" className="fz-btn fz-btn--primary min-h-[44px] sm:min-h-0" disabled={!obyektlar.length || tayyor.length === obyektlar.length} onClick={() => void hammasi()}><Calculator />{t('Hamma obyektni hisoblash')}</button>}
        <button type="button" className="fz-btn min-h-[44px] sm:min-h-0" disabled={!bor.length || ishda || eksportda} onClick={() => void eksport()}><Download />{t('Excel svod')}<TokenNarx kompaniyaId={kompaniyaId} amal="hujjat" /></button>
        <span className="text-[12px] text-text-mute" role="status">{t('{a} / {b} obyekt hisoblandi', { a: tayyor.length, b: obyektlar.length })}</span>
      </div>
      <p className="m-0 text-[12px] text-text-mute">{t('{oy}: shu oyning o‘zi — norma tasdiqlangan F-2 dan, haqiqiy sarf obyekt skladi chiqimidan. Har obyekt to‘liq smetasi bilan o‘qiladi, shuning uchun hisob tugma bilan boshlanadi.', { oy: oyNomi })}</p>
      {bor.length > 0 && (
        <div className="flex flex-wrap gap-1.5 text-[12px]">
          <span className="fz-chip fz-chip--danger">{t('{n} ta obyektda ortiqcha sarf', { n: bor.filter((x) => x.ortiqchaSoni > 0).length })}</span>
          <span className="fz-chip fz-chip--warn">{t('{n} ta material fakti noma’lum', { n: bor.reduce((s, x) => s + x.faktYoqSoni, 0) })}</span>
          {bor.some((x) => x.normaYoqSoni > 0) && <span className="fz-chip fz-chip--warn">{t('{n} ta material normasi noma’lum — farqi hisoblanmaydi', { n: bor.reduce((s, x) => s + x.normaYoqSoni, 0) })}</span>}
          {bor.some((x) => x.tuzatishSoni > 0) && <span className="fz-chip">{t('{n} ta materialda oldingi davrlar tuzatmasi — ortiqcha sarf emas', { n: bor.reduce((s, x) => s + x.tuzatishSoni, 0) })}</span>}
          {bor.every((x) => x.sababsizSoni != null) && <span className="fz-chip fz-chip--warn">{t('{n} ta ortiqcha sarfda sabab yozilmagan', { n: bor.reduce((s, x) => s + (x.sababsizSoni ?? 0), 0) })}</span>}
          {bor.some((x) => x.narxsizSoni > 0) && <span className="fz-chip">{t('{n} ta materialning narxi yo‘q — summaga kirmagan', { n: bor.reduce((s, x) => s + x.narxsizSoni, 0) })}</span>}
        </div>
      )}
      <DataTable<Qator> label={t('M-29 kompaniya bo‘yicha')} columns={ustunlar} rows={qatorlar} rowKey={(q) => q.id} maxHeight="70vh" />
    </section>
  );
}
