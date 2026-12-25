/** `auth` query-key factory (FRONTEND_ARCHITECTURE.md §14.1). */
const authKeys = {
  all: ['auth'],
  twoFactorStatus: () => [...authKeys.all, 'twoFactorStatus'],
  enrollment: (challengeToken, attempt) => [
    ...authKeys.all,
    'enrollment',
    challengeToken,
    attempt,
  ],
  sessions: () => [...authKeys.all, 'sessions'],
};

export default authKeys;
