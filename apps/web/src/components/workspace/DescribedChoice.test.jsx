import { useState } from 'react';
import { describe, expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DescribedChoice from './DescribedChoice.jsx';

const OPTIONS = [
  { value: 'IMPORT', label: 'Import', summary: 'Reads another calendar.' },
  { value: 'EXPORT', label: 'Share', summary: 'Gives out this calendar.' },
];

function Example() {
  const [value, setValue] = useState('IMPORT');
  return (
    <DescribedChoice
      label="Purpose"
      options={OPTIONS}
      value={value}
      onChange={setValue}
    />
  );
}
const importing = () => screen.getByRole('radio', { name: /^Import/ });
const sharing = () => screen.getByRole('radio', { name: /^Share/ });

describe('DescribedChoice (apps/web/src/components/workspace)', () => {
  test('is one named group whose options say what they mean', () => {
    render(<Example />);

    expect(screen.getByRole('group', { name: 'Purpose' })).toBeInTheDocument();
    expect(
      screen.getByRole('radio', { name: 'Import Reads another calendar.' }),
    ).toBeChecked();
    expect(
      screen.getByRole('radio', { name: 'Share Gives out this calendar.' }),
    ).not.toBeChecked();
  });

  test('changes by mouse and by arrow keys', async () => {
    const user = userEvent.setup();
    render(<Example />);

    await user.click(screen.getByText('Gives out this calendar.'));
    expect(sharing()).toBeChecked();
    await user.keyboard('{ArrowUp}');
    expect(importing()).toBeChecked();
  });
});
