import { useMemo, useState } from 'react';
import { SaqlashPaneli } from '../../umumiy/ui/SaqlashPaneli';
import { CalendarPlus, Check, Wand2 } from 'lucide-react';
import { t } from '../../i18n/til';
import { yangiOperationId } from '../../api/supabase';
import { hrKalendarSaqla, hrTabelSaqla, type HrOy, type HrTatil, type HrXodimlarJavob } from '../../api/t2-hr';
import { TABEL_BELGILAR, TABEL_NOMI, bayramlarYil, ishKunlariK, tabelJamlari, tatildanTaklif, type TabelBelgi } from '../../lib/hr/hisob';
import { tahrirKunlar, tahrirQator, tahrirQoldi, tahrirYoz, type TabelTahrir } from '../../lib/hr/tabel-tahrir';
import { toast } from '../../umumiy/ui/Toast';
import { yozNatija, type Qayta } from './umumiy';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { FaqatKorish, Yozadi } from '../../umumiy/ui/FaqatKorish';
import { TabelHujjatTugma } from './HrHujjatPanel';
import { BayramEslatma, DavomatdanTugma, KunlikTabel, TabelKorishTugma } from './HrTabelQulay';

const HAFTA = ['', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];
const BELGI_RANG: Record<TabelBelgi, { rang: string; fon: string }> = {
  K: { rang: 'var(--ok)', fon: 'var(--ok-soft)' }, N: { rang: 'var(--danger)', fon: 'var(--danger-soft)' },
  O: { rang: 'var(--info)', fon: 'var(--info-soft)' }, B: { rang: 'var(--warn)', fon: 'var(--warn-soft)' }, D: { rang: 'var(--text-mute)', fon: 'var(--surface-2)' },
};
const TURI_NOMI: Record<string, string> = { ish: 'Ish', dam: 'Dam', bayram: 'Bayram' };
const TATIL_NOMI: Record<HrTatil['tur'], string> = { otpusk: 'Otpusk', otgul: 'Otgul', kasal: 'Kasal' };

export function HrTabel({ kid, oy, d, o, qayta }: { kid: number; oy: string; d: HrXodimlarJavob; o: HrOy; qayta: Qayta }) {
  const xodimlar = useMemo(() => d.xodimlar.filter((x) => x.hr_bor), [d.xodimlar]);
  const [tahrir, setTahrir] = useState<TabelTahrir>({});
  const [holatlar, setHolatlar] = useState<Record<number, 'qoralama' | 'tasdiqlangan'>>({});
  const yozadi = useRuxsat('hr.tabel.write');
  const [korinish, setKorinish] = useState<'kun' | 'oy'>(() => (typeof window !== 'undefined' && window.innerWidth < 640 ? 'kun' : 'oy'));
  const saqlangan = (id: number) => o.tabel.find((x) => x.kadr_id === id);
  const serverda = (id: number) => saqlangan(id)?.kunlar ?? {};
  const kunlari = (id: number) => tahrirKunlar(serverda(id), tahrir[id]);
  const grafikOf = (id: number): 5 | 6 => xodimlar.find((x) => x.kadr_id === id)?.grafik ?? 5;
  const turi = (sana: string, g: 5 | 6) => { const k = o.kunlar.find((x) => x.sana === sana); return k ? (g === 6 ? k.tur6 : k.tur5) : 'ish'; };

  const bos = (id: number, kun: number) => {
    if (saqlangan(id)?.yopiq) return;
    const joriy = kunlari(id)[String(kun)] as TabelBelgi | undefined;
    const i = joriy ? TABEL_BELGILAR.indexOf(joriy) : -1;
    const yangi = { ...kunlari(id) };
    if (i + 1 >= TABEL_BELGILAR.length) delete yangi[String(kun)]; else yangi[String(kun)] = TABEL_BELGILAR[i + 1];
    setTahrir((p) => tahrirYoz(p, id, serverda(id), yangi));
  };
  const qoy = (id: number, kun: number, belgi: string | null) => setTahrir((p) => {
    const yangi = tahrirKunlar(serverda(id), p[id]);
    if (belgi) yangi[String(kun)] = belgi; else delete yangi[String(kun)];
    return tahrirYoz(p, id, serverda(id), yangi);
  });
  const hammasiK = (id: number) => setTahrir((p) => tahrirYoz(p, id, serverda(id), { ...tahrirKunlar(serverda(id), p[id]), ...ishKunlariK(o.kunlar, grafikOf(id)) }));
  const tatildan = () => setTahrir((p) => {
    let n = p;
    for (const x of xodimlar) {
      if (saqlangan(x.kadr_id)?.yopiq) continue;
      const mavjud = tahrirKunlar(serverda(x.kadr_id), n[x.kadr_id]);
      const taklif = tatildanTaklif(o.tatillar, x.kadr_id, o.kunlar, grafikOf(x.kadr_id), mavjud);
      if (Object.keys(taklif).length) n = tahrirYoz(n, x.kadr_id, serverda(x.kadr_id), { ...mavjud, ...taklif });
    }
    return n;
  });
  const ozgargan = Object.keys(tahrir).length + Object.keys(holatlar).length;
  const saqla = async (tasdiq: boolean) => {
    const idlar = new Set([...Object.keys(tahrir).map(Number), ...Object.keys(holatlar).map(Number), ...(tasdiq ? xodimlar.map((x) => x.kadr_id) : [])]);
    const qatorlar = [...idlar].filter((id) => !saqlangan(id)?.yopiq).map((id) => ({
      // Faqat o'zgartirilgan kunlar (tasdiqlashda - hammasi) va ular ko'ringan qiymat: orada yozilgan davomat bosilmaydi. Holat faqat shu yerda tanlangan bo'lsa ketadi.
      ...tahrirQator(id, serverda(id), tahrir[id], tasdiq ? o.kunlar.map((k) => Number(k.sana.slice(8))) : undefined), ...(tasdiq ? { holat: 'tasdiqlangan' as const } : holatlar[id] ? { holat: holatlar[id] } : {}),
    }));
    if (!qatorlar.length) return false;
    const r = await hrTabelSaqla({ kompaniyaId: kid, oy, qatorlar, operationId: yangiOperationId() });
    const qoldi = r.ok ? r.otkazildi ?? [] : [];
    if (r.ok && r.code == null && qoldi.length) {
      const ism = (id: number) => xodimlar.find((x) => x.kadr_id === id)?.ism ?? t('{n}-raqamli xodim', { n: id });
      const zid = qoldi.filter((x) => x.sabab === 'ozgargan').map((x) => ism(x.kadr_id)); const boshqa = qoldi.filter((x) => x.sabab !== 'ozgargan').map((x) => ism(x.kadr_id));
      toast([t('{n} xodim saqlandi.', { n: r.saqlandi ?? qatorlar.length - qoldi.length }), zid.length ? t('Orada boshqa odam o‘zgartirgan: {kim}. Yangi belgilarni ko‘rib, qayta saqlang.', { kim: zid.join(', ') }) : '',
        boshqa.length ? t('Saqlanmadi (boshqa obyekt yoki brigadada, tasdiqlangan yoki ro‘yxatda yo‘q): {kim}.', { kim: boshqa.join(', ') }) : ''].filter(Boolean).join(' '), 'warn', undefined, 10000);
      setTahrir((p) => tahrirQoldi(p, qoldi)); setHolatlar({}); await qayta(); return false;
    }
    if (yozNatija(r, tasdiq ? 'Tabel tasdiqlandi' : 'Tabel saqlandi')) { setTahrir({}); setHolatlar({}); await qayta(); return true; }
    return false;
  };

  return (
    <div className="flex flex-col gap-3">
      <BayramEslatma kid={kid} oy={oy} o={o} qayta={qayta} />
      <div className="flex gap-1" role="group" aria-label={t('Ko‘rinish')}>
        {(['kun', 'oy'] as const).map((k) => <button key={k} type="button" aria-pressed={korinish === k} className={`fz-chip min-h-9 ${korinish === k ? 'fz-chip--accent' : ''}`} onClick={() => setKorinish(k)}>{k === 'kun' ? t('Kunlik') : t('Oylik jadval')}</button>)}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-text-mute">
        {TABEL_BELGILAR.map((b) => <span key={b} className="fz-chip" style={{ color: BELGI_RANG[b].rang }}>{b} — {t(TABEL_NOMI[b])}</span>)}
        <span>{t('Katakni bosing: bo‘sh → K → N → O → B → D → bo‘sh')}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!yozadi && <FaqatKorish />}
        {yozadi && <DavomatdanTugma kid={kid} oy={oy} d={d} mavjud={kunlari} onTaklif={(x) => setTahrir((p) => Object.entries(x).filter(([id]) => !saqlangan(Number(id))?.yopiq).reduce((n, [id, kun]) => tahrirYoz(n, Number(id), serverda(Number(id)), kun), p))} />}
        {yozadi && <button type="button" className="fz-btn" onClick={tatildan}><Wand2 size={14} /> {t('Tasdiqlangan tatildan to‘ldirish')}</button>}
        {yozadi && <button type="button" className="fz-btn" onClick={() => void saqla(true)}><Check size={14} /> {t('Tabelni tasdiqlash')}</button>}
        <TabelKorishTugma kid={kid} oy={oy} d={d} o={o} />
        <TabelHujjatTugma kid={kid} oy={oy} d={d} o={o} />
        <span className="text-[12px] text-text-mute">{t('Norma: 5 kunlik {a} kun / {b} soat; 6 kunlik {c} kun', { a: o.norma['5'].kun, b: o.norma['5'].soat, c: o.norma['6'].kun })}</span>
      </div>
      {korinish === 'kun' ? <KunlikTabel oy={oy} o={o} xodimlar={xodimlar} kunlari={kunlari} qoy={qoy} yopiqmi={(id) => !!saqlangan(id)?.yopiq} yozadi={yozadi} /> : (
      <div className="fz-table-wrap max-h-[64vh]">
        <table className="fz-table whitespace-nowrap">
          <thead><tr>
            <th className="sticky left-0 z-[2]" style={{ minWidth: 200 }}>{t('F.I.O')}</th>
            <th className="fz-c-num">K</th><th className="fz-c-num">N</th><th className="fz-c-num">O</th><th className="fz-c-num">B</th><th className="fz-c-num">D</th>
            {o.kunlar.map((k) => <th key={k.sana} className="text-center" style={{ padding: '0 2px', minWidth: 26, color: k.tur5 === 'ish' && k.tur6 === 'ish' ? undefined : 'var(--text-mute)' }} title={k.nom ?? t(TURI_NOMI[k.tur5])}>{Number(k.sana.slice(8))}<div className="text-[9px]">{t(HAFTA[k.hafta])}</div></th>)}
          </tr></thead>
          <tbody>
            {xodimlar.map((x) => {
              const kn = kunlari(x.kadr_id); const j = tabelJamlari(kn); const yopiq = !!saqlangan(x.kadr_id)?.yopiq;
              return (
                <tr key={x.kadr_id}>
                  <td className="sticky left-0 z-[1]" style={{ background: 'var(--surface)' }}>
                    <div className="flex items-center gap-2"><span className="truncate font-medium text-text">{x.ism}</span>
                      {yopiq ? <span className="fz-chip">{t('Yopiq')}</span> : <Yozadi kod="hr.tabel.write"><button type="button" className="fz-btn fz-btn--ghost" onClick={() => hammasiK(x.kadr_id)} title={t('Hamma ish kuniga K')}>{t('K⟶')}</button></Yozadi>}
                      {saqlangan(x.kadr_id)?.holat === 'tasdiqlangan' && <span className="fz-chip fz-chip--accent">{t('Tasdiq')}</span>}</div></td>
                  {TABEL_BELGILAR.map((b) => <td key={b} className="fz-c-num">{j[b]}</td>)}
                  {o.kunlar.map((k) => {
                    const kun = Number(k.sana.slice(8)); const b = kn[String(kun)] as TabelBelgi | undefined; const s = b ? BELGI_RANG[b] : null;
                    const ish = turi(k.sana, x.grafik ?? 5) === 'ish';
                    return (
                      <td key={k.sana} className="text-center" style={{ padding: 2 }}>
                        <button type="button" disabled={yopiq || !yozadi} onClick={() => bos(x.kadr_id, kun)} aria-label={t('{kun}-kun belgisi', { kun })}
                          className="mx-auto flex h-6 w-6 items-center justify-center rounded-sm border text-[11px] font-semibold"
                          style={{ color: s?.rang ?? 'var(--text-mute)', background: s?.fon ?? (ish ? 'transparent' : 'var(--surface-2)'), borderColor: s ? 'transparent' : 'var(--border)' }}>{b ?? (ish ? '·' : '')}</button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            {xodimlar.length === 0 && <tr><td colSpan={6 + o.kunlar.length} className="py-8 text-center text-text-dim">{t('Avval «Xodimlar» bo‘limida HR kartasini to‘ldiring.')}</td></tr>}
          </tbody>
        </table>
      </div>
      )}
      <SaqlashPaneli kalit="hr-tabel" soni={ozgargan} saqla={() => saqla(false)} bekor={() => { setTahrir({}); setHolatlar({}); }} />
    </div>
  );
}

export function HrKalendar({ kid, oy, d, o, qayta }: { kid: number; oy: string; d: HrXodimlarJavob; o: HrOy; qayta: Qayta }) {
  const [tahrir, setTahrir] = useState<Record<string, { tur: string; nom: string }>>({});
  const yozadi = useRuxsat('hr.write');
  const istisno = (sana: string) => tahrir[sana] ?? o.istisnolar.find((x) => x.sana === sana) ?? { tur: '', nom: '' };
  const [tatil, setTatil] = useState({ kadr: '', tur: 'otpusk' as HrTatil['tur'], dan: '', gacha: '', izoh: '' });
  const xodimlar = d.xodimlar.filter((x) => x.hr_bor);
  const nomi = (id: number) => d.xodimlar.find((x) => x.kadr_id === id)?.ism ?? `#${id}`;

  const saqla = async () => {
    const kunlar = Object.entries(tahrir).map(([sana, v]) => ({ sana, tur: (v.tur || null) as 'bayram' | 'dam' | 'ish' | null, nom: v.nom || null }));
    if (!kunlar.length) return false;
    const r = await hrKalendarSaqla({ kompaniyaId: kid, kunlar, operationId: yangiOperationId() });
    if (yozNatija(r, 'Kalendar saqlandi')) { setTahrir({}); await qayta(); return true; }
    return false;
  };
  const standart = async () => {
    const yil = Number(oy.slice(0, 4));
    const kunlar = bayramlarYil(yil).map((b) => ({ sana: b.sana, tur: 'bayram' as const, nom: b.nom }));
    const r = await hrKalendarSaqla({ kompaniyaId: kid, kunlar, operationId: yangiOperationId() });
    if (yozNatija(r, 'Standart bayramlar kalendarga yozildi')) await qayta();
  };
  const tatilQosh = async () => {
    const r = await hrKalendarSaqla({ kompaniyaId: kid, tatillar: [{ kadr_id: Number(tatil.kadr), tur: tatil.tur, dan: tatil.dan, gacha: tatil.gacha || tatil.dan, izoh: tatil.izoh || null }], operationId: yangiOperationId() });
    if (yozNatija(r, 'Tatil rejalandi')) { setTatil({ ...tatil, dan: '', gacha: '', izoh: '' }); await qayta(); }
  };
  const tatilHolat = async (x: HrTatil, holat: HrTatil['holat']) => {
    const r = await hrKalendarSaqla({ kompaniyaId: kid, tatillar: [{ id: x.id, kadr_id: x.kadr_id, tur: x.tur, dan: x.dan, gacha: x.gacha, holat, izoh: x.izoh }], operationId: yangiOperationId() });
    if (yozNatija(r, 'Tatil yangilandi')) await qayta();
  };

  return (
    <div className="flex flex-col gap-4">
      <BayramEslatma kid={kid} oy={oy} o={o} qayta={qayta} />
      <section className="rounded-md border border-border bg-surface p-3">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <h3 className="text-[14px] font-semibold text-text">{t('Ish kalendari')}</h3>
          <span className="text-[12px] text-text-mute">{t('Oylik norma: 5 kunlik {a} kun / {b} soat; 6 kunlik {c} kun / {e} soat', { a: o.norma['5'].kun, b: o.norma['5'].soat, c: o.norma['6'].kun, e: o.norma['6'].soat })}</span>
          {!yozadi && <FaqatKorish />}
          {yozadi && <button type="button" className="fz-btn" onClick={() => void standart()}><CalendarPlus size={14} /> {t('Standart bayramlarni qo‘shish ({yil})', { yil: oy.slice(0, 4) })}</button>}
        </div>
        <p className="mb-2 text-[12px] text-text-mute">{t('Bayramlar ma’lumot sifatida saqlanadi va tahrirlanadi. Hayit va hukumat qarori bilan ko‘chirilgan kunlarni qo‘lda belgilang (bayram / dam / ko‘chirilgan ish kuni).')}</p>
        <div className="fz-table-wrap max-h-[50vh]">
          <table className="fz-table whitespace-nowrap">
            <thead><tr><th>{t('Sana')}</th><th>{t('Hafta kuni')}</th><th>{t('5 kunlik')}</th><th>{t('6 kunlik')}</th><th>{t('Istisno')}</th><th>{t('Izoh')}</th></tr></thead>
            <tbody>
              {o.kunlar.map((k) => {
                const v = istisno(k.sana);
                return (
                  <tr key={k.sana} style={{ background: k.tur5 !== 'ish' && k.tur6 !== 'ish' ? 'var(--surface-2)' : undefined }}>
                    <td>{k.sana}</td><td>{t(HAFTA[k.hafta])}</td><td>{t(TURI_NOMI[k.tur5])}</td><td>{t(TURI_NOMI[k.tur6])}</td>
                    <td><select disabled={!yozadi} className="input h-7 px-1 text-[12px]" value={v.tur} aria-label={t('Istisno')} onChange={(e) => setTahrir((p) => ({ ...p, [k.sana]: { tur: e.target.value, nom: v.nom ?? '' } }))}>
                      <option value="">{t('— standart —')}</option><option value="bayram">{t('Bayram')}</option><option value="dam">{t('Dam')}</option><option value="ish">{t('Ish kuni')}</option></select></td>
                    <td><input disabled={!yozadi} className="input h-7 w-56 px-2 text-[12px]" value={v.nom ?? ''} aria-label={t('Izoh')} onChange={(e) => setTahrir((p) => ({ ...p, [k.sana]: { tur: v.tur, nom: e.target.value } }))} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-md border border-border bg-surface p-3">
        <h3 className="mb-2 text-[14px] font-semibold text-text">{t('Tatil va otgul rejasi')}</h3>
        {yozadi && <div className="mb-3 flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-[12px] text-text-mute">{t('Xodim')}
            <select className="input h-8 px-2 text-[13px]" value={tatil.kadr} onChange={(e) => setTatil({ ...tatil, kadr: e.target.value })}><option value="">{t('— xodim —')}</option>{xodimlar.map((x) => <option key={x.kadr_id} value={x.kadr_id}>{x.ism}</option>)}</select></label>
          <label className="flex flex-col gap-1 text-[12px] text-text-mute">{t('Turi')}
            <select className="input h-8 px-2 text-[13px]" value={tatil.tur} onChange={(e) => setTatil({ ...tatil, tur: e.target.value as HrTatil['tur'] })}>{(Object.keys(TATIL_NOMI) as HrTatil['tur'][]).map((k) => <option key={k} value={k}>{t(TATIL_NOMI[k])}</option>)}</select></label>
          <label className="flex flex-col gap-1 text-[12px] text-text-mute">{t('Dan')}<input type="date" className="input h-8 px-2 text-[13px]" value={tatil.dan} onChange={(e) => setTatil({ ...tatil, dan: e.target.value })} /></label>
          <label className="flex flex-col gap-1 text-[12px] text-text-mute">{t('Gacha')}<input type="date" className="input h-8 px-2 text-[13px]" value={tatil.gacha} onChange={(e) => setTatil({ ...tatil, gacha: e.target.value })} /></label>
          <label className="flex flex-col gap-1 text-[12px] text-text-mute">{t('Izoh')}<input className="input h-8 w-48 px-2 text-[13px]" value={tatil.izoh} onChange={(e) => setTatil({ ...tatil, izoh: e.target.value })} /></label>
          <button type="button" className="fz-btn fz-btn--primary" disabled={!tatil.kadr || !tatil.dan} onClick={() => void tatilQosh()}>{t('Rejalash')}</button>
        </div>}
        <div className="fz-table-wrap">
          <table className="fz-table whitespace-nowrap">
            <thead><tr><th>{t('Xodim')}</th><th>{t('Turi')}</th><th>{t('Dan')}</th><th>{t('Gacha')}</th><th>{t('Holat')}</th><th>{t('Izoh')}</th><th aria-label={t('Amal')} /></tr></thead>
            <tbody>
              {o.tatillar.map((x) => (
                <tr key={x.id}>
                  <td>{nomi(x.kadr_id)}</td><td>{t(TATIL_NOMI[x.tur])}</td><td>{x.dan}</td><td>{x.gacha}</td>
                  <td>{x.holat === 'tasdiqlangan' ? t('Tasdiqlangan') : t('Reja')}</td><td>{x.izoh ?? ''}</td>
                  <td className="flex gap-1">
                    {yozadi && x.holat !== 'tasdiqlangan' && <button type="button" className="fz-btn fz-btn--ghost" onClick={() => void tatilHolat(x, 'tasdiqlangan')}>{t('Tasdiqlash')}</button>}
                    {yozadi && <button type="button" className="fz-btn fz-btn--ghost" onClick={() => void tatilHolat(x, 'bekor')}>{t('Bekor qilish')}</button>}
                  </td>
                </tr>
              ))}
              {o.tatillar.length === 0 && <tr><td colSpan={7} className="py-4 text-center text-text-dim">{t('Bu oyda tatil rejalashtirilmagan.')}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <SaqlashPaneli kalit="hr-kalendar" soni={Object.keys(tahrir).length} saqla={saqla} bekor={() => setTahrir({})} />
    </div>
  );
}
