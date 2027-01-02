import { describe, expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import en from '../../../public/locales/en/common.json';
import hy from '../../../public/locales/hy/common.json';
import ru from '../../../public/locales/ru/common.json';
import CompanyStandingNotice from './CompanyStandingNotice.jsx';

const texts = hy.workspace.companyStanding;
const REASONS = ['SUSPENDED', 'DRAFT', 'PENDING', 'NEEDS_CHANGES', 'REJECTED'];

const waiting = (status, role = 'OWNER') => ({
  partner_id: 9,
  standing: 'NOT_APPROVED',
  verification_status: status,
  role,
});

function open(company) {
  return render(
    <MemoryRouter initialEntries={['/hy/partner']}>
      <Routes>
        <Route
          path="/:locale/partner"
          element={<CompanyStandingNotice company={company} />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

const applicationLink = () =>
  screen.queryByRole('link', { name: texts.openApplication });

describe('CompanyStandingNotice', () => {
  test.each([
    ['an active company', { standing: 'ACTIVE' }],
    ['no company', null],
  ])('says nothing for %s', (_, company) => {
    const { container } = open(company);
    expect(container).toBeEmptyDOMElement();
  });

  test.each([
    ['SUSPENDED', { standing: 'SUSPENDED', verification_status: 'APPROVED' }],
    ['DRAFT', waiting('DRAFT')],
    ['PENDING', waiting('PENDING')],
    ['NEEDS_CHANGES', waiting('NEEDS_CHANGES')],
    ['REJECTED', waiting('REJECTED')],
  ])('%s is announced with its own reason', (reason, company) => {
    open(company);
    const notice = screen.getByRole('status');
    expect(notice).toHaveTextContent(texts[reason].title);
    expect(notice).toHaveTextContent(texts[reason].text);
  });

  test('a suspension shows the reason to the one who was given it', () => {
    const suspended = {
      standing: 'SUSPENDED',
      verification_status: 'APPROVED',
    };
    const { unmount } = open({ ...suspended, suspension_reason: 'No address' });
    expect(screen.getByText('Պատճառը՝ No address')).toBeVisible();
    unmount();
    open({ ...suspended, suspension_reason: null });
    expect(screen.queryByText(/Պատճառը/)).not.toBeInTheDocument();
  });

  test.each(['DRAFT', 'PENDING', 'NEEDS_CHANGES', 'REJECTED'])(
    'the owner can open the application of this company that is %s',
    (status) => {
      open(waiting(status));
      expect(applicationLink()).toHaveAttribute(
        'href',
        '/hy/partner/apply?company=9',
      );
    },
  );

  test.each([
    ['its manager', waiting('PENDING', 'MANAGER')],
    ['its employee', waiting('PENDING', 'BOOKING_MANAGER')],
    [
      'the owner of a suspended company',
      {
        standing: 'SUSPENDED',
        verification_status: 'APPROVED',
        role: 'OWNER',
      },
    ],
  ])('%s is offered no application', (_, company) => {
    open(company);
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(applicationLink()).toBeNull();
  });

  test.each([
    ['hy', hy],
    ['en', en],
    ['ru', ru],
  ])('every reason reads differently in %s', (_, t) => {
    const titles = REASONS.map(
      (reason) => t.workspace.companyStanding[reason].title,
    );
    expect(new Set(titles).size).toBe(REASONS.length);
  });
});
