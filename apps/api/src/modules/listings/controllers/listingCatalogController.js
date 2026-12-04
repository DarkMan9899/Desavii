/**
 * Listing Catalog Controller (Phase B5) — parse input -> call Service ->
 * shape response. No business logic, no direct database access.
 */

import {
  toManagedCatalogItem,
  toManagedCatalogResponse,
  toManagedCatalogSection,
  toPublicCatalogResponse,
} from '../dto/listingCatalogDto.js';
import { setPrivateNoStore, setPrivateRevalidate } from './cacheHeaders.js';

function send(res, status, data) {
  res.status(status).json({ success: true, data, meta: null, error: null });
}

/** Wraps a handler so every rejection reaches the error middleware. */
function handle(fn) {
  return async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (err) {
      next(err);
    }
  };
}

export function createListingCatalogController(listingCatalogService) {
  return {
    listPublic: handle(async (req, res) => {
      const sections = await listingCatalogService.getPublicCatalog(
        req.principal,
        req.validated.params.id,
        req.validated.query?.locale,
      );
      setPrivateRevalidate(res);
      send(res, 200, toPublicCatalogResponse(sections));
    }),

    listManaged: handle(async (req, res) => {
      const catalog = await listingCatalogService.getManagementCatalog(
        req.principal,
        req.validated.params.id,
      );
      setPrivateNoStore(res);
      send(res, 200, toManagedCatalogResponse(catalog));
    }),

    createSection: handle(async (req, res) => {
      const section = await listingCatalogService.createSection(
        req.principal,
        req.validated.params.id,
        req.validated.body,
      );
      setPrivateNoStore(res);
      send(res, 201, toManagedCatalogSection(section));
    }),

    updateSection: handle(async (req, res) => {
      const section = await listingCatalogService.updateSection(
        req.principal,
        req.validated.params.sectionId,
        req.validated.body,
      );
      setPrivateNoStore(res);
      send(res, 200, toManagedCatalogSection(section));
    }),

    deleteSection: handle(async (req, res) => {
      await listingCatalogService.deleteSection(
        req.principal,
        req.validated.params.sectionId,
      );
      res.status(204).send();
    }),

    reorderSections: handle(async (req, res) => {
      const catalog = await listingCatalogService.reorderSections(
        req.principal,
        req.validated.params.id,
        req.validated.body.orderedIds,
      );
      setPrivateNoStore(res);
      send(res, 200, toManagedCatalogResponse(catalog));
    }),

    createItem: handle(async (req, res) => {
      const item = await listingCatalogService.createItem(
        req.principal,
        req.validated.params.sectionId,
        req.validated.body,
      );
      setPrivateNoStore(res);
      send(res, 201, toManagedCatalogItem(item));
    }),

    updateItem: handle(async (req, res) => {
      const item = await listingCatalogService.updateItem(
        req.principal,
        req.validated.params.itemId,
        req.validated.body,
      );
      setPrivateNoStore(res);
      send(res, 200, toManagedCatalogItem(item));
    }),

    deleteItem: handle(async (req, res) => {
      await listingCatalogService.deleteItem(
        req.principal,
        req.validated.params.itemId,
      );
      res.status(204).send();
    }),

    reorderItems: handle(async (req, res) => {
      const section = await listingCatalogService.reorderItems(
        req.principal,
        req.validated.params.sectionId,
        req.validated.body.orderedIds,
      );
      setPrivateNoStore(res);
      send(res, 200, toManagedCatalogSection(section));
    }),
  };
}

export default createListingCatalogController;
