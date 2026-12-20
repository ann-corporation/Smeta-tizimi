/**
 * Ochiq saytdagi «Narxlar» bo'limi: bepul boshlash (bonus tokenlar), ixtiyoriy reja (so'z bilan), hujjat narxi namunalari va token paketlari.
 * Barcha raqam va matn — `narxlar.ts` (yagona manba, egasi tasdiqlagan joriy tarif). Bu fayl faqat ko'rinish.
 */
import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import type { EntryCopy } from './product-scope';
import { BEPUL, HUJJAT_NARXLARI, TOKEN_PAKETLARI, narxCopy as n, sonFormat } from './narxlar';
import { Reveal } from './intro/Reveal';
import { SinovIzoh } from '../sinov/SinovIzoh';

type Local = (s: EntryCopy) => string;

export function NarxlarBolimi({ local, actions }: { local: Local; actions: ReactNode }) {
  return <section id="entry-pricing" className="entry-section entry-pricing" aria-labelledby="entry-pricing-title">
    <div>
      <Reveal className="entry-section-head">
        <p className="entry-eyebrow"><i className="entry-rhomb" aria-hidden="true" />{local(n.eyebrow)}</p>
        <h2 id="entry-pricing-title">{local(n.title)}</h2>
        <p className="entry-section-description">{local(n.note)}</p>
        <p className="entry-section-description" data-testid="entry-reja-izoh">{local(n.reja)}</p>
        <SinovIzoh className="entry-section-description" />
      </Reveal>
      <h3 className="entry-narx-kichik">{local(n.bepulSarlavha)}</h3>
      <ul className="entry-price-points">{BEPUL.map(p => <li key={p[0]}><Check size={16} aria-hidden="true" />{local(p)}</li>)}</ul>
      <div className="entry-actions">{actions}</div>
    </div>
    <div className="entry-narx-karta" data-testid="entry-narx-karta">
      <h3 className="entry-narx-kichik">{local(n.hujjatSarlavha)}</h3>
      <ul className="entry-narx-royxat">{HUJJAT_NARXLARI.map(h => <li key={h.nom[0]}>
        <span><b>{local(h.nom)}</b><small>{local(h.izoh)}</small></span>
        <strong>{h.dan ? `${local(n.dan)} ` : '≈ '}{sonFormat(h.som)} <em>{local(n.som)}</em></strong>
      </li>)}</ul>
      <h3 className="entry-narx-kichik">{local(n.paketSarlavha)}</h3>
      <ul className="entry-narx-paketlar">{TOKEN_PAKETLARI.map(p => <li key={p.token}>
        <b>{sonFormat(p.token)} {local(n.token)}{p.bonus ? <i>{` +${p.bonus}%`}</i> : null}</b>
        <span>{sonFormat(p.som)} {local(n.som)}</span>
      </li>)}</ul>
      <p className="entry-narx-izoh">{local(n.paketIzoh)} {local(n.qqs)}</p>
    </div>
  </section>;
}
