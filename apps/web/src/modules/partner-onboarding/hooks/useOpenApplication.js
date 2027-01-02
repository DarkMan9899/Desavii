/**
 * Which company's application is open. The address names it
 * (`?company=<id>`, or `new` for one more company); without a name it is
 * the one that needed its owner most when the page opened, and an empty form
 * for a person without any. It stays that one: what is being filled in is not
 * taken away by a change of any company's status. A company that is not
 * theirs is never replaced by another one.
 *
 * @param {Array<{partner_id: number, verification_status: string}>} companies
 *   the person's own, from `GET /partners/applications`.
 * @returns {{company?: object, isMissing: boolean, open: (id: number) => void}}
 *   `company` is left out while a new one is being added.
 */

import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { NEW_COMPANY } from '../../../utils/authDestinations.js';
import { ATTENTION_ORDER } from '../constants/applicationStatus.js';

const PARAMETER = 'company';

function findMostUrgent(companies) {
  const urgent = ATTENTION_ORDER.find((status) =>
    companies.some((company) => company.verification_status === status),
  );
  return companies.find((company) => company.verification_status === urgent);
}

export default function useOpenApplication(companies) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [firstId] = useState(() => findMostUrgent(companies)?.partner_id);
  const requested = searchParams.get(PARAMETER) ?? String(firstId ?? '');

  const open = useCallback(
    (id) => setSearchParams({ [PARAMETER]: String(id) }, { replace: true }),
    [setSearchParams],
  );

  const company = companies.find(
    ({ partner_id: companyId }) => String(companyId) === requested,
  );
  return {
    company,
    isMissing: !company && ![NEW_COMPANY, ''].includes(requested),
    open,
  };
}
