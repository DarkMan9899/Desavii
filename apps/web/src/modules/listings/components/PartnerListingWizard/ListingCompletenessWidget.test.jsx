import { describe, test, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import i18n from 'i18next';
import ListingCompletenessWidget from './ListingCompletenessWidget.jsx';
import { WIZARD_STEPS } from './wizardSteps.js';

const t = (key, options) => i18n.t(key, options);

const CITY_ISSUE = {
  field: 'location.cityId',
  issue: 'CITY_REQUIRED',
  section: 'location',
};
const POLICY_ISSUE = {
  field: 'policyValues.check_in_time',
  issue: 'REQUIRED_POLICY_MISSING',
  section: 'policies',
};

function readiness(overrides = {}) {
  return {
    isLoaded: true,
    isReady: false,
    percentComplete: 77,
    requiredTotal: 9,
    requiredPassed: 7,
    requiresPublicationPeriod: true,
    sections: [
      { section: 'basicInfo', required_total: 1, required_passed: 1 },
      { section: 'location', required_total: 2, required_passed: 1 },
      { section: 'media', required_total: 1, required_passed: 1 },
      { section: 'booking', required_total: 2, required_passed: 2 },
      { section: 'policies', required_total: 3, required_passed: 2 },
    ],
    issues: [CITY_ISSUE, POLICY_ISSUE],
    issuesByStepId: { location: [CITY_ISSUE], policies: [POLICY_ISSUE] },
    recommendations: [
      {
        code: 'ADD_MORE_PHOTOS',
        field: 'media.moreImages',
        section: 'media',
        params: { count: 5 },
      },
    ],
    ...overrides,
  };
}

function renderWidget(props = {}) {
  const handlers = { onFixIssue: vi.fn(), onOpenStep: vi.fn() };
  render(
    <MemoryRouter>
      <ListingCompletenessWidget
        readiness={readiness()}
        steps={WIZARD_STEPS}
        // eslint-disable-next-line react/jsx-props-no-spreading -- per-test overrides
        {...handlers}
        // eslint-disable-next-line react/jsx-props-no-spreading -- per-test overrides
        {...props}
      />
    </MemoryRouter>,
  );
  return handlers;
}

describe('ListingCompletenessWidget (Phase A1 readiness checklist)', () => {
  test('shows a loading state until the server read arrives', () => {
    renderWidget({ readiness: readiness({ isLoaded: false }) });
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  test('states how many required items remain and the required-rule count', () => {
    renderWidget();
    expect(
      screen.getByText(
        t('partner.listingWizard.readiness.remaining', { count: 2 }),
      ),
    ).toBeInTheDocument();
    const meter = screen.getByRole('progressbar', {
      name: t('partner.listingWizard.readiness.title'),
    });
    expect(meter).toHaveAttribute('aria-valuenow', '77');
    expect(meter).toHaveAttribute(
      'aria-valuetext',
      t('partner.listingWizard.readiness.rulesMet', { passed: 7, total: 9 }),
    );
  });

  test('groups blocking items under the step that fixes them, with the field label', () => {
    renderWidget();
    const blocking = screen
      .getByRole('heading', {
        name: t('partner.listingWizard.readiness.blockingTitle'),
      })
      .closest('div');
    expect(
      within(blocking).getByText(t('partner.listingWizard.steps.location')),
    ).toBeInTheDocument();
    expect(
      within(blocking).getByText(t('apiErrors.issues.CITY_REQUIRED')),
    ).toBeInTheDocument();
    // A policy issue names the policy itself, never the raw path.
    expect(
      within(blocking).getByText(
        `${t('partner.listingWizard.policies.check_in_time')}:`,
        { exact: false },
      ),
    ).toBeInTheDocument();
    expect(blocking).not.toHaveTextContent('policyValues.');
  });

  test('offers the first blocking item as the next action', async () => {
    const user = userEvent.setup();
    const { onFixIssue } = renderWidget();
    await user.click(
      screen.getByRole('button', {
        name: t('partner.listingWizard.readiness.fixIn', {
          label: t('partner.listingWizard.steps.location'),
        }),
      }),
    );
    expect(onFixIssue).toHaveBeenCalledWith(CITY_ISSUE);
  });

  test('each Fix button names the step and the issue for assistive tech', async () => {
    const user = userEvent.setup();
    const { onFixIssue } = renderWidget();
    await user.click(
      screen.getByRole('button', {
        name: t('partner.listingWizard.readiness.fixIssueLabel', {
          label: t('partner.listingWizard.steps.policies'),
          issue: `${t('partner.listingWizard.policies.check_in_time')}: ${t(
            'apiErrors.issues.REQUIRED_POLICY_MISSING',
          )}`,
        }),
      }),
    );
    expect(onFixIssue).toHaveBeenCalledWith(POLICY_ISSUE);
  });

  test('lists fully met sections as complete', () => {
    renderWidget();
    const complete = screen
      .getByRole('heading', {
        name: t('partner.listingWizard.readiness.completeTitle'),
      })
      .closest('div');
    expect(within(complete).getAllByRole('listitem')).toHaveLength(3);
    expect(
      within(complete).queryByText(t('partner.listingWizard.steps.location')),
    ).toBeNull();
  });

  test('keeps optional suggestions apart, non-blocking, with a way to the step', async () => {
    const user = userEvent.setup();
    const { onOpenStep } = renderWidget();
    expect(
      screen.getByText(t('partner.listingWizard.readiness.optionalNote')),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        t('partner.listingWizard.readiness.recommendations.ADD_MORE_PHOTOS', {
          count: 5,
        }),
      ),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', {
        name: t('partner.listingWizard.goToStep', {
          label: t('partner.listingWizard.steps.media'),
        }),
      }),
    );
    expect(onOpenStep).toHaveBeenCalledWith('media', 'media.moreImages');
  });

  test('a ready listing says so and offers no next action', () => {
    renderWidget({
      readiness: readiness({
        isReady: true,
        percentComplete: 100,
        requiredPassed: 9,
        issues: [],
        issuesByStepId: {},
        recommendations: [],
      }),
    });
    expect(
      screen.getByText(t('partner.listingWizard.readiness.ready')),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(t('partner.listingWizard.readiness.nextAction')),
    ).toBeNull();
    expect(
      screen.queryByText(t('partner.listingWizard.readiness.optionalTitle')),
    ).toBeNull();
  });

  test('a unit-price item names the unit, and a menu item links to the menu page', () => {
    const unitIssue = {
      field: 'bookableUnits.12.price',
      issue: 'UNIT_PRICE_REQUIRED',
      section: 'booking',
      params: { unitId: 12, unitLabel: 'Deluxe' },
    };
    const menuIssue = {
      field: 'menu.items',
      issue: 'MENU_ITEM_PRICE_INVALID',
      section: 'menu',
      params: { count: 2 },
    };
    renderWidget({
      readiness: readiness({
        issues: [unitIssue, menuIssue],
        issuesByStepId: { booking: [unitIssue] },
        menuIssues: [menuIssue],
        recommendations: [],
      }),
      menuHref: '/hy/partner/listings/7/menu',
    });
    // In its group the unit-price item reads "Deluxe: <message>".
    expect(
      screen.getByText('Deluxe:', { exact: false }).closest('li'),
    ).toHaveTextContent(`Deluxe: ${t('apiErrors.issues.UNIT_PRICE_REQUIRED')}`);
    expect(
      screen.getByText(t('partner.listingWizard.readiness.menuGroup')),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        t('apiErrors.issues.MENU_ITEM_PRICE_INVALID', { count: 2 }),
      ),
    ).toBeInTheDocument();
    const link = screen.getByRole('link', {
      name: t('partner.listingWizard.readiness.openMenu'),
    });
    expect(link).toHaveAttribute('href', '/hy/partner/listings/7/menu');
  });

  test('without a menu page (admin editor) a menu item shows with no link', () => {
    const menuIssue = {
      field: 'menu.items',
      issue: 'MENU_ITEM_PRICE_INVALID',
      section: 'menu',
      params: { count: 1 },
    };
    renderWidget({
      readiness: readiness({
        issues: [menuIssue],
        issuesByStepId: {},
        menuIssues: [menuIssue],
        recommendations: [],
      }),
    });
    expect(
      screen.queryByRole('link', {
        name: t('partner.listingWizard.readiness.openMenu'),
      }),
    ).toBeNull();
  });
});
