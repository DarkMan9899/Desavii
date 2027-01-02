# Module: messaging

**Specification:** see `FRONTEND_ARCHITECTURE.md` Chapter 6 (Feature
Module Architecture) for this module's dependency rules.

## What it does

Conversations between travellers and companies. `MessagingPageContent` is the
page of every workspace: the list beside the open conversation, or one at a
time on a phone. `CustomerMessagesPageContent` is the account's version, where
a conversation leads to the booking it is about. `RecentConversationsPanel` is
on the account's Overview, `MessagingBell` in the headers.

- A conversation opens at its newest message and follows new ones while the
  reader is there (`hooks/useLatestInView.js`).
- A missing conversation, or somebody else's, is "not found", without a retry.
- Messages are asked for again at intervals. A live connection is a later
  phase (TD-067).
- Attachments are private: they are read through the API as the signed-in
  person, never from a public address.
