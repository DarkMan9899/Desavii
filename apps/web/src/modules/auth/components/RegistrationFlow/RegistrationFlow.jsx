/**
 * RegistrationFlow — the registration pages (Phase 1.8 closure): the form
 * under the page's own heading (`children`), then "check your email". The
 * second step looks the same whether or not the address already has an
 * account; only the email tells. Going back keeps what was typed, except
 * the password, which stays with the form.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import CheckEmail from '../CheckEmail/CheckEmail.jsx';
import RegisterForm from '../RegisterForm/RegisterForm.jsx';

export default function RegistrationFlow({
  variant = 'customer',
  headingClassName,
  children,
}) {
  const [requested, setRequested] = useState(null);
  const [details, setDetails] = useState(undefined);

  function handleRequested({ password, ...fields }, resendToken) {
    setDetails(fields);
    setRequested({ email: fields.email, resendToken });
  }

  if (requested) {
    return (
      <CheckEmail
        email={requested.email}
        resendToken={requested.resendToken}
        headingClassName={headingClassName}
        onChangeDetails={() => setRequested(null)}
      />
    );
  }
  return (
    <>
      {children}
      <RegisterForm
        variant={variant}
        initialValues={details}
        onRequested={(fields, resendToken) =>
          handleRequested(fields, resendToken)
        }
      />
    </>
  );
}

/* eslint-disable react/require-default-props -- inline ES6 default above */
RegistrationFlow.propTypes = {
  variant: PropTypes.oneOf(['customer', 'partner']),
  headingClassName: PropTypes.string.isRequired,
  children: PropTypes.node.isRequired,
};
/* eslint-enable react/require-default-props */
