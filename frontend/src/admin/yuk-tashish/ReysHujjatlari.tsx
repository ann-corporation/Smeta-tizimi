/**
 * /admin/yuk-reys?bron=ID — BITTA reys, BITTA ekran: shartnoma sxemasi (2 yoki 3 tomon), tomonlar (manbasi bilan), hujjat zanjiri
 * (заявка → договор → доверенность → ТТН → путевой лист → акт → сверка), har hujjatda kim imzoladi / kim kutilmoqda, nima yetishmaydi
 * va u QAYERDA bir marta to'ldiriladi. Har tomon faqat o'z pul maydonini ko'radi (haydovchiga narx kelmaydi — server null beradi).
 * Imzo — mavjud tasdiqlar (qabul, qadamlar, yakuniy tasdiq, bitim kartasi); yangi e-imzo yo'q. Yuklab olish — tokensiz o'chiq (sababi yozilgan).
 */
import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { QuraiBelgisi } from '../../components/brend/QuraiBelgisi';
import { ytKartaHaydovchi, ytParkHaydovchi, ytReysQaydOl } from '../../api/t2-yuk-park';
import type { KartaHaydovchi, ReysQayd } from '../../lib/yuk-tashish/park';
import { Link, useSearchParams } from 'react-router-dom';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import {
  aniqSxema, hujjatZanjiri, keyingiImzo, menTaraflarim, mumkinSxemalar, sanaRu, tomonlar,
  type ReysHujjatMalumot, type Sxema, type Taraf, type Yetishmaydi, type ZanjirQator,
} from '../../lib/yuk-tashish/bitim-hujjat';
import ReysYakun from './ReysYakun';
import { nusxaBandi, useKontekstMenyu } from '../../umumiy/ui/KontekstMenyu';
import { DIQQAT_SARLAVHA, HUJJAT_NOMI, TOKEN_YOQ_SABAB,YUK_TOKEN_KODI, hujjatModel, narxBloki, sverkaModel, type HujjatModel } from '../../lib/yuk-tashish/hujjat-eksport';
import { serverYoq, yhBitimBogla, yhOl, yhSaqla, yhSverka, yhXato, type HujjatSaqla } from '../../api/t2-yuk-hujjat';

export const SXEMA_NOM: Record<Sxema, string> = {
  ikki_haydovchi: 'Ikki tomon: yuk egasi — haydovchi',
  ikki_firma: 'Ikki tomon: yuk egasi — logistika firmasi',
  uch_firma_haydovchi: 'Uch tomon: yuk egasi — firma — haydovchi',
  uch_yetkazuvchi: 'Uch tomon: yuk egasi — yetkazuvchi — tashuvchi',
};
export const TARAF_NOM: Record<Taraf, string> = {
  buyurtmachi: 'Yuk egasi', tashuvchi: 'Tashuvchi', haydovchi: 'Haydovchi', yuk_jonatuvchi: 'Yuk jo‘natuvchi', yuk_oluvchi: 'Yuk qabul qiluvchi',
};
const HOLAT_NOM: Record<ZanjirQator['holat'], string> = {
  kerak_emas: 'Kerak emas', kutilmoqda: 'Keyinroq', yetishmaydi: 'Ma’lumot yetishmaydi', tayyor: 'Tayyor — imzo kutilmoqda', imzolangan: 'Imzolandi', davr: 'Davr bo‘yicha',
};
const HOLAT_RANG: Record<ZanjirQator['holat'], string> = {
  kerak_emas: 'bg-surface-2 text-text-mute', kutilmoqda: 'bg-surface-2 text-text-mute', yetishmaydi: 'bg-warn/15 text-warn',
  tayyor: 'bg-info/15 text-info', imzolangan: 'bg-ok/15 text-ok',
  davr: 'bg-surface-2 text-text-mute',
};
const JOY_LINK: Partial<Record<Yetishmaydi['joy'], { yol: string; nom: string }>> = {
  kompaniya: { yol: '/admin/kompaniya', nom: 'Kompaniya rekvizitlari' },
  buyurtma: { yol: '/admin/yuk-birjasi', nom: 'Yuk e’loni' },
};
const TUGMA = 'min-h-[44px] rounded-lg px-3 text-[14px] font-semibold disabled:opacity-50';

function YetishmaydiQator({ y }: { y: Yetishmaydi }) {
  const l = JOY_LINK[y.joy];
  let qayer: ReactElement;
  if (y.joy === 'qogozda') qayer = <span className="text-text-mute">{t('qog‘oz nusxada to‘ldiriladi')}</span>;
  else if (l) qayer = <Link className="underline" to={l.yol}>{t(l.nom)}</Link>;
  else if (y.ozim) qayer = <a className="underline" href={`#${y.joy}`}>{t('Shu sahifada to‘ldiring')}</a>;
  else qayer = <span className="text-text-mute">{t('qarshi tomon to‘ldiradi')}</span>;
  return (
    <li className="flex flex-wrap items-center gap-2 text-[13px]">
      <span>• {t(y.nom)}</span>
      {qayer}
    </li>
  );
}

/** `chop` — chop etiladigan rasmiy hujjat (rus tilida); ekranda sarlavha foydalanuvchi tilida. */
export function HujjatKorinish({ model, chop = false }: { model: HujjatModel; chop?: boolean }) {
  return (
    <div className="mt-2 overflow-x-auto rounded-lg border border-border bg-surface p-3 text-[13px]" lang="ru">
      <div className="text-center font-bold">{model.sarlavha}</div>
      {model.ost.map((o) => <div key={o} className="text-center text-[12px] text-text-mute">{o}</div>)}
      <dl className="mt-2 grid grid-cols-[minmax(120px,auto)_1fr] gap-x-3 gap-y-1">
        {model.titul.map(([k, v]) => [<dt key={k + 'k'} className="text-text-mute">{k}</dt>, <dd key={k + 'v'}>{v ?? <span className="text-warn">________</span>}</dd>])}
      </dl>
      {model.jadval && (
        <table className="mt-2 w-full min-w-[480px] border-collapse text-[12px]">
          <thead><tr>{model.jadval.ustunlar.map((u) => <th key={u.nom} className="border border-border px-1 py-0.5 text-left">{u.nom}</th>)}</tr></thead>
          <tbody>
            {model.jadval.qatorlar.map((q, i) => <tr key={i}>{q.map((c, j) => <td key={j} className="border border-border px-1 py-0.5">{c == null ? '' : typeof c === 'number' ? c.toLocaleString('ru-RU') : c}</td>)}</tr>)}
            {model.jadval.jami && <tr className="font-semibold">{model.jadval.jami.map((c, j) => <td key={j} className="border border-border px-1 py-0.5">{c == null ? '' : typeof c === 'number' ? c.toLocaleString('ru-RU') : c}</td>)}</tr>}
          </tbody>
        </table>
      )}
      {model.bandlar.map((b, i) => <p key={i} className="mt-1">{b}</p>)}
      <div className="mt-2 flex flex-wrap gap-4 text-[12px]">{model.imzolar.map((r) => <span key={r}>{r}: ____________</span>)}</div>
      {model.diqqat.length > 0 && (
        <div className="mt-2 text-[12px] text-warn" data-testid="hujjat-diqqat">
          <b>{chop ? DIQQAT_SARLAVHA : t('E’tibor talab qiladigan bandlar')}</b>
          <ul className="m-0 list-disc pl-4">{model.diqqat.map((d) => <li key={d.nom}>{t(d.nom)}{d.sabab ? ` — ${d.sabab}` : ''}</li>)}</ul>
        </div>
      )}
      <QuraiBelgisi manba="hujjat" />
    </div>
  );
}

/** Reys qaydidagi haqiqiy ortilgan miqdor TTN va aktga qo‘shiladi (yo‘q bo‘lsa qator qo‘shilmaydi). */
export function qaydQosh(model: HujjatModel, qayd: ReysQayd | null): HujjatModel {
  if (!qayd || (model.kalit !== 'yuk_ttn' && model.kalit !== 'yuk_akt')) return model;
  const son = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 3 });
  const ortildi = [qayd.yuklanganT != null ? `${son(qayd.yuklanganT)} т` : null, qayd.yuklanganM3 != null ? `${son(qayd.yuklanganM3)} м³` : null].filter(Boolean).join(', ');
  return ortildi ? { ...model, titul: [...model.titul, ['Фактически погружено:', ortildi]] } : model;
}

/** Akkauntsiz haydovchi: server hujjat manbasi uni bilmaydi — ismi va guvohnomasi kartochkadan qo‘shiladi (tayinlangan akkauntli haydovchi ustun). */
export function kartaQosh(m: ReysHujjatMalumot, k: KartaHaydovchi | null): ReysHujjatMalumot {
  const h = k?.haydovchi;
  return h && !m.haydovchi ? { ...m, haydovchi: { foydalanuvchi_id: null, karta: h.karta, ism: h.ism, guvohnoma_raqam: h.guvohnomaRaqam, guvohnoma_toifa: null, guvohnoma_sana: null } } : m;
}
const QADAM_NOM: Record<string, string> = { keldi: 'Yuklash joyida', yuklandi: 'Yuklandi', yolda: 'Yo‘lda', yetkazdi: 'Yetkazildi' };
/** Kim belgilagani ochiq yoziladi: haydovchi o‘rniga dispetcher. */
function NomidanQator({ k }: { k: KartaHaydovchi }) {
  if (!k.qadamlar.length) return null;
  return <p className="mb-3 rounded-lg bg-surface-2 p-2 text-[13px]" data-testid="nomidan-qadamlar">{t('Qadamlar haydovchi nomidan belgilangan')}: {k.qadamlar.map((q) => `${t(QADAM_NOM[q.qadam] ?? 'Holat noma’lum')} — ${q.kim ?? '—'}${sanaRu(q.vaqt) ? `, ${sanaRu(q.vaqt)}` : ''}`).join(' · ')}</p>;
}

/** Chop ko‘rinishi: brauzerdan «PDF sifatida saqlash». Ekranda bepul, QURAI belgisi bilan. */
function ChopOynasi({ modellar, yopish }: { modellar: HujjatModel[]; yopish: () => void }) {
  return createPortal(
    <div className="yuk-chop" role="dialog" aria-modal="true" aria-label={modellar.length === 1 ? modellar[0].sarlavha : t('Hujjatlar to‘plami')} data-testid="yuk-chop">
      <style>{`.yuk-chop{position:fixed;inset:0;z-index:1000;background:#fff;color:#000;overflow:auto;padding:16px;--text:#000;--text-dim:#444;--text-mute:#555;--border:#999;--surface:#fff;--warn:#8a5a00}
        .yuk-chop .yuk-varaq{max-width:760px;margin:0 auto}
        .yuk-chop .yuk-bet *{color:#000!important;background-color:transparent!important;border-color:#999!important}
        .yuk-chop .yuk-bet+.yuk-bet{break-before:page;margin-top:16px}
        @media print{body *{visibility:hidden}.yuk-chop,.yuk-chop *{visibility:visible}.yuk-chop{position:absolute;inset:auto;left:0;top:0;width:100%;overflow:visible;padding:0}.yuk-chop .yuk-amal{display:none!important}@page{size:A4 portrait;margin:12mm}}`}</style>
      <div className="yuk-varaq">
        <div className="yuk-amal flex flex-wrap gap-2">
          <button type="button" className="fz-btn fz-btn--primary" onClick={() => window.print()}><Printer size={14} aria-hidden="true" /> {t('Chop etish')}</button>
          <button type="button" className="fz-btn" onClick={yopish}><X size={14} aria-hidden="true" /> {t('Yopish')}</button>
        </div>
        {modellar.map((x) => <div key={x.kalit} className="yuk-bet"><HujjatKorinish model={x} chop /></div>)}
      </div>
    </div>, document.body);
}

function ImzoSatr({ z, men }: { z: ZanjirQator; men: Taraf[] }) {
  return (
    <ul className="mt-1 space-y-0.5 text-[13px]">
      {z.imzolar.map((i) => (
        <li key={i.taraf} className="flex flex-wrap gap-x-2">
          <span aria-hidden>{i.holat === 'bajarildi' ? '✓' : i.holat === 'qogozda' ? '✎' : '○'}</span>
          <b>{t(TARAF_NOM[i.taraf])}{men.includes(i.taraf) ? ` (${t('siz')})` : ''}</b>
          <span className="text-text-mute">
            {i.holat === 'bajarildi' ? `${sanaRu(i.vaqt) ?? ''} · ${t(i.manba)}` : i.holat === 'qogozda' ? t(i.manba) : `${t('kutilmoqda')} · ${t(i.manba)}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ReysHujjatEkran({ m, onSaqla, onBitim, band, qayd = null }: { m: ReysHujjatMalumot; onSaqla: (d: HujjatSaqla) => void; onBitim: () => void; band: boolean; qayd?: ReysQayd | null }) {
  const [ochiq, setOchiq] = useState<string | null>(null);
  const [chop, setChop] = useState<HujjatModel[] | null>(null);
  const zanjir = useMemo(() => hujjatZanjiri(m), [m]);
  const keyingi = keyingiImzo(zanjir);
  const men = menTaraflarim(m);
  const tm = tomonlar(m);
  const { sxema, manba } = aniqSxema(m);
  const narx = narxBloki(m);
  const yopiq = m.bron.holat === 'yopildi' || m.bron.holat === 'bekor';
  const tahrir = !yopiq && m.mening_rolim !== 'haydovchi';
  const [jonatuvchi, setJonatuvchi] = useState(m.reys_hujjat?.yuk_jonatuvchi_nom ?? '');
  const [oluvchi, setOluvchi] = useState(m.reys_hujjat?.yuk_oluvchi_nom ?? '');
  const [marka, setMarka] = useState(m.mashina?.marka ?? '');
  const [tirkama, setTirkama] = useState(m.mashina?.tirkama_raqami ?? '');
  const [guv, setGuv] = useState(m.haydovchi?.guvohnoma_raqam ?? '');
  const [toifa, setToifa] = useState(m.haydovchi?.guvohnoma_toifa ?? '');
  const [sxemaTahrir, setSxemaTahrir] = useState(false);
  const [maydonTahrir, setMaydonTahrir] = useState(false);
  const firma = m.tashuvchi.tur === 'firma';
  const menTashuvchi = m.mening_rolim === 'tashuvchi';
  const { bog, menyu } = useKontekstMenyu();

  return (
    <div className="space-y-4">
      {menyu}
      {chop && <ChopOynasi modellar={chop} yopish={() => setChop(null)} />}
      <section className="rounded-xl border border-border p-3">
        <div className="text-[13px] text-text-mute">{t('Reys')} ЮТ-{m.bron.id} · {sanaRu(m.bron.yaratildi) ?? '—'}</div>
        <h2 className="text-[18px] font-bold">{m.yuk.nom}</h2>
        <div className="text-[14px]">{m.yuk.a_nom ?? '—'} → {m.yuk.b_nom ?? '—'}</div>
        {m.pul_korinadi && (
          <div className="mt-1 text-[14px]">
            {t('Narx (QQS siz)')}: <b>{narx.asos == null ? t('kelishilmagan') : narx.asos.toLocaleString('ru-RU')}</b>
            {narx.jami != null && <span className="text-text-mute"> · {t('QQS bilan')}: {narx.jami.toLocaleString('ru-RU')}</span>}
          </div>
        )}
        {keyingi ? (
          <div className="mt-2 rounded-lg bg-accent/10 p-2 text-[14px]" role="status">
            {t('Keyingi imzo')}: <b>{t(TARAF_NOM[keyingi.taraf])}{men.includes(keyingi.taraf) ? ` (${t('siz')})` : ''}</b> — {t(HUJJAT_NOMI[keyingi.kalit].uz)}
          </div>
        ) : <div className="mt-2 text-[14px] text-text-mute">{t('Hozir hech kimning imzosi kutilmayapti')}</div>}
      </section>

      <section className="rounded-xl border border-border p-3">
        <h3 className="font-semibold">{t('Shartnoma sxemasi')}</h3>
        <div className="text-[14px]">{t(SXEMA_NOM[sxema])} <span className="text-[12px] text-text-mute">({t(manba === 'tanlangan' ? 'tanlangan' : manba === 'yetkazuvchi' ? 'buyurtmadagi yetkazuvchidan' : manba === 'firma' ? 'tashuvchi firma' : 'tashuvchi yakka')})</span></div>
        {tahrir && !sxemaTahrir && <button type="button" className={`${TUGMA} mt-1 border border-border`} onClick={() => setSxemaTahrir(true)}>{t('O‘zgartirish')}</button>}
        {tahrir && sxemaTahrir && (
          <div className="mt-2 flex flex-col gap-2" role="radiogroup" aria-label={t('Shartnoma sxemasi')}>
            {mumkinSxemalar(m).map((s) => (
              <button key={s} type="button" role="radio" aria-checked={s === sxema} disabled={band} className={`${TUGMA} border text-left ${s === sxema ? 'border-accent' : 'border-border'}`}
                onClick={() => { onSaqla({ tur: 'reys', bron_id: m.bron.id, sxema: s }); setSxemaTahrir(false); }}>{t(SXEMA_NOM[s])}</button>
            ))}
          </div>
        )}
        <ul className="mt-2 grid gap-1 text-[14px] sm:grid-cols-2">
          {(['buyurtmachi', 'tashuvchi', 'haydovchi', 'yuk_jonatuvchi', 'yuk_oluvchi'] as Taraf[]).map((k) => (
            <li key={k} {...bog(() => (tm[k].nom ? [nusxaBandi(t('Nomni nusxalash'), tm[k].nom as string)] : []), { nom: t(TARAF_NOM[k]) })}><span className="text-text-mute">{t(TARAF_NOM[k])}:</span> {tm[k].nom ?? <span className="text-warn">{t('yo‘q')}</span>} <span className="text-[12px] text-text-mute">({t(tm[k].manba)})</span></li>
          ))}
        </ul>
        {firma && tahrir && !m.bitim && (
          <button type="button" className={`${TUGMA} mt-2 bg-accent text-bg`} disabled={band} onClick={onBitim}>{t('Bitimlar reestriga yozish (shartnoma imzosi uchun)')}</button>
        )}
        {m.bitim && <Link className="mt-2 inline-block text-[14px] underline" to={`/admin/bitimlar?bitim=${m.bitim.id}`}>{t('Bitim suhbati va imzo kartasi')} →</Link>}
        {!firma && <p className="mt-2 text-[12px] text-text-mute">{t('Yakka haydovchi kompaniya emas — shartnoma qog‘ozda imzolanadi; tizimdagi qabul va qadamlar dalil sifatida qoladi.')}</p>}
      </section>

      <section aria-labelledby="zanjir-sarlavha">
        <h3 id="zanjir-sarlavha" className="mb-2 font-semibold">{t('Hujjatlar zanjiri')}</h3>
        {/* To‘plam: tizim ma’lumotidan tayyor barcha hujjatlar birdan chop etiladi — qayta kiritilmaydi. */}
        <button type="button" className={`${TUGMA} mb-2 border border-accent`} onClick={() => setChop(zanjir.flatMap((z) => (z.kalit !== 'yuk_sverka' && z.kerak ? [qaydQosh(hujjatModel(z.kalit, m), qayd)] : [])))}>{t('Hujjatlar to‘plami')}</button>
        <ol className="space-y-2">
          {zanjir.map((z) => {
            const model = z.kalit !== 'yuk_sverka' && z.kerak ? qaydQosh(hujjatModel(z.kalit, m), qayd) : null;
            return (
              <li key={z.kalit} {...bog(() => [
                ...(model ? [{ nom: ochiq === z.kalit ? t('Yopish') : t('Ko‘rish'), bos: () => setOchiq(ochiq === z.kalit ? null : z.kalit) }] : []),
                nusxaBandi(t('Nomni nusxalash'), t(HUJJAT_NOMI[z.kalit].uz)),
              ], { nom: t(HUJJAT_NOMI[z.kalit].uz) })} className="rounded-xl border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold">{t(HUJJAT_NOMI[z.kalit].uz)}</div>
                    <div className="text-[12px] text-text-mute" lang="ru">{HUJJAT_NOMI[z.kalit].ru}</div>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${HOLAT_RANG[z.holat]}`}>{t(HOLAT_NOM[z.holat])}</span>
                </div>
                {z.izoh && <p className="mt-1 text-[12px] text-text-mute">{t(z.izoh)}</p>}
                {z.kerak && <ImzoSatr z={z} men={men} />}
                {z.yetishmaydi.length > 0 && <ul className="mt-1 space-y-0.5">{z.yetishmaydi.map((y) => <YetishmaydiQator key={y.kalit} y={y} />)}</ul>}
                {model && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" className={`${TUGMA} border border-border`} aria-expanded={ochiq === z.kalit} onClick={() => setOchiq(ochiq === z.kalit ? null : z.kalit)}>
                      {ochiq === z.kalit ? t('Yopish') : t('Ko‘rish')}
                    </button>
                    <button type="button" className={`${TUGMA} border border-border`} onClick={() => setChop([model])}>{t('Chop etish')}</button>
                    <button type="button" className={`${TUGMA} border border-border`} disabled={YUK_TOKEN_KODI[z.kalit] == null} title={t(TOKEN_YOQ_SABAB)}>{t('Yuklab olish (.xlsx)')}</button>
                  </div>
                )}
                {model && YUK_TOKEN_KODI[z.kalit] == null && ochiq === z.kalit && <p className="mt-1 text-[12px] text-text-mute">{t(TOKEN_YOQ_SABAB)}</p>}
                {model && ochiq === z.kalit && <HujjatKorinish model={model} />}
              </li>
            );
          })}
        </ol>
      </section>

      {(tahrir || m.mening_rolim === 'haydovchi') && (
        <section className="space-y-3 rounded-xl border border-border p-3">
          <h3 className="font-semibold">{t('Hujjat uchun ma’lumot (bir marta kiritiladi)')}</h3>
          {!maydonTahrir && <button type="button" className={`${TUGMA} border border-border`} onClick={() => setMaydonTahrir(true)} disabled={yopiq}>{t('O‘zgartirish')}</button>}
          {yopiq && <p className="text-[12px] text-text-mute">{t('Reys yopilgan — hujjat ma’lumoti endi o‘zgarmaydi')}</p>}
          {maydonTahrir && (
            <>
              {tahrir && (
                <div id="reys" className="grid gap-2 sm:grid-cols-2">
                  <label className="text-[13px]">{t('Yuk jo‘natuvchi (agar yuk egasi emas)')}<input className="mt-1 w-full rounded-lg border border-border bg-surface px-2 py-2" value={jonatuvchi} onChange={(e) => setJonatuvchi(e.target.value)} /></label>
                  <label className="text-[13px]">{t('Yuk qabul qiluvchi (agar yuk egasi emas)')}<input className="mt-1 w-full rounded-lg border border-border bg-surface px-2 py-2" value={oluvchi} onChange={(e) => setOluvchi(e.target.value)} /></label>
                  <button type="button" className={`${TUGMA} bg-accent text-bg`} disabled={band}
                    onClick={() => onSaqla({ tur: 'reys', bron_id: m.bron.id, yuk_jonatuvchi_nom: jonatuvchi.trim() || null, yuk_oluvchi_nom: oluvchi.trim() || null })}>{t('Saqlash')}</button>
                </div>
              )}
              {menTashuvchi && m.mashina && (
                <div id="mashina" className="grid gap-2 sm:grid-cols-2">
                  <label className="text-[13px]">{t('Mashina markasi')} ({m.mashina.davlat_raqami})<input className="mt-1 w-full rounded-lg border border-border bg-surface px-2 py-2" value={marka} onChange={(e) => setMarka(e.target.value)} /></label>
                  <label className="text-[13px]">{t('Tirkama raqami')}<input className="mt-1 w-full rounded-lg border border-border bg-surface px-2 py-2" value={tirkama} onChange={(e) => setTirkama(e.target.value)} /></label>
                  <button type="button" className={`${TUGMA} bg-accent text-bg`} disabled={band}
                    onClick={() => onSaqla({ tur: 'mashina', mashina_id: m.mashina!.id, marka: marka.trim() || null, tirkama_raqami: tirkama.trim() || null })}>{t('Saqlash')}</button>
                </div>
              )}
              {(menTashuvchi || m.mening_rolim === 'haydovchi') && m.haydovchi && (
                <div id="haydovchi" className="grid gap-2 sm:grid-cols-2">
                  <label className="text-[13px]">{t('Haydovchilik guvohnomasi raqami')}<input className="mt-1 w-full rounded-lg border border-border bg-surface px-2 py-2" value={guv} onChange={(e) => setGuv(e.target.value)} /></label>
                  {m.haydovchi.karta == null && <label className="text-[13px]">{t('Toifa')}<input className="mt-1 w-full rounded-lg border border-border bg-surface px-2 py-2" value={toifa} onChange={(e) => setToifa(e.target.value)} /></label>}
                  <button type="button" className={`${TUGMA} bg-accent text-bg`} disabled={band}
                    onClick={() => onSaqla({ tur: 'haydovchi', foydalanuvchi_id: m.haydovchi!.foydalanuvchi_id ?? undefined, guvohnoma_raqam: guv.trim() || null, guvohnoma_toifa: toifa.trim() || null })}>{t('Saqlash')}</button>
                </div>
              )}
            </>
          )}
        </section>
      )}
      {m.mening_rolim !== 'haydovchi' && <SverkaBlok m={m} />}
    </div>
  );
}

/** Sverka: shu reys tomonlari bo'yicha davr (sukut — joriy oy, Toshkent sanasi). */
function SverkaBlok({ m }: { m: ReysHujjatMalumot }) {
  const bugun = bugunToshkent();
  const [dan, setDan] = useState(bugun.slice(0, 8) + '01');
  const [gacha, setGacha] = useState(bugun);
  const [natija, setNatija] = useState<HujjatModel | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const ol = async () => {
    setXato(null);
    const r = await yhSverka(m.mening_rolim === 'buyurtmachi'
      ? { kompaniya_id: m.buyurtmachi?.id, tashuvchi_id: m.tashuvchi.id, dan, gacha }
      : { tashuvchi_id: m.tashuvchi.id, qarshi_kompaniya_id: m.buyurtmachi?.id, dan, gacha });
    if (!r.ok) { setNatija(null); setXato(yhXato(r.code)); return; }
    setNatija(sverkaModel(r.natija));
  };
  return (
    <section className="rounded-xl border border-border p-3">
      <h3 className="font-semibold">{t('Reyslar sverkasi (davr)')}</h3>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="text-[13px]">{t('dan')}<input type="date" className="mt-1 block rounded-lg border border-border bg-surface px-2 py-2" value={dan} onChange={(e) => setDan(e.target.value)} /></label>
        <label className="text-[13px]">{t('gacha')}<input type="date" className="mt-1 block rounded-lg border border-border bg-surface px-2 py-2" value={gacha} onChange={(e) => setGacha(e.target.value)} /></label>
        <button type="button" className={`${TUGMA} border border-border`} onClick={ol}>{t('Ko‘rish')}</button>
      </div>
      {xato && <p className="mt-2 text-[13px] text-danger" role="alert">{t(xato)}</p>}
      {natija && <HujjatKorinish model={natija} />}
    </section>
  );
}

export default function ReysHujjatlari() {
  const [params] = useSearchParams();
  const bronId = Number(params.get('bron'));
  const [m, setM] = useState<ReysHujjatMalumot | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const [karta, setKarta] = useState<KartaHaydovchi | null>(null);
  const [qayd, setQayd] = useState<ReysQayd | null>(null);
  useEffect(() => { if (!Number.isInteger(bronId) || bronId <= 0) return; let tirik = true; void ytReysQaydOl(bronId).then((r) => { if (tirik && r.ok) setQayd(r.natija); }); return () => { tirik = false; }; }, [bronId]);
  const yukla = useCallback(async () => {
    if (!Number.isInteger(bronId) || bronId <= 0) { setXato('Reys tanlanmagan'); return; }
    const [r, k] = await Promise.all([yhOl(bronId), ytKartaHaydovchi(bronId)]);
    setKarta(k.ok ? k.natija : null);
    if (r.ok) { setM(kartaQosh(r.natija, k.ok ? k.natija : null)); setXato(null); } else setXato(serverYoq(r.code) ? 'SERVER_YANGILANMAGAN' : r.code);
  }, [bronId]);
  useEffect(() => { void yukla(); }, [yukla]);
  const saqla = async (d: HujjatSaqla) => { setBand(true); const kid = d.tur === 'haydovchi' ? m?.haydovchi?.karta : undefined;
    const r = kid != null && d.tur === 'haydovchi' ? await ytParkHaydovchi({ haydovchi_karta_id: kid, guvohnoma_raqam: d.guvohnoma_raqam ?? null }) : await yhSaqla(d); setBand(false); if (!r.ok) setXato(r.code); await yukla(); };
  const bitim = async () => { if (!m) return; setBand(true); const r = await yhBitimBogla(m.bron.id); setBand(false); if (!r.ok) setXato(r.code); await yukla(); };
  return (
    <Sahifa sarlavha={t('Reys hujjatlari')} tavsif={t('Bitim, imzolar va barcha yo‘ldosh hujjatlar — bitta reys, bitta ekran')}>
      {xato && <p className="mb-3 rounded-lg bg-warn/10 p-2 text-[14px]" role="alert">{t(yhXato(xato))}</p>}
      {m && <div className="mb-3"><ReysYakun bronId={m.bron.id} /></div>}
      {m && karta && <NomidanQator k={karta} />}
      {m && <ReysHujjatEkran m={m} onSaqla={saqla} onBitim={bitim} band={band} qayd={qayd} />}
    </Sahifa>
  );
}
