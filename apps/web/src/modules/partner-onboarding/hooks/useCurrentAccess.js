/**
 * A company or a decision this tab does not know of yet makes it read the
 * person's access again, so that the workspace of the company opens.
 *
 * @param {Array<{partner_id: number, verification_status: string}>} companies
 *   as the server has them now.
 */

import { useEffect } from 'react';
import { useAuth } from '../../../contexts/AuthContext.jsx';

export default function useCurrentAccess(companies) {
  const { partnerships = [], refreshUser } = useAuth();
  const hasNews = companies.some(
    (company) =>
      !partnerships.some(
        (known) =>
          known.partner_id === company.partner_id &&
          known.verification_status === company.verification_status,
      ),
  );

  useEffect(() => {
    // Unread access leaves the links as they were: the next page reads it too.
    if (hasNews) refreshUser().catch(() => {});
  }, [hasNews, refreshUser]);
}
