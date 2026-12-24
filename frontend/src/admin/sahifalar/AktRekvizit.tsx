/**
 * AktRekvizit.tsx — imzolangan akt rekvizitlari F2 reestrida: raqam, imzo sanasi, qog'oz jami (ИТОГО / ВСЕГО, darajasi bilan), skan —
 * har biri MANBASI bilan va «O'zgartirish» tugmasi. Sana kiritilsa manba so'raladi (sanasiz hujjat «Sanasiz» deb ko'rinadi).
 * Qog'oz jami bilan tizim jami farqi ko'rsatiladi, ikkalasi ham o'zgarmaydi. Hech narsa hisoblanmaydi: farq serverdan keladi.
 * Server funksiyasi hali yo'q bo'lsa (FUNKSIYA_YOQ / HTTP_501) o'zgartirish yo'li sababi bilan o'chiq turadi.
 * Muzlatilgan (tasdiqlangan) aktning metama'lumotini tahrirlash egasi qarorini talab qiladi: shu sabab yozuv bilan birga ko'rinadi.
 */
import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { t } from '../../i18n/til';
import { pulMatni } from '../../lib/format-yagona';
import { bugunToshkent } from '../../lib/aosr-sana';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { useRekvizitYozadi } from './rekvizit-ruxsat';
import { DARAJALAR, aktRekvizitYoz, rekvizitFunksiyaYoq, useAktRekvizit, type RekvizitDaraja, type RekvizitXato } from '../../api/t2-akt-rekvizit';

const DARAJA_NOMI: Record<RekvizitDaraja, () => string> = { ustamasiz: () => t('Ustamasiz'), ustamali: () => t('Ustamali'), qqs_bilan: () => t('QQS bilan') };
const BELGI_NOMI = { itogo: 'ИТОГО', vsego: 'ВСЕГО' } as const;
const num = (v: number | string | null | undefined): number | null => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
/** Qog'ozdagi jami — ikki xonali butun yozuv; vergul/probel bo'lsa tozalanadi. Hisob-kitob yo'q: faqat shakl tekshiruvi. */
export const jamiMatniTozala = (s: string): string | null => {
  const x = s.replace(/[\s\u00a0]/g, '').replace(',', '.');
  return /^-?\d{1,15}(\.\d{1,2})?$/.test(x) ? x : null;
};

export function rekvizitXabari(code: string | undefined): string {
  switch (code) {
    case 'VERSIYA_ZIDDIYAT': return t('Rekvizit boshqa joyda o‘zgargan. Yangilandi — qayta urinib ko‘ring.');
    case 'MANBA_YOQ': return t('Har bir qiymat uchun manbani yozing.');
    case 'DARAJA_YOQ': case 'DARAJA_NOTOGRI': return t('Qog‘oz jami darajasini tanlang.');
    case 'SANA_KELAJAK': return t('Sana kelajakda bo‘lishi mumkin emas.');
    case 'SANA_NOTOGRI': case 'QIYMAT_NOTOGRI': return t('Qiymat noto‘g‘ri yozilgan.');
    case 'SABAB_YOQ': return t('Mavjud qiymatni almashtirish uchun asosini yozing.');
    case 'AKT_TASDIQLANMAGAN': return t('Rekvizit faqat tasdiqlangan aktga yoziladi.');
    case 'FORBIDDEN': case 'PERMISSION_DENIED': case 'HTTP_403': return t('Rekvizitni o‘zgartirish uchun ruxsatingiz yo‘q.');
    case 'FUNKSIYA_YOQ': case 'HTTP_501': return t('Bu amal serverda hali yoqilmagan.');
    default: return t('Rekvizitni saqlab bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.');
  }
}

type Forma = { raqam: string; raqamM: string; sana: string; sanaM: string; it: string; itD: RekvizitDaraja | ''; itM: string; vs: string; vsD: RekvizitDaraja | ''; vsM: string; skan: string; skanM: string; sabab: string };

/** Tugma har doim; tafsilot (so'rov + QueryClient) faqat ochilganda ulanadi: yopiq qatorlar serverga bormaydi. */
export function AktRekvizit({ kompaniyaId, aktId }: { kompaniyaId: number | null | undefined; aktId: number }) {
  const [ochiq, setOchiq] = useState(false);
  return (
    <div className="flex flex-col gap-1 text-[13px]" data-testid="akt-rekvizit">
      <button type="button" className="fz-btn fz-btn--sm self-start" aria-expanded={ochiq} onClick={() => setOchiq(!ochiq)} data-testid="akt-rekvizit-tugma">
        {ochiq ? t('Rekvizitni yopish') : t('Rekvizit')}</button>
      {ochiq && <AktRekvizitTafsil kompaniyaId={kompaniyaId} aktId={aktId} />}
    </div>
  );
}

function AktRekvizitTafsil({ kompaniyaId, aktId }: { kompaniyaId: number | null | undefined; aktId: number }) {
  const ochiq = true;
  const yozadi = useRekvizitYozadi();
  /** Qog'oz jami (ИТОГО/ВСЕГО) — pul: faqat buxgalter/direktor; PTO formasida bu maydonlar yo'q va yuborilmaydi. */
  const jamiYozadi = useRuxsat('financial.write');
  const q = useAktRekvizit(kompaniyaId, aktId, ochiq);
  const qc = useQueryClient();
  const [forma, setForma] = useState<Forma | null>(null);
  const [band, setBand] = useState(false);
  const [xabar, setXabar] = useState<string | null>(null);
  const operatsiya = useRef<string | null>(null);

  const kod = (q.error as RekvizitXato | null)?.code;
  const yoq = rekvizitFunksiyaYoq(kod);
  const d = q.data;
  const r = d?.rekvizit ?? null;

  const boshla = () => {
    operatsiya.current = null; setXabar(null);
    setForma({ raqam: r?.raqam ?? '', raqamM: r?.raqam_manba ?? '', sana: r?.imzo_sana ?? '', sanaM: r?.sana_manba ?? '', it: r?.qogoz_itogo != null ? String(r.qogoz_itogo) : '',
      itD: r?.qogoz_itogo_daraja ?? 'ustamali', itM: r?.qogoz_itogo_manba ?? '', vs: r?.qogoz_vsego != null ? String(r.qogoz_vsego) : '', vsD: r?.qogoz_vsego_daraja ?? 'qqs_bilan',
      vsM: r?.qogoz_vsego_manba ?? '', skan: r?.skan_ref ?? '', skanM: r?.skan_manba ?? '', sabab: '' });
  };

  /** Faqat o'zgargan maydonlar yuboriladi; qiymat yozilsa manbasi ham ketadi. */
  const yig = (f: Forma): { maydonlar: Record<string, string | null>; xato?: string; almashdi: boolean } => {
    const m: Record<string, string | null> = {}; let almashdi = false;
    const tek = (a: string, b: string | null | undefined) => (a.trim() || null) !== (b ?? null);
    const qiymat = (kalit: string, manbaKalit: string, yangi: string, eski: string | null | undefined, manba: string, eskiManba: string | null | undefined) => {
      if (tek(yangi, eski)) { m[kalit] = yangi.trim() || null; if (eski) almashdi = true; }
      if (yangi.trim() && (tek(manba, eskiManba) || tek(yangi, eski))) m[manbaKalit] = manba.trim() || null;
    };
    qiymat('raqam', 'raqam_manba', f.raqam, r?.raqam, f.raqamM, r?.raqam_manba);
    qiymat('imzo_sana', 'sana_manba', f.sana, r?.imzo_sana, f.sanaM, r?.sana_manba);
    qiymat('skan_ref', 'skan_manba', f.skan, r?.skan_ref, f.skanM, r?.skan_manba);
    if (jamiYozadi) for (const [v, dd, mm, kV, kD, kM, eV, eD, eM] of [
      [f.it, f.itD, f.itM, 'qogoz_itogo', 'qogoz_itogo_daraja', 'qogoz_itogo_manba', r?.qogoz_itogo, r?.qogoz_itogo_daraja, r?.qogoz_itogo_manba],
      [f.vs, f.vsD, f.vsM, 'qogoz_vsego', 'qogoz_vsego_daraja', 'qogoz_vsego_manba', r?.qogoz_vsego, r?.qogoz_vsego_daraja, r?.qogoz_vsego_manba],
    ] as const) {
      const toza = v.trim() ? jamiMatniTozala(v) : null;
      if (v.trim() && toza == null) return { maydonlar: m, xato: 'QIYMAT_NOTOGRI', almashdi };
      const eskiS = eV == null ? null : String(eV);
      if ((toza ?? null) !== eskiS && !(toza != null && eskiS != null && Number(toza) === Number(eskiS))) { m[kV] = toza; if (eskiS != null) almashdi = true; }
      if (toza != null && (dd !== (eD ?? '') || mm.trim() !== (eM ?? '') || kV in m)) { m[kD] = dd || null; m[kM] = mm.trim() || null; }
    }
    return { maydonlar: m, almashdi };
  };

  const saqla = async () => {
    if (band || !forma || !kompaniyaId) return;
    const y = yig(forma);
    if (y.xato) { setXabar(rekvizitXabari(y.xato)); return; }
    if (Object.keys(y.maydonlar).length === 0) { setForma(null); return; }
    setBand(true); setXabar(null);
    operatsiya.current ??= crypto.randomUUID();
    const res = await aktRekvizitYoz({ kompaniyaId, aktId, kutilganVersiya: d?.versiya ?? 0, maydonlar: y.maydonlar, sabab: forma.sabab.trim() || null, operationId: operatsiya.current });
    setBand(false);
    if (res.ok) { setForma(null); operatsiya.current = null; await qc.invalidateQueries({ queryKey: ['aktRekvizit', kompaniyaId, aktId] }); return; }
    if (res.code === 'VERSIYA_ZIDDIYAT') { operatsiya.current = null; await qc.invalidateQueries({ queryKey: ['aktRekvizit', kompaniyaId, aktId] }); }
    setXabar(rekvizitXabari(res.code));
  };

  // Sana kiritilgan va manbasi yo'q -> saqlash o'chiq (manba so'raladi). Mavjud qiymat almashsa asos kerak.
  const y = forma ? yig(forma) : null;
  const manbaYetmaydi = !!forma && ((forma.raqam.trim() && !forma.raqamM.trim()) || (forma.sana.trim() && !forma.sanaM.trim()) || (forma.skan.trim() && !forma.skanM.trim())
    || (jamiYozadi && ((forma.it.trim() && !forma.itM.trim()) || (forma.vs.trim() && !forma.vsM.trim()))));
  const sababYetmaydi = !!y && y.almashdi && !forma?.sabab.trim();

  const Qiymat = ({ qiymat, manba }: { qiymat: string | null | undefined; manba: string | null | undefined }) => {
    if (!qiymat) return <span className="text-text-mute">—</span>;
    return <span><b>{qiymat}</b>{manba && <span className="ml-1 text-[11px] text-text-mute">({manba})</span>}</span>;
  };
  const maydon = (yorliq: string, id: string, qiym: string, set: (v: string) => void, manba: string, setManba: (v: string) => void, tur: 'text' | 'date' = 'text') => (
    <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
      <label className="flex flex-col gap-0.5"><span className="text-text-dim">{yorliq}</span>
        <input className="fz-input" type={tur} id={id} value={qiym} {...(tur === 'date' ? { max: bugunToshkent() } : { maxLength: 500 })} onChange={(e) => set(e.target.value)} data-testid={id} /></label>
      <label className="flex flex-col gap-0.5"><span className="text-text-dim">{t('Manba')}</span>
        <input className="fz-input" value={manba} maxLength={200} onChange={(e) => setManba(e.target.value)} data-testid={id + '-manba'}
          placeholder={t('masalan: imzolangan qog‘oz')} aria-required={!!qiym.trim()} /></label>
    </div>
  );

  return (
    <>
      {ochiq && q.isLoading && <span className="text-text-mute">{t('Yuklanmoqda…')}</span>}
      {ochiq && yoq && <p className="fz-note" role="status" data-testid="akt-rekvizit-yoq">{t('Imzolangan rekvizitlar serverda hali yoqilmagan: o‘zgartirib bo‘lmaydi.')}</p>}
      {ochiq && q.isError && !yoq && <p className="fz-note fz-note--danger" role="alert" data-testid="akt-rekvizit-xato">{kod === 'HTTP_403' ? rekvizitXabari(kod) : t('Rekvizitni o‘qib bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.')}</p>}
      {ochiq && d && (
        <div className="flex min-w-[15rem] flex-col gap-1 rounded border border-border p-2">
          <div><span className="text-text-dim">{t('Imzolangan raqam')}:</span> <Qiymat qiymat={r?.raqam} manba={r?.raqam_manba} />
            {!r?.raqam && d.akt_raqam && <span className="ml-1 text-[11px] text-text-mute">({t('aktda')}: {d.akt_raqam})</span>}</div>
          <div><span className="text-text-dim">{t('Imzo sanasi')}:</span>{' '}
            {r?.imzo_sana ? <Qiymat qiymat={r.imzo_sana} manba={r.sana_manba} /> : <span className="fz-chip fz-chip--warn" data-testid="akt-rekvizit-sanasiz">{t('Sanasiz')}</span>}</div>
          <div><span className="text-text-dim">{t('Skan')}:</span> <Qiymat qiymat={r?.skan_ref} manba={r?.skan_manba} /></div>
          <div><span className="text-text-dim">{t('Qog‘oz jami')}:</span>
            {d.qogoz.length === 0 ? <span className="ml-1 fz-chip fz-chip--warn">{t('kiritilmagan')}</span> : (
              <ul className="mt-0.5 flex flex-col gap-0.5" data-testid="akt-rekvizit-qogoz">
                {d.qogoz.map((x, i) => {
                  const far = num(x.farq);
                  return <li key={i} className="flex flex-wrap gap-x-2">
                    <b>{BELGI_NOMI[x.belgi] ?? x.belgi}</b> · {DARAJA_NOMI[x.daraja]?.() ?? x.daraja}: <span className="tabular-nums">{pulMatni(num(x.qogoz))}</span>
                    <span className="text-[11px] text-text-mute">({x.manba_tur === 'import' ? t('import') : x.manba ?? t('qo‘lda')})</span>
                    <span>{t('Tizim')}: <span className="tabular-nums">{num(x.tizim) == null ? t('hisoblanmadi') : pulMatni(num(x.tizim))}</span></span>
                    <span data-testid="akt-rekvizit-farq">{far == null ? t('Farq: hisoblab bo‘lmadi') : far === 0 ? t('Farq yo‘q') : <>{t('Farq')}: <span className="tabular-nums">{pulMatni(far)}</span></>}</span>
                  </li>;
                })}
              </ul>)}
            <p className="text-[11px] text-text-mute">{t('Farq faqat ko‘rsatiladi: na qog‘oz jami, na tizim summasi o‘zgaradi.')}</p></div>
          {!forma && !yozadi && <p className="m-0 text-[13px] text-text-dim" data-testid="akt-rekvizit-kim">{t('Rekvizitni buxgalter yozadi.')}</p>}
          {!forma && yozadi && (
            <div className="flex flex-col gap-0.5">
              <button type="button" className="fz-btn fz-btn--sm self-start" disabled={yoq} onClick={boshla} data-testid="akt-rekvizit-ozgartirish"
                aria-describedby={yoq ? 'akt-rekvizit-sabab' : undefined}>{t('O‘zgartirish')}</button>
              <span id="akt-rekvizit-sabab" className="text-[11px] text-text-mute">{t('Tasdiqlangan aktning rekvizitlarini o‘zgartirish egasi qarori bilan; akt summasi va qatorlari o‘zgarmaydi.')}</span>
            </div>)}
          {forma && (
            <form className="flex flex-col gap-1" data-testid="akt-rekvizit-forma" onSubmit={(e) => { e.preventDefault(); void saqla(); }}>
              {maydon(t('Imzolangan akt raqami'), 'rk-raqam', forma.raqam, (v) => setForma({ ...forma, raqam: v }), forma.raqamM, (v) => setForma({ ...forma, raqamM: v }))}
              {maydon(t('Imzo sanasi'), 'rk-sana', forma.sana, (v) => setForma({ ...forma, sana: v }), forma.sanaM, (v) => setForma({ ...forma, sanaM: v }), 'date')}
              {forma.sana && !forma.sanaM.trim() && <p className="text-warn" role="status" data-testid="rk-sana-manba-sorov">{t('Sana qayerdan olinganini yozing (masalan: imzolangan akt qog‘ozi).')}</p>}
              {!jamiYozadi && <p className="m-0 text-text-dim" data-testid="rk-jami-kim">{t('Qog‘oz jamini buxgalter yozadi.')}</p>}
              {jamiYozadi && (['it', 'vs'] as const).map((k) => (
                <div key={k} className="flex flex-col gap-1">
                  {maydon(k === 'it' ? t('Qog‘oz ИТОГО') : t('Qog‘oz ВСЕГО'), 'rk-' + k, forma[k], (v) => setForma({ ...forma, [k]: v }), forma[k === 'it' ? 'itM' : 'vsM'], (v) => setForma({ ...forma, [k === 'it' ? 'itM' : 'vsM']: v }))}
                  <label className="flex flex-col gap-0.5"><span className="text-text-dim">{t('Qog‘oz jami darajasi')}</span>
                    <select className="fz-input" value={forma[k === 'it' ? 'itD' : 'vsD']} onChange={(e) => setForma({ ...forma, [k === 'it' ? 'itD' : 'vsD']: e.target.value as RekvizitDaraja })} data-testid={'rk-' + k + '-daraja'}>
                      {DARAJALAR.map((x) => <option key={x} value={x}>{DARAJA_NOMI[x]()}</option>)}</select></label>
                </div>))}
              {maydon(t('Skan (fayl havolasi)'), 'rk-skan', forma.skan, (v) => setForma({ ...forma, skan: v }), forma.skanM, (v) => setForma({ ...forma, skanM: v }))}
              {y?.almashdi && <label className="flex flex-col gap-0.5"><span className="text-text-dim">{t('Almashtirish asosi')}</span>
                <input className="fz-input" value={forma.sabab} maxLength={500} onChange={(e) => setForma({ ...forma, sabab: e.target.value })} data-testid="rk-sabab" /></label>}
              {xabar && <p role="alert" className="fz-note fz-note--danger" data-testid="rk-xato">{xabar}</p>}
              <div className="flex gap-2">
                <button type="submit" className="fz-btn fz-btn--sm" disabled={band || yoq || !!manbaYetmaydi || sababYetmaydi || !y || Object.keys(y.maydonlar).length === 0} data-testid="rk-saqla">
                  {band ? t('Bajarilmoqda…') : t('Saqlash')}</button>
                <button type="button" className="fz-btn fz-btn--sm" disabled={band} onClick={() => { setForma(null); setXabar(null); }}>{t('Bekor')}</button>
              </div>
            </form>)}
        </div>)}
    </>
  );
}
