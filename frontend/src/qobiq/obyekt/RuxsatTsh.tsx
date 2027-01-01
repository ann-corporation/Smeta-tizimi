/**
 * «Ruxsatnomalar va TSh» — Obyekt → Hujjatlar tabidagi bo‘lim: davlat ruxsatnomalari (qurilish, ekspertiza, GASN, qabul komissiyasi)
 * va kommunal texnik shartlar (elektr, suv, gaz, kanalizatsiya, issiqlik). Ko‘rish — obyekt a‘zolari; tahrir — faqat direktor/PTO/admin
 * (server `tahrir` bayrog‘ini beradi, bazada qayta tekshiriladi). Fayl — mavjud Disk (hmYukla/hmOlUrl). Muddat eslatmasi serverda (30/7/1 kun).
 * So‘rov byudjeti (§5.3): bo‘lim YOPIQ ochiladi (Hujjatlar tabi 2 so‘rovda qoladi); ro‘yxat (1 so‘rov) faqat bo‘lim ochilganda, polling YO‘Q; masul tanlovi faqat forma ochilganda.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Paperclip, Plus } from 'lucide-react';
import { t } from '../../i18n/til';
import { hmOdamlar, hmOlUrl, hmYukla } from '../../api/t2-hujjat-maydoni';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';
import { ruxsatRoyxat, ruxsatSaqla } from '../../api/t2-ruxsat';
import {
  HOLAT_NOMI, HOLAT_TANLOV, HOLAT_TANLOV_KENG, KAM_NOMI, RUXSAT_KATALOG_TURLARI, RUXSAT_TURLARI, TSH_TURLARI, TUR_NOMI, bosForma, formaTekshir, formadan, guruhlash, holatTon, muddatBelgisi, ruxsatKamlari,
  yozuvsizTurlar,
  type RuxsatForma, type RuxsatQator, type RuxsatTur,
} from '../../lib/ruxsat/ruxsat';

const karta = 'rounded-lg border border-border bg-surface px-3 py-3';
const h3 = 'mb-2 text-[13px] font-semibold uppercase tracking-wide text-text-dim';
const tugma = 'rounded-lg border border-border px-3 py-2 text-[14px] font-medium hover:bg-surface-2';
const asosiyTugma = 'rounded-lg bg-accent px-3 py-2 text-[14px] font-medium text-white hover:opacity-90 disabled:opacity-50';
const maydon = 'w-full rounded-lg border border-border bg-bg px-3 py-2 text-[14px]';
const TON: Record<'xavf' | 'ogoh' | 'normal', string> = { xavf: 'bg-warn/15 text-warn', ogoh: 'bg-accent/15 text-accent', normal: 'bg-surface-2 text-text-dim' };

const kalit = (kid: number, oid: number) => ['qobiq-obyekt', 'ruxsat', kid, oid] as const;

function Satr({ q, tahrir, tahrirla }: { q: RuxsatQator; tahrir: boolean; tahrirla: (q: RuxsatQator) => void }) {
  const belgi = muddatBelgisi(q);
  const kam = ruxsatKamlari(q);
  return (
    <li className="flex flex-col gap-1 border-t border-border pt-2 first:border-t-0 first:pt-0" data-testid="ruxsat-satr" data-tur={q.tur} data-holat={q.holat_hosila}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[15px] font-semibold">{t(TUR_NOMI[q.tur])}{q.raqam && <span className="font-normal text-text-dim"> № {q.raqam}</span>}</span>
        <span className={`rounded-full px-2 py-0.5 text-[12px] ${TON[holatTon(q.holat_hosila)]}`} data-testid="ruxsat-holat">{t(HOLAT_NOMI[q.holat_hosila])}</span>
      </div>
      <p className="text-[13px] text-text-dim">
        {[q.beruvchi_nom, q.ariza_sana ? t('Ariza: {d}', { d: q.ariza_sana }) : null, q.sana ? t('Sana: {d}', { d: q.sana }) : null, q.muddat ? t('Muddat: {d}', { d: q.muddat }) : null].filter(Boolean).join(' · ') || '—'}
        {belgi && <span className="ml-2 font-medium" data-testid="ruxsat-muddat-belgi">{t(belgi.kalit, belgi.n != null ? { n: belgi.n } : undefined)}</span>}
      </p>
      {kam.length > 0 && <p className="text-[13px] text-warn" data-testid="ruxsat-kam">{t('Yetishmaydi')}: {kam.map((k) => t(KAM_NOMI[k])).join(', ')}</p>}
      <div className="flex flex-wrap items-center gap-3 text-[13px]">
        {q.masul_nom && <span>{t('Mas‘ul: {nom}', { nom: q.masul_nom })}</span>}
        {q.fayl_id != null && (
          <KorishHavola url={hmOlUrl(q.fayl_id)} nom={q.fayl_nom} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent underline" data-testid="ruxsat-fayl">
            <Paperclip size={13} aria-hidden="true" />{q.fayl_nom ?? t('Fayl')}
          </KorishHavola>
        )}
        {q.izoh && <span className="text-text-dim">{q.izoh}</span>}
        {tahrir && <button type="button" className="ml-auto underline" data-testid="ruxsat-tahrir" onClick={() => tahrirla(q)}>{t('Tahrirlash')}</button>}
      </div>
    </li>
  );
}

function Guruh({ nom, qatorlar, tahrir, tahrirla, id }: { nom: string; qatorlar: RuxsatQator[]; tahrir: boolean; tahrirla: (q: RuxsatQator) => void; id: string }) {
  return (
    <section className={karta} data-testid={id}>
      <h3 className={h3}>{t(nom)} · {qatorlar.length}</h3>
      {qatorlar.length === 0
        ? <p className="text-[14px] text-text-dim">{t('Hali yozuv yo‘q')}</p>
        : <ul className="flex flex-col gap-2">{qatorlar.map((q) => <Satr key={q.id} q={q} tahrir={tahrir} tahrirla={tahrirla} />)}</ul>}
    </section>
  );
}

function Forma({ kid, oid, boshlang, id, keng, yop }: { kid: number; oid: number; boshlang: RuxsatForma; id: number | null; keng: boolean; yop: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState<RuxsatForma>(boshlang);
  const [xato, setXato] = useState<string | null>(null);
  const [yuklanmoqda, setYuklanmoqda] = useState(false);
  const [faylNom, setFaylNom] = useState<string | null>(null);
  const odamlar = useQuery({ queryKey: ['qobiq-obyekt', 'ruxsat-odamlar', kid], staleTime: 5 * 60_000, retry: false, refetchOnWindowFocus: false,
    queryFn: async () => { const r = await hmOdamlar(kid, ''); return r.ok ? r.royxat : []; } });
  const saqla = useMutation({
    mutationFn: () => ruxsatSaqla({ kompaniyaId: kid, obyektId: oid, id, forma: f, keng }),
    onSuccess: (r) => { if (r.ok) { void qc.invalidateQueries({ queryKey: kalit(kid, oid) }); yop(); } else setXato(r.error); },
  });
  const o = <K extends keyof RuxsatForma>(k: K, v: RuxsatForma[K]) => setF((x) => ({ ...x, [k]: v }));
  const fayl = async (file: File | undefined) => {
    if (!file) return;
    setXato(null); setYuklanmoqda(true);
    const r = await hmYukla({ file, kompaniyaId: kid });
    setYuklanmoqda(false);
    if (r.ok) { o('fayl_id', r.fayl_id); setFaylNom(file.name); } else setXato(r.xato || t('Fayl yuklanmadi'));
  };
  const yubor = () => { const e = formaTekshir(f); if (e) { setXato(t(e)); return; } setXato(null); saqla.mutate(); };
  return (
    <form className={`${karta} flex flex-col gap-3`} data-testid="ruxsat-forma" onSubmit={(e) => { e.preventDefault(); yubor(); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-[13px]">{t('Turi')}
          <select className={maydon} value={f.tur} onChange={(e) => o('tur', e.target.value as RuxsatTur)} data-testid="forma-tur">
            <optgroup label={t('Ruxsatnomalar')}>{[...RUXSAT_TURLARI, ...(keng || (RUXSAT_KATALOG_TURLARI as readonly string[]).includes(f.tur) ? RUXSAT_KATALOG_TURLARI : [])].map((x) => <option key={x} value={x}>{t(TUR_NOMI[x])}</option>)}</optgroup>
            <optgroup label={t('Texnik shartlar (TSh)')}>{TSH_TURLARI.map((x) => <option key={x} value={x}>{t(TUR_NOMI[x])}</option>)}</optgroup>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[13px]">{t('Beruvchi organ / tashkilot')}
          <input className={maydon} value={f.beruvchi_nom} maxLength={160} onChange={(e) => o('beruvchi_nom', e.target.value)} data-testid="forma-beruvchi" />
        </label>
        <label className="flex flex-col gap-1 text-[13px]">{t('Raqami')}
          <input className={maydon} value={f.raqam} maxLength={60} onChange={(e) => o('raqam', e.target.value)} data-testid="forma-raqam" />
        </label>
        <label className="flex flex-col gap-1 text-[13px]">{t('Holati')}
          <select className={maydon} value={f.holat} onChange={(e) => o('holat', e.target.value as RuxsatForma['holat'])} data-testid="forma-holat">
            {(keng ? HOLAT_TANLOV_KENG : HOLAT_TANLOV).map((x) => <option key={x} value={x}>{t(HOLAT_NOMI[x])}</option>)}
          </select>
        </label>
        {keng && <label className="flex flex-col gap-1 text-[13px]">{t('Ariza topshirilgan sana')}
          <input type="date" className={maydon} value={f.ariza_sana} onChange={(e) => o('ariza_sana', e.target.value)} data-testid="forma-ariza-sana" />
        </label>}
        <label className="flex flex-col gap-1 text-[13px]">{t('Berilgan sana')}
          <input type="date" className={maydon} value={f.sana} onChange={(e) => o('sana', e.target.value)} data-testid="forma-sana" />
        </label>
        <label className="flex flex-col gap-1 text-[13px]">{t('Amal qilish muddati')}
          <input type="date" className={maydon} value={f.muddat} onChange={(e) => o('muddat', e.target.value)} data-testid="forma-muddat" />
        </label>
        <label className="flex flex-col gap-1 text-[13px]">{t('Mas‘ul shaxs')}
          <select className={maydon} value={f.masul_id} onChange={(e) => o('masul_id', e.target.value)} data-testid="forma-masul">
            <option value="">—</option>
            {(odamlar.data ?? []).map((p) => <option key={p.id} value={String(p.id)}>{p.ism}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[13px]">{t('Fayl (Disk)')}
          <input type="file" className={maydon} disabled={yuklanmoqda} onChange={(e) => { void fayl(e.target.files?.[0]); }} data-testid="forma-fayl" />
          {(faylNom || f.fayl_id != null) && <span className="text-text-dim">{faylNom ?? t('Fayl biriktirilgan')}</span>}
        </label>
      </div>
      <label className="flex flex-col gap-1 text-[13px]">{t('Izoh')}
        <textarea className={maydon} rows={2} maxLength={500} value={f.izoh} onChange={(e) => o('izoh', e.target.value)} data-testid="forma-izoh" />
      </label>
      <p className="text-[12px] text-text-dim">{t('Muddat tugashiga 30, 7 va 1 kun qolganda eslatma yuboriladi.')}</p>
      {xato && <p role="alert" className="text-[13px] text-warn" data-testid="forma-xato">{xato}</p>}
      <div className="flex gap-2">
        <button type="submit" className={asosiyTugma} disabled={saqla.isPending || yuklanmoqda} data-testid="forma-saqla">{t('Saqlash')}</button>
        <button type="button" className={tugma} onClick={yop}>{t('Bekor qilish')}</button>
      </div>
    </form>
  );
}

export function RuxsatTsh({ kid, oid }: { kid: number; oid: number }) {
  const [ochiq, setOchiq] = useState(false);
  const royxat = useQuery({ queryKey: kalit(kid, oid), enabled: ochiq, staleTime: Infinity, retry: false, refetchOnWindowFocus: false, refetchOnMount: false, queryFn: () => ruxsatRoyxat(kid, oid) });
  const [forma, setForma] = useState<{ id: number | null; boshlang: RuxsatForma } | null>(null);
  const d = royxat.data;
  const g = d ? guruhlash(d.qatorlar) : null;
  const yozuvsiz = d ? yozuvsizTurlar(d.qatorlar, d.kengaytma === 1) : [];
  return (
    <section className="mt-3" data-testid="ruxsat-tsh" aria-label={t('Ruxsatnomalar va TSh')}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <button type="button" className={`${tugma} inline-flex items-center gap-2`} aria-expanded={ochiq} data-testid="ruxsat-och" onClick={() => setOchiq((x) => !x)}>
          {ochiq ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
          {t('Ruxsatnomalar va TSh')}{d ? ` · ${d.qatorlar.length}` : ''}
        </button>
        {d?.tahrir && !forma && (
          <button type="button" className={`${tugma} inline-flex items-center gap-1`} data-testid="ruxsat-qosh" onClick={() => setForma({ id: null, boshlang: bosForma('qurilish_ruxsat') })}>
            <Plus size={14} aria-hidden="true" />{t('Qo‘shish')}
          </button>
        )}
      </div>
      {ochiq && royxat.isPending && <p className="text-[14px] text-text-dim" role="status">{t('Yuklanmoqda…')}</p>}
      {royxat.isError && (
        <div role="alert" className={`${karta} text-[14px]`} data-testid="ruxsat-xato">
          <p className="mb-2 text-warn">{t('Ruxsatnomalar ro‘yxatini o‘qib bo‘lmadi')}</p>
          <button type="button" className={tugma} onClick={() => { void royxat.refetch(); }}>{t('Qayta urinish')}</button>
        </div>
      )}
      {forma && <Forma key={forma.id ?? 'yangi'} kid={kid} oid={oid} boshlang={forma.boshlang} id={forma.id} keng={d?.kengaytma === 1} yop={() => setForma(null)} />}
      {ochiq && yozuvsiz.length > 0 && (
        <p className="mb-2 text-[13px] text-text-dim" data-testid="ruxsat-yozuvsiz">{t('Reestrda yozuvi yo‘q')}: {yozuvsiz.map((x) => t(TUR_NOMI[x])).join(', ')}</p>
      )}
      {g && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Guruh id="ruxsat-guruh-ruxsat" nom="Ruxsatnomalar" qatorlar={g.ruxsat} tahrir={d?.tahrir === true} tahrirla={(q) => setForma({ id: q.id, boshlang: formadan(q) })} />
          <Guruh id="ruxsat-guruh-tsh" nom="Texnik shartlar (TSh)" qatorlar={g.tsh} tahrir={d?.tahrir === true} tahrirla={(q) => setForma({ id: q.id, boshlang: formadan(q) })} />
        </div>
      )}
    </section>
  );
}
