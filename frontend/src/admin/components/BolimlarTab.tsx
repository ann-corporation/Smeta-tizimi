/** Kompaniya sozlamalari -> «Bo‘limlar»: ro'yxat, qo'shish, nom, o'chirish, a'zolarni biriktirish, rahbar (egasi 08.12). Qoidalar bazada (RPC). */
import { useState } from 'react';
import { Building, Crown, Pencil, Plus, Trash2, UserMinus, UserPlus, Wand2 } from 'lucide-react';
import { azoBolimlari, bolimXato, useBolimBuyruqlar, useBolimlar, type Bolim, type BolimRoyxat } from '../../api/t2-bolim';
import { useKompaniyaAzolari } from '../../api/t2-men';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { t } from '../../i18n/til';

/** Joriy a'zoning o'z bo'limlari — profilda chiplar (bo'lim yo'q bo'lsa hech narsa chiqmaydi). */
export function MeningBolimlarim({ kompaniyaId }: { kompaniyaId: number }) {
  const q = useBolimlar(kompaniyaId);
  const men = (q.data?.bolimlar ?? []).filter((b) => b.men);
  if (!men.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1" aria-label={t('Bo‘limlarim')}>
      <span className="text-[12px] text-text-dim">{t('Bo‘limlarim')}:</span>
      {men.map((b) => <span key={b.id} className="fz-chip">{b.nom}{b.azolar.some((z) => z.rahbar && q.data?.azolik_id === z.azolik_id) ? ' · ' + t('rahbar') : ''}</span>)}
    </div>
  );
}

/** A'zolar jadvalidagi «Bo‘limlar» ustuni uchun. */
export function AzoBolimChiplari({ royxat, azolikId }: { royxat: BolimRoyxat | undefined; azolikId: number }) {
  const l = azoBolimlari(royxat, azolikId);
  if (!l.length) return <span className="text-text-mute">—</span>;
  return <span className="flex flex-wrap gap-1">{l.map((x) => <span key={x.nom} className="fz-chip">{x.rahbar ? '★ ' : ''}{x.nom}</span>)}</span>;
}

function BolimKarta({ b, kompaniyaId, boshqaruvchi }: { b: Bolim; kompaniyaId: number; boshqaruvchi: boolean }) {
  const cmd = useBolimBuyruqlar(kompaniyaId);
  const azolar = useKompaniyaAzolari(kompaniyaId);
  const [tahrir, setTahrir] = useState<string | null>(null);
  const [tanlov, setTanlov] = useState('');
  const bor = new Set(b.azolar.map((z) => z.azolik_id));
  const qoshiladi = (azolar.data ?? []).filter((a) => a.holat === 'faol' && !bor.has(a.azolik_id));
  const xato = [cmd.nom, cmd.ochir, cmd.azo].find((m) => m.isError)?.error as { code?: string } | undefined;
  const ochir = async () => {
    if (await tasdiqSora({ sarlavha: t('Bo‘limni o‘chirish'), matn: t('«{n}» bo‘limi o‘chirilsinmi? A‘zolar bog‘i olinadi; topshiriqlar tarixi saqlanadi.', { n: b.nom }), xavfli: true })) cmd.ochir.mutate(b.id);
  };
  return (
    <li className="fz-card p-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Building size={14} aria-hidden="true" className="text-accent" />
        {tahrir === null ? <span className="min-w-0 flex-1 font-medium text-text">{b.nom}{b.men && <span className="fz-chip ml-2">{t('Men shu bo‘limdaman')}</span>}</span> : (
          <span className="flex min-w-0 flex-1 items-center gap-1.5">
            <input className="input py-0.5 text-[13px]" value={tahrir} maxLength={80} aria-label={t('Bo‘lim nomi')} onChange={(e) => setTahrir(e.target.value)} />
            <button type="button" className="fz-btn fz-btn--primary fz-btn--sm" disabled={cmd.nom.isPending || tahrir.trim().length < 2}
              onClick={() => cmd.nom.mutate({ bolim_id: b.id, nom: tahrir }, { onSuccess: () => setTahrir(null) })}>{t('saqlash')}</button>
            <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" onClick={() => setTahrir(null)}>{t('bekor')}</button>
          </span>
        )}
        {boshqaruvchi && tahrir === null && (
          <span className="inline-flex gap-1">
            <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm fz-btn--icon" aria-label={t('Nomini o‘zgartirish')} title={t('Nomini o‘zgartirish')} onClick={() => setTahrir(b.nom)}><Pencil size={13} /></button>
            <button data-sorovli="" type="button" className="fz-btn fz-btn--ghost fz-btn--sm fz-btn--icon text-danger" aria-label={t('Bo‘limni o‘chirish')} title={t('Bo‘limni o‘chirish')} disabled={cmd.ochir.isPending} onClick={() => void ochir()}><Trash2 size={13} /></button>
          </span>
        )}
      </div>
      {b.azolar.length === 0 ? <p className="m-0 text-[12px] text-text-mute">{t('Bu bo‘limda hali a‘zo yo‘q')}</p> : (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {b.azolar.map((z) => (
            <li key={z.azolik_id} className="flex flex-wrap items-center gap-2 text-[13px]">
              <span className="min-w-0 flex-1 truncate">{z.rahbar && <Crown size={12} aria-hidden="true" className="mr-1 inline text-accent" />}{z.ism || z.login}{z.rahbar && <span className="fz-chip ml-2">{t('rahbar')}</span>}</span>
              {boshqaruvchi && (
                <span className="inline-flex gap-1">
                  <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" disabled={cmd.azo.isPending}
                    onClick={() => cmd.azo.mutate({ bolim_id: b.id, azolik_id: z.azolik_id, amal: z.rahbar ? 'rahbar_ol' : 'rahbar' })}>{z.rahbar ? t('Rahbarlikdan olish') : t('Rahbar qilish')}</button>
                  <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm fz-btn--icon text-danger" aria-label={t('Bo‘limdan chiqarish')} title={t('Bo‘limdan chiqarish')} disabled={cmd.azo.isPending}
                    onClick={() => cmd.azo.mutate({ bolim_id: b.id, azolik_id: z.azolik_id, amal: 'ol' })}><UserMinus size={13} /></button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {boshqaruvchi && qoshiladi.length > 0 && (
        <div className="flex items-center gap-1.5">
          <select className="input py-0.5 text-[12px]" value={tanlov} aria-label={t('A‘zo qo‘shish')} onChange={(e) => setTanlov(e.target.value)}>
            <option value="">{t('A‘zo tanlang…')}</option>
            {qoshiladi.map((a) => <option key={a.azolik_id} value={a.azolik_id}>{a.ism || a.login}</option>)}
          </select>
          <button type="button" className="fz-btn fz-btn--sm" disabled={!tanlov || cmd.azo.isPending}
            onClick={() => cmd.azo.mutate({ bolim_id: b.id, azolik_id: Number(tanlov), amal: 'qosh' }, { onSuccess: () => setTanlov('') })}><UserPlus size={13} /> {t('Qo‘shish')}</button>
        </div>
      )}
      {xato && <p role="alert" className="fz-note fz-note--danger m-0">{bolimXato(xato.code)}</p>}
    </li>
  );
}

export function BolimlarTab({ kompaniyaId }: { kompaniyaId: number }) {
  const q = useBolimlar(kompaniyaId);
  const cmd = useBolimBuyruqlar(kompaniyaId);
  const [nom, setNom] = useState('');
  const boshqaruvchi = !!q.data?.boshqaruvchi;
  const xato = [cmd.yarat, cmd.shablon].find((m) => m.isError)?.error as { code?: string } | undefined;
  return (
    <section className="fz-card" aria-label={t('Bo‘limlar')}>
      <div className="fz-card__head">
        <div>
          <h3 className="fz-card__title flex items-center gap-2"><Building size={15} className="text-accent" />{t('Bo‘limlar')}</h3>
          <p className="fz-card__sub">{t('Kompaniya tayyor shablondan bo‘limlar oladi; o‘zgartirishingiz mumkin. Har bir bo‘limning rahbari va topshiriqlari bor. Ruxsat hali ham lavozim orqali beriladi.')}</p>
        </div>
        {boshqaruvchi && <button type="button" className="fz-btn fz-btn--sm" disabled={cmd.shablon.isPending} onClick={() => cmd.shablon.mutate()}><Wand2 size={13} /> {t('Shablondan to‘ldirish')}</button>}
      </div>
      <div className="flex flex-col gap-3 p-4">
        {q.isLoading && <p className="m-0 text-[13px] text-text-dim">{t('yuklanmoqda…')}</p>}
        {q.isError && <p role="alert" className="fz-note fz-note--danger m-0">{t('Bo‘limlarni o‘qib bo‘lmadi.')}</p>}
        {q.data && q.data.bolimlar.length === 0 && <p className="m-0 text-[13px] text-text-mute">{t('Hali bo‘lim yo‘q')}</p>}
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {(q.data?.bolimlar ?? []).map((b) => <BolimKarta key={b.id} b={b} kompaniyaId={kompaniyaId} boshqaruvchi={boshqaruvchi} />)}
        </ul>
        {boshqaruvchi && (
          <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (nom.trim().length >= 2) cmd.yarat.mutate(nom.trim(), { onSuccess: () => setNom('') }); }}>
            <input className="input flex-1" value={nom} maxLength={80} placeholder={t('Yangi bo‘lim nomi')} aria-label={t('Yangi bo‘lim nomi')} onChange={(e) => setNom(e.target.value)} />
            <button type="submit" className="fz-btn fz-btn--primary" disabled={nom.trim().length < 2 || cmd.yarat.isPending}><Plus size={14} /> {t('Qo‘shish')}</button>
          </form>
        )}
        {xato && <p role="alert" className="fz-note fz-note--danger m-0">{bolimXato(xato.code)}</p>}
      </div>
    </section>
  );
}
