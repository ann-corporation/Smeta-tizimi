/**
 * AuditJurnal.tsx — «Audit jurnali: kim, nima, qachon, nima uchun» (egasi 2026-12-17).
 * Kompaniya -> Audit: bitta vaqt chizig'i (t2_audit_jurnal_v1 — faqat o'qish, boss/admin). Filtrlar: odam, bo'lim, hujjat, obyekt, sana.
 * Qatorni bosing — oldin/keyin, operation_id, mijoz/sessiya, IP. Sahifalash — keyset («Yana yuklash»), offset/count yo'q.
 * Pul — jurnalda QAYD ETILGAN hujjat qiymati (qayta hisoblanmaydi): ustamali/ustamasiz juftligi bu yerda ko'rsatilmaydi.
 */
import { Fragment, useEffect, useState } from 'react';
import { AlertTriangle, Bot, ChevronDown, ChevronRight, Cog, Globe, Loader2, Plug, Zap } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { BOSH_FILTR, useAuditJurnal, type AuditJurnalFiltr, type AuditJurnalQator, type AuditKanal } from '../../api/t2-audit';
import { pulMatni } from '../../lib/format-yagona';
import { t } from '../../i18n/til';

const KANAL: Record<AuditKanal, { nom: string; Ikonka: typeof Globe }> = {
  web: { nom: 'Veb', Ikonka: Globe },
  mcp: { nom: 'MCP', Ikonka: Plug },
  ai: { nom: 'AI agent', Ikonka: Bot },
  trigger: { nom: 'Trigger', Ikonka: Zap },
  avto: { nom: 'Avto', Ikonka: Cog },
  tizim: { nom: 'Tizim', Ikonka: Cog },
  nomalum: { nom: 'Noma‘lum', Ikonka: AlertTriangle },
};

const vaqtMatni = (s: string) => new Date(s).toLocaleString('uz-UZ');
const JSON_CHEGARA = 4000;
const jsonMatni = (x: unknown) => { const s = JSON.stringify(x, null, 2) ?? ''; return s.length > JSON_CHEGARA ? s.slice(0, JSON_CHEGARA) + '…' : s; };

function PulUstuni({ q }: { q: AuditJurnalQator }) {
  if (q.pul_keyin == null && q.pul_oldin == null) return <span className="text-text-mute">—</span>;
  const farq = q.pul_farq;
  return (
    <div className="whitespace-nowrap text-right tabular-nums">
      {q.pul_oldin != null && q.pul_keyin != null
        ? <div className="text-text-dim">{pulMatni(q.pul_oldin)} → {pulMatni(q.pul_keyin)}</div>
        : <div className="text-text-dim">{pulMatni(q.pul_keyin ?? q.pul_oldin)}</div>}
      {farq != null && farq !== 0 && <div className={farq < 0 ? 'text-danger' : 'text-ok'}>{farq > 0 ? '+' : ''}{pulMatni(farq)}</div>}
    </div>
  );
}

function Qator({ nom, qiymat }: { nom: string; qiymat: string | null }) {
  if (!qiymat) return null;
  return <div><span className="text-text-mute">{nom}: </span><span className="break-all text-text">{qiymat}</span></div>;
}

function Tafsilot({ q }: { q: AuditJurnalQator }) {
  return (
    <div className="flex flex-col gap-2 p-3 text-[12px]">
      <div className="grid gap-1 sm:grid-cols-2">
        <Qator nom={t('Operatsiya ID')} qiymat={q.operation_id} />
        <Qator nom={t('MCP mijoz')} qiymat={q.mijoz} />
        <Qator nom={t('Sessiya')} qiymat={q.sessiya} />
        <Qator nom={t('IP manzil')} qiymat={q.ip} />
        <Qator nom={t('Obyekt')} qiymat={q.obyekt_id != null ? '#' + q.obyekt_id : null} />
        <Qator nom={t('Tafsilot')} qiymat={q.tafsilot} />
      </div>
      {(q.oldin || q.keyin) ? (
        <div className="grid gap-2 md:grid-cols-2">
          <div><div className="mb-1 font-medium text-text-dim">{t('Oldin')}</div><pre className="max-h-64 overflow-auto rounded border border-border bg-bg-soft p-2 text-[11px]">{q.oldin ? jsonMatni(q.oldin) : '—'}</pre></div>
          <div><div className="mb-1 font-medium text-text-dim">{t('Keyin')}</div><pre className="max-h-64 overflow-auto rounded border border-border bg-bg-soft p-2 text-[11px]">{q.keyin ? jsonMatni(q.keyin) : '—'}</pre></div>
        </div>
      ) : <div className="text-text-mute">{t('Oldin/keyin qiymatlari saqlanmagan.')}</div>}
    </div>
  );
}

export function AuditJurnal({ kompaniyaId }: { kompaniyaId: number }) {
  const [params] = useSearchParams();
  // Chuqur havola: ?obyekt=<id>&hujjat=<matn> (obyekt/hujjat sahifalaridan to'g'ridan ochish uchun).
  const [f, setF] = useState<AuditJurnalFiltr>(() => ({ ...BOSH_FILTR, obyekt: params.get('obyekt') ?? '', hujjat: params.get('hujjat') ?? '' }));
  const [matn, setMatn] = useState({ kim: '', hujjat: f.hujjat, obyekt: f.obyekt });
  const [ochiq, setOchiq] = useState<number | null>(null);
  useEffect(() => { // matn filtrlari: yozib bo'lgach (kechikish bilan) so'rov ketadi
    const id = setTimeout(() => setF((x) => (x.kim === matn.kim && x.hujjat === matn.hujjat && x.obyekt === matn.obyekt ? x : { ...x, ...matn })), 400);
    return () => clearTimeout(id);
  }, [matn]);
  const q = useAuditJurnal(kompaniyaId, f);
  const qatorlar = q.data?.pages.flatMap((s) => s.qatorlar) ?? [];
  const birinchi = q.data?.pages[0];
  const sozla = (k: keyof AuditJurnalFiltr, v: string) => setF((x) => ({ ...x, [k]: v }));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2 text-[12px] text-text-dim">
        <label className="flex flex-col gap-0.5">{t('Kim')}
          <input className="input px-2 py-1 text-[12px]" list="audit-kishilar" value={matn.kim} placeholder={t('Ism yoki ID')} onChange={(e) => setMatn((x) => ({ ...x, kim: e.target.value }))} />
          <datalist id="audit-kishilar">{(birinchi?.kishilar ?? []).map((k) => <option key={k.id} value={String(k.id)}>{k.nom}</option>)}</datalist>
        </label>
        <label className="flex flex-col gap-0.5">{t('Bo‘lim')}
          <select className="input px-2 py-1 text-[12px]" value={f.modul} onChange={(e) => sozla('modul', e.target.value)}>
            <option value="">{t('Hammasi')}</option>
            {(birinchi?.modullar ?? []).map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-0.5">{t('Hujjat')}
          <input className="input px-2 py-1 text-[12px]" value={matn.hujjat} placeholder={t('Raqam yoki nom')} onChange={(e) => setMatn((x) => ({ ...x, hujjat: e.target.value }))} />
        </label>
        <label className="flex flex-col gap-0.5">{t('Obyekt ID')}
          <input className="input w-24 px-2 py-1 text-[12px]" inputMode="numeric" value={matn.obyekt} onChange={(e) => setMatn((x) => ({ ...x, obyekt: e.target.value.replace(/\D/g, '') }))} />
        </label>
        <label className="flex flex-col gap-0.5">{t('Sanadan')}
          <input type="date" className="input px-2 py-1 text-[12px]" value={f.dan} onChange={(e) => sozla('dan', e.target.value)} />
        </label>
        <label className="flex flex-col gap-0.5">{t('Sanagacha')}
          <input type="date" className="input px-2 py-1 text-[12px]" value={f.gacha} onChange={(e) => sozla('gacha', e.target.value)} />
        </label>
        <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" onClick={() => { setF(BOSH_FILTR); setMatn({ kim: '', hujjat: '', obyekt: '' }); }}>{t('Tozalash')}</button>
        {q.isFetching && !q.isFetchingNextPage && <Loader2 size={14} className="animate-spin" aria-label={t('yuklanmoqda…')} />}
      </div>

      {q.isError && <p role="alert" className="fz-note fz-note--danger"><AlertTriangle aria-hidden="true" />{t('Audit ma’lumotini o‘qib bo‘lmadi.')}</p>}
      {q.isLoading && <div className="flex items-center gap-2 p-4 text-[13px] text-text-dim"><Loader2 className="animate-spin" size={14} /> {t('yuklanmoqda…')}</div>}
      {!q.isError && !q.isLoading && qatorlar.length === 0 && <div className="fz-card p-6 text-center text-[13px] text-text-mute">{t('Audit yozuvi yo‘q')}</div>}
      {!q.isError && !q.isLoading && qatorlar.length > 0 && (
          <div className="fz-table-wrap max-h-[640px]">
            <table className="fz-table">
              <thead><tr>
                <th aria-label={t('Ochish')} />
                <th>{t('Vaqt')}</th><th>{t('Kim')}</th><th>{t('Kanal')}</th><th>{t('Amal')}</th><th>{t('Hujjat')}</th>
                <th className="text-right">{t('Summa (qayd etilgan)')}</th><th>{t('Nima uchun')}</th>
              </tr></thead>
              <tbody>{qatorlar.map((e) => {
                const k = KANAL[e.kanal] ?? KANAL.nomalum; const ochiqmi = ochiq === e.id;
                return (
                  <Fragment key={e.id}>
                    <tr className="cursor-pointer hover:bg-bg-soft" onClick={() => setOchiq(ochiqmi ? null : e.id)} aria-expanded={ochiqmi}>
                      <td className="w-6 text-text-mute">{ochiqmi ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                      <td className="whitespace-nowrap text-text-mute">{vaqtMatni(e.vaqt)}</td>
                      <td className="font-medium text-text">{e.kim_nom}</td>
                      <td><span className="inline-flex items-center gap-1 text-text-dim"><k.Ikonka size={12} />{t(k.nom)}</span></td>
                      <td className="text-text-dim"><span className="text-text">{e.amal ?? '—'}</span>{e.modul ? <span className="text-text-mute"> · {e.modul}</span> : null}</td>
                      <td className="text-text-dim">{e.hujjat ?? '—'}</td>
                      <td><PulUstuni q={e} /></td>
                      <td className="max-w-[320px] text-text-dim">{e.sabab ?? <span className="text-text-mute">—</span>}</td>
                    </tr>
                    {ochiqmi && <tr><td colSpan={8} className="bg-bg-soft p-0"><Tafsilot q={e} /></td></tr>}
                  </Fragment>
                );
              })}</tbody>
            </table>
          </div>
        
      )}

      <div className="flex items-center justify-between text-[12px] text-text-dim">
        <span>{t('Yuklangan: {n}', { n: qatorlar.length })}</span>
        {q.hasNextPage && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{q.isFetchingNextPage ? t('yuklanmoqda…') : t('Yana yuklash')}</button>}
      </div>
    </div>
  );
}
