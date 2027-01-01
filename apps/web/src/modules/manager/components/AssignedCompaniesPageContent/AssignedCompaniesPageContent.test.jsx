import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import renderPartnerPage, {
  address,
} from '../../../../../tests/renderPartnerPage.jsx';
import {
  ARARAT,
  MANAGER_DASHBOARD,
  SOUTH,
} from '../../../../../tests/managerFixtures.js';
import hy from '../../../../../public/locales/hy/common.json';
import * as managersApi from '../../../../api/managers.js';
import AssignedCompaniesPageContent from './AssignedCompaniesPageContent.jsx';

vi.mock('../../../../api/managers.js');

const texts = hy.manager.companies;
const setActivePartnerId = vi.fn();

function open(data = MANAGER_DASHBOARD, search = '') {
  managersApi.getMyManagerDashboard.mockResolvedValue({ data });
  return renderPartnerPage(<AssignedCompaniesPageContent />, {
    path: '/companies',
    url: `/companies${search}`,
    workspace: 'manager',
    partnerships: [ARARAT, SOUTH],
    setActivePartnerId,
  });
}
const card = async (name) =>
  within(await screen.findByRole('article', { name }));
const valueOf = (company, label) =>
  company.getByText(label).nextElementSibling.textContent;

describe('AssignedCompaniesPageContent', () => {
  beforeEach(() => vi.resetAllMocks());

  test('each company shows its own figures, and which one is selected', async () => {
    open();
    const ararat = await card('Ararat Travel');
    const south = await card('South Tours');
    expect(ararat.getByText(texts.selected)).toBeInTheDocument();
    expect(south.queryByText(texts.selected)).not.toBeInTheDocument();
    expect(valueOf(ararat, texts.card.listings)).toBe('4 / 5');
    expect(valueOf(south, texts.card.pending)).toMatch(/^7/);
    expect(valueOf(south, texts.card.unavailable)).toBe('0 / 8');
  });

  test('a page of another company opens after that company is selected', async () => {
    open();
    const south = await card('South Tours');
    await userEvent
      .setup()
      .click(south.getByRole('button', { name: hy.manager.nav.calendar }));
    expect(setActivePartnerId).toHaveBeenCalledWith(SOUTH.partner_id);
    await waitFor(() => expect(address()).toBe('/hy/manager/calendar'));
  });

  test('only an approved company has a public page to open', async () => {
    open();
    expect(
      (await card('Ararat Travel')).getByRole('link', {
        name: texts.card.publicPage,
      }),
    ).toHaveAttribute('href', '/hy/companies/ararat-travel');
    expect(
      (await card('South Tours')).queryByRole('link'),
    ).not.toBeInTheDocument();
  });

  test('a company is found by a part of its name in any case', async () => {
    open(undefined, '?keyword=SOUTH');
    await card('South Tours');
    expect(
      screen.queryByRole('article', { name: 'Ararat Travel' }),
    ).not.toBeInTheDocument();
  });

  test('a name nobody has is explained', async () => {
    open(undefined, '?keyword=nobody');
    expect(await screen.findByText(texts.search.empty)).toBeInTheDocument();
  });

  test('a failed request is explained and can be repeated', async () => {
    managersApi.getMyManagerDashboard.mockRejectedValueOnce(new Error('down'));
    renderPartnerPage(<AssignedCompaniesPageContent />, {
      path: '/companies',
      workspace: 'manager',
    });
    expect(await screen.findByText(texts.error)).toBeInTheDocument();
    managersApi.getMyManagerDashboard.mockResolvedValue({
      data: MANAGER_DASHBOARD,
    });
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: hy.workspace.common.retry }));
    await card('South Tours');
  });
});
