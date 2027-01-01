import { describe, expect, test } from 'vitest';
import { analyticsFigures } from './analyticsFigures.js';

const t = (key) => key;

describe('analyticsFigures', () => {
  test('counts and rates are written in the page language, in the given order', () => {
    expect(
      analyticsFigures(t, 'en', { views: 1200, search_ctr: 0.125 }, [
        ['views', 'kpi.views'],
        ['search_ctr', 'searchAndPromotion.searchCtr'],
      ]),
    ).toEqual([
      {
        id: 'views',
        label: 'partner.analytics.kpi.views',
        value: '1,200',
      },
      {
        id: 'search_ctr',
        label: 'partner.analytics.searchAndPromotion.searchCtr',
        value: '12.5%',
      },
    ]);
  });

  test('a rate of nothing is not zero', () => {
    const [figure] = analyticsFigures(t, 'en', { promotion_ctr: null }, [
      ['promotion_ctr', 'searchAndPromotion.promotionCtr'],
    ]);
    expect(figure.value).toBe('—');
  });
});
