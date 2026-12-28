/** Tabel qulayliklari: bayram eslatmasi, obyekt davomatidan to'ldirish, telefonda kunlik kiritish, T-13 bepul ko'rinishi. */
import { useState } from 'react';
import { CalendarPlus, Eye, HardHat } from 'lucide-react';
import { t } from '../../i18n/til';
import { yangiOperationId } from '../../api/supabase';
import { toast } from '../../umumiy/ui/Toast';
import { hrKalendarSaqla, type HrOy, type HrXodim, type HrXodimlarJavob } from '../../api/t2-hr';
import { davomatOl, funksiyaYoqmi, KOD_MATNI } from '../../api/t2-maydon';
import { imzoProfilOl } from '../../api/hujjat-imzo-manba';
import { HrKorish } from './HrKorish';
import { TABEL_BELGILAR, TABEL_NOMI } from '../../lib/hr/hisob';
import { davomatdanTabel, yetishmayotganBayramlar } from '../../lib/hr/zanjir';
import type { MDavomat } from '../../lib/quruvchi/maydon';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { yozNatija, type Qayta } from './umumiy';

/** Bir xodimning oylik kataklari (kun → belgi) va xodim bo'yicha takliflar. */
type Kataklar = Record<string, string>;
type Takliflar = Record<number, Kataklar>;

export function BayramEslatma({ kid, oy, o, qayta }: { kid: number; oy: string; o: HrOy; qayta: Qayta }) {
  const yozadi = useRuxsat('hr.write');
  const [band, setBand] = useState(false);
  const yoq = yetishmayotganBayramlar(oy, o.kunlar, o.istisnolar ?? []);
  if (!yoq.length) return null;
  const qosh = async () => {
    setBand(true);
    const r = await hrKalendarSaqla({ kompaniyaId: kid, kunlar: yoq.map((b) => ({ sana: b.sana, tur: 'bayram' as const, nom: b.nom })), operationId: yangiOperationId() });
    setBand(false);
    if (yozNatija(r, 'Standart bayramlar kalendarga yozildi')) await qayta();
  };
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-border p-2 text-[13px]" style={{ background: 'var(--warn-soft)' }} data-testid="bayram-eslatma">
      <span className="flex-1">{t('Bayram kalendarda belgilanmagan, norma ortiqcha chiqyapti:')} <b>{yoq.map((b) => `${b.sana.slice(8)}.${b.sana.slice(5, 7)} ${b.nom}`).join(', ')}</b></span>
      {yozadi && <button type="button" className="fz-btn fz-btn--primary min-h-11" disabled={band} onClick={() => void qosh()}><CalendarPlus size={14} /> {t('Dam kuni qilish')}</button>}
    </div>
  );
}

/** Barcha obyektlar davomatini o'qib, bo'sh kataklarni to'ldiradi (saqlanmaguncha bazaga yozilmaydi). */
export function DavomatdanTugma({ kid, oy, d, mavjud, onTaklif }: {
  kid: number; oy: string; d: HrXodimlarJavob; mavjud: (kadrId: number) => Kataklar; onTaklif: (x: Takliflar) => void;
}) {
  const [band, setBand] = useState(false);
  const bos = async () => {
    setBand(true);
    const [y, m] = oy.split('-').map(Number);
    const oxir = `${oy}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
    const hammasi: MDavomat[] = [];
    let xato = '';
    for (const o of d.obyektlar) {
      const r = await davomatOl(kid, o.id, `${oy}-01`, oxir);
      if (r.ok) hammasi.push(...r.qatorlar);
      else { xato = KOD_MATNI[r.code] ?? r.xato ?? r.code; if (funksiyaYoqmi(r)) break; }
    }
    setBand(false);
    const hrIdlar = new Set(d.xodimlar.filter((x) => x.hr_bor).map((x) => x.kadr_id));
    const taklif = davomatdanTabel(hammasi.filter((q) => hrIdlar.has(q.kadr_id)), oy, mavjud);
    const soni = Object.keys(taklif).length;
    if (soni) { onTaklif(taklif); toast(t('{n} xodim tabeli obyekt yozuvlaridan to‘ldirildi. Tekshirib saqlang.', { n: soni }), 'ok'); }
    else toast(xato ? t(xato) : t('Obyekt tabelida yangi yozuv topilmadi.'), 'warn');
  };
  return <button type="button" className="fz-btn fz-btn--primary min-h-11" disabled={band || d.obyektlar.length === 0} onClick={() => void bos()}><HardHat size={14} /> {t('Obyekt tabelidan to‘ldirish')}</button>;
}

/** Telefon uchun: bitta kun, har xodimga katta tugmalar. */
export function KunlikTabel({ oy, o, xodimlar, kunlari, qoy, yopiqmi, yozadi }: {
  oy: string; o: HrOy; xodimlar: HrXodim[]; kunlari: (id: number) => Kataklar;
  qoy: (id: number, kun: number, belgi: string | null) => void; yopiqmi: (id: number) => boolean; yozadi: boolean;
}) {
  const bugun = new Date();
  const buOy = `${bugun.getFullYear()}-${String(bugun.getMonth() + 1).padStart(2, '0')}` === oy;
  const [kun, setKun] = useState(buOy ? bugun.getDate() : 1);
  const k = o.kunlar.find((x) => Number(x.sana.slice(8)) === kun);
  const hammasi = () => { for (const x of xodimlar) if (!yopiqmi(x.kadr_id) && !kunlari(x.kadr_id)[String(kun)]) qoy(x.kadr_id, kun, 'K'); };
  return (
    <div className="flex flex-col gap-2" data-testid="kunlik-tabel">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="fz-btn min-h-11 min-w-11" disabled={kun <= 1} onClick={() => setKun(kun - 1)} aria-label={t('Oldingi kun')}>‹</button>
        <b className="min-w-[92px] text-center text-[15px] text-text">{`${String(kun).padStart(2, '0')}.${oy.slice(5)}`}</b>
        <button type="button" className="fz-btn min-h-11 min-w-11" disabled={kun >= o.kunlar.length} onClick={() => setKun(kun + 1)} aria-label={t('Keyingi kun')}>›</button>
        {k && k.tur5 !== 'ish' && <span className="fz-chip">{k.tur5 === 'bayram' ? k.nom ?? t('Bayram') : t('Dam')}</span>}
        {yozadi && <button type="button" className="fz-btn fz-btn--primary ml-auto min-h-11" onClick={hammasi}>{t('Hammaga K')}</button>}
      </div>
      {xodimlar.map((x) => {
        const b = kunlari(x.kadr_id)[String(kun)];
        return (
          <div key={x.kadr_id} className="rounded-md border border-border bg-surface p-2">
            <div className="mb-1 text-[13px] font-medium text-text">{x.ism}{x.lavozim ? <span className="text-text-mute"> · {x.lavozim}</span> : null}</div>
            <div className="grid grid-cols-5 gap-1">
              {TABEL_BELGILAR.map((s) => (
                <button key={s} type="button" disabled={!yozadi || yopiqmi(x.kadr_id)} aria-pressed={b === s} title={t(TABEL_NOMI[s])}
                  onClick={() => qoy(x.kadr_id, kun, b === s ? null : s)} className={`fz-btn min-h-11 justify-center text-[14px] font-semibold ${b === s ? 'fz-btn--primary' : ''}`}>{s}</button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TabelKorishTugma({ kid, oy, d, o }: { kid: number; oy: string; d: HrXodimlarJavob; o: HrOy }) {
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [band, setBand] = useState(false);
  const korish = async (yarim = false) => {
    setBand(true);
    try {
      const [{ tabelYoz }, { t13Yoz }, profil] = await Promise.all([import('../../lib/hr/hujjat/yoz'), import('../../lib/hr/hujjat/t13'), imzoProfilOl(kid).catch(() => null)]);
      const kirish = {
        kompaniyaNom: profil?.toliq_nom?.trim() || profil?.nom?.trim() || null, rahbar: profil?.rahbar?.trim() || null, rahbarLavozim: profil?.rahbar_lavozimi?.trim() || null,
        oy, kunlar: o.kunlar, xodimlar: d.xodimlar.filter((e) => e.hr_bor).map((e) => ({ kadr_id: e.kadr_id, ism: e.ism, lavozim: e.lavozim })), tabel: o.tabel,
      };
      setBytes(yarim ? t13Yoz(kirish) : tabelYoz(kirish).bytes);
    } catch { toast(t('Hujjatni ko‘rsatib bo‘lmadi.'), 'danger'); } finally { setBand(false); }
  };
  return (
    <>
      <button type="button" className="fz-btn min-h-11" disabled={band} onClick={() => void korish()}><Eye size={14} /> {t('Tabelni ko‘rish (T-13)')}</button>
      <button type="button" className="fz-btn min-h-11" disabled={band} onClick={() => void korish(true)}>{t('Yarim oylik ko‘rinish (namuna)')}</button>
      {bytes && <HrKorish bytes={bytes} sarlavha={`${t('Tabel')} · ${oy}`} onClose={() => setBytes(null)} />}
    </>
  );
}
