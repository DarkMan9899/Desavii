import { describe, test, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PageHeader from './PageHeader.jsx';

const renderHeader = (header) => render(<MemoryRouter>{header}</MemoryRouter>);

describe('PageHeader', () => {
  test('is the page’s one main heading, alone when nothing else is given', () => {
    const { container } = renderHeader(<PageHeader title="Users" />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Users' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(container.querySelector('p')).toBeNull();
  });

  test('shows what the page is for, the way to it and what can be done', () => {
    renderHeader(
      <PageHeader
        title="Users"
        summary="Everyone with an account"
        breadcrumbs={[
          { label: 'Dashboard', href: '/hy/admin' },
          { label: 'Users', href: '/hy/admin/users' },
        ]}
        actions={<button type="button">Add</button>}
      />,
    );
    expect(screen.getByText('Everyone with an account')).toBeInTheDocument();
    expect(
      within(screen.getByRole('navigation')).getByRole('link', {
        name: 'Dashboard',
      }),
    ).toHaveAttribute('href', '/hy/admin');
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
  });
});
