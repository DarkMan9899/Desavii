/** SettingsSection — one titled panel of the account settings page. */

import { useId } from 'react';
import PropTypes from 'prop-types';
import { Card } from '@desavii/ui/components/primitives';
import { Inline, Stack } from '@desavii/ui/components/layout';
import styles from './SettingsSection.module.scss';

export default function SettingsSection({ icon: Icon, heading, children }) {
  const headingId = useId();
  return (
    <Card as="section" padding="lg" aria-labelledby={headingId}>
      <Stack gap="4">
        <Inline gap="3" align="center" wrap={false}>
          <span className={styles.icon} aria-hidden="true">
            <Icon />
          </span>
          <h2 id={headingId} className={styles.heading}>
            {heading}
          </h2>
        </Inline>
        {children}
      </Stack>
    </Card>
  );
}

SettingsSection.propTypes = {
  icon: PropTypes.elementType.isRequired,
  heading: PropTypes.string.isRequired,
  children: PropTypes.node.isRequired,
};
