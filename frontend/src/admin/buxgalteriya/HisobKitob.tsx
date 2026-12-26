import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Download, FileText } from 'lucide-react';
import { t, tilLocale } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { diskJoy } from '../../lib/disk-joy';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { sverkaManbasi } from '../../lib/imzo/nashr';
import { buxKontragentOl, type BuxKontragent } from '../../api/t2-bux-hisob';
import { kontragentGuruhla, sverkaQatorlari, MANBA_NOM, type KontragentGuruh } from '../../lib/buxgalteriya/hisob';
import { aktSverkaHujjat } from '../../lib/buxgalteriya/eksport';
import { yigindi2 } from '../../lib/hisob-yadro';
import { HujjatHavola } from './HujjatHavola';
import { AktSverkaOzDaftar } from './YangiOqishlar';
import { SverkaPaket } from './SverkaPaket';
import { TolovMuddatlari } from './TolovMuddatlari';
import { yetkazuvchiQarzi } from '../../lib/raqam-manba/tort-raqam';
import { Izoh, Son, SonBosh, XatoQator } from './umumiy';
import { DT_IZOH, KT_IZOH, ddmmyyyy, kirit, td, th, type Davr } from './yordamchi';

type HisobNom = { kod: string; nom_uz: string | null; nom_ru: string | null };
const hisobNomi = (h: HisobNom, ru: boolean) => (ru ? h.nom_ru : h.nom_uz) ?? '';
/** Qoldiqlarni hisob raqami bo'yicha yig'adi. */
function hisobBoyicha(q: ReadonlyArray<HisobNom & { yopilish: number }>) {
  return [...new Set(q.map((r) => r.kod))].sort().map((kod) => {
    const x = q.filter((r) => r.kod === kod);
    return { kod, nom_uz: x[0].nom_uz, nom_ru: x[0].nom_ru, summa: yigindi2(x.map((r) => r.yopilish)) };
  });
}
/** Summa qaysi hisobda turgani (4010, 4310, 6010, 6310 …) nomi bilan. */
function HisobBelgi({ q, ru }: { q: ReadonlyArray<HisobNom>; ru: boolean }) {
  return <>{q.map((r) => <span key={r.kod} className="block text-[10.5px] text-text-mute">{r.kod} · {hisobNomi(r, ru)}</span>)}</>;
}

/** «Kontragent bilan hisob-kitob»: kim bizga qarz, biz kimga qarz — hujjatlargacha (akt-sverka uslubi). */
export function HisobKitob({ kid, davr, versiya }: { kid: number; davr: Davr; versiya: number }) {
  const [d, setD] = useState<BuxKontragent | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [yuk, setYuk] = useState(false);
  const [qidir, setQidir] = useState('');
  const [ochiq, setOchiq] = useState<string | null>(null);
  const [sverka, setSverka] = useState<{ g: KontragentGuruh; d: BuxKontragent } | null>(null);

  const yukla = useCallback(async () => {
    setYuk(true);
    const r = await buxKontragentOl(kid, { dan: davr.dan, gacha: davr.gacha });
    setYuk(false);
    if (r.ok) { setD(r.natija); setXato(null); } else setXato(r.error);
  }, [kid, davr.dan, davr.gacha]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void yukla(); }, [yukla, versiya]);

  const guruhlar = useMemo(() => kontragentGuruhla(d?.qatorlar ?? [], qidir), [d, qidir]);
  const jami = useMemo(() => ({
    /* «4010 debitor» — faqat 4010. Boshqa debet qoldiqlar (4310 berilgan avans va h.k.) o'z hisobi nomi bilan alohida. */
    debitor: yigindi2(guruhlar.flatMap((g) => g.qatorlar).map((q) => (q.kod === '4010' && q.yopilish > 0 ? q.yopilish : null))),
    boshqaDebet: hisobBoyicha(guruhlar.flatMap((g) => g.qatorlar).filter((q) => q.kod !== '4010' && q.yopilish > 0)),
    kreditor: yigindi2(guruhlar.map((g) => g.kreditor)),
    /* Rahbar ekranidagi «Men qarzman» bilan bitta tanlovchi: faqat 6010. */
    yetkazuvchi: yetkazuvchiQarzi(guruhlar.flatMap((g) => g.qatorlar)).jami,
  }), [guruhlar]);

  const hujjatlarOch = async (g: KontragentGuruh) => {
    if (g.kontragent_id == null) return;
    if (sverka?.g.kalit === g.kalit && ochiq === g.kalit) { setSverka(null); return; }
    /* Hujjatlar ochilgan qator ichida chiziladi: yig'iq qatorda tugma «ishlamay» qolmasin. */
    setOchiq(g.kalit);
    const r = await buxKontragentOl(kid, { dan: davr.dan, gacha: davr.gacha, kontragent_id: g.kontragent_id });
    if (r.ok) setSverka({ g, d: r.natija }); else toast(r.error, 'danger');
  };

  const eksport = async (g: KontragentGuruh, x: BuxKontragent) => {
    const ochilish = yigindi2(g.qatorlar.map((q) => q.ochilish));
    const { bytes, faylNomi } = aktSverkaHujjat({
      kompaniya: x.kompaniya?.nom ?? null, kontragent: g.nom, kontragentInn: g.inn, dan: davr.dan, gacha: davr.gacha, ochilish, hujjatlar: x.hujjatlar ?? [],
    });
    const r = await hujjatTokenBilan({ kompaniyaId: kid, bytes, hujjat: 'AKT_SVERKI', disk: diskJoy({ tur: 'akt_sverki', kompaniyaId: kid, oy: davr.gacha, qism: g.inn ?? g.nom, qismNom: g.nom, faylNomi }), sabab: `Акт сверки · ${g.nom}`.slice(0, 120) }, () => downloadBlob(bytes, faylNomi, undefined, { turi: 'akt_sverki', manba: sverkaManbasi(g.kontragent_id, davr.gacha) }));
    toast(r.ok ? (r.xabar || t('Akt-sverka yuklandi')) : r.xabar, r.ok ? 'ok' : 'danger');
  };

  const kontragentlar = useMemo(() => kontragentGuruhla(d?.qatorlar ?? [], '').flatMap((g) => (g.kontragent_id == null ? [] : [{ id: g.kontragent_id, nom: g.nom }])), [d]);
  const ru = tilLocale().startsWith('ru');
  return (
    <div className="space-y-3">
      <XatoQator xato={xato} qayta={() => void yukla()} />
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label={t('Qidiruv')} className={`${kirit} w-64`} placeholder={t('Kontragent yoki STIR…')} value={qidir} onChange={(e) => setQidir(e.target.value)} />
        <span className="text-[11.5px] text-text-mute">{t('Saldo = Debet − Kredit. Plyus — ular bizga qarz (debitor); minus — biz qarzmiz (kreditor). Summalar QQS bilan.')}</span>
      </div>
      <div className="fz-panel grid grid-cols-2 gap-2 text-[12.5px]" aria-label={t('Jami')}>
        <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Daftar bo‘yicha debitor (4010)')}<Izoh matn={t('4010 hisob saldosi (Debet). Daftarga o‘tkazilgan hujjatlar bo‘yicha; buyurtmachi qarzi (qabul qilingan F2 − to‘lov) Rahbar panelida.')} /></span><Son v={jami.debitor} qalin />
          {jami.boshqaDebet.map((h) => <span key={h.kod} className="block text-[11px] text-text-mute" data-testid={`debet-${h.kod}`}>{h.kod} · {hisobNomi(h, ru)}: <Son v={h.summa} /></span>)}</div>
        <div><span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Yetkazuvchi va pudratchilarga qarzimiz')}<Izoh matn={t('Yetkazuvchi va pudratchilar oldidagi qarzimiz (6010 hisob saldosi, Kredit tomonda).')} /></span><Son v={jami.yetkazuvchi} qalin />
          {jami.yetkazuvchi !== jami.kreditor && <span className="block text-[11px] text-text-mute">{t('Hamma kredit qoldiqlar (avans, soliq bilan)')}: <Son v={jami.kreditor} /></span>}</div>
      </div>
      <TolovMuddatlari kid={kid} versiya={versiya} />
      <div className="max-h-[70vh] overflow-auto">
        <table className="w-full min-w-[820px] text-[12.5px]" aria-label={t('Kontragent bilan hisob-kitob')}>
          <thead className="sticky top-0 z-10 bg-surface">
            <tr className="text-left text-[11px] uppercase text-text-mute">
              <th className="w-6" /><th className={th}>{t('Kontragent')}</th><th className={th}>{t('STIR')}</th>
              <th className={`${th} text-right`}>{t('Bizga qarz')}</th><th className={`${th} text-right`}>{t('Biz qarzmiz')}</th><th className={th} />
            </tr>
          </thead>
          <tbody>
            {!yuk && guruhlar.length === 0 && <tr><td colSpan={6} className="px-2 py-6 text-center text-text-mute">{d ? <>{t('{dan} — {gacha} davrida kontragent yozuvi yo‘q. Davrni kengaytiring yoki «Hujjatlardan yangilash» ni bosing.', { dan: ddmmyyyy(davr.dan), gacha: ddmmyyyy(davr.gacha) })}</> : t('Yuklanmoqda…')}</td></tr>}
            {guruhlar.map((g) => {
              const och = ochiq === g.kalit;
              return (
                <Fragment key={g.kalit}>
                  <tr className={`cursor-pointer border-t border-border/60 hover:bg-surface-2 ${och ? 'bg-surface-2' : ''}`} onClick={() => setOchiq(och ? null : g.kalit)}>
                    <td className="px-1"><button type="button" aria-label={och ? t('Yig‘ish') : t('Ochish')} aria-expanded={och} className="text-text-mute">{och ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button></td>
                    <td className={`${td} font-medium`}>{g.kontragent_id == null ? t('Kontragent ko‘rsatilmagan') : g.nom}</td>
                    <td className={td}>{g.inn ?? '—'}</td>
                    <td className={`${td} text-right`}><SonBosh v={g.debitor} /><HisobBelgi q={g.qatorlar.filter((r) => r.yopilish > 0)} ru={ru} /></td>
                    <td className={`${td} text-right`}><SonBosh v={g.kreditor} /><HisobBelgi q={g.qatorlar.filter((r) => r.yopilish < 0)} ru={ru} /></td>
                    <td className={`${td} text-right`}>
                      {g.kontragent_id != null && <button type="button" className="fz-btn" onClick={(e) => { e.stopPropagation(); void hujjatlarOch(g); }}><FileText size={13} /> {t('Hujjatlar')}</button>}
                    </td>
                  </tr>
                  {och && (
                    <tr className="border-t border-border/40 bg-surface-2/40"><td colSpan={6} className="px-4 py-2">
                      <table className="w-full text-[12px]" aria-label={t('Hisoblar bo‘yicha')}>
                        <thead><tr className="text-left text-[10.5px] uppercase text-text-mute">
                          <th className={th}>{t('Hisob')}</th><th className={`${th} text-right`}>{t('Davr boshida')}</th>
                          <th className={`${th} text-right`}>{t('Debet')}<Izoh matn={DT_IZOH()} /></th><th className={`${th} text-right`}>{t('Kredit')}<Izoh matn={KT_IZOH()} /></th>
                          <th className={`${th} text-right`}>{t('Davr oxirida')}</th>
                        </tr></thead>
                        <tbody>{g.qatorlar.map((q) => (
                          <tr key={q.kod} className="border-t border-border/30">
                            <td className={td}><b>{q.kod}</b> <span className="text-text-mute">{ru ? q.nom_ru : q.nom_uz}</span></td>
                            <td className={`${td} text-right`}><Son v={q.ochilish} /></td><td className={`${td} text-right`}><Son v={q.dt} /></td>
                            <td className={`${td} text-right`}><Son v={q.kt} /></td><td className={`${td} text-right`}><Son v={q.yopilish} qalin /></td>
                          </tr>
                        ))}</tbody>
                      </table>
                      {sverka?.g.kalit === g.kalit && <Hujjatlar kid={kid} davr={davr} g={g} x={sverka.d} onEksport={() => void eksport(g, sverka.d)} />}
                    </td></tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <AktSverkaOzDaftar kid={kid} davr={davr} versiya={versiya} kontragentlar={kontragentlar} />
    </div>
  );
}

function Hujjatlar({ kid, davr, g, x, onEksport }: { kid: number; davr: Davr; g: KontragentGuruh; x: BuxKontragent; onEksport: () => void }) {
  const [paket, setPaket] = useState(false);
  const ochilish = yigindi2(g.qatorlar.map((q) => q.ochilish));
  const s = sverkaQatorlari(ochilish, x.hujjatlar ?? []);
  return (
    <div className="mt-3 rounded-md border border-border/60 p-2">
      <div className="mb-2 flex items-center justify-between">
        <b className="text-[12.5px]">{t('Hujjatlar (akt-sverka)')}</b>
        <span className="flex flex-wrap gap-2">
          <button type="button" className="fz-btn" aria-expanded={paket} onClick={() => setPaket((v) => !v)}><FileText size={13} /> {t('Akt-sverka paketi')}</button>
          <button type="button" className="fz-btn" onClick={onEksport}><Download size={13} /> {t('Akt-sverka (Excel)')}</button>
        </span>
      </div>
      {paket && <SverkaPaket kid={kid} davr={davr} kompaniya={x.kompaniya?.nom ?? null} kontragent={{ nom: g.nom, inn: g.inn }} ochilish={ochilish} qatorlar={s.qatorlar} dt={s.dt} kt={s.kt} yopilish={s.yopilish} onYuklash={onEksport} onYop={() => setPaket(false)} />}
      <table className="w-full text-[12px]" aria-label={t('Akt-sverka qatorlari')}>
        <thead><tr className="text-left text-[10.5px] uppercase text-text-mute">
          <th className={th}>{t('Sana')}</th><th className={th}>{t('Hujjat')}</th><th className={th}>{t('Shartnoma')}</th><th className={th}>{t('Hisob')}</th>
          <th className={`${th} text-right`}>{t('Debet')}</th><th className={`${th} text-right`}>{t('Kredit')}</th><th className={`${th} text-right`}>{t('Saldo')}</th>
        </tr></thead>
        <tbody>
          <tr className="border-t border-border/30 text-text-mute"><td className={td} colSpan={6}>{t('Davr boshiga saldo')}</td><td className={`${td} text-right`}><Son v={ochilish} /></td></tr>
          {s.qatorlar.map((h, i) => (
            <tr key={i} className="border-t border-border/30">
              <td className={td}>{ddmmyyyy(h.sana)}</td>
              <td className={td}><HujjatHavola p={h} /> <span className="text-[10.5px] text-text-mute">{MANBA_NOM[h.manba_tur] ? t(MANBA_NOM[h.manba_tur]) : h.manba_tur}</span></td>
              <td className={td}>{h.shartnoma_raqam ?? '—'}</td><td className={td}>{h.hisob}</td>
              <td className={`${td} text-right`}><SonBosh v={h.dt} /></td><td className={`${td} text-right`}><SonBosh v={h.kt} /></td><td className={`${td} text-right`}><Son v={h.saldo} /></td>
            </tr>
          ))}
          <tr className="border-t border-border font-semibold"><td className={td} colSpan={4}>{t('Jami')}</td>
            <td className={`${td} text-right`}><Son v={s.dt} /></td><td className={`${td} text-right`}><Son v={s.kt} /></td><td className={`${td} text-right`}><Son v={s.yopilish} qalin /></td></tr>
        </tbody>
      </table>
    </div>
  );
}
