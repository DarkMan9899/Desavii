import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CoverImageUploader from './CoverImageUploader.jsx';

const UPLOAD = 'Վերբեռնել շապիկի նկար';

function renderUploader(props) {
  const handlers = { onUpload: vi.fn(), onValidationError: vi.fn() };
  /* eslint-disable react/jsx-props-no-spreading -- each test sets its own few */
  const { container } = render(
    <CoverImageUploader isUploading={false} {...handlers} {...props} />,
  );
  /* eslint-enable react/jsx-props-no-spreading */
  return { ...handlers, input: container.querySelector('input[type="file"]') };
}

const file = (type) => new File(['x'], 'cover', { type });

describe('CoverImageUploader', () => {
  test('has one named button to choose a picture; the picture itself is not a second, nameless one', async () => {
    const { input } = renderUploader();
    const open = vi.spyOn(input, 'click');
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((button) => button.textContent)).toEqual([UPLOAD]);
    await userEvent.click(buttons[0]);
    expect(open).toHaveBeenCalledOnce();
  });

  test('sends a picture and refuses anything else', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { input, onUpload, onValidationError } = renderUploader();
    const picture = file('image/png');
    await user.upload(input, picture);
    expect(onUpload).toHaveBeenCalledWith(picture);
    await user.upload(input, file('text/plain'));
    expect(onUpload).toHaveBeenCalledOnce();
    expect(onValidationError).toHaveBeenCalledOnce();
  });
});
