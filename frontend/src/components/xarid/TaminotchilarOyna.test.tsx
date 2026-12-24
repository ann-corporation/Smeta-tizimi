import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { taminotchilarTekshir } from '../../api/t2-taminotchi';
import { TaminotchilarOyna } from './TaminotchilarOyna';
import { writeCommandPermission } from '../../../functions/_shared/write-command-policy';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const och = (javob: unknown) => {
  const f = vi.fn(async (_u: string, _i: RequestInit) => Response.json(javob)); vi.stubGlobal('fetch', f); const yangila = vi.fn(async () => undefined);
  render(<TaminotchilarOyna kompaniyaId={3} qatorlar={[{ id: 1, nom: 'Alfa', inn: null }]} yangila={yangila} yop={() => undefined} />); return { f, yangila };
};
const yoz = (nom: string, stir = '') => { fireEvent.change(screen.getByLabelText('Firma yoki do‘kon nomi'), { target: { value: nom } }); fireEvent.change(screen.getByLabelText('STIR (bilsangiz)'), { target: { value: stir } }); };
const tugma = () => screen.getByRole('button', { name: 'Ta’minotchi qo‘shish' }) as HTMLButtonElement;

it('faqat nom bilan qo‘shiladi; STIR xato bo‘lsa tugma yopiq', async () => {
  const { f, yangila } = och({ ok: true, id: 9, nom: 'Beta', mavjud: false, taminotchi: true });
  yoz('Beta', '12'); expect(tugma().disabled).toBe(true); yoz('Beta'); fireEvent.click(tugma());
  await waitFor(() => expect(yangila).toHaveBeenCalled()); expect(JSON.parse(String(f.mock.calls[0][1].body))).toMatchObject({ amal: 'taminotchi_qosh_v1', kompaniya_id: 3, nom: 'Beta', inn: null });
});
it('{ok:true} — qo‘shildi deb aytilmaydi', async () => { const { yangila } = och({ ok: true }); yoz('Beta'); fireEvent.click(tugma()); await screen.findByRole('alert'); expect(yangila).not.toHaveBeenCalled(); expect(taminotchilarTekshir({ ok: true })).toBeNull(); });
it('ruxsat: xarid yoki hujjat yozuvchisi; mavjud kontragent_saqla o‘zgarmagan', () => { expect(writeCommandPermission('taminotchi_qosh_v1')).toBe('procurement.write|document.write'); expect(writeCommandPermission('kontragent_saqla')).toBe('document.write'); });
