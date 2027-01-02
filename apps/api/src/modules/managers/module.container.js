/**
 * Managers module DI container (BACKEND_ARCHITECTURE.md §17).
 *
 * Depends on `partnerService` (validate a target company exists),
 * `partnerDashboardService` (where the assigned companies stand today) and
 * `userService` (validate/promote a target user) — all public Service
 * interfaces, never a second Repository over their tables (§4's
 * cross-module rule).
 */

import { MySqlManagerRepository } from './repositories/mysqlManagerRepository.js';
import { ManagerService } from './services/managerService.js';
import { createManagerController } from './controllers/managerController.js';

export default function createManagersContainer({
  partnerService,
  partnerDashboardService,
  userService,
  permissionResolver,
  auditLogger,
  eventBus,
}) {
  const managerRepository = new MySqlManagerRepository();
  const managerService = new ManagerService({
    managerRepository,
    partnerService,
    partnerDashboardService,
    userService,
    permissionResolver,
    auditLogger,
    eventBus,
  });
  const managerController = createManagerController(managerService);

  return {
    managerRepository,
    managerService,
    managerController,
  };
}
