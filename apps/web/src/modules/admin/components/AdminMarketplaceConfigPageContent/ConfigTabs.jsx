/**
 * The six lists of Marketplace Configuration. Each asks for its own records
 * and for the one other list its form or table needs, when it is opened.
 */

import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import {
  useAdminConfigList,
  useAdminConfigResource,
} from '../../hooks/useAdminConfigResource.js';
import { EMPTY_VALUE } from '../../hooks/useAdminFormat.js';
import RecordsEditor from '../shared/RecordsEditor.jsx';
import {
  AMENITIES,
  AMENITY_GROUPS,
  CATEGORIES,
  CITIES,
  COUNTRIES,
  PRICING_MODELS,
  REGIONS,
} from './configResources.js';
import SLUG_PATTERN from '../../utils/slugPattern.js';

const PREFIX = 'admin.marketplaceConfig';
// The same rules as the server's (`marketplaceConfigValidators.js`).
const CODE_PATTERN = /^[A-Z][A-Z0-9_]*$/;
const ISO_CODE_PATTERN = /^[A-Z]{2}$/;
const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;

const getName = ({ name }) => name;
const toOptions = (rows = []) =>
  rows.map(({ id, name }) => ({ value: String(id), label: name }));
const nameOf = (rows, id) =>
  rows?.find((row) => row.id === id)?.name ?? EMPTY_VALUE;

/** The texts and fields several lists have in common. */
function useConfigTexts() {
  const { t } = useTranslation();
  const label = (key) => t(`${PREFIX}.table.${key}`);
  const hint = (key) => t(`${PREFIX}.hints.${key}`);
  const patterned = (name, rowKey, pattern) => ({
    name,
    rowKey,
    label: label(name),
    helperText: hint(name),
    invalidMessage: hint(name),
    pattern,
    isRequired: true,
  });
  return {
    t,
    column: (key, name = key) => ({ key, header: label(name) }),
    nameField: { name: 'name', label: label('name'), isRequired: true },
    slugField: patterned('slug', 'slug', SLUG_PATTERN),
    codeField: patterned('code', 'code', CODE_PATTERN),
    isoCodeField: patterned('isoCode', 'iso_code', ISO_CODE_PATTERN),
    noneOption: { value: '', label: t(`${PREFIX}.none`) },
  };
}

const tabPropTypes = { canWrite: PropTypes.bool.isRequired };

export function CategoriesTab({ canWrite }) {
  const { t, column, nameField, slugField, noneOption } = useConfigTexts();
  const resource = useAdminConfigResource(CATEGORIES);
  const rows = resource.listQuery.data;
  const parentLabel = t(`${PREFIX}.categories.parent`);
  return (
    <RecordsEditor
      textKey={`${PREFIX}.categories`}
      resource={resource}
      columns={[
        column('name'),
        column('slug'),
        {
          key: 'parent',
          header: parentLabel,
          render: (row) => nameOf(rows, row.parent_id),
        },
      ]}
      getFields={(edited) => [
        nameField,
        slugField,
        {
          name: 'parentId',
          rowKey: 'parent_id',
          label: parentLabel,
          type: 'select',
          parse: Number,
          // A category is never its own parent.
          options: [
            noneOption,
            ...toOptions(rows?.filter(({ id }) => id !== edited?.id)),
          ],
        },
      ]}
      getName={getName}
      canWrite={canWrite}
    />
  );
}
CategoriesTab.propTypes = tabPropTypes;

export function AmenitiesTab({ canWrite }) {
  const { t, column, nameField, noneOption } = useConfigTexts();
  const resource = useAdminConfigResource(AMENITIES);
  const groups = useAdminConfigList(
    AMENITY_GROUPS.queryKey,
    AMENITY_GROUPS.list,
  );
  const groupLabel = t(`${PREFIX}.amenities.group`);
  return (
    <RecordsEditor
      textKey={`${PREFIX}.amenities`}
      resource={resource}
      columns={[
        column('name'),
        {
          key: 'group',
          header: groupLabel,
          render: (row) => row.amenity_group_name ?? EMPTY_VALUE,
        },
      ]}
      getFields={() => [
        nameField,
        {
          name: 'amenityGroupId',
          rowKey: 'amenity_group_id',
          label: groupLabel,
          type: 'select',
          parse: Number,
          options: [noneOption, ...toOptions(groups.data)],
        },
      ]}
      getName={getName}
      canWrite={canWrite}
    />
  );
}
AmenitiesTab.propTypes = tabPropTypes;

export function PricingModelsTab({ canWrite }) {
  const { column, nameField, codeField } = useConfigTexts();
  return (
    <RecordsEditor
      textKey={`${PREFIX}.pricingModels`}
      resource={useAdminConfigResource(PRICING_MODELS)}
      columns={[column('name'), column('code')]}
      getFields={() => [nameField, codeField]}
      getName={getName}
      canWrite={canWrite}
    />
  );
}
PricingModelsTab.propTypes = tabPropTypes;

export function CountriesTab({ canWrite }) {
  const { column, nameField, isoCodeField } = useConfigTexts();
  return (
    <RecordsEditor
      textKey={`${PREFIX}.countries`}
      resource={useAdminConfigResource(COUNTRIES)}
      columns={[column('name'), column('iso_code', 'isoCode')]}
      getFields={() => [nameField, isoCodeField]}
      getName={getName}
      canWrite={canWrite}
    />
  );
}
CountriesTab.propTypes = tabPropTypes;

export function RegionsTab({ canWrite }) {
  const { t, column, nameField } = useConfigTexts();
  const countries = useAdminConfigList(COUNTRIES.queryKey, COUNTRIES.list);
  const countryLabel = t(`${PREFIX}.regions.country`);
  return (
    <RecordsEditor
      textKey={`${PREFIX}.regions`}
      resource={useAdminConfigResource(REGIONS)}
      columns={[
        column('name'),
        {
          key: 'country',
          header: countryLabel,
          render: (row) => nameOf(countries.data, row.country_id),
        },
      ]}
      getFields={() => [
        nameField,
        {
          name: 'countryId',
          rowKey: 'country_id',
          label: countryLabel,
          type: 'select',
          parse: Number,
          options: toOptions(countries.data),
          isRequired: true,
        },
      ]}
      getName={getName}
      canWrite={canWrite}
    />
  );
}
RegionsTab.propTypes = tabPropTypes;

export function CitiesTab({ canWrite }) {
  const { t, column, nameField, slugField } = useConfigTexts();
  const regions = useAdminConfigList(REGIONS.queryKey, REGIONS.list);
  const regionLabel = t(`${PREFIX}.cities.region`);
  const coordinate = (name, limit) => ({
    name,
    label: t(`${PREFIX}.cities.${name}`),
    type: 'number',
    min: -limit,
    max: limit,
  });
  return (
    <RecordsEditor
      textKey={`${PREFIX}.cities`}
      resource={useAdminConfigResource(CITIES)}
      columns={[
        column('name'),
        column('slug'),
        {
          key: 'region',
          header: regionLabel,
          render: (row) => nameOf(regions.data, row.region_id),
        },
      ]}
      getFields={() => [
        nameField,
        slugField,
        {
          name: 'regionId',
          rowKey: 'region_id',
          label: regionLabel,
          type: 'select',
          parse: Number,
          options: toOptions(regions.data),
          isRequired: true,
        },
        coordinate('latitude', MAX_LATITUDE),
        coordinate('longitude', MAX_LONGITUDE),
      ]}
      getName={getName}
      canWrite={canWrite}
    />
  );
}
CitiesTab.propTypes = tabPropTypes;
