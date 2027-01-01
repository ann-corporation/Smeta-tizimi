import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { PublicEntry } from './PublicEntry';
import { BONUS_TOKEN, HUJJAT_NARXLARI, TOKEN_PAKETLARI, TOKEN_SOM, bonusF2Soni, narxCopy } from './narxlar';
import { SINOV_TOKEN } from '../../admin/components/SinovBoshlash';
import { tilQoy } from '../../i18n/til';

beforeEach(() => tilQoy('uz'));
afterEach(() => { cleanup(); tilQoy('uz'); });

describe('Ochiq sayt: Narxlar bo‘limi', () => {
  it('saytdagi bonus ilovadagi sinov tokeni bilan bir xil (avval saytda 300, ilovada 1000 edi)', () => {
    expect(BONUS_TOKEN).toBe(SINOV_TOKEN);
    expect(bonusF2Soni()).toBeGreaterThanOrEqual(1);
  });

  it('paket narxlari izchil: 1 token narxi paket narxidan oshmaydi, bonusli paket arzonroq', () => {
    for (const p of TOKEN_PAKETLARI) expect(p.som / p.token).toBeLessThanOrEqual(TOKEN_SOM);
    for (const p of TOKEN_PAKETLARI.filter((x) => x.bonus)) expect(p.som / p.token).toBeLessThan(TOKEN_SOM);
  });

  it('bepul boshlash, ixtiyoriy reja (so‘z bilan), hujjat narxlari va paketlar ochiq ko‘rinadi', () => {
    render(<PublicEntry onChooseAuth={vi.fn()}>Form</PublicEntry>);
    const bolim = document.getElementById('entry-pricing')!;
    expect(screen.getByRole('heading', { name: narxCopy.title[0] })).toBeTruthy();
    for (const h of HUJJAT_NARXLARI) expect(bolim.textContent).toContain(h.nom[0]);
    expect(screen.getByTestId('entry-narx-karta').querySelectorAll('.entry-narx-paketlar li').length).toBe(TOKEN_PAKETLARI.length);
    expect(bolim.textContent).toMatch(/29\s900/);
    expect(bolim.textContent).toContain('QQS siz');
    const reja = screen.getByTestId('entry-reja-izoh').textContent!;
    expect(reja).toMatch(/oylik yoki yillik reja/);
    expect(reja).toMatch(/5 soatlik va haftalik/);
    expect(reja).toMatch(/qo‘shimcha tokenlarni alohida/);
    expect(reja).not.toMatch(/\d\s*(so‘m|USD|\$)/);   // reja narxi/chegarasi saytda qotirilmaydi (pultdan o‘zgaradi)
    expect(bolim.textContent).not.toMatch(/Obuna yo‘q/);
    // Smeta importi bepul (ilova token yechmaydi) — narx ro'yxatida emas, «Bepul» ro'yxatida
    expect(bolim.textContent).toContain('Excel smetani yuklash');
    expect(bolim.textContent).not.toMatch(/7\s150/);
    expect(document.body.textContent).not.toMatch(/300 token/);
    expect(document.body.textContent).toMatch(/Bepul: 1\s000 token, telefon tasdiqlangach/);   // bonus sharti yashirilmaydi
    expect(bolim.textContent).toMatch(/telefoningizni tasdiqlasangiz/);
    expect(screen.getAllByRole('link', { name: narxCopy.eyebrow[0] })[0].getAttribute('href')).toBe('#entry-pricing');
  });

  it.each(['ru', 'en'] as const)('%s da tarjima qilinadi', (lang) => {
    tilQoy(lang); const i = lang === 'ru' ? 1 : 2;
    render(<PublicEntry onChooseAuth={vi.fn()}>Form</PublicEntry>);
    expect(screen.getByRole('heading', { name: narxCopy.title[i] })).toBeTruthy();
    expect(document.getElementById('entry-pricing')!.textContent).toContain(HUJJAT_NARXLARI[0].nom[i]);
  });
});
