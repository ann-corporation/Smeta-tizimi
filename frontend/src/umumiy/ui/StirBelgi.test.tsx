import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StirBelgi } from './StirBelgi';

describe('StirBelgi', () => {
  it('tasdiqlangan — belgi chiqadi', () => {
    render(<StirBelgi holat="tasdiqlangan" />);
    expect(screen.getByTestId('stir-belgi').textContent).toContain('✓');
  });
  it('ro‘yxatda tasdiqlanmagan/kutilmoqda/rad — belgi YO‘Q; profilda (hammasi) — holat matni', () => {
    for (const h of ['tasdiqlanmagan', 'kutilmoqda', 'rad']) {
      const { unmount } = render(<StirBelgi holat={h} />);
      expect(screen.queryByTestId('stir-belgi')).toBeNull();
      unmount();
    }
    render(<StirBelgi holat="kutilmoqda" hammasi />);
    expect(screen.getByTestId('stir-belgi').textContent).toBe('STIR tekshirilmoqda');
  });
  it('noma‘lum/yo‘q holat — hech narsa', () => {
    const { container } = render(<StirBelgi holat={undefined} />);
    expect(container.innerHTML).toBe('');
  });
});
