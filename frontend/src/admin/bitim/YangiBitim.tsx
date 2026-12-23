/**
 * YangiBitim.tsx — «Yangi bitim» (F7, E10): tur + nom + qarshi tomon (tizimda yo'q bo'lishi mumkin: «kutilmoqda» o'rni, havola/Telegram bilan chaqiriladi)
 * + obyektlar. Kompaniya biz tomondan yaratilmaydi. Hozircha superadmin eshigi orqasida (chaqiruvchi Bitimlar.tsx tekshiradi; server ham).
 * Pul/token yo'q. operation_id formaga kirganda bir marta olinadi — takror bosish bitta bitim beradi.
 */
import { useState } from 'react';
import { useT2ObyektlarRoyxati } from '../../api/t2-obyektlar-kesh';
import { bitimYoz, yangiOperatsiya } from '../../api/t2-bitim';
import { QARSHI_YORLIQ, TUR_NOMI, type BitimTuri } from '../../lib/bitim/bitim';
import { t } from '../../i18n/til';
import { GuruhliBandlar } from '../../umumiy/ui/GuruhliTbody';

const TURLAR: BitimTuri[] = ['yetkazib_berish', 'subpudrat', 'laboratoriya', 'pudrat', 'uk_topshirish'];

export function YangiBitim({ kompaniyaId, onYaratildi, onYopish }: { kompaniyaId: number; onYaratildi: (bitimId: number) => void; onYopish: () => void }) {
  const { obyektlar } = useT2ObyektlarRoyxati(kompaniyaId);
  const [turi, setTuri] = useState<BitimTuri>('yetkazib_berish');
  const [nom, setNom] = useState('');
  const [qarshi, setQarshi] = useState('');
  const [tanlangan, setTanlangan] = useState<number[]>([]);
  const [usul, setUsul] = useState<'havola' | 'telegram'>('havola');
  const [op] = useState(yangiOperatsiya);
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');
  const togri = nom.trim().length >= 2 && qarshi.trim().length >= 2;

  const yubor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!togri || band) return;
    setBand(true);
    const r = await bitimYoz<{ bitim_id: number }>({ amal: 'yangi', kompaniya_id: kompaniyaId, turi, nom: nom.trim(), qarshi_nom: qarshi.trim(), obyektlar: tanlangan, kirish_usuli: usul, operation_id: op });
    setBand(false);
    if (!r.ok) { setXato(r.error); return; }
    onYaratildi(r.natija.bitim_id);
  };

  return (
    <form className="fz-card" data-testid="yangi-bitim" onSubmit={(e) => void yubor(e)} style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      <h3 className="fz-card__title">{t('Yangi bitim')}</h3>
      <label>{t('Bitim turi')}{' '}
        <select value={turi} onChange={(e) => setTuri(e.target.value as BitimTuri)}>{TURLAR.map((x) => <option key={x} value={x}>{t(TUR_NOMI[x])}</option>)}</select>
      </label>
      <label>{t('Bitim nomi')}{' '}<input value={nom} maxLength={200} onChange={(e) => setNom(e.target.value)} placeholder={t('Masalan: Beton yetkazish №1')} /></label>
      <label>{t('Qarshi tomon')} ({t(QARSHI_YORLIQ[turi])}){' '}<input value={qarshi} maxLength={200} onChange={(e) => setQarshi(e.target.value)} placeholder={t('Tashkilot yoki odam nomi')} /></label>
      <fieldset style={{ border: 0, padding: 0 }}>
        <legend>{t('Obyektlar')}</legend>
        {obyektlar.length === 0 && <small>{t('Obyekt yo‘q — keyin qo‘shiladi.')}</small>}
        <GuruhliBandlar bandlar={obyektlar} obyektId={(o) => o.id} band={(o) => (
          <label key={o.id} style={{ display: 'block' }}>
            <input type="checkbox" checked={tanlangan.includes(o.id)} onChange={(e) => setTanlangan((a) => (e.target.checked ? [...a, o.id] : a.filter((x) => x !== o.id)))} /> {o.nom}
          </label>
        )} />
      </fieldset>
      <label>{t('Qarshi tomonni chaqirish')}{' '}
        <select value={usul} onChange={(e) => setUsul(e.target.value as 'havola' | 'telegram')}>
          <option value="havola">{t('Havola')}</option>
          <option value="telegram">{t('Telegram')}</option>
        </select>
      </label>
      {xato && <div role="alert">{xato}</div>}
      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
        <button type="submit" className="fz-btn fz-btn--primary" disabled={!togri || band}>{t('Bitim ochish')}</button>
        <button type="button" className="fz-btn" onClick={onYopish}>{t('Bekor')}</button>
      </div>
    </form>
  );
}
