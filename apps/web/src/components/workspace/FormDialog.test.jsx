import { describe, test, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FormDialog from './FormDialog.jsx';

const SEND = { name: 'Send' };

function renderDialog(props) {
  const handlers = { onSubmit: vi.fn(), onClose: vi.fn() };
  /* eslint-disable react/jsx-props-no-spreading -- each test sets its own few */
  render(
    <FormDialog title="Reason" submitLabel="Send" {...handlers} {...props}>
      <input aria-label="Text" />
    </FormDialog>,
  );
  /* eslint-enable react/jsx-props-no-spreading */
  return handlers;
}

describe('FormDialog', () => {
  test('its button in the footer submits the form without reloading the page', async () => {
    const { onSubmit } = renderDialog();
    const form = screen.getByRole('textbox').closest('form');
    const button = screen.getByRole('button', SEND);
    expect(form).not.toContainElement(button);
    expect(button).toHaveAttribute('form', form.id);
    await userEvent.click(button);
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  test('cannot be sent while something is missing', async () => {
    const { onSubmit } = renderDialog({ isDisabled: true });
    await userEvent.click(screen.getByRole('button', SEND));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('can be left with Cancel or Escape', async () => {
    const { onClose } = renderDialog();
    await userEvent.click(screen.getByRole('button', { name: 'Չեղարկել' }));
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  test('cannot be left or sent twice while it is sending', async () => {
    const { onClose, onSubmit } = renderDialog({ isSending: true });
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Չեղարկել' })).toBeDisabled();
    expect(screen.getByRole('button', SEND)).toBeDisabled();
    expect(onClose).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
