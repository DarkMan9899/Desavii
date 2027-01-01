import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  scheduled,
  scheduleOf,
  TODAY,
} from '../../../../../tests/employeeFixtures.js';
import renderPartnerPage, {
  address,
  COMPANY_ID,
} from '../../../../../tests/renderPartnerPage.jsx';
import hy from '../../../../../public/locales/hy/common.json';
import * as partnersApi from '../../../../api/partners.js';
import EmployeeScheduleContent from './EmployeeScheduleContent.jsx';

vi.mock('../../../../api/partners.js');

const texts = hy.employee.schedule;

const open = (search = '') =>
  renderPartnerPage(<EmployeeScheduleContent />, {
    workspace: 'employee',
    path: '/schedule',
    url: `/schedule${search}`,
  });
const group = async (phase) =>
  within(
    (await screen.findByRole('heading', { name: texts.groups[phase] })).closest(
      'section',
    ),
  );
const lastDay = () => partnersApi.getPartnerSchedule.mock.lastCall[1].date;

describe('EmployeeScheduleContent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    // Only the clock of the calendar day; timers stay real.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T08:00:00Z`) });
    partnersApi.getPartnerSchedule.mockResolvedValue({
      data: scheduleOf([
        scheduled(1),
        scheduled(2, { phase: 'ENDS' }, { end_time: '11:00:00' }),
        scheduled(3, { phase: 'CONTINUES', status: 'PENDING_VENDOR' }),
      ]),
    });
  });
  afterEach(() => vi.useRealTimers());

  test('opens on today of the selected company and keeps who starts, who ends and who stays apart', async () => {
    open();
    const starts = await group('STARTS');
    expect(partnersApi.getPartnerSchedule).toHaveBeenCalledWith(COMPANY_ID, {
      date: TODAY,
    });
    expect(starts.getAllByRole('link')).toHaveLength(1);
    expect(starts.getByRole('link', { name: /Guest 1/ })).toHaveAttribute(
      'href',
      '/hy/employee/bookings/1',
    );
    const ends = await group('ENDS');
    expect(ends.getByText('11:00')).toBeInTheDocument();
    expect(ends.getByText(texts.phases.stay.ENDS)).toBeInTheDocument();
    const stays = await group('CONTINUES');
    expect(stays.getByText(hy.bookings.status.PENDING_VENDOR)).toBeVisible();
  });

  test('a group nobody is in is not shown', async () => {
    partnersApi.getPartnerSchedule.mockResolvedValue({
      data: scheduleOf([scheduled(1)]),
    });
    open();
    await group('STARTS');
    expect(
      screen.queryByRole('heading', { name: texts.groups.ENDS }),
    ).not.toBeInTheDocument();
  });

  test('steps to the next day and back to today, in the address', async () => {
    const user = userEvent.setup();
    open();
    await group('STARTS');
    expect(
      screen.queryByRole('button', { name: texts.today }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: texts.nextDay }));
    await waitFor(() => expect(lastDay()).toBe('2026-08-11'));
    expect(address()).toBe('/hy/employee/schedule?date=2026-08-11');
    await user.click(screen.getByRole('button', { name: texts.today }));
    expect(address()).toBe('/hy/employee/schedule');
    await user.click(screen.getByRole('button', { name: texts.previousDay }));
    await waitFor(() => expect(lastDay()).toBe('2026-08-09'));
  });

  test.each([
    ['?date=2026-12-31', '2026-12-31'],
    ['?date=2026-02-31', TODAY],
    ['?date=tomorrow', TODAY],
  ])('an address with %s opens %s', async (search, day) => {
    open(search);
    await group('STARTS');
    expect(lastDay()).toBe(day);
  });

  test('a day without bookings says so', async () => {
    partnersApi.getPartnerSchedule.mockResolvedValue({ data: scheduleOf([]) });
    open();
    expect(await screen.findByText(texts.empty.title)).toBeInTheDocument();
  });

  test('says when there are more bookings than it shows', async () => {
    partnersApi.getPartnerSchedule.mockResolvedValue({
      data: { ...scheduleOf([scheduled(1)]), total: 140 },
    });
    open();
    expect(await screen.findByText(/140/)).toBeInTheDocument();
  });

  test('a failure can be tried again, and is no empty day', async () => {
    partnersApi.getPartnerSchedule.mockRejectedValueOnce(new Error('offline'));
    const user = userEvent.setup();
    open();
    expect(await screen.findByText(texts.error)).toBeInTheDocument();
    expect(screen.queryByText(texts.empty.title)).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: hy.workspace.common.retry }),
    );
    expect(await group('STARTS')).toBeTruthy();
  });
});
