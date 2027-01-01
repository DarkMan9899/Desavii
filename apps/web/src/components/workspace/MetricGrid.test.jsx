import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MetricGrid from './MetricGrid.jsx';

describe('MetricGrid', () => {
  test('a number with a page behind it is a link to it; the others are plain', () => {
    render(
      <MemoryRouter>
        <MetricGrid
          metrics={[
            {
              id: 'users',
              label: 'Users',
              value: '62',
              href: '/hy/admin/users',
            },
            { id: 'share', label: 'Share', value: '15', detail: 'Out of 16' },
          ]}
        />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    const [link, ...others] = screen.getAllByRole('link');
    expect(others).toEqual([]);
    expect(link).toHaveAttribute('href', '/hy/admin/users');
    expect(link).toHaveTextContent('62');
    expect(screen.getByText('Out of 16')).toBeInTheDocument();
  });
});
