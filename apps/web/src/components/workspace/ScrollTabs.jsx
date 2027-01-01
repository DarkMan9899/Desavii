/** The shared `Tabs` for any number of tabs on any screen. */

import PropTypes from 'prop-types';
import { Tabs } from '@desavii/ui/components/navigation';
import styles from './ScrollTabs.module.scss';

export default function ScrollTabs({ label, tabs, activeTab, onChange }) {
  return (
    <div className={styles.tabs}>
      <Tabs
        ariaLabel={label}
        tabs={tabs}
        activeTabId={activeTab}
        onChange={onChange}
      />
    </div>
  );
}

ScrollTabs.propTypes = {
  label: PropTypes.string.isRequired,
  tabs: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
      panel: PropTypes.node,
    }),
  ).isRequired,
  activeTab: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
};
