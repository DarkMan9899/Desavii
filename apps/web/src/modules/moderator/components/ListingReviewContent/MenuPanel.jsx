/**
 * A restaurant's menu, language by language. It opens on the reader's
 * language, or on the first one the restaurant wrote a menu in.
 */

import { useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Card } from '@desavii/ui/components/primitives';
import { GuestSections } from '../../../admin/index.js';
import {
  AuthoringLocaleTabs,
  ListingMenuSection,
} from '../../../listings/index.js';

export default function MenuPanel({ menusByLocale }) {
  const { t } = useTranslation();
  const { locale: readerLocale } = useParams();
  const written = Object.keys(menusByLocale).filter(
    (code) => menusByLocale[code].length > 0,
  );
  const [chosen, setChosen] = useState(null);
  if (written.length === 0) return null;

  const isWritten = Object.fromEntries(
    Object.keys(menusByLocale).map((code) => [code, written.includes(code)]),
  );
  const locale =
    chosen ?? (isWritten[readerLocale] ? readerLocale : written[0]);

  return (
    <Card padding="lg">
      <AuthoringLocaleTabs
        activeLocale={locale}
        onChange={setChosen}
        completionByLocale={isWritten}
        ariaLabel={t('pages.listingDetail.menu.heading')}
      >
        <GuestSections>
          <ListingMenuSection
            menus={menusByLocale[locale]}
            locale={readerLocale}
            sectionId="menu"
          />
          {!isWritten[locale] && <p>{t('moderator.listing.noMenu')}</p>}
        </GuestSections>
      </AuthoringLocaleTabs>
    </Card>
  );
}

MenuPanel.propTypes = {
  // Every site language, with an empty list where no menu is written.
  menusByLocale: PropTypes.objectOf(PropTypes.arrayOf(PropTypes.shape({})))
    .isRequired,
};
