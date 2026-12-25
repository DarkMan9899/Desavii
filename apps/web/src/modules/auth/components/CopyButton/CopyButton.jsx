/** CopyButton — copies `text` and says whether it worked. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Copy } from 'lucide-react';
import { Button } from '@desavii/ui/components/primitives';
import { useToast } from '../../../../contexts/ToastContext.jsx';

export default function CopyButton({ text, label }) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      showToast(t('auth.twoFactor.copied'), { variant: 'success' });
    } catch {
      showToast(t('auth.twoFactor.copyFailed'), { variant: 'danger' });
    }
  }

  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={() => handleCopy()}
      iconLeft={<Copy />}
    >
      {label}
    </Button>
  );
}

CopyButton.propTypes = {
  text: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired,
};
