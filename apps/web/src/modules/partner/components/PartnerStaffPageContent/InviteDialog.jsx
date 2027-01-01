/** Invites somebody to the company by email, with the role they will have. */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Input } from '@desavii/ui/components/form-controls';
import FormDialog from '../../../../components/workspace/FormDialog.jsx';
import { isEmailAddress } from '../../../../utils/contactFormat.js';
import { EMPLOYEE_ROLE_CODE } from '../../constants/staffRoles.js';
import RoleChoice from './RoleChoice.jsx';

const PREFIX = 'partner.staff.inviteModal';

export default function InviteDialog({ onClose, onInvite, isSending }) {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [roleCode, setRoleCode] = useState(EMPLOYEE_ROLE_CODE);
  const [error, setError] = useState(undefined);

  function submit() {
    const address = email.trim();
    if (!address) setError(t(`${PREFIX}.emailRequired`));
    else if (!isEmailAddress(address)) setError(t(`${PREFIX}.emailInvalid`));
    else onInvite({ email: address, roleCode });
  }

  return (
    <FormDialog
      title={t(`${PREFIX}.title`)}
      submitLabel={t(`${PREFIX}.submitAction`)}
      onClose={onClose}
      onSubmit={() => submit()}
      isSending={isSending}
    >
      <Input
        type="email"
        label={t(`${PREFIX}.emailLabel`)}
        helperText={t(`${PREFIX}.emailHint`)}
        required
        value={email}
        error={error}
        onChange={(event) => {
          setEmail(event.target.value);
          setError(undefined);
        }}
      />
      <RoleChoice value={roleCode} onChange={setRoleCode} />
    </FormDialog>
  );
}

InviteDialog.propTypes = {
  onClose: PropTypes.func.isRequired,
  onInvite: PropTypes.func.isRequired,
  isSending: PropTypes.bool.isRequired,
};
