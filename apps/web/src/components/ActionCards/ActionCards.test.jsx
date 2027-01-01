import { test, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Search } from 'lucide-react';
import ActionCards from './ActionCards.jsx';

test('ActionCards names the group, and makes each action one link with its hint', () => {
  render(
    <MemoryRouter>
      <ActionCards
        label="What next"
        actions={[
          {
            id: 'search',
            icon: Search,
            title: 'Find a place',
            hint: 'Stays and tours',
            href: '/hy/search',
          },
        ]}
      />
    </MemoryRouter>,
  );
  expect(
    within(screen.getByRole('navigation', { name: 'What next' })).getByRole(
      'link',
      { name: 'Find a place Stays and tours' },
    ),
  ).toHaveAttribute('href', '/hy/search');
});
