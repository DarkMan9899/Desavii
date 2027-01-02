/**
 * CompanyIdentity — the company a workspace acts for, in the header of
 * every page: its logo, its name and what the person is to it. With several
 * companies the name is the selector that changes it (`switcher`) and the
 * logo leads to the page about them; with one the whole of it does.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { ShieldCheck } from 'lucide-react';
import CompanyAvatar from '../CompanyAvatar/CompanyAvatar.jsx';
import RouterLink from '../RouterLink.jsx';
import styles from './CompanyIdentity.module.scss';

const AVATAR_SIZE = 36;

export default function CompanyIdentity({
  company,
  logoUrl = undefined,
  relation,
  isVerified,
  href,
  linkLabel,
  switcher = undefined,
}) {
  const { t } = useTranslation();
  const avatar = (
    <CompanyAvatar
      name={company.display_name}
      logoUrl={logoUrl}
      seed={company.partner_id}
      size={AVATAR_SIZE}
    />
  );
  const meta = (
    <span className={styles.meta}>
      {relation}
      {isVerified && (
        <span className={styles.verified}>
          <ShieldCheck aria-hidden="true" focusable="false" />
          {t('companies.card.verified')}
        </span>
      )}
    </span>
  );

  if (switcher) {
    return (
      <div className={styles.context}>
        <RouterLink
          href={href}
          className={styles.avatarLink}
          aria-label={linkLabel}
        >
          {avatar}
        </RouterLink>
        <div className={styles.switcher}>{switcher}</div>
        <span className={styles.switcherMeta}>{meta}</span>
      </div>
    );
  }

  return (
    <RouterLink href={href} className={styles.context}>
      {avatar}
      <span className={styles.text}>
        <span className={styles.name}>{company.display_name}</span>
        {meta}
      </span>
    </RouterLink>
  );
}

CompanyIdentity.propTypes = {
  company: PropTypes.shape({
    partner_id: PropTypes.number.isRequired,
    display_name: PropTypes.string.isRequired,
  }).isRequired,
  logoUrl: PropTypes.string,
  // What the person is to the company, in words.
  relation: PropTypes.node.isRequired,
  isVerified: PropTypes.bool.isRequired,
  // The page about the company, and its name where only the logo leads there.
  href: PropTypes.string.isRequired,
  linkLabel: PropTypes.string.isRequired,
  // The company selector, when there is something to choose.
  switcher: PropTypes.node,
};
