/**
 * The company an address asks for (`?company=12`), which the links of
 * notifications and emails about one company carry. Only a wish: the
 * workspace selects it when the person may act for it (`useActiveCompany`),
 * and then takes it out of the address, so that choosing another company
 * afterwards is not undone by a refresh.
 */

import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

const PARAM = 'company';

export default function useRequestedCompany() {
  const [params, setParams] = useSearchParams();
  const value = Number(params.get(PARAM));
  const requestedId = Number.isInteger(value) && value > 0 ? value : null;

  const forgetRequest = useCallback(
    () =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.delete(PARAM);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  return { requestedId, forgetRequest };
}
