import { useState } from 'react';
import PropTypes from 'prop-types';
import { describe, test, expect, vi, onTestFinished } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DatePicker from './DatePicker.jsx';
import { PortalContainerContext } from '../../../hooks/usePortalContainer.js';

function ControlledDatePicker({ initialValue = null, ...rest }) {
  const [value, setValue] = useState(initialValue);
  return (
    // eslint-disable-next-line react/jsx-props-no-spreading -- test helper forwards arbitrary DatePicker props
    <DatePicker {...rest} value={value} onChange={setValue} />
  );
}
ControlledDatePicker.propTypes = {
  // eslint-disable-next-line react/forbid-prop-types -- value's shape varies by mode under test
  initialValue: PropTypes.any,
};

describe('DatePicker (COMPONENT_LIBRARY.md Part II §2)', () => {
  test('opens a keyboard-navigable day grid on click', async () => {
    const user = userEvent.setup();
    render(<ControlledDatePicker label="Date of birth" />);

    await user.click(screen.getByLabelText('Date of birth'));

    expect(screen.getByRole('grid')).toBeInTheDocument();
  });

  test('single mode selects a day and closes the panel', async () => {
    const user = userEvent.setup();
    const fixedToday = new Date(2026, 5, 15);
    render(
      <ControlledDatePicker
        label="Travel date"
        mode="single"
        initialValue={fixedToday}
      />,
    );

    await user.click(screen.getByLabelText('Travel date'));
    await user.click(screen.getByRole('gridcell', { name: /^Jun 20,/ }));

    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Travel date')).toHaveTextContent('20');
  });

  test('disabled dates cannot be selected', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const today = new Date();
    const disabledDay = new Date(today.getFullYear(), today.getMonth(), 10);
    const dayLabel = new Intl.DateTimeFormat('en', {
      day: 'numeric',
      month: 'short',
    }).format(disabledDay);

    render(
      <DatePicker
        label="Blackout date"
        value={null}
        onChange={onChange}
        disabledDates={[disabledDay]}
      />,
    );

    await user.click(screen.getByLabelText('Blackout date'));
    const disabledCell = screen.getByRole('gridcell', {
      name: new RegExp(`^${dayLabel},`),
    });
    expect(disabledCell).toBeDisabled();

    await user.click(disabledCell);
    expect(onChange).not.toHaveBeenCalled();
  });

  test('range mode requires a start then an end day', async () => {
    const user = userEvent.setup();
    render(<ControlledDatePicker label="Stay dates" mode="range" />);

    await user.click(screen.getByLabelText('Stay dates'));
    await user.click(screen.getByRole('gridcell', { name: /10/ }));
    expect(screen.getByRole('grid')).toBeInTheDocument();

    await user.click(screen.getByRole('gridcell', { name: /15/ }));
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Stay dates')).toHaveTextContent('–');
  });

  test('accepts minDate/maxDate as ISO date strings without crashing (real callers, e.g. ListingReservationWidget, pass toISODate() strings, not Date instances)', async () => {
    const user = userEvent.setup();
    const todayISO = new Date().toISOString().slice(0, 10);
    render(<ControlledDatePicker label="Check-in" minDate={todayISO} />);

    await user.click(screen.getByLabelText('Check-in'));

    expect(screen.getByRole('grid')).toBeInTheDocument();
  });

  test('onChange emits plain YYYY-MM-DD strings, not Date instances (real callers — ListingReservationWidget, AvailabilityStep — send value.start/end straight through as dateFrom/dateTo in a JSON request body with no conversion of their own)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const anchor = new Date(2026, 5, 15);
    render(
      <DatePicker
        label="Travel date"
        mode="single"
        value={anchor}
        onChange={onChange}
      />,
    );

    await user.click(screen.getByLabelText('Travel date'));
    await user.click(screen.getByRole('gridcell', { name: /^Jun 20,/ }));

    expect(onChange).toHaveBeenCalledWith('2026-06-20');
  });

  test('range mode onChange emits {start, end} as YYYY-MM-DD strings', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const anchor = new Date(2026, 5, 1);
    render(
      <DatePicker
        label="Stay dates"
        mode="range"
        value={{ start: anchor, end: null }}
        onChange={onChange}
      />,
    );

    await user.click(screen.getByLabelText('Stay dates'));
    await user.click(screen.getByRole('gridcell', { name: /^Jun 10,/ }));
    expect(onChange).toHaveBeenLastCalledWith({
      start: '2026-06-01',
      end: '2026-06-10',
    });
  });

  test('range mode: clicking the same day twice commits a same-day range (e.g. a one-day car rental)', async () => {
    // Regression test: `rangeStart`/`rangeEnd` used to come straight from
    // `toDate(value.start/end)` with no `startOfDay()` normalization.
    // `toDate()` on a plain `YYYY-MM-DD` string parses it as UTC midnight
    // (the date-only ISO grammar), while the calendar grid's own day
    // cells are always LOCAL midnight (`new Date(year, month, date)`). In
    // any timezone ahead of UTC — this project's own dev/CI environment
    // (`Asia/Yerevan`, UTC+4) included — local midnight of a date is an
    // earlier timestamp than that same date's UTC midnight, so
    // `commitDay`'s `day < rangeStart` check was true even for the exact
    // same day: the second click silently reset the selection back to
    // `{start, end: null}` instead of completing the range, and the panel
    // never closed. Real impact: a customer could never book a same-day
    // car rental or single-day tour by clicking one date twice.
    const user = userEvent.setup();
    render(<ControlledDatePicker label="Rental dates" mode="range" />);

    await user.click(screen.getByLabelText('Rental dates'));
    const day = screen.getByRole('gridcell', { name: /22/ });
    const dayLabel = day.getAttribute('aria-label');
    await user.click(day);
    await user.click(
      screen.getByRole('gridcell', { name: dayLabel, exact: true }),
    );

    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    const [, monthDay] = dayLabel.match(/^([A-Za-z]+ \d+),/);
    expect(screen.getByLabelText('Rental dates')).toHaveTextContent(
      new RegExp(`${monthDay}.*${monthDay}`),
    );
  });

  // Remediation — the panel used to be a plain `position: absolute`
  // sibling of the trigger, so a real ancestor (the booking widget's own
  // `overflow: hidden`, kept for its decorative gold-sheen accent)
  // clipped or hid the calendar whenever it extended past that
  // ancestor's box. It's now portaled to document.body specifically so
  // no ancestor's overflow can ever clip it again.
  test('the open panel is portaled outside an ancestor with overflow: hidden, not clipped by it', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <div
        data-testid="clipping-ancestor"
        style={{ overflow: 'hidden', height: '40px' }}
      >
        <ControlledDatePicker label="Check-in" />
      </div>,
    );

    await user.click(screen.getByLabelText('Check-in'));

    const clippingAncestor = container.querySelector(
      '[data-testid="clipping-ancestor"]',
    );
    const panel = screen.getByRole('grid').closest('[role="dialog"]');
    expect(panel).toBeInTheDocument();
    expect(clippingAncestor.contains(panel)).toBe(false);
    expect(document.body.contains(panel)).toBe(true);
  });

  // Inside a Modal/Drawer the overlay publishes its dialog element as the
  // portal target — a body-level panel at `$z-dropdown` painted beneath
  // the overlay (`$z-drawer`/`$z-modal`) and could not be clicked.
  test('portals the panel into the PortalContainerContext node when one is provided', async () => {
    const user = userEvent.setup();
    const overlayContainer = document.createElement('div');
    document.body.appendChild(overlayContainer);

    render(
      <PortalContainerContext.Provider value={overlayContainer}>
        <div style={{ overflow: 'hidden', height: '40px' }}>
          <ControlledDatePicker label="Check-in" />
        </div>
      </PortalContainerContext.Provider>,
    );

    await user.click(screen.getByLabelText('Check-in'));

    const panel = screen.getByRole('grid').closest('[role="dialog"]');
    expect(panel.parentElement).toBe(overlayContainer);
    overlayContainer.remove();
  });

  test('flips the panel above the trigger when it would overflow the bottom of the viewport', async () => {
    const user = userEvent.setup();
    render(<ControlledDatePicker label="Check-in" />);

    const trigger = screen.getByLabelText('Check-in');
    // Simulate the trigger sitting near the bottom of a short viewport,
    // with the panel too tall to fit below it but room to fit above.
    vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({
      top: 700,
      bottom: 730,
      left: 100,
      right: 300,
      width: 200,
      height: 30,
    });
    Object.defineProperty(window, 'innerHeight', {
      writable: true,
      value: 800,
    });

    await user.click(trigger);

    const panel = screen.getByRole('grid').closest('[role="dialog"]');
    vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue({
      top: 0,
      bottom: 400,
      left: 0,
      right: 300,
      width: 300,
      height: 400,
    });
    // Re-trigger the positioning effect the same way a real resize would.
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });

    await vi.waitFor(() => {
      const top = Number.parseFloat(panel.style.top);
      // Below the trigger (bottom 730 + gap) would be 738, well past a
      // panel 400px tall in an 800px-tall viewport - opening upward
      // means the panel's top must land above the trigger's own top.
      expect(top).toBeLessThan(700);
    });
  });

  // `visibility: hidden` computes on for a moment under reduced motion, and
  // a browser refuses focus inside it: the calendar opened without focus.
  test('the day gets its focus in a panel that is never hidden', async () => {
    const user = userEvent.setup();
    const visibilities = [];
    const focus = vi
      .spyOn(HTMLElement.prototype, 'focus')
      .mockImplementation(function recordVisibility() {
        const panel = this.closest('[role="dialog"]');
        if (panel) visibilities.push(panel.style.visibility);
      });
    onTestFinished(() => focus.mockRestore());
    render(<ControlledDatePicker label="Travel date" />);

    await user.click(screen.getByLabelText('Travel date'));

    expect(visibilities.length).toBeGreaterThan(0);
    expect(visibilities).not.toContain('hidden');
  });

  // Nested-dismiss contract (useFocusTrap): every Escape that closes the
  // panel is marked with preventDefault(), wherever focus is inside it,
  // so a Modal/Drawer around the DatePicker stays open.
  describe('Escape', () => {
    function recordEscapeHandling() {
      const handled = [];
      function record(event) {
        if (event.key === 'Escape') handled.push(event.defaultPrevented);
      }
      document.addEventListener('keydown', record);
      onTestFinished(() => document.removeEventListener('keydown', record));
      return handled;
    }

    test('from the day grid closes the panel and returns focus to the trigger', async () => {
      const user = userEvent.setup();
      const handled = recordEscapeHandling();
      render(<ControlledDatePicker label="Travel date" />);

      await user.click(screen.getByLabelText('Travel date'));
      expect(screen.getByRole('grid')).toContainElement(document.activeElement);
      await user.keyboard('{Escape}');

      expect(screen.queryByRole('grid')).not.toBeInTheDocument();
      expect(screen.getByLabelText('Travel date')).toHaveFocus();
      expect(handled).toEqual([true]);
    });

    test('from the month-navigation buttons closes the panel', async () => {
      const user = userEvent.setup();
      const handled = recordEscapeHandling();
      render(<ControlledDatePicker label="Travel date" />);

      await user.click(screen.getByLabelText('Travel date'));
      await user.click(screen.getByRole('button', { name: 'Next month' }));
      await user.keyboard('{Escape}');

      expect(screen.queryByRole('grid')).not.toBeInTheDocument();
      expect(handled).toEqual([true]);
    });

    // In a real browser focus stays on the trigger whenever the focused
    // day is disabled (e.g. today, before a check-in minDate) — a disabled
    // button can't take focus. jsdom lets it, so focus is moved back to
    // the trigger explicitly here.
    test('on the trigger while the panel is open closes the panel', async () => {
      const user = userEvent.setup();
      const handled = recordEscapeHandling();
      render(<ControlledDatePicker label="Check-in" />);

      const trigger = screen.getByRole('button', { name: 'Check-in' });
      await user.click(trigger);
      act(() => trigger.focus());
      await user.keyboard('{Escape}');

      expect(screen.queryByRole('grid')).not.toBeInTheDocument();
      expect(handled).toEqual([true]);
    });

    test('on the closed trigger is left unhandled for an enclosing overlay', async () => {
      const user = userEvent.setup();
      const handled = recordEscapeHandling();
      render(<ControlledDatePicker label="Travel date" />);

      screen.getByLabelText('Travel date').focus();
      await user.keyboard('{Escape}');

      expect(handled).toEqual([false]);
    });
  });
});

describe('DatePicker — business date and browser timezone', () => {
  // A browser west of UTC: Node applies a `TZ` change immediately, to both
  // `Date` and `Intl`, so these tests really run in that zone.
  function inTimezone(timezone) {
    const previous = process.env.TZ;
    process.env.TZ = timezone;
    onTestFinished(() => {
      process.env.TZ = previous;
    });
  }

  function atInstant(isoInstant) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(isoInstant));
    onTestFinished(() => {
      vi.useRealTimers();
    });
  }

  test('a YYYY-MM-DD value is that calendar day in any timezone, never the day before', async () => {
    inTimezone('America/Los_Angeles');
    const user = userEvent.setup();
    render(
      <ControlledDatePicker
        label="Check-in"
        mode="single"
        initialValue="2026-11-01"
      />,
    );

    const trigger = screen.getByLabelText('Check-in');
    expect(trigger).toHaveTextContent('Nov 1, 2026');
    await user.click(trigger);
    expect(screen.getByText('November 2026')).toBeInTheDocument();
    expect(
      screen.getByRole('gridcell', { name: 'Nov 1, 2026', selected: true }),
    ).toBeInTheDocument();
  });

  test('minDate given as YYYY-MM-DD keeps that day selectable west of UTC', async () => {
    inTimezone('America/New_York');
    atInstant('2026-11-10T15:00:00Z');
    const user = userEvent.setup();
    render(<ControlledDatePicker label="Date" minDate="2026-11-10" />);

    await user.click(screen.getByLabelText('Date'));
    expect(
      screen.getByRole('gridcell', { name: 'Nov 10, 2026' }),
    ).toBeEnabled();
    expect(
      screen.getByRole('gridcell', { name: 'Nov 9, 2026' }),
    ).toBeDisabled();
  });

  // 00:30 on 1 November in Yerevan is still 31 October in New York.
  test('opens on the business month and marks the business today, not the browser date', async () => {
    inTimezone('America/New_York');
    atInstant('2026-10-31T20:30:00Z');
    const user = userEvent.setup();
    render(
      <ControlledDatePicker
        label="Dates"
        mode="range"
        initialValue={{ start: null, end: null }}
        today="2026-11-01"
        minDate="2026-11-01"
      />,
    );

    await user.click(screen.getByLabelText('Dates'));
    expect(screen.getByText('November 2026')).toBeInTheDocument();
    expect(
      screen.getByRole('gridcell', { name: 'Nov 1, 2026' }),
    ).toHaveAttribute('aria-current', 'date');
    expect(screen.getByRole('gridcell', { name: 'Nov 1, 2026' })).toBeEnabled();
  });

  test('without a business today it keeps using the browser date', async () => {
    inTimezone('America/New_York');
    atInstant('2026-10-31T20:30:00Z');
    const user = userEvent.setup();
    render(<ControlledDatePicker label="Date" />);

    await user.click(screen.getByLabelText('Date'));
    expect(screen.getByText('October 2026')).toBeInTheDocument();
    expect(
      screen.getByRole('gridcell', { name: 'Oct 31, 2026' }),
    ).toHaveAttribute('aria-current', 'date');
  });

  test('an empty field opens on the month it is told to, a chosen date on its own', async () => {
    const user = userEvent.setup();
    const renderField = (value) => (
      <DatePicker
        label="New end date"
        value={value}
        onChange={vi.fn()}
        today="2026-12-26"
        minDate="2027-07-09"
        openTo="2027-07-09"
      />
    );
    const { rerender } = render(renderField(null));
    await user.click(screen.getByLabelText('New end date'));
    expect(screen.getByText('July 2027')).toBeInTheDocument();
    await user.keyboard('{Escape}');

    rerender(renderField('2027-09-01'));
    await user.click(screen.getByLabelText('New end date'));
    expect(screen.getByText('September 2027')).toBeInTheDocument();
  });
});
