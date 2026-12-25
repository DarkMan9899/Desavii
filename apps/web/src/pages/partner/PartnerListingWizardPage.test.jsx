import { describe, expect, test, vi } from 'vitest';
import { render } from '@testing-library/react';
import PartnerListingWizardPage from './PartnerListingWizardPage.jsx';
import { usePartnerContext } from '../../contexts/PartnerContext.jsx';

const wizardProps = vi.fn();
vi.mock('../../modules/listings/index.js', () => ({
  PartnerListingWizard: (props) => {
    wizardProps(props);
    return null;
  },
}));
vi.mock('../../contexts/PartnerContext.jsx', () => ({
  usePartnerContext: vi.fn(),
}));

const OWNED = { partner_id: 1, display_name: 'Owned Co', role: 'OWNER' };
const MANAGED = { partner_id: 2, display_name: 'Managed Co', role: 'MANAGER' };
const EMPLOYED = {
  partner_id: 3,
  display_name: 'Employer Co',
  role: 'BOOKING_MANAGER',
};

describe('PartnerListingWizardPage (Phase 1.5, multi-company)', () => {
  test('offers only companies where the user may create listings and preselects the active one', () => {
    usePartnerContext.mockReturnValue({
      partnerships: [OWNED, MANAGED, EMPLOYED],
      activePartnerId: 2,
    });
    render(<PartnerListingWizardPage />);

    const props = wizardProps.mock.calls.at(-1)[0];
    expect(props.partnerships.map((company) => company.partner_id)).toEqual([
      1, 2,
    ]);
    expect(props.defaultPartnerId).toBe(2);
  });

  test.each(['EDITOR', 'ANALYTICS_VIEWER', 'BOOKING_MANAGER'])(
    'an Employee membership (%s) is never a listing target (D24)',
    (role) => {
      usePartnerContext.mockReturnValue({
        partnerships: [OWNED, { ...EMPLOYED, role }],
        activePartnerId: 1,
      });
      render(<PartnerListingWizardPage />);

      const props = wizardProps.mock.calls.at(-1)[0];
      expect(props.partnerships).toEqual([OWNED]);
    },
  );
});
