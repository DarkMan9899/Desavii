/**
 * Restaurant Menu Controller (Pass 3 remediation) — parse input -> call
 * Service -> shape response, same shape as `listingController.js`'s
 * rich-content handlers (`replaceHighlights` etc.). No business logic, no
 * direct database access.
 */

import {
  toMenuResponse,
  toMenuSectionResponse,
  toMenuItemResponse,
} from '../dto/restaurantMenuDto.js';
import { setPrivateNoStore, setPrivateRevalidate } from './cacheHeaders.js';

function ok(res, data) {
  res.status(200).json({ success: true, data, meta: null, error: null });
}

export function createRestaurantMenuController(restaurantMenuService) {
  return {
    async listForListing(req, res, next) {
      try {
        const { id } = req.validated.params;
        const menus = await restaurantMenuService.getMenusForListing(
          req.principal,
          id,
          req.validated.query?.locale,
        );
        setPrivateRevalidate(res);
        ok(res, menus.map(toMenuResponse));
      } catch (err) {
        next(err);
      }
    },

    /** Phase B5: the Partner editor's full tree (hidden content included). */
    async listForManagement(req, res, next) {
      try {
        const { id } = req.validated.params;
        const menus = await restaurantMenuService.getMenusForManagement(
          req.principal,
          id,
          req.validated.query?.locale,
        );
        setPrivateNoStore(res);
        ok(res, menus.map(toMenuResponse));
      } catch (err) {
        next(err);
      }
    },

    async reorderSections(req, res, next) {
      try {
        await restaurantMenuService.reorderSections(
          req.principal,
          req.validated.params.menuId,
          req.validated.body.orderedIds,
        );
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },

    async reorderItems(req, res, next) {
      try {
        await restaurantMenuService.reorderItems(
          req.principal,
          req.validated.params.sectionId,
          req.validated.body.orderedIds,
        );
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },

    async createMenu(req, res, next) {
      try {
        const { id } = req.validated.params;
        const menu = await restaurantMenuService.createMenu(
          req.principal,
          id,
          req.validated.body,
        );
        res.status(201).json({
          success: true,
          data: toMenuResponse(menu),
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },

    async updateMenu(req, res, next) {
      try {
        const { menuId } = req.validated.params;
        const menu = await restaurantMenuService.updateMenu(
          req.principal,
          menuId,
          req.validated.body,
        );
        res.status(200).json({
          success: true,
          data: toMenuResponse(menu),
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },

    async deleteMenu(req, res, next) {
      try {
        const { menuId } = req.validated.params;
        await restaurantMenuService.deleteMenu(req.principal, menuId);
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },

    async createSection(req, res, next) {
      try {
        const { menuId } = req.validated.params;
        const section = await restaurantMenuService.createSection(
          req.principal,
          menuId,
          req.validated.body,
        );
        res.status(201).json({
          success: true,
          data: toMenuSectionResponse(section),
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },

    async updateSection(req, res, next) {
      try {
        const { sectionId } = req.validated.params;
        const section = await restaurantMenuService.updateSection(
          req.principal,
          sectionId,
          req.validated.body,
        );
        res.status(200).json({
          success: true,
          data: toMenuSectionResponse(section),
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },

    async deleteSection(req, res, next) {
      try {
        const { sectionId } = req.validated.params;
        await restaurantMenuService.deleteSection(req.principal, sectionId);
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },

    async createItem(req, res, next) {
      try {
        const { sectionId } = req.validated.params;
        const item = await restaurantMenuService.createItem(
          req.principal,
          sectionId,
          req.validated.body,
        );
        res.status(201).json({
          success: true,
          data: toMenuItemResponse(item),
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },

    async updateItem(req, res, next) {
      try {
        const { itemId } = req.validated.params;
        const item = await restaurantMenuService.updateItem(
          req.principal,
          itemId,
          req.validated.body,
        );
        res.status(200).json({
          success: true,
          data: toMenuItemResponse(item),
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },

    async deleteItem(req, res, next) {
      try {
        const { itemId } = req.validated.params;
        await restaurantMenuService.deleteItem(req.principal, itemId);
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },
  };
}

export default createRestaurantMenuController;
