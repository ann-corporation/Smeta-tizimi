/**
 * Akt-sverka paketi (bitta kontragent): ekranda bepul ko'rik (QURAI belgisi bilan), farqlar qatorma-qator, chop etish.
 * Uch variant: faqat o'z daftarimiz; uning aktini qo'yib solishtirish; u QURAIda bo'lsa — ikki daftar. Fayl yuklash — mavjud pullik tartib.
 */
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Printer, X } from 'lucide-react';
import { t } from '../../i18n/til';
import { Money, sanaMatn } from '../../umumiy/ui/tizim';
import { havolaBandlari, nusxaBandi, useKontekstMenyu } from '../../umumiy/ui/KontekstMenyu';
import { BREND, BREND_HUJJAT_MATN } from '../../lib/brend';
import { buxSverkaOl, buxSverkaTomonlarOl, type BuxSverka } from '../../api/t2-bux-hisob';
import { aktMatniOqi, sverkaJuftla, type Holat, type Juft } from '../../lib/buxgalteriya/sverka-solishtir';
import type { SverkaQator } from '../../lib/buxgalteriya/hisob';
import { MANBA_NOM, hujjatYol } from '../../lib/buxgalteriya/hisob';
import { kirit, td, th, type Davr } from './yordamchi';

const HOLAT: Record<Holat, { nom: () => string; fon: string }> = {
  mos: { nom: () => t('Mos'), fon: '' }, sana_farq: { nom: () => t('Sana farqi'), fon: 'bg-warn/10' }, summa_farq: { nom: () => t('Summa farqi'), fon: 'bg-danger/10' },
  faqat_men: { nom: () => t('Faqat bizda'), fon: 'bg-danger/10' }, faqat_ular: { nom: () => t('Faqat ularda'), fon: 'bg-danger/10' },
};
const CHOP_CSS = `.sverka-chop{display:none}@media print{body>*:not(.sverka-chop){display:none!important}.sverka-chop{display:block!important;color:#000;background:#fff;font:12px/1.4 system-ui;padding:12mm}
.sverka-chop table{width:100%;border-collapse:collapse}.sverka-chop th,.sverka-chop td{border:1px solid #777;padding:3px 6px;text-align:left}.sverka-chop .son{text-align:right}
.sverka-chop .belgi{position:fixed;top:45%;left:0;right:0;text-align:center;font-size:90px;font-weight:700;opacity:.07;transform:rotate(-24deg)}}`;

function xulosaJumlasi(solishtirilgan: number, farqli: number, yopilish: number): string {
  if (solishtirilgan) return farqli ? t('{n} ta qatorda farq bor — qizil bilan belgilangan.', { n: farqli }) : t('Ikki tomon yozuvlari to‘liq mos.');
  if (yopilish === 0) return t('Davr oxirida o‘zaro qarz yo‘q.');
  return Math.sign(yopilish) === 1 ? t('Davr oxirida ular bizga qarz.') : t('Davr oxirida biz ularga qarzmiz.');
}

export type SverkaPaketProps = {
  kid: number; davr: Davr; kompaniya: string | null; kontragent: { nom: string; inn: string | null };
  ochilish: number; qatorlar: SverkaQator[]; dt: number; kt: number; yopilish: number;
  onYuklash: () => void; onYop: () => void;
};

export function SverkaPaket({ kid, davr, kompaniya, kontragent, ochilish, qatorlar, dt, kt, yopilish, onYuklash, onYop }: SverkaPaketProps) {
  const [matn, setMatn] = useState('');
  const [tomon, setTomon] = useState<number | null>(null);
  const [ikki, setIkki] = useState<BuxSverka | null>(null);
  useEffect(() => {
    let bekor = false;
    const nom = kontragent.nom.trim().toLowerCase();
    try {
      void buxSverkaTomonlarOl(kid).then((r) => {
        if (!bekor) setTomon(r.ok ? r.natija.tomonlar?.find((x) => x.nom.trim().toLowerCase() === nom)?.kompaniya_id ?? null : null);
      }, () => undefined);
    } catch { /* o'qish yo'q — faqat qo'lda solishtirish */ }
    return () => { bekor = true; };
  }, [kid, kontragent.nom]);
  useEffect(() => {
    if (tomon == null) return;
    let bekor = false;
    void buxSverkaOl(kid, { qarshi_kompaniya_id: tomon, dan: davr.dan, gacha: davr.gacha }).then((r) => { if (!bekor) setIkki(r.ok && Array.isArray(r.natija.qatorlar) ? r.natija : null); }, () => undefined);
    return () => { bekor = true; };
  }, [kid, tomon, davr.dan, davr.gacha]);

  const oqilgan = useMemo(() => aktMatniOqi(matn), [matn]);
  const server = !matn.trim() && ikki && ikki.holat !== 'tekshirib_bolmadi' && ikki.qatorlar.length > 0 ? ikki : null;
  const juftlar = useMemo<Juft[]>(() => {
    if (server) {
      return server.qatorlar.map((q): Juft => ({
        holat: q.holat,
        biz: q.a_summa == null ? null : { sana: q.a_sana ?? '', summa: q.a_summa, matn: q.hujjat },
        ular: q.b_summa == null ? null : { sana: q.b_sana ?? '', summa: q.b_summa, matn: q.hujjat },
        farq: q.farq,
      }));
    }
    if (!oqilgan.qatorlar.length) return [];
    return sverkaJuftla(qatorlar.map((h) => ({ sana: h.sana.slice(0, 10), summa: Math.abs(h.dt || h.kt), matn: h.hujjat })), oqilgan.qatorlar);
  }, [server, oqilgan, qatorlar]);
  const farqli = juftlar.filter((j) => j.holat !== 'mos').length;
  const { bog, menyu } = useKontekstMenyu();

  const jumla = xulosaJumlasi(juftlar.length, farqli, yopilish);

  const bizJadval = (chop: boolean) => (
    <table className={chop ? undefined : 'w-full min-w-[520px] text-[12.5px]'} aria-label={t('Bizning daftar')}>
      <thead><tr><th className={th}>{t('Sana')}</th><th className={th}>{t('Hujjat')}</th><th className={`${th} son text-right`}>{t('Debet')}</th><th className={`${th} son text-right`}>{t('Kredit')}</th><th className={`${th} son text-right`}>{t('Saldo')}</th></tr></thead>
      <tbody>
        <tr className="border-t border-border"><td className={td} colSpan={4}>{t('Davr boshiga saldo')}</td><td className={`${td} son text-right`}><Money value={ochilish} /></td></tr>
        {qatorlar.map((h, i) => {
          const yol = hujjatYol(h.manba_tur, h.manba_id)?.yol ?? null;
          const nom = `${h.hujjat ?? h.izoh ?? (h.manba_id != null ? `№ ${h.manba_id}` : '—')} · ${MANBA_NOM[h.manba_tur] ? t(MANBA_NOM[h.manba_tur]) : h.manba_tur}${h.shartnoma_raqam ? ` · ${t('shartnoma')} № ${h.shartnoma_raqam}` : ''}`;
          return (
            <tr key={i} className="border-t border-border" {...(chop ? {} : bog(() => [...(yol ? havolaBandlari(yol) : []), nusxaBandi(t('Qatorni nusxalash'), `${sanaMatn(h.sana)}\t${nom}\t${h.dt}\t${h.kt}`)], { nom }))}>
              <td className={td}>{sanaMatn(h.sana)}</td><td className={td}>{nom}</td><td className={`${td} son text-right`}><Money value={h.dt} /></td><td className={`${td} son text-right`}><Money value={h.kt} /></td><td className={`${td} son text-right`}><Money value={h.saldo} /></td>
            </tr>
          );
        })}
        <tr className="border-t border-border font-semibold"><td className={td} colSpan={2}>{t('Jami')}</td><td className={`${td} son text-right`}><Money value={dt} /></td><td className={`${td} son text-right`}><Money value={kt} /></td><td className={`${td} son text-right`}><Money value={yopilish} /></td></tr>
      </tbody>
    </table>
  );
  const farqJadval = (chop: boolean) => juftlar.length > 0 && (
    <table className={chop ? undefined : 'w-full min-w-[520px] text-[12.5px]'} aria-label={t('Qatorma-qator solishtirish')}>
      <thead><tr><th className={th}>{t('Holat')}</th><th className={th}>{t('Sana (biz)')}</th><th className={`${th} son text-right`}>{t('Summa (biz)')}</th><th className={th}>{t('Sana (ular)')}</th><th className={`${th} son text-right`}>{t('Summa (ular)')}</th><th className={`${th} son text-right`}>{t('Farq')}</th></tr></thead>
      <tbody>{juftlar.map((j, i) => (
        <tr key={i} className={`border-t border-border ${HOLAT[j.holat]?.fon ?? ''}`} data-holat={j.holat}>
          <td className={td}>{HOLAT[j.holat]?.nom() ?? j.holat}</td>
          <td className={td}>{j.biz?.sana ? sanaMatn(j.biz.sana) : '—'}</td><td className={`${td} son text-right`}><Money value={j.biz?.summa ?? null} /></td>
          <td className={td}>{j.ular?.sana ? sanaMatn(j.ular.sana) : '—'}</td><td className={`${td} son text-right`}><Money value={j.ular?.summa ?? null} /></td>
          <td className={`${td} son text-right`}>{j.holat === 'mos' ? '—' : <Money value={j.farq} />}</td>
        </tr>
      ))}</tbody>
    </table>
  );
  const sarlavha = `${t('Akt-sverka')} · ${kompaniya ?? '—'} ↔ ${kontragent.nom}${kontragent.inn ? ` (${t('STIR')} ${kontragent.inn})` : ''} · ${sanaMatn(davr.dan)} – ${sanaMatn(davr.gacha)}`;

  return (
    <section className="fz-card relative space-y-3 overflow-hidden p-4" aria-label={t('Akt-sverka paketi')} data-testid="sverka-paket">
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-24 -rotate-12 select-none text-center text-[72px] font-bold text-text opacity-[0.05]">{BREND}</span>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0"><h3 className="m-0 text-[15px] font-semibold">{sarlavha}</h3>
          <p className="m-0 text-[14px]" data-testid="sverka-jumla">{jumla} {!juftlar.length && yopilish !== 0 && <b><Money value={Math.abs(yopilish)} /></b>}</p></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="fz-btn" onClick={() => window.print()}><Printer size={13} /> {t('Chop etish')}</button>
          <button type="button" className="fz-btn" onClick={onYuklash}><Download size={13} /> {t('Akt-sverka (Excel)')}</button>
          <button type="button" className="fz-btn fz-btn--ghost" onClick={onYop} aria-label={t('Yopish')}><X size={14} /></button>
        </div>
      </div>
      <details className="text-[12.5px]" data-testid="ularning-akti">
        <summary className="cursor-pointer text-accent">{t('Uning aktini qo‘yib, qatorma-qator solishtirish')}</summary>
        <textarea className={`${kirit} mt-1 h-24 w-full`} aria-label={t('Kontragent aktining qatorlari')} value={matn} onChange={(e) => setMatn(e.target.value)} placeholder={t('Har qatorda: sana va summa (Exceldan nusxalab qo‘ying)')} />
        {oqilgan.tushunilmadi.length > 0 && <p className="m-0 text-warn">{t('{n} ta qator tushunilmadi (sana va summa kerak).', { n: oqilgan.tushunilmadi.length })}</p>}
        <p className="m-0 text-text-mute">{t('Qo‘yilgan matn hech qayerga yuborilmaydi va saqlanmaydi.')}</p>
      </details>
      {server && <p className="m-0 text-[12px] text-ok">{t('Kontragent QURAIda: ikkala daftar solishtirildi.')}</p>}
      {juftlar.length > 0 && <div className="max-h-[50vh] overflow-auto">{farqJadval(false)}</div>}
      <div className="max-h-[60vh] overflow-auto">{bizJadval(false)}</div>
      {createPortal(
        <div className="sverka-chop">
          <style>{CHOP_CSS}</style>
          <div className="belgi">{BREND}</div>
          <h2>{sarlavha}</h2>
          <p>{jumla}</p>
          {farqJadval(true)}
          {bizJadval(true)}
          <p>{t('Bizdan')}: ____________________ &nbsp; {t('Ulardan')}: ____________________</p>
          <p>{BREND_HUJJAT_MATN}</p>
        </div>, document.body)}
      {menyu}
    </section>
  );
}
