/**
 * Maxsus jurnal — bitta ekran hamma tur uchun (ustunlar lib/jurnallar/turlar.ts dan). Tizim fakt/laboratoriya/ombordan taklif qiladi,
 * prorab tekshirib qo'shadi. Saqlash serverda (t2_aosr_jurnal_yozuv); server yo'q bo'lsa forma o'chiq va sababi ko'rinadi.
 * O'ng tugma (telefonda uzoq bosish) — qatorning amallari.
 */
import { useState } from 'react';
import { Pencil, Copy, Ban } from 'lucide-react';
import { t } from '../../../i18n/til';
import { toast } from '../../../umumiy/ui/Toast';
import { useKontekstMenyu } from '../../../umumiy/ui/KontekstMenyu';
import { useRuxsat } from '../../../umumiy/kontekst/useRuxsat';
import { useFaqatOqish } from '../../../umumiy/kontekst/FaqatOqish';
import { KorishTugma } from '../../../umumiy/koruvchi/useKoruvchi';
import { hujjatYuklabOlishUrl } from '../../../api/t2-hujjat-canonical';
import { jurnalKodMatni, yozuvBekor, yozuvSaqla, type JurnalQator } from '../../../api/t2-jurnallar';
import { TARIFLAR, qiymatlarTozala, type JurnalTuri } from '../../../lib/jurnallar/turlar';
import type { Boglam, JurnalYozuv, Taklif } from '../../../lib/jurnallar/taklif';
import type { FaktYozuv, LabYozuv, MaterialYozuv } from '../../../lib/ish-jurnali/yigish';
import { inp, tugma, tugmaAsosiy } from '../tomon-yordam';

type Shakl = { id?: number; versiya?: number; sana: string; qiymat: Record<string, string>; boglam: Boglam };
/** Har jurnal uchun bir qatorlik «nima qilish kerak». */
const YORDAM: Record<JurnalTuri, () => string> = {
  beton: () => t('Har betonlashdan keyin yozing: konstruksiya, klass, hajm, yetkazib beruvchi va namuna raqami.'),
  beton_parvarish: () => t('Avval beton jurnaliga yozing, keyin har o‘lchovda harorat va bajarilgan tadbirni kiriting.'),
  payvand: () => t('Har chok bo‘yicha yozing: element, elektrod, payvandchi va guvohnoma raqami, ko‘rik natijasi.'),
  montaj: () => t('Har o‘rnatilgan konstruksiyani yozing: marka, soni, pasport raqami, o‘rni va qabul natijasi.'),
  qoziq: () => t('Har qoziq uchun alohida yozing: raqami, markasi, chuqurligi va otkaz.'),
  antikor: () => t('Har qoplama ishidan keyin yozing: sirt tayyorlash, material, qatlamlar soni va qalinlik.'),
};
const sanaUz = (iso: string) => iso.split('-').reverse().join('.');
const matnlar = (q: Record<string, string | number>) => Object.fromEntries(Object.entries(q).map(([k, v]) => [k, String(v)]));

export function MaxsusJurnal({ tur, kompaniyaId, obyektId, kun, bugun, yozuvlar, takliflar, qatorlar, fakt, lab, material, labFayl, serverXato, onOzgardi }: {
  tur: JurnalTuri; kompaniyaId: number; obyektId: number; kun: string; bugun: string;
  /** Shu tur va razdel bo'yicha saralangan yozuvlar. */
  yozuvlar: JurnalYozuv[]; takliflar: Taklif[]; qatorlar: Record<number, JurnalQator>;
  fakt: FaktYozuv[]; lab: LabYozuv[]; material: MaterialYozuv[]; labFayl: ReadonlyMap<number, number>;
  /** null — server ishlayapti; aks holda sabab (forma o'chiq). */
  serverXato: string | null; onOzgardi: () => void;
}) {
  const tarif = TARIFLAR[tur];
  const [shakl, setShakl] = useState<Shakl | null>(null);
  const [bekor, setBekor] = useState<{ id: number; sabab: string } | null>(null);
  const [band, setBand] = useState(false);
  const { bog, menyu } = useKontekstMenyu();
  const faqatOqish = useFaqatOqish();
  const yozadi = useRuxsat('fakt.write') && !faqatOqish; // faqat ko'rish roli: yozish boshqaruvlari yashirin (yakuniy to'siq serverda)
  const yopiq = serverXato != null;

  const yangi = () => setShakl({ sana: kun > bugun ? bugun : kun, qiymat: {}, boglam: {} });
  const tahrir = (y: JurnalYozuv) => setShakl({ id: y.id, versiya: y.versiya, sana: y.sana, qiymat: matnlar(y.qiymatlar),
    boglam: { qator_id: y.qator_id ?? undefined, akt_id: y.akt_id ?? undefined, lab_id: y.lab_id ?? undefined, kirim_id: y.kirim_id ?? undefined, manba_kalit: y.manba_kalit ?? undefined } });
  const nusxa = (y: JurnalYozuv) => setShakl({ sana: bugun, qiymat: matnlar(y.qiymatlar), boglam: { qator_id: y.qator_id ?? undefined } });
  const taklifdan = (x: Taklif) => setShakl({ sana: x.sana, qiymat: matnlar(x.qiymatlar), boglam: x.boglam });

  const saqla = async (s: Shakl) => {
    const q = qiymatlarTozala(tur, s.qiymat);
    if (q[tarif.asosiy] == null) { toast(t('Avval «{nom}» ni kiriting', { nom: t(tarif.ustunlar.find((c) => c.k === tarif.asosiy)!.uz) }), 'danger'); return; }
    setBand(true);
    const r = await yozuvSaqla(kompaniyaId, obyektId, { id: s.id, versiya: s.versiya, tur, sana: s.sana, qiymatlar: q, boglam: s.boglam });
    setBand(false);
    if (r.ok === false) { toast(t(jurnalKodMatni(r.code)), 'danger'); return; }
    toast(t('Jurnalga yozildi'), 'ok'); setShakl(null); onOzgardi();
  };
  const bekorQil = async () => {
    if (!bekor || !bekor.sabab.trim()) { toast(t('Sabab yozilishi kerak.'), 'danger'); return; }
    setBand(true);
    const r = await yozuvBekor(kompaniyaId, bekor.id, bekor.sabab.trim());
    setBand(false);
    if (r.ok === false) { toast(t(jurnalKodMatni(r.code)), 'danger'); return; }
    setBekor(null); onOzgardi();
  };
  const ishlar = [...new Map(fakt.map((f) => [f.qatorId, `${f.kod ? `${f.kod} ` : ''}${f.nom}`])).entries()];
  const bandlar = (y: JurnalYozuv) => () => (!yozadi ? [] : [
    { nom: t('Tahrirlash'), belgi: <Pencil size={16} />, bos: () => tahrir(y) },
    { nom: t('Nusxa olish (bugunga)'), belgi: <Copy size={16} />, bos: () => nusxa(y) },
    { nom: t('Bekor qilish'), belgi: <Ban size={16} />, xavfli: true, bos: () => setBekor({ id: y.id, sabab: '' }) },
  ]);

  return (
    <section className="mt-3 space-y-3" aria-label={t(tarif.uz)} data-testid={`jurnal-${tur}`}>
      <p className="text-xs text-text-dim" data-testid="jurnal-yordam">{YORDAM[tur]()}</p>
      {serverXato && <p className="rounded border border-border bg-surface-2 p-2 text-sm" role="status">{serverXato}</p>}
      {yozadi && takliflar.length > 0 && !shakl && (
        <div className="rounded border border-dashed border-accent p-2" data-testid="jurnal-takliflar">
          <div className="text-sm font-semibold">{t('Tizim taklif qiladi')}</div>
          <p className="text-xs text-text-dim">{t('Fakt, laboratoriya va ombordan olindi. Tekshirib qo‘shing.')}</p>
          <ul className="mt-1 space-y-1">
            {takliflar.map((x) => (
              <li key={x.boglam.manba_kalit} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 break-words">{sanaUz(x.sana)} · {String(x.qiymatlar[tarif.asosiy] ?? x.qiymatlar.izoh ?? '—')}{x.qiymatlar.hajm != null ? ` · ${x.qiymatlar.hajm} m³` : ''}</span>
                <button type="button" className={`${tugmaAsosiy} min-h-[44px] shrink-0`} disabled={yopiq} onClick={() => taklifdan(x)}>{t('Tekshirib qo‘shish')}</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {yozadi && !shakl && <button type="button" className={`${tugma} min-h-[44px]`} disabled={yopiq} onClick={yangi}>{t('+ Yozuv qo‘shish')}</button>}

      {shakl && (
        <form className="space-y-2 rounded border border-border p-3" onSubmit={(e) => { e.preventDefault(); void saqla(shakl); }} aria-label={t('Jurnal yozuvi')}>
          <div className="grid gap-2 md:grid-cols-3">
            <label className="text-xs text-text-dim">{t('Sana')}
              <input type="date" required className={`${inp} mt-1 block min-h-[44px] w-full text-base`} value={shakl.sana} max={bugun} onChange={(e) => setShakl({ ...shakl, sana: e.target.value })} /></label>
            {ishlar.length > 0 && (
              <label className="text-xs text-text-dim md:col-span-2">{t('Smeta ishi')}
                <select className={`${inp} mt-1 block min-h-[44px] w-full text-base`} value={shakl.boglam.qator_id ?? ''} onChange={(e) => setShakl({ ...shakl, boglam: { ...shakl.boglam, qator_id: e.target.value ? Number(e.target.value) : undefined, akt_id: undefined } })}>
                  <option value="">—</option>{ishlar.map(([id, nom]) => <option key={id} value={id}>{nom}</option>)}
                </select></label>
            )}
            {(tur === 'beton' || tur === 'payvand') && lab.some((l) => l.id) && (
              <label className="text-xs text-text-dim">{t('Laboratoriya protokoli')}
                <select className={`${inp} mt-1 block min-h-[44px] w-full text-base`} value={shakl.boglam.lab_id ?? ''} onChange={(e) => setShakl({ ...shakl, boglam: { ...shakl.boglam, lab_id: e.target.value ? Number(e.target.value) : undefined } })}>
                  <option value="">—</option>{lab.filter((l) => l.id).map((l) => <option key={l.id} value={l.id}>№ {l.raqam} · {l.sana ? sanaUz(l.sana.slice(0, 10)) : ''} · {l.natija}</option>)}
                </select></label>
            )}
            {tur === 'beton' && material.some((m) => m.id) && (
              <label className="text-xs text-text-dim">{t('Ombor kirimi (partiya)')}
                <select className={`${inp} mt-1 block min-h-[44px] w-full text-base`} value={shakl.boglam.kirim_id ?? ''} onChange={(e) => setShakl({ ...shakl, boglam: { ...shakl.boglam, kirim_id: e.target.value ? Number(e.target.value) : undefined } })}>
                  <option value="">—</option>{material.filter((m) => m.id).map((m) => <option key={m.id} value={m.id}>{sanaUz(m.sana)} · {m.nomi} · {m.hajm} {m.birlik}</option>)}
                </select></label>
            )}
            {tarif.ustunlar.map((c) => (
              <label key={c.k} className={`text-xs text-text-dim ${c.w >= 26 ? 'md:col-span-2' : ''}`}>{t(c.uz)}{c.k === tarif.asosiy ? ' *' : ''}
                {c.tur === 'tanlov' ? (
                  <select className={`${inp} mt-1 block min-h-[44px] w-full text-base`} value={shakl.qiymat[c.k] ?? ''} onChange={(e) => setShakl({ ...shakl, qiymat: { ...shakl.qiymat, [c.k]: e.target.value } })}>
                    <option value="">—</option>{c.variantlar!.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                ) : (
                  <input type={c.tur === 'sana' ? 'date' : 'text'} inputMode={c.tur === 'son' ? 'decimal' : undefined} maxLength={500} className={`${inp} mt-1 block min-h-[44px] w-full text-base`}
                    value={shakl.qiymat[c.k] ?? ''} onChange={(e) => setShakl({ ...shakl, qiymat: { ...shakl.qiymat, [c.k]: e.target.value } })} />
                )}
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <button type="submit" className={`${tugmaAsosiy} min-h-[48px] flex-1`} disabled={band || yopiq}>{t('Saqlash')}</button>
            <button type="button" className={`${tugma} min-h-[48px]`} onClick={() => setShakl(null)}>{t('Yopish')}</button>
          </div>
        </form>
      )}

      {bekor && (
        <form className="space-y-2 rounded border border-danger p-3" onSubmit={(e) => { e.preventDefault(); void bekorQil(); }}>
          <label className="text-xs text-text-dim">{t('Bekor qilish sababi')}
            <input autoFocus className={`${inp} mt-1 block min-h-[44px] w-full text-base`} maxLength={500} value={bekor.sabab} onChange={(e) => setBekor({ ...bekor, sabab: e.target.value })} /></label>
          <div className="flex gap-2"><button type="submit" className={`${tugmaAsosiy} min-h-[44px]`} disabled={band}>{t('Bekor qilish')}</button>
            <button type="button" className={`${tugma} min-h-[44px]`} onClick={() => setBekor(null)}>{t('Yopish')}</button></div>
        </form>
      )}

      <ul className="space-y-2" aria-label={t('Jurnal yozuvlari')}>
        {[...yozuvlar].reverse().map((y) => (
          <li key={y.id} {...bog(bandlar(y), { nom: t(tarif.uz) })} className="rounded border border-border p-2 text-sm" data-testid="jurnal-yozuv">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 break-words">
                <b>{sanaUz(y.sana)}</b> · {String(y.qiymatlar[tarif.asosiy] ?? '—')}
                {y.qator_id != null && qatorlar[y.qator_id]?.razdel && <span className="ml-1 text-xs text-text-dim">({qatorlar[y.qator_id].razdel})</span>}
                <div className="text-xs text-text-dim">{tarif.ustunlar.filter((c) => c.k !== tarif.asosiy && y.qiymatlar[c.k] != null).slice(0, 6).map((c) => `${t(c.uz)}: ${y.qiymatlar[c.k]}`).join(' · ')}</div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {y.lab_id != null && labFayl.has(y.lab_id) && <KorishTugma url={hujjatYuklabOlishUrl(labFayl.get(y.lab_id)!)} kalit={`doc:${labFayl.get(y.lab_id)}`} />}
                {yozadi && <button type="button" className="fz-btn fz-btn--sm fz-btn--icon min-h-[40px] min-w-[40px]" aria-label={t('Tahrirlash')} disabled={yopiq} onClick={() => tahrir(y)}><Pencil size={14} /></button>}
              </div>
            </div>
          </li>
        ))}
        {!yozuvlar.length && !serverXato && <li className="text-sm text-text-dim">{t('Bu davrda yozuv yo‘q.')}</li>}
      </ul>
      {menyu}
    </section>
  );
}
