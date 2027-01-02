/**
 * Narrows the listings to one company, found by name. The company is kept
 * in the address by its number, so its name is asked for.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { Button } from '@desavii/ui/components/primitives';
import {
  RecordPickerDialog,
  useAdminPartnerDetailQuery,
  useAdminPartnersQuery,
} from '../../../admin/index.js';
import styles from './CompanyFilter.module.scss';

const ICON_SIZE = 16;
const PREFIX = 'moderator.listings.company';

function CompanyPicker({ onChoose, onClose }) {
  const { t } = useTranslation();
  const [keyword, setKeyword] = useState('');
  const query = useAdminPartnersQuery({ keyword });
  const companies = query.data?.pages[0].results ?? [];

  return (
    <RecordPickerDialog
      isOpen
      onClose={onClose}
      title={t(`${PREFIX}.choose`)}
      searchLabel={t('admin.partners.filters.keywordLabel')}
      searchPlaceholder={t('admin.partners.filters.keywordPlaceholder')}
      keyword={keyword}
      onSearch={setKeyword}
      query={query}
      options={companies.map((company) => ({
        id: company.id,
        name: company.display_name,
        detail: company.email ?? undefined,
      }))}
      emptyText={t('admin.partners.empty.title')}
      confirmLabel={t(`${PREFIX}.apply`)}
      onConfirm={({ id }) => onChoose(String(id))}
    />
  );
}

CompanyPicker.propTypes = {
  onChoose: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default function CompanyFilter({ partnerId, onChange }) {
  const { t } = useTranslation();
  const [isChoosing, setIsChoosing] = useState(false);
  const query = useAdminPartnerDetailQuery(partnerId, {
    enabled: partnerId !== '',
  });
  const name =
    query.data?.display_name ??
    t('workspace.common.recordNumber', { id: partnerId });

  return (
    <div className={styles.filter}>
      <Button variant="secondary" fullWidth onClick={() => setIsChoosing(true)}>
        {partnerId === ''
          ? t(`${PREFIX}.all`)
          : t(`${PREFIX}.chosen`, { name })}
      </Button>
      {partnerId !== '' && (
        <Button
          variant="ghost"
          onClick={() => onChange('')}
          ariaLabel={t(`${PREFIX}.clear`)}
          iconLeft={<X size={ICON_SIZE} aria-hidden="true" />}
        />
      )}
      {isChoosing && (
        <CompanyPicker
          onChoose={onChange}
          onClose={() => setIsChoosing(false)}
        />
      )}
    </div>
  );
}

CompanyFilter.propTypes = {
  // As the address holds it; empty for all companies.
  partnerId: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
};
