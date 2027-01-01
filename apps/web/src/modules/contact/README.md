# Module: contact

**Specification:** see `FRONTEND_ARCHITECTURE.md` Chapter 6 (Feature
Module Architecture) for this module's dependency rules.

## What it does

The message to the platform's own team. `ContactInquiryForm` is on the public
contact page, where it asks who writes, and on `/:locale/account/support`
(`SupportPageContent`), where it writes in the name of the signed-in person
(`sender`). A customer has no list of their requests: the answer comes by
email, and the page says so. The queries and the mutation for the admin side
are used by the Admin Workspace.
