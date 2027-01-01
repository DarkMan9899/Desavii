import { describe, expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SectionNav from './SectionNav.jsx';
import TextLink from './TextLink.jsx';

describe('SectionNav', () => {
  test('links every page of the record and marks the one on screen', () => {
    render(
      <MemoryRouter>
        <SectionNav
          label="Pages"
          items={[
            { id: 'overview', label: 'Overview', href: '/en/partner/1' },
            { id: 'edit', label: 'Edit', href: '/en/partner/1/edit' },
          ]}
          current="edit"
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('navigation', { name: 'Pages' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Overview' })).not.toHaveAttribute(
      'aria-current',
    );
    const current = screen.getByRole('link', { name: 'Edit' });
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(current).toHaveAttribute('href', '/en/partner/1/edit');
  });
});

describe('TextLink', () => {
  test.each([
    ['a page of the site', '/en/partner', {}, null],
    ['a mail address', 'mailto:ana@example.com', {}, null],
    ['another site', 'https://example.com/', { isExternal: true }, '_blank'],
  ])('%s opens where it should', (_name, href, props, target) => {
    render(
      <MemoryRouter>
        <TextLink
          href={href}
          // eslint-disable-next-line react/jsx-props-no-spreading -- the case's own props
          {...props}
        >
          {href}
        </TextLink>
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: href });
    expect(link).toHaveAttribute('href', href);
    expect(link.getAttribute('target')).toBe(target);
  });
});
