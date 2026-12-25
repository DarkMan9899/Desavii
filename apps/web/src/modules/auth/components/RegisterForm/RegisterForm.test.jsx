import { useState } from 'react';
import { describe, test, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import hy from '../../../../../public/locales/hy/common.json';
import RegisterForm from './RegisterForm.jsx';
import { useRegisterMutation } from '../../mutations/useRegisterMutation.js';
import { getRegistrationReturn } from '../../../../utils/registrationReturn.js';
import ApiError from '../../../../api/ApiError.js';

vi.mock('../../mutations/useRegisterMutation.js', () => ({
  useRegisterMutation: vi.fn(),
  default: vi.fn(),
}));

const STRONG_PASSWORD = 'Synthetic!Pass2026';
const RESEND_TOKEN = 'resend-token';

// `failure` makes the request reject with that `ApiError`. What follows an
// accepted one is `RegistrationFlow.test.jsx`.
function renderRegisterRoute(initialEntry, { failure = null } = {}) {
  const requests = [];
  const onRequested = vi.fn();
  useRegisterMutation.mockImplementation(() => {
    const [error, setError] = useState(null);
    const mutateAsync = async (values) => {
      requests.push(values);
      setError(failure);
      if (failure) throw failure;
      return { data: { resend_token: RESEND_TOKEN } };
    };
    return { mutateAsync, isPending: false, error };
  });
  const view = render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/:locale/auth/register"
          element={<RegisterForm onRequested={onRequested} />}
        />
        <Route
          path="/:locale/partner/register"
          element={<RegisterForm variant="partner" onRequested={onRequested} />}
        />
      </Routes>
    </MemoryRouter>,
  );
  return { ...view, requests, onRequested };
}

const field = {
  firstName: () => screen.getByLabelText(/^Անուն/),
  lastName: () => screen.getByLabelText(/^Ազգանուն/),
  email: () => screen.getByLabelText(/^Էլ\. փոստ/),
  phone: () => screen.getByLabelText(/^Հեռախոս/),
  password: () => screen.getByLabelText(/^Գաղտնաբառ/),
};
const submitButton = () =>
  screen.getByRole('button', { name: 'Ստեղծել հաշիվ' });

async function fillAndSubmit(user, overrides = {}) {
  const values = {
    firstName: 'Ani',
    lastName: 'Test',
    email: 'ani@example.test',
    password: STRONG_PASSWORD,
    ...overrides,
  };
  // `user.type('')` is not allowed — an empty override leaves the field blank.
  await Object.entries(values).reduce(async (previous, [name, value]) => {
    await previous;
    if (value) await user.type(field[name](), value);
  }, Promise.resolve());
  await user.click(submitButton());
}

describe('RegisterForm where a registration continues (apps/web/src/modules/auth)', () => {
  test.each([
    ['nowhere in particular', '/hy/auth/register', null],
    [
      'an in-app page',
      `/ru/auth/register?redirect=${encodeURIComponent('/ru/listings/9')}`,
      '/ru/listings/9',
    ],
    [
      'never another site',
      `/ru/auth/register?redirect=${encodeURIComponent('https://evil.example')}`,
      null,
    ],
    [
      'the partner application, whatever else the address says',
      `/en/partner/register?redirect=${encodeURIComponent('/en/account')}`,
      '/en/partner/apply',
    ],
  ])('keeps %s for the page the email links to', async (_case, url, kept) => {
    window.localStorage.setItem(
      'desavii:registrationReturn',
      '/en/listings/earlier',
    );
    const user = userEvent.setup();
    const route = renderRegisterRoute(url);

    await fillAndSubmit(user);

    await waitFor(() => expect(route.onRequested).toHaveBeenCalledTimes(1));
    expect(route.onRequested.mock.calls[0][1]).toBe(RESEND_TOKEN);
    expect(getRegistrationReturn()).toBe(kept);
  });
});

describe('RegisterForm fields and request (apps/web/src/modules/auth)', () => {
  test('the "Log in" link keeps the partner intent for someone who already has an account', () => {
    const { unmount } = renderRegisterRoute('/hy/partner/register');
    expect(screen.getByRole('link', { name: 'Մուտք գործել' })).toHaveAttribute(
      'href',
      `/hy/auth/login?redirect=${encodeURIComponent('/hy/partner/apply')}`,
    );
    unmount();

    renderRegisterRoute('/hy/auth/register');
    expect(screen.getByRole('link', { name: 'Մուտք գործել' })).toHaveAttribute(
      'href',
      '/hy/auth/login',
    );
  });

  test('every field declares its autofill purpose (WCAG 1.3.5) and the required ones are marked', () => {
    renderRegisterRoute('/hy/auth/register');

    expect(field.firstName()).toHaveAttribute('autocomplete', 'given-name');
    expect(field.lastName()).toHaveAttribute('autocomplete', 'family-name');
    expect(field.email()).toHaveAttribute('autocomplete', 'email');
    expect(field.email()).toHaveAttribute('type', 'email');
    expect(field.phone()).toHaveAttribute('autocomplete', 'tel');
    expect(field.phone()).toHaveAttribute('type', 'tel');
    expect(field.password()).toHaveAttribute('autocomplete', 'new-password');
    ['firstName', 'lastName', 'email', 'password'].forEach((name) => {
      expect(field[name]()).toBeRequired();
    });
    expect(field.phone()).not.toBeRequired();
  });

  test('the password can be shown while typing, keeps its new-password hint, and its strength rule still applies', async () => {
    const user = userEvent.setup();
    const route = renderRegisterRoute('/hy/auth/register');
    const password = field.password();

    await user.click(
      screen.getByRole('button', { name: 'Ցույց տալ գաղտնաբառը' }),
    );
    expect(password).toHaveAttribute('type', 'text');

    await fillAndSubmit(user, { password: 'weak' });
    expect(route.requests).toEqual([]);
    expect(password).toHaveAttribute('aria-invalid', 'true');
    expect(password).toHaveAttribute('type', 'text');
  });

  test('sends trimmed text, an Armenian/Cyrillic name unchanged, and no empty phone', async () => {
    const user = userEvent.setup();
    const route = renderRegisterRoute('/hy/auth/register');

    await fillAndSubmit(user, {
      firstName: '  Անի ',
      lastName: 'Щербакова-Սարգսյան',
      email: ' ani@example.test ',
    });

    await waitFor(() => expect(route.onRequested).toHaveBeenCalled());
    expect(route.requests).toEqual([
      {
        firstName: 'Անի',
        lastName: 'Щербакова-Սարգսյան',
        email: 'ani@example.test',
        password: STRONG_PASSWORD,
        locale: 'hy',
      },
    ]);
  });

  test('an empty submit names every required field, sends nothing and focuses the first one', async () => {
    const user = userEvent.setup();
    const route = renderRegisterRoute('/hy/auth/register');

    await user.click(submitButton());

    expect(
      await screen.findByText(hy.auth.validation.firstNameRequired),
    ).toBeVisible();
    expect(screen.getByText(hy.auth.validation.lastNameRequired)).toBeVisible();
    expect(screen.getByText(hy.auth.validation.emailRequired)).toBeVisible();
    expect(screen.getByText(hy.auth.validation.passwordRequired)).toBeVisible();
    expect(field.firstName()).toHaveFocus();
    expect(field.firstName()).toHaveAttribute('aria-invalid', 'true');
    expect(route.requests).toEqual([]);
  });

  test.each([
    [
      'whitespace-only names',
      { firstName: '   ', lastName: ' ' },
      'firstName',
      hy.auth.validation.firstNameRequired,
    ],
    [
      'an invalid email',
      { email: 'ani@example' },
      'email',
      hy.auth.validation.emailInvalid,
    ],
    [
      'a phone under 3 characters',
      { phone: '12' },
      'phone',
      hy.apiErrors.issues.tooShort.replace('{{minimum}}', '3'),
    ],
    [
      'a name over 100 characters',
      { lastName: 'x'.repeat(101) },
      'lastName',
      hy.apiErrors.issues.tooLong.replace('{{maximum}}', '100'),
    ],
  ])(
    'rejects %s on the field itself, before any request',
    async (_case, overrides, name, message) => {
      const user = userEvent.setup();
      const route = renderRegisterRoute('/hy/auth/register');

      await fillAndSubmit(user, overrides);

      expect(await screen.findByText(message)).toBeVisible();
      expect(field[name]()).toHaveAttribute('aria-invalid', 'true');
      expect(route.requests).toEqual([]);
    },
  );
});

describe('RegisterForm rejected registrations (apps/web/src/modules/auth)', () => {
  test("a refusal is explained in the user's language, takes focus and keeps every value", async () => {
    const user = userEvent.setup();
    const route = renderRegisterRoute('/hy/auth/register', {
      failure: new ApiError({
        code: 'EMAIL_DELIVERY_UNAVAILABLE',
        message: 'server text',
        status: 503,
      }),
    });

    await fillAndSubmit(user, { phone: '+374 10 123456' });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      hy.apiErrors.codes.EMAIL_DELIVERY_UNAVAILABLE,
    );
    expect(alert).not.toHaveTextContent('server text');
    await waitFor(() => expect(alert.parentElement).toHaveFocus());
    expect(field.firstName()).toHaveValue('Ani');
    expect(field.lastName()).toHaveValue('Test');
    expect(field.email()).toHaveValue('ani@example.test');
    expect(field.phone()).toHaveValue('+374 10 123456');
    expect(field.password()).toHaveValue(STRONG_PASSWORD);
    expect(route.onRequested).not.toHaveBeenCalled();
  });

  test('field problems reported by the API land on their fields, translated, with focus on the first', async () => {
    const user = userEvent.setup();
    renderRegisterRoute('/hy/auth/register', {
      failure: new ApiError({
        code: 'VALIDATION_FAILED',
        message: 'One or more fields are invalid.',
        status: 422,
        details: [
          { field: 'body.email', issue: 'invalid_string', validation: 'email' },
          {
            field: 'body.lastName',
            issue: 'too_big',
            maximum: 100,
            type: 'string',
          },
        ],
      }),
    });

    await fillAndSubmit(user);

    expect(
      await screen.findByText(hy.apiErrors.issues.invalidEmail),
    ).toBeVisible();
    expect(
      screen.getByText(
        hy.apiErrors.issues.tooLong.replace('{{maximum}}', '100'),
      ),
    ).toBeVisible();
    await waitFor(() => expect(field.lastName()).toHaveFocus());
    expect(field.email()).toHaveAttribute('aria-invalid', 'true');
    // The summary keeps only the headline: both issues are already inline.
    const summary = screen.getByText(hy.apiErrors.summary.validation);
    expect(summary).toBeVisible();
    expect(summary.closest('[role="alert"]')).not.toHaveTextContent(
      hy.apiErrors.issues.invalidEmail,
    );
  });

  test.each([
    [
      'the connection fails',
      new ApiError({
        code: 'NETWORK_ERROR',
        message: 'Unable to reach the server.',
      }),
      hy.apiErrors.summary.network,
    ],
    [
      'the server fails',
      new ApiError({
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred.',
        status: 500,
      }),
      hy.apiErrors.summary.server,
    ],
    [
      'too many attempts are made',
      new ApiError({
        code: 'RATE_LIMITED',
        message: 'Too many requests.',
        status: 429,
      }),
      hy.apiErrors.summary.rateLimited,
    ],
  ])(
    "when %s, the form says so in the user's language and can be submitted again",
    async (_case, failure, summary) => {
      const user = userEvent.setup();
      const route = renderRegisterRoute('/hy/auth/register', { failure });

      await fillAndSubmit(user);

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(summary);
      expect(alert).not.toHaveTextContent(failure.message);
      expect(submitButton()).toBeEnabled();
      await user.click(submitButton());
      expect(route.requests).toHaveLength(2);
    },
  );
});
