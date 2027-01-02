/**
 * ContactPageContent — `/:locale/contact` (Phase 10 redesign; editorial
 * redesign in the 2026 public-frontend audit's static-page pass — see
 * `EditorialPageHero`'s own file header for the shared shell this now
 * uses).
 *
 * P1.6 (Master Roadmap): title/lead now come from the real CMS backend
 * (see `AboutPageContent.jsx`'s identical comment for the fallback
 * reasoning). Also removes the phone contact row entirely — it was a
 * fabricated placeholder number (`+374 10 000 000`, an obviously fake
 * trailing-zeros number), which is worse than no phone option at all;
 * email is one real, working contact channel alongside the form below.
 *
 * Sprint G: adds a real submission form, now that `POST /contact`
 * (migration 0043, `apps/api/src/modules/contact/`) actually exists —
 * the previous version's own header comment explained the form was
 * deliberately omitted because no backend endpoint existed yet; that
 * gap is now closed. Mirrors `RegisterForm.jsx`'s exact react-hook-form
 * + `@desavii/ui` form-controls pattern (Controller per field, inline
 * `error`/`helperText`, `Button loading={isPending}`). On success the
 * form is replaced by an inline confirmation (never a toast alone — the
 * confirmation needs to persist long enough to read the reply-to email
 * back); on failure the typed values are left exactly as the visitor
 * left them (RHF's `reset()` is only ever called on success).
 */

import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Mail, Clock, MessageCircle } from 'lucide-react';
import EditorialPageHero from '../../../../components/EditorialPageHero/EditorialPageHero.jsx';
import useSeo from '../../../../seo/useSeo.js';
import { buildBreadcrumbListSchema } from '../../../../seo/structuredData.js';
import { useCmsPageQuery } from '../../queries/useCmsPageQuery.js';
import { ContactInquiryForm, SUPPORT_EMAIL } from '../../../contact/index.js';
import styles from './ContactPageContent.module.scss';

export default function ContactPageContent() {
  const { t, i18n } = useTranslation();
  const { locale } = useParams();
  const { data: cmsPage } = useCmsPageQuery('contact', i18n.language);
  const title = cmsPage?.title ?? t('cms.contact.title');
  const lead = cmsPage?.content ?? t('cms.contact.lead');

  const breadcrumbItems = [
    { label: t('nav.home'), href: `/${locale}` },
    { label: title, href: `/${locale}/contact` },
  ];

  useSeo({
    title: `${title} | ${t('app.name')}`,
    description: lead,
    locale,
    path: 'contact',
    jsonLd: [buildBreadcrumbListSchema(breadcrumbItems)],
  });

  return (
    <div className={styles.page}>
      <EditorialPageHero
        breadcrumbItems={breadcrumbItems}
        heroSeed="contact"
        icon={MessageCircle}
        eyebrow={t('cms.contact.eyebrow')}
        title={title}
        lead={lead}
      />
      <div className={styles.methods}>
        <a href={`mailto:${SUPPORT_EMAIL}`} className={styles.emailCard}>
          <span className={styles.methodIcon} aria-hidden="true">
            <Mail size={22} />
          </span>
          <span className={styles.methodBody}>
            <span className={styles.methodLabel}>{SUPPORT_EMAIL}</span>
          </span>
        </a>
        <div className={styles.hoursCard}>
          <span className={styles.methodIcon} aria-hidden="true">
            <Clock size={22} />
          </span>
          <span className={styles.methodBody}>
            <span className={styles.methodLabel}>{t('cms.contact.hours')}</span>
          </span>
        </div>
      </div>
      <section className={styles.formSection}>
        <h2 className={styles.formHeading}>{t('cms.contact.formHeading')}</h2>
        <p className={styles.formDescription}>
          {t('cms.contact.formDescription')}
        </p>
        <ContactInquiryForm />
      </section>
    </div>
  );
}
