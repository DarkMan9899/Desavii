import { describe, expect, test } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import en from '../../../public/locales/en/common.json';
import hy from '../../../public/locales/hy/common.json';
import ru from '../../../public/locales/ru/common.json';
import CompanyDescriptionField from './CompanyDescriptionField.jsx';

const NOTICE = hy.partner.profile.fields.descriptionLanguageCheck;
const NONE = { en: '', hy: '', ru: '' };

// eslint-disable-next-line react/prop-types -- a form around the field
function Form({ descriptions }) {
  const { control } = useForm({ defaultValues: { descriptions } });
  return <CompanyDescriptionField control={control} />;
}

describe('CompanyDescriptionField', () => {
  test('asks to check the language of texts saved earlier, and changes none', () => {
    render(<Form descriptions={{ ...NONE, hy: 'About us' }} />);
    expect(screen.getByText(NOTICE)).toBeVisible();
    expect(screen.getByRole('textbox')).toHaveValue('About us');
  });

  test('a new description is not about earlier ones, also while it is typed', async () => {
    render(<Form descriptions={NONE} />);
    await userEvent.type(screen.getByRole('textbox'), 'New');
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
  });

  test('has the notice in every language', () => {
    const texts = [en, hy, ru].map(
      ({ partner }) => partner.profile.fields.descriptionLanguageCheck,
    );
    expect(new Set(texts.filter(Boolean)).size).toBe(3);
  });
});
