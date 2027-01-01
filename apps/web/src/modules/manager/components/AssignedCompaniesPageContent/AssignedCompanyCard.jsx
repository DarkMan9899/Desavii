/**
 * One assigned company: who it is, what waits in it, and its pages. Opening
 * a page first makes the company the one the workspace acts for, so the
 * ways in are buttons, not addresses.
 */

import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import CompanyAvatar from '../../../../components/CompanyAvatar/CompanyAvatar.jsx';
import DetailList from '../../../../components/workspace/DetailList.jsx';
import StatusBadge from '../../../../components/workspace/StatusBadge.jsx';
import TextLink from '../../../../components/workspace/TextLink.jsx';
import { usePartnerContext } from '../../../../contexts/PartnerContext.jsx';
import useWorkspaceFormat from '../../../../hooks/useWorkspaceFormat.js';
import {
  AnswerDeadline,
  useOpenCompany,
  usePartnerHref,
} from '../../../partner/index.js';
import { companySummaryShape } from '../shared/companySummaryShape.js';
import SelectedBadge from '../shared/SelectedBadge.jsx';
import styles from './AssignedCompanyCard.module.scss';

const PREFIX = 'manager.companies.card';
const AVATAR_SIZE = 56;
// Every one of them is a right of a company's Manager (D24).
const PAGES = ['bookings', 'calendar', 'listings', 'reviews', 'analytics'];

export default function AssignedCompanyCard({ company }) {
  const { t, i18n } = useTranslation();
  const { formatDate, formatNumber } = useWorkspaceFormat();
  const managerHref = usePartnerHref();
  const openCompany = useOpenCompany();
  const { activePartnerId } = usePartnerContext();
  const {
    partner_id: partnerId,
    display_name: name,
    bookings,
    listings,
    availability,
  } = company;
  const listingCount = Object.values(listings.by_status).reduce(
    (total, value) => total + value,
    0,
  );

  return (
    <article className={styles.card} aria-label={name}>
      <div className={styles.identity}>
        <CompanyAvatar
          name={name}
          logoUrl={company.logo_url}
          seed={partnerId}
          size={AVATAR_SIZE}
        />
        <div className={styles.text}>
          <h2 className={styles.name}>{name}</h2>
          <p className={styles.meta}>
            {t(`${PREFIX}.assignedOn`, {
              date: formatDate(company.assigned_at),
            })}
          </p>
        </div>
        <div className={styles.badges}>
          {partnerId === activePartnerId && <SelectedBadge />}
          <StatusBadge
            kind="partnerVerification"
            status={company.verification_status}
          />
        </div>
      </div>

      <DetailList
        items={[
          {
            label: t(`${PREFIX}.pending`),
            value: (
              <span className={styles.pending}>
                {formatNumber(bookings.pending)}
                {bookings.answer_by && (
                  <AnswerDeadline answerBy={bookings.answer_by} />
                )}
              </span>
            ),
          },
          {
            label: t(`${PREFIX}.today`),
            value: formatNumber(bookings.today),
          },
          {
            label: t(`${PREFIX}.upcoming`),
            value: formatNumber(bookings.upcoming),
          },
          {
            label: t(`${PREFIX}.listings`),
            value: t(`${PREFIX}.ofTotal`, {
              value: formatNumber(listings.by_status.PUBLISHED ?? 0),
              total: formatNumber(listingCount),
            }),
          },
          {
            label: t(`${PREFIX}.attention`),
            value: formatNumber(listings.need_attention),
          },
          {
            label: t(`${PREFIX}.unavailable`),
            value: t(`${PREFIX}.ofTotal`, {
              value: formatNumber(availability.unavailable_today),
              total: formatNumber(availability.units),
            }),
          },
        ]}
      />

      <div className={styles.footer}>
        <div
          role="group"
          aria-label={t(`${PREFIX}.pages`, { company: name })}
          className={styles.pages}
        >
          {PAGES.map((page) => (
            <Button
              key={page}
              variant="secondary"
              size="sm"
              onClick={() => openCompany(partnerId, managerHref(page))}
            >
              {t(`manager.nav.${page}`)}
            </Button>
          ))}
        </div>
        {company.verification_status === 'APPROVED' && (
          <TextLink href={`/${i18n.language}/companies/${company.slug}`}>
            {t(`${PREFIX}.publicPage`)}
          </TextLink>
        )}
      </div>
    </article>
  );
}

AssignedCompanyCard.propTypes = { company: companySummaryShape.isRequired };
