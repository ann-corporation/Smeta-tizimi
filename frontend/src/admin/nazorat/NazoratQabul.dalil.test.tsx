import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const ol = vi.hoisted(() => vi.fn());
vi.mock('../../api/t2-nazorat', async (asl) => ({ ...await asl<object>(), nazoratQabulOl: ol }));
import { NazoratQabul } from './NazoratQabul';

afterEach(() => { cleanup(); ol.mockReset(); });
const qator = (p: object) => ({ qator_id: 2, kod: '1', nom: 'Beton', birlik: 'м3', bolim: null, smeta_hajm: 1, oldingi_hajm: 0, joriy_hajm: 1, qoldiq_hajm: 0, aosr: [], aosr_hujjat: [{ taqdim_id: 5, nom: 'AOSR 1', holat: 'yuborilgan' }], lab: [], foto: [], chizma: [], ...p });
const och = async (p: object) => {
  ol.mockResolvedValue({ ok: true, natija: { ruxsat: { smeta: true, f2: true, fakt: true, lab: true }, akt_soni: 1, xulosa: { jami: 1 }, qatorlar: [qator(p)], murojaatlar: [] } });
  render(<MemoryRouter><NazoratQabul kompaniyaId={2} aloqaId={1} obyektId={7} obyektNom="Sintetik" beruvchiNom={null} ijrochiNom={null} /></MemoryRouter>);
  await screen.findAllByText('AOSR 1');
  return document.body.textContent!;
};
it('sxema va sertifikat ko‘rinadi; yuborilmagan fayl havolasiz va shunday deyiladi', async () => {
  const s = await och({
    sxema: [{ id: 1, nom: 'Poydevor', raqam: 'C-1', varaq: null, sana: '2026-06-01', olchov_soni: 4, chetda_soni: 1, fayl_bor: true, document_id: 901 }],
    sertifikat: [{ id: 2, material: 'Armatura', turi: 'sertifikat', raqam: '55', sana: '2026-05-01', bergan: 'Zavod', amal_gacha: null, natija: 'izohli', fayl_bor: true, document_id: null }],
  });
  expect(s).toContain('Ijro sxemasi № C-1 · dopuskdan chetda: 1');
  expect(s).toContain('Armatura: № 55, 01.05.2026 · izoh bilan qabul qilingan · fayli sizga yuborilmagan');
  expect(document.querySelector('a[href*="901"]')).toBeTruthy();
});
it('bo‘sh ro‘yxat — «yo‘q»; eski server (maydon yo‘q) — hech narsa deyilmaydi', async () => {
  expect(await och({ sxema: [], sertifikat: [] })).toMatch(/Ijro sxemasi yo‘q.*Material sifat hujjati yo‘q/);
  cleanup();
  expect(await och({})).not.toMatch(/Ijro sxemasi yo‘q|Material sifat hujjati yo‘q/);
});
