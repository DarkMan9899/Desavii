/**
 * What a listing still needs before it can be sent for review, outside the
 * wizard: the same checklist as its Final check, each item opening the step
 * that fixes it.
 */

import PropTypes from 'prop-types';
import { usePublishReadiness } from '../../hooks/usePublishReadiness.js';
import { getReadinessStepId } from '../../utils/publishReadiness.js';
import ListingCompletenessWidget from '../PartnerListingWizard/ListingCompletenessWidget.jsx';
import { WIZARD_STEPS } from '../PartnerListingWizard/wizardSteps.js';

export default function ListingReadinessPanel({
  listingId,
  offeringsHref,
  onOpenStep,
}) {
  const readiness = usePublishReadiness(listingId);
  return (
    <ListingCompletenessWidget
      readiness={readiness}
      steps={WIZARD_STEPS}
      menuHref={offeringsHref}
      onFixIssue={(issue) => onOpenStep(getReadinessStepId(issue), issue.field)}
      onOpenStep={onOpenStep}
    />
  );
}

ListingReadinessPanel.propTypes = {
  listingId: PropTypes.number.isRequired,
  // Where the menu or the catalog of this listing is edited.
  offeringsHref: PropTypes.string.isRequired,
  // `(stepId, field)`: the wizard step, and the field that needs attention.
  onOpenStep: PropTypes.func.isRequired,
};
