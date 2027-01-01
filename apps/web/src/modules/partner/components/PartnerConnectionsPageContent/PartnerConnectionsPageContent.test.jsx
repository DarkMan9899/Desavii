/**
 * The connections page against a stand-in for the API client: what the list
 * and the details say, what is sent, and how failures are explained.
 */

import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import * as api from '../../../../api/availability.js';
import { searchListings } from '../../../../api/search.js';
import en from '../../../../../public/locales/en/common.json';
import hy from '../../../../../public/locales/hy/common.json';
import PartnerConnectionsPageContent from './PartnerConnectionsPageContent.jsx';

vi.mock('../../../../api/availability.js');
vi.mock('../../../../api/search.js');
vi.mock('../../../../contexts/PartnerContext.jsx', () => ({
  usePartnerContext: () => ({
    activePartnerId: 15,
    activePartner: { role: 'OWNER' },
  }),
}));

// The tests run in the default language, Armenian.
const texts = hy.partner.connections;

const READING = {
  id: 1,
  listing_id: 7,
  bookable_unit_id: 12,
  has_feed_url: true,
  connector_type: 'ICAL',
  direction: 'IMPORT',
  name: 'Booking.com, room 2',
  status: 'ERROR',
  export_token: null,
  last_successful_sync_at: '2026-12-20T10:00:00.000Z',
  last_error: 'iCal feed returned HTTP 404.',
  last_error_code: 'FEED_HTTP_ERROR',
};
const SHARING = {
  ...READING,
  id: 2,
  bookable_unit_id: null,
  has_feed_url: false,
  connector_type: 'MANUAL',
  direction: 'EXPORT',
  name: 'For Airbnb',
  status: 'ACTIVE',
  export_token: 'abc123',
  last_successful_sync_at: null,
  last_error: null,
  last_error_code: null,
};
const answer = (data) => ({ success: true, data, meta: null, error: null });

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/hy/partner/connections']}>
        <ToastProvider>
          <ConfirmProvider>
            <Routes>
              <Route
                path="/:locale/partner/connections"
                element={<PartnerConnectionsPageContent />}
              />
            </Routes>
          </ConfirmProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function openDetails(user, name) {
  const row = (await screen.findByText(name)).closest('tr');
  await user.click(
    within(row).getByRole('button', { name: texts.detailsAction }),
  );
  return screen.findByRole('dialog', { name });
}

async function choose(user, label, option) {
  await user.click(screen.getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('PartnerConnectionsPageContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    api.listInventoryConnections.mockResolvedValue(answer([READING, SHARING]));
    api.listInventoryConnectionConflicts.mockResolvedValue(answer([]));
    api.listInventoryConnectionSyncRuns.mockResolvedValue(answer([]));
    api.listBookableUnits.mockResolvedValue(
      answer([
        { id: 12, bookable_unit_type: 'HOTEL_ROOM', unit_label: 'Room 2' },
        { id: 13, bookable_unit_type: 'HOTEL_ROOM', unit_label: 'Room 3' },
      ]),
    );
    searchListings.mockResolvedValue({
      data: [{ id: 7, title: 'Hotel Ani', slug: 'hotel-ani' }],
      meta: null,
    });
  });

  test('says what each connection does and for which listing', async () => {
    renderPage();
    const reading = (await screen.findByText(READING.name)).closest('tr');
    expect(within(reading).getByText(texts.purposes.IMPORT)).toBeVisible();
    expect(await within(reading).findByText('Hotel Ani')).toBeVisible();
    const sharing = screen.getByText(SHARING.name).closest('tr');
    expect(within(sharing).getByText(texts.purposes.EXPORT)).toBeVisible();
  });

  test('says so, with a way to retry, when the list cannot be loaded', async () => {
    api.listInventoryConnections.mockRejectedValueOnce({ status: 500 });
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: hy.workspace.common.retry }),
    );
    expect(await screen.findByText(READING.name)).toBeVisible();
  });

  test('explains the last failure in words, never with the server message', async () => {
    const user = userEvent.setup();
    renderPage();
    const details = await openDetails(user, READING.name);
    expect(
      within(details).getByText(texts.feedErrors.FEED_HTTP_ERROR),
    ).toBeVisible();
    expect(await within(details).findByText('Room 2')).toBeVisible();
    expect(screen.queryByText(READING.last_error)).not.toBeInTheDocument();
  });

  test('gives the address of a shared calendar, and nothing to read', async () => {
    const user = userEvent.setup();
    renderPage();
    const details = await openDetails(user, SHARING.name);
    expect(
      within(details).getByText(/\/inventory-connections\/export\/abc123$/),
    ).toBeVisible();
    expect(within(details).getByText(texts.wholeListing)).toBeVisible();
    expect(
      within(details).queryByRole('button', { name: texts.syncAction }),
    ).not.toBeInTheDocument();
    expect(api.listInventoryConnectionSyncRuns).not.toHaveBeenCalled();
  });

  test('adds a calendar to read and reads it at once', async () => {
    api.createInventoryConnection.mockResolvedValue(answer(READING));
    api.syncInventoryConnectionNow.mockResolvedValue(
      answer({ status: 'SUCCESS', records_created: 3, records_updated: 0 }),
    );
    const user = userEvent.setup();
    renderPage();
    await screen.findByText(READING.name);
    await user.click(screen.getByRole('button', { name: texts.addAction }));

    const save = screen.getByRole('button', { name: texts.form.saveAction });
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByText(texts.purposes.IMPORT));
    await user.click(
      within(dialog).getByRole('button', { name: texts.form.saveAction }),
    );
    expect(screen.getByText(texts.form.mistakes.listingRequired)).toBeVisible();
    expect(api.createInventoryConnection).not.toHaveBeenCalled();

    await choose(user, texts.form.listingLabel, 'Hotel Ani');
    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: texts.form.unitLabel }),
      ).toBeVisible(),
    );
    await choose(user, texts.form.unitLabel, 'Room 2');
    await user.type(
      screen.getByLabelText(texts.form.feedUrlLabel),
      'https://calendar.example/a.ics',
    );
    await user.type(screen.getByLabelText(texts.form.nameLabel), 'Room 2');
    await user.click(save);

    await waitFor(() =>
      expect(api.createInventoryConnection).toHaveBeenCalledWith({
        partnerId: 15,
        listingId: 7,
        bookableUnitId: 12,
        connectorType: 'ICAL',
        direction: 'IMPORT',
        name: 'Room 2',
        config: { feedUrl: 'https://calendar.example/a.ics' },
      }),
    );
    await waitFor(() =>
      expect(api.syncInventoryConnectionNow).toHaveBeenCalledWith(1),
    );
    expect(await screen.findByRole('dialog')).toHaveAccessibleName(
      READING.name,
    );
  });

  test('changes only what was edited, and keeps the saved address', async () => {
    api.updateInventoryConnection.mockResolvedValue(answer(READING));
    const user = userEvent.setup();
    renderPage();
    const details = await openDetails(user, READING.name);
    await user.click(
      within(details).getByRole('button', { name: texts.editAction }),
    );
    const name = await screen.findByLabelText(texts.form.nameLabel);
    await user.clear(name);
    await user.type(name, 'Renamed');
    await user.click(
      screen.getByRole('button', { name: texts.form.saveChangesAction }),
    );

    await waitFor(() =>
      expect(api.updateInventoryConnection).toHaveBeenCalledWith(1, {
        name: 'Renamed',
      }),
    );
    expect(api.setInventoryConnectionMapping).not.toHaveBeenCalled();
    expect(api.syncInventoryConnectionNow).not.toHaveBeenCalled();
  });

  test('says why the calendar could not be read', async () => {
    api.syncInventoryConnectionNow.mockResolvedValue(
      answer({ status: 'FAILED', error_code: 'FEED_NOT_A_CALENDAR' }),
    );
    const user = userEvent.setup();
    renderPage();
    const details = await openDetails(user, READING.name);
    await user.click(
      within(details).getByRole('button', { name: texts.syncAction }),
    );
    expect(
      await screen.findByText(texts.feedErrors.FEED_NOT_A_CALENDAR),
    ).toBeVisible();
  });

  test('pauses a connection, and offers to resume a paused one', async () => {
    api.updateInventoryConnection.mockImplementation(async () => {
      api.listInventoryConnections.mockResolvedValue(
        answer([{ ...READING, status: 'PAUSED' }]),
      );
      return answer(READING);
    });
    const user = userEvent.setup();
    renderPage();
    const details = await openDetails(user, READING.name);
    await user.click(
      within(details).getByRole('button', { name: texts.pauseAction }),
    );
    expect(api.updateInventoryConnection).toHaveBeenCalledWith(1, {
      status: 'PAUSED',
    });
    expect(
      await within(details).findByRole('button', { name: texts.resumeAction }),
    ).toBeVisible();
    expect(
      within(details).queryByRole('button', { name: texts.syncAction }),
    ).not.toBeInTheDocument();
  });

  test('resolves a conflict and disconnects only after asking', async () => {
    api.listInventoryConnectionConflicts.mockResolvedValue(
      answer([
        {
          id: 9,
          conflict_type: 'CAPACITY_CONFLICT',
          details: { dateFrom: '2027-01-15', dateTo: '2027-01-17' },
          created_at: '2026-12-20T10:00:00.000Z',
        },
      ]),
    );
    api.resolveInventoryConnectionConflict.mockResolvedValue(answer(null));
    api.disconnectInventoryConnection.mockResolvedValue(answer(null));
    const user = userEvent.setup();
    renderPage();
    const details = await openDetails(user, READING.name);
    await user.click(
      await within(details).findByRole('button', { name: texts.resolveAction }),
    );
    await user.click(
      await screen.findByRole('button', { name: texts.resolveConfirmAction }),
    );
    expect(api.resolveInventoryConnectionConflict).toHaveBeenCalledWith(
      1,
      9,
      expect.anything(),
    );

    await user.click(
      within(details).getByRole('button', { name: texts.disconnectAction }),
    );
    expect(api.disconnectInventoryConnection).not.toHaveBeenCalled();
    await user.click(
      await screen.findByRole('button', {
        name: texts.disconnectConfirmAction,
      }),
    );
    await waitFor(() =>
      expect(api.disconnectInventoryConnection).toHaveBeenCalledWith(1),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  test('has words for every reason a calendar cannot be read', () => {
    expect(Object.keys(texts.feedErrors).sort()).toEqual(
      Object.keys(en.partner.connections.feedErrors).sort(),
    );
  });
});
