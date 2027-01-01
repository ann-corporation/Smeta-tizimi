/**
 * «Shartnoma tuzish» — shartnoma kartasi ichida (yangi menyu sahifasi YO'Q): hujjat va tur → tomonlar (oldindan to'ldirilgan,
 * manbasi bilan) → shartlar (variantlar + maydonlar) → ko'rish → hujjat. Yaratilgan fayl MAVJUD shartnoma yozuviga
 * (t2_shartnoma_hujjat, kanonik R2) bog'lanadi. Token kaliti tasdiqlanmagan — yuklab olish/biriktirish sababi bilan yopiq.
 * Variantlar faqat matn va so'raladigan maydonlarni o'zgartiradi; pul hisoblanmaydi.
 */
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Download, FilePlus2, Paperclip, Save, X } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { bugunToshkent } from '../../lib/aosr-sana';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { shartnomaFaylYukla } from '../../api/t2-shartnoma-hujjat';
import { shartnomaTuzishManbaOl, tomonRekvizitSaqla, tomonSaqlashMumkin, type TuzishManba } from '../../api/t2-shartnoma-tuzish';
import {
  CHIZIQ, HUJJAT_NOMI, IMZO_BOLIM, KERAKLI_TOKEN_KALITLARI, imzoQatori, MANBA_NOMI, REKVIZIT_KALITLARI, REKVIZIT_NOMI, ROLLAR, SHARTNOMA_HUJJAT_TOKEN, SHARTNOMA_TURLARI,
  SHARTNOMA_TUR_KALITLARI, TOKEN_YOQ_SABAB, UMUMIY_NORMALAR, UMUMIY_YURIST, amaldagiVariantlar, bogTuri, hujjatMaydonlari, hujjatModeli,
  pulMatn, rollarniMosla, sukutVariant, tomonRekvizit, tomonlargaQosh, turTaxmin, variantQiymati,
  type HujjatModeli, type HujjatTur, type Maydon, type RekvizitKalit, type RolKalit, type ShartnomaTurKalit, type TomonBog, type TomonRekvizit, type VariantTanlov,
} from '../../lib/shartnoma-shablon';
import { xatRollari, type PretenziyaXat } from '../../lib/pretenziya/xat';

const HUJJATLAR: readonly HujjatTur[] = ['shartnoma', 'ds', 'bekor', 'qabul', 'pretenziya'];
const QADAMLAR = ['Hujjat va tur', 'Tomonlar', 'Shartlar', 'Ko‘rish va hujjat'] as const;
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const kirit = 'w-full rounded-md border border-border bg-surface px-2 py-1.5 text-[13px] text-text outline-none focus:border-accent';
const yorliq = 'mb-1 block text-[11px] font-medium text-text-mute';

type AvtoQiymat = { v: string; manba: string };

/** Hujjatni beradi: token kaliti bo'lmasa — hech narsa qilmaydi (yopiq). Testlar uchun bog'liqliklar almashtiriladi. */
export async function shartnomaHujjatBer(p: {
  kompaniyaId: number; shartnomaId: number; hujjat: HujjatTur; dsId: number | null; bytes: Uint8Array; faylNomi: string; sabab: string; amal: 'yuklab' | 'biriktir';
  kalitlar?: Readonly<Record<HujjatTur, string | null>>;
}, d = { hujjatTokenBilan, downloadBlob, shartnomaFaylYukla }): Promise<{ ok: boolean; xabar: string }> {
  const kalit = (p.kalitlar ?? SHARTNOMA_HUJJAT_TOKEN)[p.hujjat];
  if (!kalit) return { ok: false, xabar: TOKEN_YOQ_SABAB };
  let yuklashXato: string | null = null;
  const r = await d.hujjatTokenBilan({ kompaniyaId: p.kompaniyaId, bytes: p.bytes, hujjat: kalit, sabab: p.sabab }, async () => {
    if (p.amal === 'yuklab') {
      // QR faqat o'z yozuvi bor hujjatda bog'lanadi: shartnoma va mavjud DS. Bekor qilish/qabul/pretenziya matni yozuv emas - «holati noma'lum».
      const manba = p.hujjat === 'shartnoma' ? { jadval: 't2_shartnoma' as const, id: p.shartnomaId } : p.hujjat === 'ds' && p.dsId ? { jadval: 't2_shartnoma_ds' as const, id: p.dsId } : null;
      if (manba) d.downloadBlob(p.bytes, p.faylNomi, undefined, { manba }); else d.downloadBlob(p.bytes, p.faylNomi);
      return;
    }
    const file = new File([p.bytes as BlobPart], p.faylNomi, { type: XLSX_MIME });
    const y = await d.shartnomaFaylYukla({ file, kompaniyaId: p.kompaniyaId, shartnomaId: p.shartnomaId, dsId: bogTuri(p.hujjat, p.dsId) === 'ds' ? p.dsId : null, tur: bogTuri(p.hujjat, p.dsId), izoh: p.sabab.slice(0, 200) });
    if (!y.ok) yuklashXato = y.xato;
  });
  if (!r.ok) return { ok: false, xabar: r.xabar };
  if (yuklashXato) return { ok: false, xabar: yuklashXato };
  return { ok: true, xabar: r.xabar };
}

export function ShartnomaTuzish({ kompaniyaId, shartnomaId, onBiriktirildi, pretenziya = null }: {
  kompaniyaId: number | null; shartnomaId: number; onBiriktirildi?: () => void;
  /** Pretenziyalar reestridan: xat maydonlari qayddan to'ladi (o'zgartirish mumkin), qaydning o'zi o'zgarmaydi, hech narsa yuborilmaydi. */
  pretenziya?: PretenziyaXat | null;
}) {
  const [ochiq, setOchiq] = useState(pretenziya != null);
  const [manba, setManba] = useState<TuzishManba | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [qadam, setQadam] = useState(pretenziya ? 2 : 0);
  const [hujjat, setHujjat] = useState<HujjatTur>(pretenziya ? 'pretenziya' : 'shartnoma');
  const [tur, setTur] = useState<ShartnomaTurKalit>('bosh_pudrat');
  const [sxemaKalit, setSxemaKalit] = useState('2');
  const [variant, setVariant] = useState<VariantTanlov>(() => sukutVariant('bosh_pudrat'));
  const [qolda, setQolda] = useState<Record<string, string>>(pretenziya?.maydon ?? {});
  const [bog, setBog] = useState<Record<string, TomonBog>>({});
  const [rekQolda, setRekQolda] = useState<Record<string, Partial<Record<RekvizitKalit, string>>>>({});
  const [ozgartir, setOzgartir] = useState<Set<string>>(new Set());
  const [dsId, setDsId] = useState<number | null>(null);
  const [kimdan, setKimdan] = useState<RolKalit | null>(null);
  const [kimga, setKimga] = useState<RolKalit | null>(null);
  const [band, setBand] = useState(false);
  const bugun = useMemo(() => bugunToshkent(), []);

  useEffect(() => {
    if (!ochiq || !kompaniyaId || manba) return;
    let bekor = false;
    void shartnomaTuzishManbaOl(kompaniyaId, shartnomaId).then((r) => {
      if (bekor) return;
      if (!r.ok) { setXato(r.error); return; }
      setManba(r.natija); setXato(null);
      const taxmin = turTaxmin(r.natija.shartnoma.turi) ?? (r.natija.shartnoma.asosiy ? 'bosh_pudrat' : null);
      if (taxmin) { setTur(taxmin); setVariant(sukutVariant(taxmin)); }
    });
    return () => { bekor = true; };
  }, [ochiq, kompaniyaId, shartnomaId, manba]);

  const turT = SHARTNOMA_TURLARI[tur];
  const sxema = turT.sxemalar.find((s) => s.kalit === sxemaKalit) ?? turT.sxemalar[0];
  const tomonlar = useMemo(() => manba?.shartnoma.tomonlar ?? [], [manba]);
  const avtoBog = useMemo(() => rollarniMosla(sxema, tomonlar), [sxema, tomonlar]);
  const bogOl = (r: RolKalit): TomonBog => bog[`${sxema.kalit}:${r}`] ?? avtoBog[r] ?? { tur: 'yoq' };
  const rekvizitlar = useMemo(() => {
    const o: Partial<Record<RolKalit, TomonRekvizit>> = {};
    for (const r of sxema.rollar) {
      o[r] = tomonRekvizit(bog[`${sxema.kalit}:${r}`] ?? avtoBog[r] ?? { tur: 'yoq' },
        { tomonlar, kompaniyaId, profil: manba?.profil ?? null, kontragentlar: manba?.kontragentlar ?? null }, rekQolda[r] ?? {});
    }
    return o;
  }, [sxema, avtoBog, bog, tomonlar, kompaniyaId, manba, rekQolda]);

  /* Pretenziya qaydidagi qarshi tomon — xatning «Кому» si. Bir marta qo'yiladi; keyin foydalanuvchi tanlovi ustun. */
  const [xatRol, setXatRol] = useState<'kutilmoqda' | 'qoyildi' | 'topilmadi'>('kutilmoqda');
  useEffect(() => {
    if (!pretenziya || !manba || xatRol !== 'kutilmoqda') return;
    const x = xatRollari({ sxema, bog: (r) => avtoBog[r] ?? { tur: 'yoq' }, tomonlar, tomonNom: pretenziya.tomonNom, kompaniyaId });
    setBog((o) => ({ ...o, ...Object.fromEntries(Object.entries(x.bog).map(([r, b]) => [`${sxema.kalit}:${r}`, b])) }));
    setKimdan(x.kimdan); setKimga(x.kimga); setXatRol(x.kimga ? 'qoyildi' : 'topilmadi');
  }, [pretenziya, manba, xatRol, sxema, avtoBog, tomonlar, kompaniyaId]);

  const ds = manba?.ds.find((d) => d.id === dsId) ?? null;
  const avto = useMemo(() => {
    const a: Record<string, AvtoQiymat> = {};
    const sh = manba?.shartnoma;
    if (sh?.raqam) a.raqam = { v: sh.raqam, manba: 'shartnoma yozuvidan' };
    if (manba?.sana) a.sana = { v: manba.sana.slice(0, 10), manba: 'shartnoma yozuvidan' };
    if (sh?.nom) a.predmet = { v: sh.nom, manba: 'shartnoma yozuvidan' };
    if (ds) {
      a.dsRaqam = { v: ds.raqam, manba: 'qo‘shimcha kelishuv yozuvidan' };
      if (ds.sana) a.dsSana = { v: ds.sana.slice(0, 10), manba: 'qo‘shimcha kelishuv yozuvidan' };
      if (ds.jami_nds_bilan != null) a.dsSumma = { v: pulMatn(ds.jami_nds_bilan), manba: 'qo‘shimcha kelishuv yozuvidan' };
    }
    for (const k of ['aktSana', 'prSana', 'dsSana']) if (!a[k]) a[k] = { v: bugun, manba: 'bugungi sana' };
    return a;
  }, [manba, ds, bugun]);

  const maydonlar = useMemo(() => hujjatMaydonlari(hujjat, tur, sxema, variant), [hujjat, tur, sxema, variant]);
  const qiymat = (k: string) => (k in qolda ? qolda[k] : avto[k]?.v ?? '');
  const model: HujjatModeli | null = useMemo(() => {
    if (!manba) return null;
    const maydon: Record<string, string> = {};
    for (const m of maydonlar) maydon[m.kalit] = m.kalit in qolda ? qolda[m.kalit] : avto[m.kalit]?.v ?? '';
    const sh = manba.shartnoma;
    const summa = sh.summa_bez_nds == null && sh.nds == null && sh.jami_nds_bilan == null ? null : { bezNds: sh.summa_bez_nds, nds: sh.nds, jami: sh.jami_nds_bilan };
    const kd = kimdan && sxema.rollar.includes(kimdan) ? kimdan : sxema.rollar[sxema.rollar.length - 1];
    const kg = kimga && sxema.rollar.includes(kimga) && kimga !== kd ? kimga : sxema.rollar.find((r) => r !== kd) ?? sxema.rollar[0];
    return hujjatModeli({ hujjat, tur, sxema, variant, maydon, tomonlar: rekvizitlar, summa, pretenziya: { kimdan: kd, kimga: kg } });
  }, [manba, maydonlar, qolda, avto, hujjat, tur, sxema, variant, rekvizitlar, kimdan, kimga]);

  function turTanla(k: ShartnomaTurKalit) { setTur(k); setSxemaKalit('2'); setVariant(sukutVariant(k)); }
  const rekYoz = (r: RolKalit, k: RekvizitKalit, v: string) => setRekQolda((o) => ({ ...o, [r]: { ...(o[r] ?? {}), [k]: v } }));

  async function tomongaSaqla(r: RolKalit) {
    if (!kompaniyaId || !manba || band) return;
    setBand(true);
    const yangi = tomonlargaQosh(manba.shartnoma.tomonlar, bogOl(r), ROLLAR[r].nom, rekQolda[r] ?? {});
    const s = await tomonRekvizitSaqla(kompaniyaId, manba.shartnoma, yangi);
    setBand(false);
    if (!s.ok) { toast(s.error, 'danger'); return; }
    toast(t('Rekvizitlar shartnoma tomoniga saqlandi — keyingi hujjatlarda qayta so‘ralmaydi'), 'ok');
    setManba(null); setRekQolda((o) => ({ ...o, [r]: {} }));
  }

  async function ber(amal: 'yuklab' | 'biriktir') {
    if (!kompaniyaId || !model || band) return;
    setBand(true);
    try {
      const { hujjatXlsx } = await import('../../lib/shartnoma-shablon/hujjat');
      const f = hujjatXlsx(model);
      const r = await shartnomaHujjatBer({ kompaniyaId, shartnomaId, hujjat, dsId, bytes: f.bytes, faylNomi: f.faylNomi, sabab: `${model.sarlavha}`.slice(0, 120), amal });
      toast(r.ok ? (r.xabar || t('Hujjat tayyor')) : t(r.xabar), r.ok ? 'ok' : 'danger');
      if (r.ok && amal === 'biriktir') onBiriktirildi?.();
    } catch { toast(t('Excel fayli tuzilmadi. Qayta urinib ko‘ring.'), 'danger'); } finally { setBand(false); }
  }

  if (!ochiq) {
    return <button type="button" className="fz-btn fz-btn--sm" disabled={!kompaniyaId} onClick={() => setOchiq(true)} data-testid="shartnoma-tuzish-och"><FilePlus2 size={13} />{t('Shartnoma tuzish')}</button>;
  }

  const tokenKalit = SHARTNOMA_HUJJAT_TOKEN[hujjat];
  return (
    <section className="fz-panel text-[12.5px]" aria-label={t('Shartnoma tuzish')} data-testid="shartnoma-tuzish">
      <div className="mb-2 flex items-center gap-2">
        <FilePlus2 size={14} className="text-accent" />
        <p className="fz-panel__h">{t('Shartnoma tuzish')}</p>
        <button type="button" className="fz-btn fz-btn--ghost fz-btn--icon fz-btn--sm ml-auto" aria-label={t('Yopish')} onClick={() => setOchiq(false)}><X size={14} /></button>
      </div>
      <ol className="mb-2 flex flex-wrap gap-1" aria-label={t('Qadamlar')}>
        {QADAMLAR.map((q, i) => (
          <li key={q}><button type="button" aria-current={qadam === i ? 'step' : undefined} onClick={() => setQadam(i)}
            className={`fz-chip ${qadam === i ? 'fz-chip--accent' : ''}`}>{i + 1}. {t(q)}</button></li>
        ))}
      </ol>
      {pretenziya && <p className="fz-note mb-2" data-testid="xat-pretenziyadan">{t('Maydonlar pretenziya qaydidan to‘ldirildi. Bu loyiha matn: tekshiring, imzolang va o‘zingiz topshiring. Tizim xatni yubormaydi.')}</p>}
      {pretenziya && xatRol === 'topilmadi' && <p role="alert" className="mb-2 text-warn">{t('Qarshi tomon shartnoma tomonlari orasida topilmadi: «Kimga» ni o‘zingiz tanlang.')}</p>}
      {xato && <p role="alert" className="text-danger">{xato}</p>}
      {!manba && !xato && <div className="skel h-16 rounded-md" />}
      {manba && qadam === 0 && (
        <div className="space-y-3">
          <fieldset>
            <legend className={yorliq}>{t('Hujjat')}</legend>
            <div className="flex flex-wrap gap-1">{HUJJATLAR.map((h) => (
              <label key={h} className={`fz-chip cursor-pointer ${hujjat === h ? 'fz-chip--accent' : ''}`}>
                <input type="radio" name="sh-hujjat" className="sr-only" checked={hujjat === h} onChange={() => setHujjat(h)} />{t(HUJJAT_NOMI[h])}
              </label>))}</div>
          </fieldset>
          <label className="block"><span className={yorliq}>{t('Shartnoma turi')}</span>
            <select className={kirit} value={tur} onChange={(e) => turTanla(e.target.value as ShartnomaTurKalit)} aria-label={t('Shartnoma turi')}>
              {SHARTNOMA_TUR_KALITLARI.map((k) => <option key={k} value={k}>{t(SHARTNOMA_TURLARI[k].nom)}</option>)}
            </select>
            {turTaxmin(manba.shartnoma.turi) === tur && <span className="text-[11px] text-text-mute">{t('shartnoma turidan aniqlandi')} · {t('o‘zgartirish mumkin')}</span>}
          </label>
          <fieldset>
            <legend className={yorliq}>{t('Tomonlar sxemasi')}</legend>
            <div className="space-y-1">{turT.sxemalar.map((s) => (
              <label key={s.kalit} className="flex items-start gap-2">
                <input type="radio" name="sh-sxema" checked={sxema.kalit === s.kalit} onChange={() => setSxemaKalit(s.kalit)} className="mt-0.5" />
                <span><b>{s.tomonSoni === 3 ? t('3 tomonli') : t('2 tomonli')}</b> — {t(s.nom)}</span>
              </label>))}</div>
          </fieldset>
          <div className="rounded-md border border-border p-2" data-testid="sxema-tavsif">
            <p><b>{t('Kim imzolaydi')}:</b> {sxema.imzolaydi.map((r) => t(ROLLAR[r].nom)).join(', ')}</p>
            <p className="mt-0.5"><b>{t('Kim kimga to‘laydi')}:</b></p>
            <ul className="list-disc pl-5">{sxema.tolovlar.map((p, i) => <li key={i}>{t(ROLLAR[p.kim].nom)} → {t(ROLLAR[p.kimga].nom)} <span className="text-text-mute">({t(p.izoh)})</span></li>)}</ul>
          </div>
        </div>
      )}
      {manba && qadam === 1 && (
        <div className="space-y-3">
          {sxema.rollar.map((r) => {
            const b = bogOl(r);
            const rek = rekvizitlar[r]!;
            const qoldaBor = Object.values(rekQolda[r] ?? {}).some((v) => v && v.trim());
            return (
              <div key={r} className="rounded-md border border-border p-2" data-testid={`tomon-${r}`}>
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <b className="text-text">{t(ROLLAR[r].nom)}</b>
                  <select className={`${kirit} max-w-full sm:max-w-[18rem]`} aria-label={t('{rol} — kim', { rol: t(ROLLAR[r].nom) })}
                    value={b.tur === 'tomon' ? `t${b.index}` : b.tur} onChange={(e) => {
                      const v = e.target.value;
                      setBog((o) => ({ ...o, [`${sxema.kalit}:${r}`]: v === 'oz' ? { tur: 'oz' } : v === 'yoq' ? { tur: 'yoq' } : { tur: 'tomon', index: Number(v.slice(1)) } }));
                    }}>
                    {tomonlar.map((tm, i) => <option key={i} value={`t${i}`}>{tm.rol}: {tm.nom}</option>)}
                    <option value="oz">{t('O‘z kompaniyamiz (profil)')}</option>
                    <option value="yoq">{t('— shartnomada yo‘q, qo‘lda —')}</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {REKVIZIT_KALITLARI.map((k) => {
                    const q = rek[k];
                    const kalit = `${r}:${k}`;
                    const tahrir = !q.v || ozgartir.has(kalit) || q.m === 'hujjat';
                    return (
                      <div key={k} className="min-w-0">
                        <span className={yorliq}>{t(REKVIZIT_NOMI[k])}{!q.v && ['nom', 'inn', 'manzil', 'bank', 'hisobRaqam', 'mfo', 'rahbar', 'lavozim'].includes(k) && <span className="ml-1 rounded bg-danger/15 px-1 text-danger" data-testid="toldirilmagan">{t('to‘ldirilmagan')}</span>}</span>
                        {tahrir
                          ? <input className={kirit} aria-label={`${t(ROLLAR[r].nom)}: ${t(REKVIZIT_NOMI[k])}`} value={rekQolda[r]?.[k] ?? q.v ?? ''} onChange={(e) => rekYoz(r, k, e.target.value)} />
                          : <div className="flex min-w-0 items-center gap-1.5">
                              <span className="min-w-0 flex-1 truncate text-text" title={q.v ?? ''}>{q.v}</span>
                              <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm shrink-0" onClick={() => setOzgartir((s) => new Set(s).add(kalit))}>{t('O‘zgartirish')}</button>
                            </div>}
                        {q.v && q.m && q.m !== 'hujjat' && <span className="block text-[11px] text-text-mute" data-testid={`manba-${r}-${k}`}>{t(MANBA_NOMI[q.m])}</span>}
                      </div>
                    );
                  })}
                </div>
                {qoldaBor && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <button type="button" className="fz-btn fz-btn--sm" disabled={band || !tomonSaqlashMumkin(manba.shartnoma.holat)} onClick={() => void tomongaSaqla(r)}><Save size={12} />{t('Shartnoma tomoniga saqlash')}</button>
                    <span className="text-[11px] text-text-mute">{tomonSaqlashMumkin(manba.shartnoma.holat) ? t('Bir marta saqlansa, keyingi hujjatlarda qayta so‘ralmaydi.') : t('Shartnoma imzolangan — rekvizit faqat shu hujjatda qoladi.')}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {manba && qadam === 2 && (
        <div className="space-y-3">
          {hujjat === 'shartnoma' && amaldagiVariantlar(tur, sxema).map((g) => (
            <fieldset key={g.guruh}>
              <legend className={yorliq}>{t(g.nom)}</legend>
              <div className="flex flex-col gap-1 sm:flex-row sm:flex-wrap">{g.qiymatlar.map((q) => (
                <label key={q.kalit} className="flex items-center gap-1.5">
                  <input type="radio" name={`v-${g.guruh}`} checked={variantQiymati(g, variant) === q.kalit} onChange={() => setVariant((o) => ({ ...o, [g.guruh]: q.kalit }))} />{t(q.nom)}
                </label>))}</div>
            </fieldset>
          ))}
          {hujjat === 'ds' && (
            <label className="block"><span className={yorliq}>{t('Mavjud qo‘shimcha kelishuv yozuvi (ixtiyoriy)')}</span>
              <select className={kirit} value={dsId ?? ''} onChange={(e) => setDsId(e.target.value ? Number(e.target.value) : null)} aria-label={t('Qo‘shimcha kelishuv yozuvi')}>
                <option value="">{t('— yangi (yozuvsiz) —')}</option>
                {manba.ds.map((d) => <option key={d.id} value={d.id}>№ {d.raqam} · {d.sana}</option>)}
              </select>
            </label>
          )}
          {hujjat === 'pretenziya' && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {([['Kimdan', kimdan, setKimdan], ['Kimga', kimga, setKimga]] as const).map(([nom, v, set]) => (
                <label key={nom}><span className={yorliq}>{t(nom)}</span>
                  <select className={kirit} aria-label={t(nom)} value={v ?? ''} onChange={(e) => set((e.target.value || null) as RolKalit | null)}>
                    <option value="">{t('— avtomatik —')}</option>
                    {sxema.rollar.map((r) => <option key={r} value={r}>{t(ROLLAR[r].nom)}</option>)}
                  </select>
                </label>))}
            </div>
          )}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {maydonlar.map((m: Maydon) => {
              const v = qiymat(m.kalit);
              const a = avto[m.kalit];
              const bosh = !v.trim() && !m.ixtiyoriy && !(m.kalit === 'javobKun' && qiymat('javobSana'));
              const xususiyat = { className: kirit, 'aria-label': t(m.nom), value: v, onChange: (e: { target: { value: string } }) => setQolda((o) => ({ ...o, [m.kalit]: e.target.value })) };
              return (
                <label key={m.kalit} className={m.tur === 'kop' ? 'sm:col-span-2' : ''}>
                  <span className={yorliq}>{t(m.nom)}{bosh && <span className="ml-1 rounded bg-danger/15 px-1 text-danger">{t('to‘ldirilmagan')}</span>}</span>
                  {m.tur === 'kop' ? <textarea rows={3} {...xususiyat} /> : <input type={m.tur === 'sana' ? 'date' : 'text'} inputMode={m.tur === 'son' ? 'decimal' : undefined} {...xususiyat} />}
                  {a && !(m.kalit in qolda) && <span className="text-[11px] text-text-mute">{t(a.manba)} · {t('o‘zgartirish mumkin')}</span>}
                </label>
              );
            })}
          </div>
          {hujjat === 'shartnoma' && <p className="text-[11px] text-text-mute">{t('Summa shartnoma kartasidan olinadi (kiritilganicha); variantlar faqat matnni o‘zgartiradi, pul hisoblanmaydi.')}</p>}
        </div>
      )}
      {manba && qadam === 3 && model && (
        <div className="space-y-3">
          {model.yetishmaydi.length > 0 && (
            <div className="fz-note fz-note--warn text-[12px]" data-testid="shartnoma-yetishmaydi"><AlertTriangle size={14} />
              <div><b>{t('To‘ldirilmagan')} ({model.yetishmaydi.length}):</b>
                <ul className="list-disc pl-5">{model.yetishmaydi.slice(0, 12).map((y, i) => <li key={i}>{t(y.nom)}{y.sabab !== 'не указано' && <> — {y.sabab}</>}</li>)}</ul>
                <span className="text-text-mute">{t('Hujjat baribir chiqadi: bo‘sh joylar chiziq bilan qoladi.')}</span></div>
            </div>
          )}
          <article className="max-h-[28rem] overflow-auto rounded-md border border-border bg-surface p-3 text-[12px] leading-relaxed text-text" lang="ru" data-testid="shartnoma-korinish">
            <h3 className="text-center text-[13px] font-bold">{model.sarlavha}</h3>
            {model.ostSarlavha.map((s, i) => <p key={i} className="text-center text-[11px] text-text-mute">{s}</p>)}
            <p className="mt-2 text-right">{model.joySana}</p>
            <p className="mt-2">{model.kirish}</p>
            {model.bolimlar.map((b, i) => (
              <section key={i} className="mt-2">
                <h4 className="font-semibold">{i + 1}. {b.nom}</h4>
                {b.bandlar.map((x, j) => <p key={j} className={x.startsWith('— ') ? 'pl-4' : ''}>{x.startsWith('— ') ? x : `${i + 1}.${j + 1}. ${x}`}</p>)}
              </section>
            ))}
            <h4 className="mt-3 font-semibold">{IMZO_BOLIM}</h4>
            <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-3">{model.imzolar.map((s, i) => (
              <div key={i} className="rounded border border-border p-2">
                <p className="font-semibold">{s.rol}</p>
                <p>{s.nom ?? CHIZIQ}</p>
                {s.rekvizit.filter(([, v]) => v).map(([k, v]) => <p key={k} className="text-[11px]">{k}: {v}</p>)}
                <p className="mt-1 text-[11px]">{imzoQatori(s)}</p>
              </div>))}</div>
          </article>
          <details className="rounded-md border border-border p-2">
            <summary className="cursor-pointer font-medium">{t('Qaysi normalar asosida va yurist nimani tekshirishi kerak')}</summary>
            <p className="mt-1 text-text-mute">{t('Bu namunaviy shakl, yuridik maslahat emas. Normalar bob nomi bilan keltirilgan; modda raqamlari ataylab yozilmagan.')}</p>
            <ul className="mt-1 list-disc pl-5" lang="ru">{[...UMUMIY_NORMALAR, ...turT.normalar].map((n) => <li key={n}>{n}</li>)}</ul>
            <p className="mt-1 font-medium">{t('Yurist tekshirsin')}:</p>
            <ul className="list-disc pl-5">{[...UMUMIY_YURIST, ...turT.yurist].map((n) => <li key={n}>{t(n)}</li>)}</ul>
          </details>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="fz-btn fz-btn--primary" disabled={band || !tokenKalit} onClick={() => void ber('biriktir')}><Paperclip size={14} />{t('Shartnomaga biriktirish')}</button>
            <button type="button" className="fz-btn" disabled={band || !tokenKalit} onClick={() => void ber('yuklab')}><Download size={14} />{t('Excel hujjatni yuklash')}</button>
          </div>
          {!tokenKalit && <p className="text-[12px] text-text-mute" data-testid="token-yoq">{t(TOKEN_YOQ_SABAB)} {t('Kerakli kalit')}: <code>{KERAKLI_TOKEN_KALITLARI[hujjat]}</code></p>}
        </div>
      )}
      {manba && (
        <div className="mt-3 flex items-center gap-2 border-t border-border/50 pt-2">
          <button type="button" className="fz-btn fz-btn--sm" disabled={qadam === 0} onClick={() => setQadam((q) => Math.max(0, q - 1))}><ChevronLeft size={13} />{t('Orqaga')}</button>
          <span className="text-[11px] text-text-mute">{t(QADAMLAR[qadam])}</span>
          <button type="button" className="fz-btn fz-btn--sm fz-btn--primary ml-auto" disabled={qadam === QADAMLAR.length - 1} onClick={() => setQadam((q) => Math.min(QADAMLAR.length - 1, q + 1))}>{t('Oldinga')}<ChevronRight size={13} /></button>
        </div>
      )}
    </section>
  );
}
