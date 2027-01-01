import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const m = vi.hoisted(() => ({ rol: 'pto' as string | undefined, superadmin: false }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 2, nom: 'Sinov', rol: m.rol }, superadmin: m.superadmin }) }));
import { FaqatBoshqaruv } from './FaqatBoshqaruv';
import HisobKitob from './HisobKitob';
import { QkKutayotgan } from './QoshimchaKelishuv';
import type { HisobKitob as Hk, Versiya } from './api';

afterEach(cleanup);
const kir = (rol: string | undefined, superadmin = false) => { m.rol = rol; m.superadmin = superadmin; };
const hk = { tomon: 'bp', tolangan: 0, tolov_sabab: null, qk: null, bp_xarajat: null, shartlar: null,
  aktlar: [{ id: 5, oy: '2026-12-01', raqam: '1', holat: 'qabul', taqdim_id: 1, jami_qqs_siz: 100, jami_qqs_bilan: 112, qaror_izoh: null, muddat: '2027-01-10' }] } as unknown as Hk;
const v = { raqam: 2, holat: 'yuborilgan', kim_tomon: 'sp', param: {}, qatorlar: [], izoh: null } as unknown as Versiya;

describe('subpudrat tugmalari: server rad etadigan rolga ko‘rsatilmaydi', () => {
  it('prorab tugma o‘rniga kim bajarishini ko‘radi; PTO va superadmin — tugmani', () => {
    kir('prorab'); const { rerender, container } = render(<FaqatBoshqaruv><button>Qabul</button></FaqatBoshqaruv>);
    expect(screen.queryByRole('button')).toBeNull(); expect(container.textContent).toContain('PTO bajaradi');
    rerender(<FaqatBoshqaruv jim><button>Qabul</button></FaqatBoshqaruv>); expect(container.textContent).toBe('');
    cleanup(); kir('pto'); render(<FaqatBoshqaruv><button>Qabul</button></FaqatBoshqaruv>); expect(screen.getByRole('button')).toBeTruthy();
    cleanup(); kir('prorab', true); render(<FaqatBoshqaruv><button>Qabul</button></FaqatBoshqaruv>); expect(screen.getByRole('button')).toBeTruthy();
  });
  it('to‘lov muddatini prorab o‘zgartirmaydi, sanani ko‘radi', () => {
    const j = { ajratilgan: 200, yuborilgan: 112, qabul: 112, tolangan: 0, qarz: 112 };
    kir('prorab'); let r = render(<HisobKitob kid={2} qamrovId={1} hk={hk} jarayon={j} yangila={() => {}} />);
    expect(r.container.querySelector('input[type=date]')).toBeNull(); expect(r.container.textContent).toContain('2027');
    cleanup(); kir('pto'); r = render(<HisobKitob kid={2} qamrovId={1} hk={hk} jarayon={j} yangila={() => {}} />);
    expect(r.container.querySelector('input[type=date]')).not.toBeNull();
  });
  it('qo‘shimcha kelishuvga javobni prorab bera olmaydi', () => {
    const el = <QkKutayotgan kid={2} qamrovId={1} joriy={{ ...v, raqam: 1 }} taklif={v} usul="birlik" qqs={12} tomon="bp" yangila={() => {}} />;
    kir('prorab'); render(el); expect(screen.queryAllByRole('button')).toHaveLength(0);
    cleanup(); kir('pto'); render(el); expect(screen.queryAllByRole('button')).toHaveLength(2);
  });
});
