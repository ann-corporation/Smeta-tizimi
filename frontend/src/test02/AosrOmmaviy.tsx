/**
 * AosrOmmaviy - oy faktidagi barcha AOSR siz yashirin ishlarga qoralama taklifi: ko'rib chiqish ro'yxati -> tanlanganlarni yaratish.
 * Holat doim «qoralama»; yozish mavjud yo'l bilan (sbAosrYozV2 + aktgaBogla — akt hajmi bilan). Bo'sh maydon bo'sh qoladi va belgilanadi.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { FilePlus2, Wand2 } from 'lucide-react';
import { sbFaktSanalarOl, type AosrCoverage } from '../api/t2-aosr';
import { sbAosrYozV2, type AosrV2 } from '../api/t2-ijro';
import { aktgaBogla, bogYozuvlari } from '../api/t2-aosr-hajm';
import { dalilManbaOl, dalilniBiriktir } from '../lib/hujjat-paket/aosr-dalil';
import { obyektImzochilarOl, type ObyektImzochi } from '../api/obyekt-imzochi';
import { nazoratRoyxatOl } from '../api/t2-sifat';
import { yangiOperationId } from '../api/supabase';
import { namunaAkt } from '../lib/aosr-zanjir';
import { ommaviyTakliflar, oyBoyicha, type OmmaviyTaklif } from '../lib/aosr-ommaviy';
import type { QatorMeta, YetishmaydiGuruh } from '../lib/ijro-tayyorla';
import { toast } from '../umumiy/ui/Toast';
import { t } from '../i18n/til';

type Props = {
  kompaniyaId: number; obyektId: number;
  guruhlar: YetishmaydiGuruh[]; coverage: AosrCoverage[]; meta: QatorMeta[]; aktlar: AosrV2[];
  onTayyor: () => void;
  /** «Oyni topshirish»dan: shu oy, shu qator; `avto` - taklif o'zi ochiladi. */
  boshOy?: string | null; boshQator?: number | null; avto?: boolean;
};

const MAYDON: Record<string, string> = {
  sanalar: 'ish sanasi', keyingi_ishlar: 'keyingi ish', materiallar: 'material', loyiha_tashkiloti: 'loyiha tashkiloti', pasport: 'material pasporti',
};
export const kamchilikNomlari = (y: readonly string[]): string[] => {
  const out = y.filter((k) => !k.startsWith('komissiya.')).map((k) => t(MAYDON[k] ?? k));
  const imzo = y.filter((k) => k.startsWith('komissiya.')).length;
  return imzo ? [...out, t('imzochi: {n}', { n: imzo })] : out;
};

const raqamMax = (aktlar: readonly AosrV2[]) => Math.max(0, ...aktlar.map((a) => Number(String(a.raqam ?? '').replace(/\D+/g, ''))).filter((n) => Number.isFinite(n)));

export function AosrOmmaviy({ kompaniyaId, obyektId, guruhlar, coverage, meta, aktlar, onTayyor, boshOy, boshQator, avto }: Props) {
  const [takliflar, setTakliflar] = useState<OmmaviyTaklif[] | null>(null);
  const [oy, setOy] = useState('');
  const [olinmadi, setOlinmadi] = useState<Set<number>>(new Set());
  const [band, setBand] = useState(false);
  const [ogoh, setOgoh] = useState('');

  const jami = guruhlar.reduce((s, g) => s + g.ishlar.filter((c) => Number(c.fakt_hajm) > 0).length, 0);
  const oylar = useMemo(() => [...new Set((takliflar ?? []).flatMap((x) => x.oylar))].sort().reverse(), [takliflar]);
  const korinadi = useMemo(() => oyBoyicha(takliflar ?? [], oy), [takliflar, oy]);
  const tanlangan = korinadi.filter((x) => !olinmadi.has(x.qatorId));

  const taklifQil = async () => {
    if (band) return;
    setBand(true); setOgoh('');
    try {
      const ids = guruhlar.flatMap((g) => [...g.ishlar.map((c) => c.qator_id), ...g.resurslar.map((r) => r.c.qator_id)]);
      const [fakt, nazorat, imzo] = await Promise.all([
        sbFaktSanalarOl(obyektId, ids),
        nazoratRoyxatOl(kompaniyaId, obyektId),
        Promise.all(guruhlar.map(async (g) => {
          const r = await obyektImzochilarOl(kompaniyaId, obyektId, g.razdelId).catch(() => null);
          return [g.razdelId, r && r.ok && Array.isArray(r.natija?.imzochilar) ? r.natija.imzochilar : ([] as ObyektImzochi[])] as const;
        })),
      ]);
      if (!nazorat.ok) setOgoh(t('Kirim nazorati o‘qilmadi — material pasportlari qo‘shilmadi.'));
      const oxirgi = namunaAkt(aktlar);
      const sukut = oxirgi ? { komissiya: Array.isArray(oxirgi.komissiya) ? oxirgi.komissiya.map((k) => ({ ...k })) : undefined, blank: oxirgi.blank_varianti, loyihaTashkiloti: oxirgi.loyiha_tashkiloti } : undefined;
      const h = ommaviyTakliflar({ guruhlar, coverage, meta, fakt, imzochilar: new Map(imzo), nazorat: nazorat.ok ? nazorat.data.yozuvlar : [], sukut });
      setTakliflar(h);
      const oyRoyxat = [...new Set(h.flatMap((x) => x.oylar))].sort().reverse();
      setOy(boshOy && oyRoyxat.includes(boshOy) ? boshOy : oyRoyxat[0] ?? '');
      /* Aniq qatordan kelingan bo'lsa - faqat o'sha belgilanadi. */
      setOlinmadi(boshQator && h.some((x) => x.qatorId === boshQator) ? new Set(h.filter((x) => x.qatorId !== boshQator).map((x) => x.qatorId)) : new Set());
    } catch {
      toast(t('Takliflar tayyorlanmadi — qayta urinib ko‘ring.'), 'danger');
    } finally { setBand(false); }
  };

  const avtoBajarildi = useRef(false);
  useEffect(() => {
    if (!avto || avtoBajarildi.current || !jami) return;
    avtoBajarildi.current = true;
    void taklifQil();
  }, [avto, jami]); // eslint-disable-line react-hooks/exhaustive-deps

  const yarat = async () => {
    if (band || !tanlangan.length) return;
    setBand(true);
    let raqam = raqamMax(aktlar); let tayyor = 0; let xato = ''; let foto = 0; let lab = 0;
    try {
      const manba = await dalilManbaOl(kompaniyaId, obyektId);
      for (const x of tanlangan) {
        const r = await sbAosrYozV2({ kompaniyaId, obyektId, malumot: { ...x.malumot, raqam: String(raqam + 1) }, operationId: yangiOperationId() });
        if (!r.ok || !r.id) { xato = r.error || t('Xato'); break; }
        raqam += 1;
        const bog = await aktgaBogla(kompaniyaId, r.id, bogYozuvlari(x.malumot.ish_tavsifi, x.bogIds, coverage));
        if (!bog.ok) { xato = bog.error || t('Xato'); break; }
        if (bog.hajmsizSabab) toast(t('Ish ulandi, lekin akt hajmi yozilmadi: {x}', { x: t(bog.hajmsizSabab) }), 'warn');
        tayyor += 1;
        const d = await dalilniBiriktir(kompaniyaId, r.id, x.bogIds, manba);
        foto += d.foto; lab += d.lab;
        if (d.xato) toast(t('Dalil to‘liq biriktirilmadi: {x}', { x: d.xato }), 'warn');
      }
    } finally {
      setBand(false);
      if (tayyor) toast(t('✓ {n} ta AOSR qoralamasi tayyor — tekshirib, o‘zingiz tasdiqlang', { n: tayyor }), 'ok');
      if (foto || lab) toast(t('Dalillar o‘zi biriktirildi: foto {f}, laboratoriya bayonnomasi {l}', { f: foto, l: lab }), 'ok');
      if (xato) toast(t('Qoralama tayyorlanmadi: {x}', { x: xato }), 'danger');
      setTakliflar(null);
      onTayyor();
    }
  };

  if (!jami) return null;
  return (
    <section className="fz-card" data-testid="aosr-ommaviy" aria-label={t('Ommaviy AOSR qoralamalari')}>
      <div className="fz-card__head flex-wrap gap-2">
        <div className="min-w-0">
          <h2 className="fz-card__title flex items-center gap-1.5"><Wand2 size={16} />{t('Faktdan AOSR qoralamalari: {n} ta ish', { n: jami })}</h2>
          <p className="fz-card__sub">{t('Ish, hajm, material pasporti va imzochilar ma’lumotdan to‘ladi. Noma’lum maydon bo‘sh qoladi.')}</p>
        </div>
        {takliflar == null
          ? <button type="button" className="fz-btn fz-btn--primary" disabled={band} onClick={() => void taklifQil()}><Wand2 />{band ? t('Tayyorlanmoqda…') : t('Barchasini taklif qilish')}</button>
          : <button type="button" className="fz-btn fz-btn--sm" disabled={band} onClick={() => setTakliflar(null)}>{t('Yopish')}</button>}
      </div>
      {ogoh && <p className="fz-note fz-note--warn mx-3 my-2">{ogoh}</p>}
      {takliflar != null && (
        <>
          <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-2 text-[12px] text-text-dim">
            {oylar.length > 0 && <label className="inline-flex items-center gap-1.5">{t('Oy')}
              <select aria-label={t('Fakt oyi')} value={oy} onChange={(e) => setOy(e.target.value)} className="h-8 px-2">
                <option value="">{t('Barchasi')}</option>
                {oylar.map((o) => <option key={o} value={o}>{o}</option>)}
              </select></label>}
            <span>{t('Tanlandi: {a} / {j}', { a: tanlangan.length, j: korinadi.length })}</span>
            <button type="button" className="fz-btn fz-btn--primary ml-auto" disabled={band || !tanlangan.length} onClick={() => void yarat()}><FilePlus2 />{band ? t('Saqlanmoqda…') : t('Tanlanganlarni yaratish ({n})', { n: tanlangan.length })}</button>
          </div>
          <ul className="max-h-[55vh] divide-y divide-border overflow-auto">
            {korinadi.map((x) => {
              const kam = kamchilikNomlari(x.yetishmaydi);
              const imzo = (x.malumot.komissiya ?? []).map((k) => k.fio).filter(Boolean).join(', ');
              return (
                <li key={x.qatorId} className="px-4 py-2" data-testid="aosr-taklif-qator">
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={!olinmadi.has(x.qatorId)}
                      onChange={() => setOlinmadi((s) => { const n = new Set(s); if (n.has(x.qatorId)) n.delete(x.qatorId); else n.add(x.qatorId); return n; })} />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[13px] font-medium text-text">{x.nom}</span>
                      <span className="block text-[11.5px] text-text-mute">
                        {x.razdel} · {x.hajm} {x.birlik} · {x.malumot.tugash_sana ? `${x.malumot.boshlanish_sana} – ${x.malumot.tugash_sana}` : t('sana noma’lum')}
                        {x.materialSoni > 0 && <> · {t('material: {n}, pasportli: {p}', { n: x.materialSoni, p: x.pasportli })}</>}
                      </span>
                      {(x.oldingiIsh || x.malumot.keyingi_ishlar) && <span className="block truncate text-[11.5px] text-text-mute">
                        {x.oldingiIsh && <>{t('Oldingi ish: {x}', { x: x.oldingiIsh })} </>}{x.malumot.keyingi_ishlar && <>{t('Keyingi ish: {x}', { x: x.malumot.keyingi_ishlar })}</>}
                      </span>}
                      {imzo && <span className="block truncate text-[11.5px] text-text-mute">{t('Imzochilar: {x}', { x: imzo })}</span>}
                      {kam.length > 0 && <span className="mt-1 flex flex-wrap gap-1" data-testid="aosr-taklif-kamchilik">{kam.map((k) => <span key={k} className="fz-chip fz-chip--warn">{k}</span>)}</span>}
                    </span>
                  </label>
                </li>
              );
            })}
            {!korinadi.length && <li className="px-4 py-4 text-[13px] text-text-dim">{t('Bu oyda qoralama kerak bo‘lgan ish yo‘q.')}</li>}
          </ul>
        </>
      )}
    </section>
  );
}
