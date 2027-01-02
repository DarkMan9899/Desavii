/** The company's public details, for members who may only read them. */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Stack } from '@desavii/ui/components/layout';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import Panel from '../../../../components/workspace/Panel.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { EMPTY_VALUE } from '../../../../hooks/useWorkspaceFormat.js';
import { findShownDescription } from '../../../../utils/companyDescription.js';
import { SOCIAL_PLATFORMS, toFormValues } from './profileForm.js';

const PREFIX = 'partner.profile';

const link = (address, isExternal = false) =>
  address ? (
    <TextLink href={address} isExternal={isExternal}>
      {address.replace(/^(mailto|tel):/, '')}
    </TextLink>
  ) : (
    EMPTY_VALUE
  );

export default function CompanyFacts({ profile }) {
  const { t, i18n } = useTranslation();
  const { displayName, email, phone, website, socialLinks } =
    toFormValues(profile);
  const socialItems = SOCIAL_PLATFORMS.filter(
    (platform) => socialLinks[platform],
  ).map((platform) => ({
    label: t(`${PREFIX}.social.${platform}`),
    value: link(socialLinks[platform], true),
    isWide: true,
  }));

  return (
    <Stack gap="6">
      <Panel
        title={t(`${PREFIX}.sections.identity`)}
        description={t(`${PREFIX}.readOnly`)}
      >
        <DetailList
          items={[
            {
              label: t(`${PREFIX}.fields.displayNameLabel`),
              value: displayName,
            },
            {
              label: t(`${PREFIX}.fields.emailLabel`),
              value: link(email && `mailto:${email}`),
            },
            {
              label: t(`${PREFIX}.fields.phoneLabel`),
              value: link(phone && `tel:${phone}`),
            },
            {
              label: t(`${PREFIX}.fields.websiteLabel`),
              value: link(website, true),
            },
            {
              label: t(`${PREFIX}.fields.descriptionLabel`),
              value:
                findShownDescription(profile.translations, i18n.language) ||
                EMPTY_VALUE,
              isWide: true,
            },
          ]}
        />
      </Panel>
      {socialItems.length > 0 && (
        <Panel title={t(`${PREFIX}.sections.social`)}>
          <DetailList items={socialItems} />
        </Panel>
      )}
    </Stack>
  );
}

CompanyFacts.propTypes = {
  // eslint-disable-next-line react/forbid-prop-types -- the company as the API returns it
  profile: PropTypes.object.isRequired,
};
