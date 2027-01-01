/** The requests behind every Configuration list. */

import * as adminApi from '../../../../api/admin.js';

const resource = (name, list, create, update, remove) => ({
  queryKey: ['admin', 'config', name],
  // Called without arguments: React Query would otherwise pass its own.
  list: () => list(),
  create: (payload) => create(payload),
  update,
  remove: (id) => remove(id),
});

export const CATEGORIES = resource(
  'categories',
  adminApi.getCategories,
  adminApi.createCategory,
  adminApi.updateCategory,
  adminApi.deleteCategory,
);
export const AMENITIES = resource(
  'amenities',
  adminApi.getAmenities,
  adminApi.createAmenity,
  adminApi.updateAmenity,
  adminApi.deleteAmenity,
);
export const PRICING_MODELS = resource(
  'pricing-models',
  adminApi.getPricingModels,
  adminApi.createPricingModel,
  adminApi.updatePricingModel,
  adminApi.deletePricingModel,
);
export const COUNTRIES = resource(
  'countries',
  adminApi.getCountries,
  adminApi.createCountry,
  adminApi.updateCountry,
  adminApi.deleteCountry,
);
export const REGIONS = resource(
  'regions',
  adminApi.getRegions,
  adminApi.createRegion,
  adminApi.updateRegion,
  adminApi.deleteRegion,
);
export const CITIES = resource(
  'cities',
  adminApi.getCities,
  adminApi.createCity,
  adminApi.updateCity,
  adminApi.deleteCity,
);
/** Read-only: groups are chosen for an amenity, never edited here. */
export const AMENITY_GROUPS = {
  queryKey: ['admin', 'config', 'amenity-groups'],
  list: () => adminApi.getAmenityGroups(),
};
