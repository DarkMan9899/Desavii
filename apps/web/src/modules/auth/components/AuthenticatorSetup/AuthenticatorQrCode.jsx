/**
 * AuthenticatorQrCode — the only user of the QR library, loaded on demand
 * so the login page does not carry it. Drawn in the browser: the address in
 * it contains the secret and must not reach an image service.
 */

import PropTypes from 'prop-types';
import { QRCodeSVG } from 'qrcode.react';

// The quiet zone the QR standard requires, in modules.
const QUIET_ZONE_MODULES = 4;

export default function AuthenticatorQrCode({ value, title, className }) {
  return (
    <QRCodeSVG
      value={value}
      title={title}
      role="img"
      level="M"
      marginSize={QUIET_ZONE_MODULES}
      className={className}
    />
  );
}

AuthenticatorQrCode.propTypes = {
  value: PropTypes.string.isRequired,
  title: PropTypes.string.isRequired,
  className: PropTypes.string.isRequired,
};
