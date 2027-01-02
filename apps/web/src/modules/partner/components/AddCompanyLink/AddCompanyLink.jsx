/**
 * Adds one more company of the person's own (D02), next to the company the
 * workspace acts for. It opens the same application as the first company's.
 * In a header without room for the words only the plus sign shows.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import RouterLink from '../../../../components/RouterLink.jsx';
import useMediaQuery from '../../../../hooks/useMediaQuery.js';
import {
  NEW_COMPANY,
  partnerApplicationPath,
} from '../../../../utils/authDestinations.js';
import styles from './AddCompanyLink.module.scss';

// From the design system's `tablet` to one pixel under its `desktop`: the
// link is in the header there, beside the search. On a phone it is in the
// menu.
const TIGHT_HEADER_MEDIA_QUERY = '(min-width: 768px) and (max-width: 1439px)';

export default function AddCompanyLink() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const isIconOnly = useMediaQuery(TIGHT_HEADER_MEDIA_QUERY);
  const label = t('partner.companySwitcher.addCompany');

  return (
    <RouterLink
      href={partnerApplicationPath(locale, NEW_COMPANY)}
      className={styles.link}
      aria-label={isIconOnly ? label : undefined}
      title={isIconOnly ? label : undefined}
    >
      <Plus aria-hidden="true" focusable="false" />
      {!isIconOnly && label}
    </RouterLink>
  );
}
