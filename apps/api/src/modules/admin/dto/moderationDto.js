/** Responses of the moderation overview (`/admin/moderation/*`). */

export function toModerationQueuesResponse(queues) {
  return {
    listings: queues.listings,
    companies: queues.companies,
    reviews: queues.reviews,
    reported_reviews: queues.reportedReviews,
  };
}

export function toModerationDecisionResponse(decision) {
  return {
    id: decision.id,
    subject: decision.subject,
    action: decision.action,
    target_id: decision.targetId,
    decision: decision.decision,
    previous: decision.previous,
    notes: decision.notes,
    closed_reports: decision.closedReports,
    listing_title: decision.listingTitle,
    company_name: decision.companyName,
    actor_name: decision.actorName,
    created_at: decision.createdAt,
  };
}

export function toDecisionSummaryResponse(summary) {
  return {
    period: {
      range: summary.period.range,
      from: summary.period.from,
      to: summary.period.to,
    },
    total: summary.total,
    own: summary.own,
    subjects: summary.subjects,
  };
}
