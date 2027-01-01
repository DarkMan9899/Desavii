/** A page of the Admin Workspace. */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import useStaffWorkspace from '../../../../hooks/useStaffWorkspace.js';
import WorkspacePage from '../../../../components/workspace/WorkspacePage.jsx';

export default function AdminPage(props) {
  const { t } = useTranslation();
  const { locale } = useParams();
  const workspace = useStaffWorkspace();
  return (
    <WorkspacePage
      home={{
        label: t(`${workspace}.nav.dashboard`),
        href: `/${locale}/${workspace}`,
      }}
      // eslint-disable-next-line react/jsx-props-no-spreading -- the same page, with the workspace's home
      {...props}
    />
  );
}
