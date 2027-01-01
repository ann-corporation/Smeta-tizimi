/** Subpudratchi: oyna obyektning F-2 aktlari → «Genpodryadga yuborish» (mavjud qabul yo'li) va holati. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { DataTable, EmptyState, ErrorState, LoadingState, StatusBadge, type Column, type HolatTusi } from '../../umumiy/ui/tizim';
import { toast } from '../../umumiy/ui/Toast';
import { sbT2AktReestrOl, type T2AktReestr } from '../../api/supabase';
import { subAktlarOl, type SubAktQisqa } from '../../api/t2-sub';
import { t } from '../../i18n/til';
import { f2Yubor, yangiOperationId, type Rad } from './api';
import { FaqatBoshqaruv } from './FaqatBoshqaruv';
import { sababMatni, xatoMatni } from './matn';

const oyi = (s: string | null | undefined) => (s ?? '').slice(0, 7);

/** F-2 ↔ yuborilgan sub-akt: aloqa, oy va raqam bo'yicha (server sub-aktni F-2 raqami va oyi bilan yozadi). */
export function aktTopish(f2: Pick<T2AktReestr, 'oy' | 'raqam'>, aktlar: SubAktQisqa[], aloqaId: number): SubAktQisqa | null {
  return aktlar.find((a) => a.aloqa_id === aloqaId && oyi(a.oy) === oyi(f2.oy) && (a.raqam ?? '') === (f2.raqam ?? '').slice(0, 60) && a.holat !== 'bekor') ?? null;
}

function holat(a: SubAktQisqa | null): { matn: string; tus: HolatTusi } {
  if (!a) return { matn: t('Yuborilmagan'), tus: 'draft' };
  if (a.holat === 'qabul') return { matn: t('Qabul qilindi'), tus: 'done' };
  if (a.holat === 'yuborilgan') return { matn: t('Javob kutilmoqda'), tus: 'progress' };
  if (a.holat === 'tuzatish') return { matn: t('Tuzatishga qaytdi'), tus: 'late' };
  return { matn: t('Yuborilmagan'), tus: 'draft' };
}

export default function F2Yuborish({ kid, qamrovId, aloqaId, oynaId }: { kid: number; qamrovId: number; aloqaId: number; oynaId: number }) {
  const [f2, setF2] = useState<T2AktReestr[] | null>(null);
  const [aktlar, setAktlar] = useState<SubAktQisqa[]>([]);
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState<number | null>(null);
  const [rad, setRad] = useState<{ id: number; r: Rad } | null>(null);
  const op = useRef(new Map<string, string>());

  const yukla = useCallback(async () => {
    setXato(null);
    const [a, b] = await Promise.all([sbT2AktReestrOl(oynaId, 'f2'), subAktlarOl(kid, 'yuborilgan')]);
    if (!a.ok) { setXato(a.error ?? t('F-2 ro‘yxati yuklanmadi')); return; }
    if (!b.ok) { setXato(t(b.error)); return; }
    setAktlar(b.natija.aktlar);
    setF2((a.qatorlar ?? []).filter((x) => x.holat !== 'bekor'));
  }, [kid, oynaId]);
  useEffect(() => { void yukla(); }, [yukla]);

  async function yubor(x: T2AktReestr) {
    if (band != null) return;
    const iz = `${x.id}:${x.versiya}`;
    if (!op.current.has(iz)) op.current.set(iz, yangiOperationId());
    setBand(x.id); setRad(null);
    const r = await f2Yubor(kid, qamrovId, x.id, op.current.get(iz) as string);
    setBand(null);
    if (!r.ok) { setRad({ id: x.id, r }); toast(xatoMatni(r), 'danger'); return; }
    toast(t('F-2 genpodryadga yuborildi.'), 'ok');
    void yukla();
  }

  const ustunlar: Column<T2AktReestr>[] = [
    { key: 'akt', header: t('F-2'), primary: true, render: (x) => t('F-2 № {n}, {oy}', { n: x.raqam ?? '—', oy: oyi(x.oy) }) },
    { key: 'holat', header: t('Holat'), type: 'status', render: (x) => {
      const s = aktTopish(x, aktlar, aloqaId);
      const h = holat(s);
      return (
        <span className="flex flex-col items-start gap-1">
          <StatusBadge tone={h.tus}>{h.matn}</StatusBadge>
          {s?.holat === 'tuzatish' && s.qaror_izoh && <span className="text-[12px] text-text-mute">{s.qaror_izoh}</span>}
          {rad?.id === x.id && (
            <span role="alert" className="text-[12px] text-danger">{xatoMatni(rad.r)}{rad.r.qatorlar.length > 0 && ` (${rad.r.qatorlar.slice(0, 3).map((q) => sababMatni(q.sabab)).join('; ')})`}</span>
          )}
        </span>
      );
    } },
    { key: 'amal', header: t('Amal'), type: 'actions', render: (x) => {
      const s = aktTopish(x, aktlar, aloqaId);
      if (s?.holat === 'qabul' || s?.holat === 'yuborilgan') return null;
      if (x.holat !== 'tasdiqlangan') return <Link className="fz-btn fz-btn--sm" to={`/admin/f2-tarix?obyekt=${oynaId}`}>{t('Avval tasdiqlang')}</Link>;
      return <FaqatBoshqaruv><button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={band != null} onClick={() => void yubor(x)}>{t('Genpodryadga yuborish')}</button></FaqatBoshqaruv>;
    } },
  ];

  return (
    <section className="fz-panel flex flex-col gap-2" aria-label={t('F-2 ni genpodryadga yuborish')}>
      <h3 className="m-0 text-[14px] font-semibold">{t('F-2 ni genpodryadga yuborish')}</h3>
      {xato ? <ErrorState reason={xato} onRetry={() => void yukla()} />
        : !f2 ? <LoadingState variant="table" rows={2} columns={3} />
          : f2.length === 0 ? <EmptyState compact title={t('Hali F-2 yo‘q')} hint={t('Obyektda fakt kiriting va F-2 tayyorlang — u shu yerda chiqadi.')} action={<Link className="fz-btn fz-btn--primary" to={`/admin/f2-tayyorlash?obyekt=${oynaId}`}>{t('F-2 tayyorlash')}</Link>} />
            : <DataTable label={t('F-2 ni genpodryadga yuborish')} columns={ustunlar} rows={f2} rowKey={(x) => x.id} />}
    </section>
  );
}
