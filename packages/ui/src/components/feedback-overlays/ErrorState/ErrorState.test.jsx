import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ErrorState from './ErrorState.jsx';

describe('ErrorState', () => {
  test('is announced and offers another try', async () => {
    const onRetry = vi.fn();
    render(<ErrorState title="Failed" retryLabel="Again" onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Failed');
    await userEvent.click(screen.getByRole('button', { name: 'Again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  test('its heading has the level of the place it stands in, 3 by default', () => {
    const { rerender } = render(<ErrorState title="Failed" />);
    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument();
    rerender(<ErrorState title="Failed" headingLevel={2} />);
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();
  });
});
