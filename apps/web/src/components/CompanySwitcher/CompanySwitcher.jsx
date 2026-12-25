/**
 * CompanySwitcher (Phase 1.5): the one company selector both workspaces
 * use, extracted unchanged from Sprint F's `ManagerCompanySwitcher` (same
 * `Select`, same restraint). It renders nothing when there is no real
 * choice (zero or one company). Purely presentational: the caller passes
 * the authorized `companies` and the active id, and `onSelect` goes to
 * `useActiveCompany#selectCompany`, which ignores any id outside that list.
 */

import PropTypes from 'prop-types';
import { Select } from '@desavii/ui/components/form-controls';
import useSelectTexts from '../../hooks/useSelectTexts.js';

export default function CompanySwitcher({
  companies,
  activeCompanyId = null,
  onSelect,
  label,
}) {
  const selectTexts = useSelectTexts();

  if (companies.length <= 1) return null;

  const options = companies.map((company) => ({
    value: String(company.partner_id),
    label: company.display_name,
  }));

  return (
    <Select
      placeholder={selectTexts.placeholder}
      searchPlaceholder={selectTexts.searchPlaceholder}
      noOptionsMessage={selectTexts.noOptionsMessage}
      ariaLabel={label}
      options={options}
      value={String(activeCompanyId ?? '')}
      onChange={(value) => onSelect(Number(value))}
    />
  );
}

CompanySwitcher.propTypes = {
  companies: PropTypes.arrayOf(
    PropTypes.shape({
      partner_id: PropTypes.number.isRequired,
      display_name: PropTypes.string.isRequired,
    }),
  ).isRequired,
  activeCompanyId: PropTypes.number,
  onSelect: PropTypes.func.isRequired,
  label: PropTypes.string.isRequired,
};
