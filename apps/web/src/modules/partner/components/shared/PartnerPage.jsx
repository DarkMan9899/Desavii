/**
 * A page about the selected company, in the workspace it is open in: its
 * path starts at that workspace's own Dashboard.
 */

import { useTranslation } from 'react-i18next';
import WorkspacePage from '../../../../components/workspace/WorkspacePage.jsx';
import useCompanyWorkspace from '../../../../hooks/useCompanyWorkspace.js';
import usePartnerHref from '../../hooks/usePartnerHref.js';

export default function PartnerPage(props) {
  const { t } = useTranslation();
  const partnerHref = usePartnerHref();
  const workspace = useCompanyWorkspace();
  return (
    <WorkspacePage
      home={{ label: t(`${workspace}.nav.dashboard`), href: partnerHref() }}
      // eslint-disable-next-line react/jsx-props-no-spreading -- the same page, with the workspace's home
      {...props}
    />
  );
}
