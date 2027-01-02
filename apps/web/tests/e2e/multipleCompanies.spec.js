/**
 * One person, several companies (Phase 03.3, D02), end to end. The owner of
 * a working company adds another from the workspace header, writes its
 * description in Armenian, and finds the text under Armenian. Its
 * application is refused, corrected and sent again, while the first company
 * goes on as before. The company's AI answers for the working company and
 * says why it does not for the other.
 */

import { test, expect } from './fixtures.js';
import { login } from './calendarHelpers.js';
import { createApprovedCompany, decideOnCompany } from './partnerFixtures.js';
import { expectNoHorizontalOverflow } from './selectAssertions.js';

const ARMENIAN_TEXT = 'Հյուրատուն Դիլիջանի անտառում։';
const REASON = 'The phone number does not answer.';
const NO_COMPANY_AI = 'AI tools are not available for this company';

const companySwitcher = (page) =>
  page.locator('header').getByRole('combobox', { name: 'Active company' });
const description = (page) =>
  page.getByRole('textbox', { name: 'About your business' });
const openCompany = (page) =>
  page.getByRole('main').locator('[aria-current="true"]');

async function switchTo(page, companyName) {
  await companySwitcher(page).click();
  await page.getByRole('option', { name: new RegExp(companyName) }).click();
  await expect(companySwitcher(page)).toContainText(companyName);
}

test.describe('Several companies of one owner', () => {
  test.slow();

  test('another company is added, refused, corrected and sent again beside a working one', async ({
    page,
    request,
  }) => {
    const working = await createApprovedCompany(request, 'e2e.several');
    const name = `E2E Another ${working.partnerId}`;

    await login(page, working.owner, /\/en\/partner$/);
    await page
      .locator('header')
      .getByRole('link', { name: 'Add company' })
      .click();
    await expect(page).toHaveURL(/\/en\/partner\/apply\?company=new$/);
    // Nothing of the first company is in the new form.
    await expect(page.getByLabel('Public business name')).toHaveValue('');
    await page.getByLabel('Public business name').fill(name);
    await page.getByLabel('Legal business name').fill(`${name} LLC`);
    await page.getByLabel('Business email').fill(working.owner.email);
    await page.getByLabel('Business phone').fill('+37400000077');
    await page.getByRole('tab', { name: 'Հայերեն' }).click();
    await description(page).fill(ARMENIAN_TEXT);
    // An impatient person presses twice; one company is made.
    await page.getByRole('button', { name: 'Submit for review' }).dblclick();
    await expect(page).toHaveURL(/company=\d+$/);
    await expect(openCompany(page)).toHaveText(name);
    await expect(
      page.getByRole('main').getByRole('link', { name, exact: true }),
    ).toHaveCount(1);
    await expect(
      page.getByText('Under review', { exact: true }).first(),
    ).toBeVisible();
    const added = Number(new URL(page.url()).searchParams.get('company'));

    await page.goto('/en/partner');
    await switchTo(page, name);
    await page.getByRole('button', { name: 'Ask AI for advice' }).click();
    const assistant = page.getByRole('dialog');
    await expect(assistant.getByText(NO_COMPANY_AI)).toBeVisible();
    await expect(assistant.getByRole('textbox')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await switchTo(page, working.name);
    await page.getByRole('button', { name: 'Ask AI for advice' }).click();
    await expect(assistant.getByRole('textbox')).toBeVisible();
    await expect(assistant.getByText(NO_COMPANY_AI)).toHaveCount(0);

    await decideOnCompany(request, added, {
      status: 'REJECTED',
      reviewNote: REASON,
    });
    await page.goto('/en/partner/apply');
    await expect(openCompany(page)).toHaveText(name);
    await expect(page.getByText(REASON)).toBeVisible();
    await expect(description(page)).toHaveValue('');
    await page.getByRole('tab', { name: 'Հայերեն' }).click();
    await expect(description(page)).toHaveValue(ARMENIAN_TEXT);
    await expectNoHorizontalOverflow(page);

    await page.getByLabel('Business phone').fill('+37400000078');
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(
      page.getByText('Under review', { exact: true }).first(),
    ).toBeVisible();
    await expect(page.getByText(REASON)).toHaveCount(0);
    await expect(openCompany(page)).toHaveText(name);

    // The working company is where it was, for its owner and for guests.
    await page.goto('/en/partner');
    await switchTo(page, working.name);
    await expect(
      page.getByText('This company is waiting for approval'),
    ).toHaveCount(0);
    await page.goto('/en/partner/profile');
    await page.getByRole('link', { name: 'View public company page' }).click();
    await expect(
      page.getByRole('heading', { name: working.name }).first(),
    ).toBeVisible();
  });
});
