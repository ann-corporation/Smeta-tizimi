import { useCallback, useEffect, useState } from 'react';
import { boshqaruvOqi } from '../../../api/t2-boshqaruv';
import { t } from '../../../i18n/til';

type HujjatStat = { hujjat: string; versiya: string; qabul: number; eski_versiya: number; qaytargan: number };
type FoyHujjat = { hujjat: string; versiya: string; harakat: 'qabul' | 'qaytarish'; vaqt: string; kanal: string };
type FoyQator = { id: number; login: string | null; ism: string | null; hujjatlar: FoyHujjat[] };
export type RozilikStat = { foydalanuvchi_jami: number; rozilik_toliq: number; rozilik_yoq: number; qaytargan: number; hujjatlar: HujjatStat[]; foydalanuvchilar: FoyQator[] };

/** Superadmin: huquqiy rozilik statistikasi (jami / to'liq / yo'q / qaytargan) va har foydalanuvchining hujjat versiyasi + vaqti. Manba: insert-only daftar t2_royxat_rozilik. */
export function RozilikBolimi() {
  const [d, setD] = useState<RozilikStat | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const yukla = useCallback(async (qidiruv: string) => {
    const r = await boshqaruvOqi<RozilikStat>('rozilik', { qidiruv });
    if (r.ok) { setD(r.natija); setXato(null); } else setXato(r.error);
  }, []);
  useEffect(() => { void yukla(''); }, [yukla]);

  return (
    <section className="space-y-3" data-testid="rozilik-bolimi">
      <h3 className="text-[14px] font-semibold">{t('Huquqiy rozilik')}</h3>
      {xato && <p className="text-sm text-danger">{xato}</p>}
      {d && <>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="rozilik-stat">
          <div className="fz-card p-3"><div className="text-[12px] text-text-dim">{t('Foydalanuvchilar')}</div><b>{d.foydalanuvchi_jami}</b></div>
          <div className="fz-card p-3"><div className="text-[12px] text-text-dim">{t('Joriy versiyada rozilik berganlar')}</div><b>{d.rozilik_toliq}</b></div>
          <div className="fz-card p-3"><div className="text-[12px] text-text-dim">{t('Roziligi yoʻq')}</div><b>{d.rozilik_yoq}</b></div>
          <div className="fz-card p-3"><div className="text-[12px] text-text-dim">{t('Rozilikni qaytarganlar')}</div><b>{d.qaytargan}</b></div>
        </div>
        <ul className="text-[13px]">
          {d.hujjatlar.map((h) => <li key={h.hujjat}>{h.hujjat} · {h.versiya}: {h.qabul} / {t('eski versiya')} {h.eski_versiya} / {t('qaytargan')} {h.qaytargan}</li>)}
        </ul>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void yukla(q); }}>
          <input className="fz-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Login yoki ism')} aria-label={t('Login yoki ism')} />
          <button type="submit" className="fz-btn fz-btn--sm fz-btn--ghost">{t('Qidirish')}</button>
        </form>
        <ul className="space-y-1 text-[13px]">
          {d.foydalanuvchilar.map((f) => (
            <li key={f.id} className="rounded-lg border border-border p-2" data-testid={`rozilik-foy-${f.id}`}>
              <b>#{f.id}</b> · {f.ism ?? f.login ?? '—'}
              {f.hujjatlar.length === 0
                ? <span className="text-text-dim"> — {t('rozilik yoʻq')}</span>
                : <ul>{f.hujjatlar.map((h) => <li key={h.hujjat} className="text-text-dim">{h.hujjat} · {h.versiya} · {h.harakat === 'qabul' ? t('qabul') : t('qaytargan')} · {new Date(h.vaqt).toLocaleString()} · {h.kanal}</li>)}</ul>}
            </li>
          ))}
        </ul>
      </>}
    </section>
  );
}
