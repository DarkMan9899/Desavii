/**
 * Company profile (`/:locale/partner/profile`): what customers see on the
 * company's public page. Every member can read it; those who manage the
 * profile change the details, one description per language, the logo and
 * the cover picture. The server checks the same right.
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import CompanyAvatar from '../../../../components/CompanyAvatar/CompanyAvatar.jsx';
import DetailColumns from '../../../../components/workspace/DetailColumns.jsx';
import DetailState from '../../../../components/workspace/DetailState.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import {
  usePartnerCapability,
  PARTNER_CAPABILITIES,
} from '../../../availability/index.js';
import { useMyCompanyProfileQuery } from '../../queries/useMyCompanyProfileQuery.js';
import { useUpdateCompanyProfileMutation } from '../../mutations/useUpdateCompanyProfileMutation.js';
import { useUploadCompanyLogoMutation } from '../../mutations/useUploadCompanyLogoMutation.js';
import { useUploadCompanyCoverMutation } from '../../mutations/useUploadCompanyCoverMutation.js';
import PartnerPage from '../shared/PartnerPage.jsx';
import CompanyFacts from './CompanyFacts.jsx';
import CompanyPicture from './CompanyPicture.jsx';
import CompanyProfileForm from './CompanyProfileForm.jsx';
import styles from './PartnerProfilePageContent.module.scss';

const PREFIX = 'partner.profile';
const LOGO_SIZE = 96;

export default function PartnerProfilePageContent() {
  const { t } = useTranslation();
  const { locale } = useParams();
  const { activePartnerId } = usePartnerContext();
  const canManage = usePartnerCapability(
    PARTNER_CAPABILITIES.MANAGE_COMPANY_PROFILE,
  );
  const profileQuery = useMyCompanyProfileQuery(activePartnerId);
  const update = useUpdateCompanyProfileMutation(activePartnerId);
  const uploadLogo = useUploadCompanyLogoMutation(activePartnerId);
  const uploadCover = useUploadCompanyCoverMutation(activePartnerId);
  const { data: profile } = profileQuery;

  if (!profile) {
    return (
      <PartnerPage title={t(`${PREFIX}.heading`)}>
        <DetailState
          query={profileQuery}
          errorTitle={t(`${PREFIX}.error.title`)}
        />
      </PartnerPage>
    );
  }

  const pictures = (
    <Panel
      title={t(`${PREFIX}.sections.media`)}
      description={canManage ? t(`${PREFIX}.sections.mediaHint`) : undefined}
    >
      <CompanyPicture
        title={t(`${PREFIX}.pictures.logo`)}
        hint={t(`${PREFIX}.pictures.logoHint`)}
        uploadLabel={t(`${PREFIX}.uploadLogo`)}
        successMessage={t(`${PREFIX}.logoUploadSuccess`)}
        onUpload={(file) => uploadLogo.mutateAsync(file)}
        isUploading={uploadLogo.isPending}
        canManage={canManage}
      >
        <CompanyAvatar
          name={profile.display_name}
          logoUrl={profile.logo_url}
          seed={profile.id}
          size={LOGO_SIZE}
        />
      </CompanyPicture>
      <CompanyPicture
        title={t(`${PREFIX}.pictures.cover`)}
        hint={t(`${PREFIX}.pictures.coverHint`)}
        uploadLabel={t(`${PREFIX}.uploadCover`)}
        successMessage={t(`${PREFIX}.coverUploadSuccess`)}
        onUpload={(file) => uploadCover.mutateAsync(file)}
        isUploading={uploadCover.isPending}
        canManage={canManage}
      >
        {profile.cover_url ? (
          <img src={profile.cover_url} alt="" className={styles.cover} />
        ) : (
          <p className={styles.noCover}>{t(`${PREFIX}.pictures.noCover`)}</p>
        )}
      </CompanyPicture>
    </Panel>
  );

  return (
    <PartnerPage
      title={t(`${PREFIX}.heading`)}
      description={t(`${PREFIX}.description`)}
      actions={
        profile.slug && (
          <TextLink href={`/${locale}/companies/${profile.slug}`}>
            {t(`${PREFIX}.viewPublicProfile`)}
          </TextLink>
        )
      }
    >
      <DetailColumns aside={pictures}>
        {canManage ? (
          <CompanyProfileForm
            key={activePartnerId}
            profile={profile}
            onSave={(changes) => update.mutateAsync(changes)}
            isSaving={update.isPending}
          />
        ) : (
          <CompanyFacts profile={profile} />
        )}
      </DetailColumns>
    </PartnerPage>
  );
}
