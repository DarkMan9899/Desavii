import { beforeEach, describe, test, expect, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ConfirmProvider from '../../../../providers/ConfirmProvider.jsx';
import ToastProvider from '../../../../providers/ToastProvider.jsx';
import { useAuth } from '../../../../contexts/AuthContext.jsx';
import { getUsers } from '../../../../api/admin.js';
import * as blogApi from '../../../../api/blog.js';
import AdminBlogPageContent from './AdminBlogPageContent.jsx';

vi.mock('../../../../contexts/AuthContext.jsx', () => ({ useAuth: vi.fn() }));
vi.mock('../../../../api/admin.js', () => ({ getUsers: vi.fn() }));
vi.mock('../../../../api/blog.js', () => ({
  getAdminPosts: vi.fn(),
  createDraft: vi.fn(),
  listPublicCategories: vi.fn(),
  promoteToMarketing: vi.fn(),
  demoteFromMarketing: vi.fn(),
}));

const POST = {
  id: 5,
  slug: 'winter-in-dilijan',
  titles: { en: 'Winter in Dilijan', ru: 'Зима в Дилижане' },
  status: 'DRAFT',
  category_slug: 'armenia',
  author: 'Ani Petrosyan',
  updated_at: '2026-12-01T08:00:00.000Z',
};
const HOLDER = {
  id: 7,
  first_name: 'Mane',
  last_name: 'Sargsyan',
  email: 'mane@example.com',
  role_codes: ['CUSTOMER', 'MARKETING'],
};
const OTHER = {
  id: 9,
  first_name: 'Aram',
  last_name: 'Hakobyan',
  email: 'aram@example.com',
  role_codes: ['CUSTOMER'],
};

function renderPage(search = '') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/hy/admin/blog${search}`]}>
        <ToastProvider>
          <ConfirmProvider>
            <Routes>
              <Route
                path="/:locale/admin/blog"
                element={<AdminBlogPageContent />}
              />
              <Route path="/:locale/admin/blog/:id" element={<p>editor</p>} />
            </Routes>
          </ConfirmProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AdminBlogPageContent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({
      permissions: ['blog.manage', 'marketing.assign', 'user.view'],
    });
    blogApi.getAdminPosts.mockResolvedValue({ data: [POST], meta: {} });
    blogApi.listPublicCategories.mockResolvedValue({
      data: [{ id: 1, slug: 'armenia', name: 'Հայաստան' }],
    });
    getUsers.mockImplementation(({ role }) =>
      Promise.resolve({ data: role ? [HOLDER] : [HOLDER, OTHER], meta: {} }),
    );
  });

  test('a post is listed by its title, with its languages, state and category in words', async () => {
    renderPage();
    expect(
      await screen.findByRole('link', { name: 'Зима в Дилижане' }),
    ).toHaveAttribute('href', '/hy/admin/blog/5');
    expect(screen.getByText('Русский, English')).toBeInTheDocument();
    expect(screen.getByText('Սևագիր')).toBeInTheDocument();
    expect(await screen.findByText('Հայաստան')).toBeInTheDocument();
  });

  test('the search and the state come from the address', async () => {
    renderPage('?search=winter&status=DRAFT');
    await screen.findByRole('link', { name: 'Зима в Дилижане' });
    expect(blogApi.getAdminPosts).toHaveBeenCalledWith({
      search: 'winter',
      status: 'DRAFT',
      cursor: undefined,
    });
  });

  test('a new post starts with its title and opens in the editor', async () => {
    blogApi.createDraft.mockResolvedValue({ data: { id: 12 } });
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole('button', { name: 'Նոր գրառում' }),
    );
    await user.click(screen.getByRole('button', { name: 'Պահպանել' }));
    expect(blogApi.createDraft).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText(/^Վերնագիր/), 'Գարուն');
    await user.click(screen.getByRole('button', { name: 'Պահպանել' }));
    expect(await screen.findByText('editor')).toBeInTheDocument();
    expect(blogApi.createDraft).toHaveBeenCalledWith({
      title: 'Գարուն',
      languageCode: 'hy',
    });
  });

  test('the Marketing role is given to a user found by name, never to someone who has it', async () => {
    blogApi.promoteToMarketing.mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    renderPage();
    expect(
      await screen.findByRole('link', { name: 'Mane Sargsyan' }),
    ).toHaveAttribute('href', '/hy/admin/users/7');
    await user.click(
      screen.getByRole('button', { name: 'Տալ մարքեթինգի դեր' }),
    );
    const dialog = screen.getByRole('dialog');
    expect(
      await within(dialog).findByRole('radio', { name: /Mane Sargsyan/ }),
    ).toBeDisabled();
    await user.click(
      within(dialog).getByRole('radio', { name: /Aram Hakobyan/ }),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Տալ դերը' }));
    await waitFor(() =>
      expect(blogApi.promoteToMarketing).toHaveBeenCalledWith(9),
    );
  });

  test('taking the role away asks first', async () => {
    blogApi.demoteFromMarketing.mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Հանել դերը' }));
    expect(blogApi.demoteFromMarketing).not.toHaveBeenCalled();
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Հանել դերը',
      }),
    );
    await waitFor(() =>
      expect(blogApi.demoteFromMarketing).toHaveBeenCalledWith(7),
    );
  });

  test('without marketing.assign nobody is asked about and nothing is offered', async () => {
    useAuth.mockReturnValue({ permissions: ['blog.manage'] });
    renderPage();
    await screen.findByRole('link', { name: 'Зима в Дилижане' });
    expect(getUsers).not.toHaveBeenCalled();
    expect(screen.queryByText('Մարքեթինգի դեր')).toBeNull();
  });
});
