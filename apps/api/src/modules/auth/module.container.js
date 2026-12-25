/**
 * Auth module DI container (BACKEND_ARCHITECTURE.md §17): constructs
 * this module's own Repositories + internal Services, wiring concrete
 * infrastructure to the ports/services it depends on. `userService`,
 * `auditLogger`, and `permissionResolver` are shared, cross-module
 * singletons constructed at the true composition root (`src/app.js` /
 * `src/routes/v1.js`) and passed in here, never re-constructed.
 *
 * Phase 1.8: `createSessionService` is built first and on its own, because
 * the Users module needs it too (a changed password or a suspended account
 * ends sessions) while Auth itself depends on Users. The same goes for
 * `createAccountSecurityNotifier` (a changed password is announced).
 */

import { MySqlRefreshTokenRepository } from './repositories/mysqlRefreshTokenRepository.js';
import { MySqlLoginHistoryRepository } from './repositories/mysqlLoginHistoryRepository.js';
import { MySqlPasswordResetTokenRepository } from './repositories/mysqlPasswordResetTokenRepository.js';
import { MySqlUserSessionRepository } from './repositories/mysqlUserSessionRepository.js';
import { MySqlTwoFactorRepository } from './repositories/mysqlTwoFactorRepository.js';
import { MySqlTwoFactorChallengeRepository } from './repositories/mysqlTwoFactorChallengeRepository.js';
import { MySqlPendingRegistrationRepository } from './repositories/mysqlPendingRegistrationRepository.js';
import { MySqlEmailVerificationTokenRepository } from './repositories/mysqlEmailVerificationTokenRepository.js';
import { MySqlTwoFactorSetupCodeRepository } from './repositories/mysqlTwoFactorSetupCodeRepository.js';
import { MySqlExpiredDataRepository } from './repositories/mysqlExpiredDataRepository.js';
import { AccountEmailSender } from './services/accountEmailSender.js';
import { AccountSecurityNotifier } from './services/accountSecurityNotifier.js';
import {
  EMAIL_PURPOSE,
  EmailSendLimiter,
} from './services/emailSendLimiter.js';
import { EmailVerificationService } from './services/emailVerificationService.js';
import { ExpiredDataCleanupService } from './services/expiredDataCleanupService.js';
import { RegistrationService } from './services/registrationService.js';
import { TwoFactorSetupCodeService } from './services/twoFactorSetupCodeService.js';
import { LoginAttemptTracker } from './services/loginAttemptTracker.js';
import { AuthenticationService } from './services/authenticationService.js';
import { PasswordResetService } from './services/passwordResetService.js';
import { SessionService } from './services/sessionService.js';
import { TwoFactorChallengeService } from './services/twoFactorChallengeService.js';
import { TwoFactorLoginService } from './services/twoFactorLoginService.js';
import { TwoFactorSettingsService } from './services/twoFactorSettingsService.js';
import { TwoFactorVerifier } from './services/twoFactorVerifier.js';
import { createAuthController } from './controllers/authController.js';
import { createEmailVerificationController } from './controllers/emailVerificationController.js';
import { createSessionController } from './controllers/sessionController.js';
import { createTwoFactorController } from './controllers/twoFactorController.js';
import { createEmailAdapter } from '../notifications/module.container.js';
import { withTransaction } from '../../infrastructure/database/transaction.js';

export function createSessionService({ auditLogger }) {
  return new SessionService({
    sessionRepository: new MySqlUserSessionRepository(),
    refreshTokenRepository: new MySqlRefreshTokenRepository(),
    challengeRepository: new MySqlTwoFactorChallengeRepository(),
    auditLogger,
  });
}

export function createAccountSecurityNotifier({ emailOutboxService }) {
  return new AccountSecurityNotifier({ emailOutboxService });
}

export default function createAuthContainer({
  userService,
  sessionService,
  accountSecurityNotifier,
  auditLogger,
  permissionResolver,
  emailOutboxService,
}) {
  const loginHistoryRepository = new MySqlLoginHistoryRepository();
  const twoFactorRepository = new MySqlTwoFactorRepository();
  const loginAttemptTracker = new LoginAttemptTracker();
  const verifier = new TwoFactorVerifier({ twoFactorRepository });
  const challengeService = new TwoFactorChallengeService({
    challengeRepository: new MySqlTwoFactorChallengeRepository(),
    runInTransaction: withTransaction,
  });
  const setupCodeService = new TwoFactorSetupCodeService({
    setupCodeRepository: new MySqlTwoFactorSetupCodeRepository(),
    twoFactorRepository,
    challengeService,
    auditLogger,
  });
  const accountEmailSender = new AccountEmailSender({
    emailAdapter: createEmailAdapter(),
  });
  const emailSendLimiter = new EmailSendLimiter({
    purpose: EMAIL_PURPOSE.VERIFICATION,
  });

  const twoFactorLoginService = new TwoFactorLoginService({
    userService,
    twoFactorRepository,
    verifier,
    challengeService,
    setupCodeService,
    loginHistoryRepository,
    auditLogger,
    accountSecurityNotifier,
  });
  const twoFactorSettingsService = new TwoFactorSettingsService({
    userService,
    twoFactorRepository,
    verifier,
    challengeService,
    setupCodeService,
    sessionService,
    loginAttemptTracker,
    auditLogger,
    accountSecurityNotifier,
    runInTransaction: withTransaction,
  });
  const registrationService = new RegistrationService({
    userService,
    pendingRegistrationRepository: new MySqlPendingRegistrationRepository(),
    accountEmailSender,
    emailSendLimiter,
    runInTransaction: withTransaction,
  });
  const emailVerificationService = new EmailVerificationService({
    userService,
    tokenRepository: new MySqlEmailVerificationTokenRepository(),
    accountEmailSender,
    emailSendLimiter,
    auditLogger,
    runInTransaction: withTransaction,
  });
  const authenticationService = new AuthenticationService({
    userService,
    refreshTokenRepository: new MySqlRefreshTokenRepository(),
    loginHistoryRepository,
    loginAttemptTracker,
    permissionResolver,
    auditLogger,
    sessionService,
    twoFactorLoginService,
    registrationService,
  });
  const passwordResetService = new PasswordResetService({
    userService,
    passwordResetTokenRepository: new MySqlPasswordResetTokenRepository(),
    sessionService,
    accountEmailSender,
    emailOutboxService,
    emailSendLimiter: new EmailSendLimiter({
      purpose: EMAIL_PURPOSE.PASSWORD_RESET,
    }),
    accountSecurityNotifier,
    auditLogger,
  });

  return {
    authenticationService,
    expiredDataCleanupService: new ExpiredDataCleanupService({
      repository: new MySqlExpiredDataRepository(),
    }),
    twoFactorSettingsService,
    setupCodeService,
    authController: createAuthController({
      authenticationService,
      registrationService,
      passwordResetService,
    }),
    twoFactorController: createTwoFactorController({
      authenticationService,
      twoFactorLoginService,
      twoFactorSettingsService,
    }),
    sessionController: createSessionController(sessionService),
    emailVerificationController: createEmailVerificationController(
      emailVerificationService,
    ),
  };
}
