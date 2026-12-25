/**
 * The registration form's rejected submissions, shown on its own fields
 * (`hooks/useServerFieldErrors.js`).
 */

import useServerFieldErrors from '../../../../hooks/useServerFieldErrors.js';
import { REGISTER_FIELDS } from './registerFieldRules.js';

export default function useRegisterServerErrors(error, setError) {
  return useServerFieldErrors(error, setError, REGISTER_FIELDS);
}
