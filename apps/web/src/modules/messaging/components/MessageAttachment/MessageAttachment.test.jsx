import {
  describe,
  test,
  expect,
  vi,
  beforeEach,
  afterEach,
  afterAll,
} from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MessageAttachment from './MessageAttachment.jsx';
import { getMessageAttachment } from '../../../../api/messaging.js';

vi.mock('../../../../api/messaging.js', () => ({
  getMessageAttachment: vi.fn(),
}));

const API_URL = '/api/v1/messaging/conversations/7/attachments/5';
const PRIVATE_IMAGE = {
  id: 5,
  url: API_URL,
  requires_auth: true,
  media_type: 'IMAGE',
  mime_type: 'image/png',
};
const PRIVATE_PDF = {
  ...PRIVATE_IMAGE,
  media_type: 'DOCUMENT',
  mime_type: 'application/pdf',
};
const FILE = new Blob(['bytes'], { type: 'image/png' });
const OBJECT_URL = 'blob:private-file';
const UNAVAILABLE = 'Ֆայլը հասանելի չէ';
const RETRY = 'Կրկին փորձել';

function renderAttachment(attachment) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MessageAttachment conversationId={7} attachment={attachment} />
    </QueryClientProvider>,
  );
}

describe('MessageAttachment (apps/web/src/modules/messaging)', () => {
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;

  beforeEach(() => {
    getMessageAttachment.mockReset();
    URL.createObjectURL = vi.fn(() => OBJECT_URL);
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // After Testing Library's own unmount, which still releases object URLs.
  afterAll(() => {
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
  });

  test('shows a private image from memory, never by its address, and releases it on leave', async () => {
    getMessageAttachment.mockResolvedValue(FILE);
    const { container, unmount } = renderAttachment(PRIVATE_IMAGE);
    expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();

    const image = await screen.findByRole('img');
    expect(getMessageAttachment).toHaveBeenCalledWith(7, 5);
    expect(image).toHaveAttribute('src', OBJECT_URL);
    expect(screen.getByRole('link')).toHaveAttribute('href', OBJECT_URL);
    expect(container.innerHTML).not.toContain(API_URL);

    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(OBJECT_URL);
  });

  test.each([403, 404])(
    'a refused or missing image (%s) says so without offering a retry',
    async (status) => {
      getMessageAttachment.mockRejectedValue({ status });
      renderAttachment(PRIVATE_IMAGE);
      expect(await screen.findByText(UNAVAILABLE)).toBeInTheDocument();
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: RETRY }),
      ).not.toBeInTheDocument();
    },
  );

  test('a failed load can be retried', async () => {
    getMessageAttachment
      .mockRejectedValueOnce({ status: undefined })
      .mockResolvedValueOnce(FILE);
    renderAttachment(PRIVATE_IMAGE);
    await userEvent.click(await screen.findByRole('button', { name: RETRY }));
    expect(await screen.findByRole('img')).toBeInTheDocument();
  });

  test('a private document is fetched only when asked for, then saved', async () => {
    const saved = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
      function recordDownload() {
        saved.push([this.getAttribute('href'), this.download]);
      },
    );
    getMessageAttachment.mockResolvedValue(FILE);
    renderAttachment(PRIVATE_PDF);
    expect(getMessageAttachment).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: /DOCUMENT/ }));
    await waitFor(() =>
      expect(saved).toEqual([[OBJECT_URL, 'attachment-5.pdf']]),
    );
    expect(getMessageAttachment).toHaveBeenCalledWith(7, 5);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(OBJECT_URL);
  });

  test('a refused document download says so', async () => {
    getMessageAttachment.mockRejectedValue({ status: 403 });
    renderAttachment(PRIVATE_PDF);
    await userEvent.click(screen.getByRole('button', { name: /DOCUMENT/ }));
    expect(await screen.findByText(UNAVAILABLE)).toBeInTheDocument();
  });

  test('an image shipped with the site is linked directly', () => {
    const url = '/assets/images/demo/hotel/hotel-1.svg';
    renderAttachment({ ...PRIVATE_IMAGE, url, requires_auth: false });
    expect(screen.getByRole('img')).toHaveAttribute('src', url);
    expect(getMessageAttachment).not.toHaveBeenCalled();
  });
});
