'use strict';

// Deployed app step definitions: using an app the way its users do. Its fields, buttons and selects (found by the
// label or the text a person sees), the messages it shows, its texts, its table (search, rows, selection, sort), its
// dialogs and its pages.
//
// A deployed app draws its widgets, then evaluates their bindings in the browser: a text shows its value a moment
// later, and a message (a toast) shows for a few seconds. The steps wait for the value they look for (within a budget)
// and note every message a page shows (appsmith-helpers.js), never sleep.

const { When, Then } = require('@cucumber/cucumber');
const h = require('./appsmith-helpers');

/** Make sure the page is a deployed app (not the editor). */
async function inApp(world) {
  const page = world.page;
  if (!/\/app\//.test(page.url()) || /\/edit(\/|$|\?)/.test(page.url())) {
    throw h.failure(page, `The page is not a deployed app (it is ${page.url()}).`, { hint: 'Open the app first ("When I launch the app "Webship Orders" from the workspace "Webship"").' });
  }
  if ((await h.appReady(page)) === 'denied') throw h.failure(page, 'The site does not let the account use this app.', { hint: 'Log in as a member of the app\'s workspace.' });
  return page;
}

/** The widgets of the app's page (their boxes), drawn and visible. */
function widgets(page, kind) {
  return page.locator(`.positioned-widget.t--widget-${kind}, [data-testid="test-widget"].t--widget-${kind}`);
}

/** A field widget (an input) of the app by the label a person sees above or beside it. */
async function field(page, label) {
  const box = widgets(page, 'inputwidgetv2').filter({ has: page.locator('[data-testid="label-container"]').filter({ hasText: h.exactly(label) }) }).first();
  if (!(await h.until(() => box.isVisible(), h.WAIT.element))) {
    const labels = (await widgets(page, 'inputwidgetv2').locator('[data-testid="label-container"]').allInnerTexts().catch(() => [])).map(h.fold).filter(Boolean);
    throw h.failure(page, `The app has no field "${label}"; its fields are ${labels.map((l) => `"${l}"`).join(', ') || 'none'}.`, { hint: 'The label is the one the app shows above or beside the field.' });
  }
  return box.locator('input, textarea').first();
}

/** A select widget of the app by its label. */
async function select(page, label) {
  const box = widgets(page, 'selectwidget').filter({ has: page.getByText(h.exactly(label)) }).first();
  if (!(await h.until(() => box.isVisible(), h.WAIT.element))) {
    throw h.failure(page, `The app has no select "${label}".`, { hint: 'The label is the one the app shows above or beside the select.' });
  }
  return box;
}

/** A button of the app by its text. */
async function button(page, text) {
  const b = page.locator('.positioned-widget button, [data-testid="test-widget"] button').filter({ hasText: h.exactly(text) }).first();
  if (!(await h.until(() => b.isVisible(), h.WAIT.element))) {
    const texts = (await page.locator('.positioned-widget button').allInnerTexts().catch(() => [])).map(h.fold).filter(Boolean);
    throw h.failure(page, `The app has no button "${text}"; its buttons are ${texts.map((t) => `"${t}"`).join(', ') || 'none'}.`, { hint: 'The text is the one the button shows.' });
  }
  return b;
}

/** The (first) table of the app's page. */
async function table(page) {
  const t = widgets(page, 'tablewidgetv2').first();
  if (!(await h.until(() => t.isVisible(), h.WAIT.element))) throw h.failure(page, 'The app\'s page has no table.', { hint: 'Open the page of the app that shows the table.' });
  return t;
}

/** The rows of a table, each as its cells' texts. */
async function rows(t) {
  return t.locator('.tbody .tr').evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll('.td')].map((td) => td.innerText.trim())).filter((cells) => cells.some(Boolean)));
}

/** The dialog the app shows on top (a modal), or a locator that matches nothing. */
function dialog(page) {
  return page.locator('.bp3-overlay-open .t--modal-widget').last();
}

/**
 * Open a deployed app of a workspace by its name, as the signed-in account (its card's "Launch").
 *
 * Example #1: Given I am using the app "Webship Orders" of the workspace "Webship"
 * Example #2: Given we are using the app "Webship Orders" of the workspace "Webship"
 * Example #3: And I am using the app "Webship test app" of the workspace "Webship"
 * Example #4: When I am using the app "Webship Orders" of the workspace "Webship"
 * Example #5: Given I am using the app "Webship Orders" of the workspace "Webship"
 *
 * Fails with: The workspace "Webship" lists no app "Sales"; it lists "Webship Orders".
 * Hint: The build of the site imports the app "Webship Orders" into the workspace "Webship".
 */
When(/^(I am|we are) using the app "([^"]*)" of the workspace "([^"]*)"$/, async function (pronounCase, app, workspace) {
  const page = this.page;
  await h.openWorkspace(page, this, workspace);
  const card = h.appCard(page, app);
  if (!(await h.until(() => card.isVisible(), h.WAIT.element))) {
    const names = (await h.appNames(page)).map((n) => `"${n}"`).join(', ') || 'none';
    throw h.failure(page, `The workspace "${workspace}" lists no app "${app}"; it lists ${names}.`, { hint: 'The build of the site imports the app "Webship Orders" into the workspace "Webship".' });
  }
  await card.hover();
  await card.locator('a.t--application-view-link').click();
  await h.until(() => /\/app\//.test(page.url()), h.WAIT.page);
  await inApp(this);
});

/**
 * The deployed app is this one: its name in the app's header.
 *
 * Example #1: Then the app should be named "Webship Orders"
 * Example #2: And the app should be named "Webship test app"
 * Example #3: Then the app should be named "Webship Orders"
 * Example #4: But the app should be named "Webship Orders"
 * Example #5: Then the app should be named "Webship test deploy"
 *
 * Fails with: The app's header names it "Webship Orders", not "Sales".
 * Hint: Open the app first.
 */
Then(/^the app should be named "([^"]*)"$/, async function (name) {
  const page = await inApp(this);
  const header = page.locator('.t--app-viewer-application-name, [data-testid="t--app-viewer-application-name"]').first();
  const read = async () => h.fold((await header.innerText().catch(() => '')) || (await page.title()));
  const ok = await h.until(async () => h.same(await read(), name), h.WAIT.element);
  if (!ok) throw h.failure(page, `The app's header names it "${await read()}", not "${name}".`, { hint: 'Open the app first.' });
});

/**
 * Type a value into a field of the app (found by its label).
 *
 * Example #1: When I fill in the app field "Customer name" with "Webship"
 * Example #2: When we fill in the app field "Customer name" with "Alpha"
 * Example #3: And I fill in the app field "Customer name" with ""
 * Example #4: When I fill in the app field "Name" with "Webship"
 * Example #5: When fill in the app field "Customer name" with "Webship"
 *
 * Fails with: The app has no field "Email"; its fields are "Customer name"
 * Hint: The label is the one the app shows above or beside the field.
 */
When(/^(I |we )*fill in the app field "([^"]*)" with "([^"]*)"$/, async function (pronounCase, label, value) {
  const page = await inApp(this);
  const input = await field(page, label);
  await input.fill(value);
  await h.settle(page);
});

/**
 * A field of the app holds this value.
 *
 * Example #1: Then the app field "Customer name" should contain "Webship"
 * Example #2: And the app field "Customer name" should contain ""
 * Example #3: Then the app field "Name" should contain "Webship"
 * Example #4: But the app field "Customer name" should contain "Alpha"
 * Example #5: Then the app field "Customer name" should contain "Webship"
 *
 * Fails with: The app field "Customer name" holds "Webship", not "Alpha".
 * Hint: Type the value first ("When I fill in the app field "Customer name" with "Alpha"").
 */
Then(/^the app field "([^"]*)" should contain "([^"]*)"$/, async function (label, expected) {
  const page = await inApp(this);
  const input = await field(page, label);
  const ok = await h.until(async () => (await input.inputValue()) === expected, h.WAIT.element);
  if (!ok) throw h.failure(page, `The app field "${label}" holds "${await input.inputValue()}", not "${expected}".`, { hint: `Type the value first ("When I fill in the app field "${label}" with "${expected}"").` });
});

/**
 * Press a button of the app by its text (what it runs is the app's: a message, a dialog, a page, a query).
 *
 * Example #1: When I press the app button "Say hello"
 * Example #2: When I press the app button "Show details"
 * Example #3: And we press the app button "Close"
 * Example #4: When I press the app button "Confirm"
 * Example #5: When press the app button "Say hello"
 *
 * Fails with: The app has no button "Save"; its buttons are "Say hello", "Show details".
 * Hint: The text is the one the button shows.
 */
When(/^(I |we )*press the app button "([^"]*)"$/, async function (pronounCase, text) {
  const page = await inApp(this);
  // A dialog's buttons first: the page's own are behind it.
  const inDialog = dialog(page).locator('button').filter({ hasText: h.exactly(text) }).first();
  const b = (await inDialog.isVisible().catch(() => false)) ? inDialog : await button(page, text);
  if (await b.isDisabled().catch(() => false)) throw h.failure(page, `The app button "${text}" is disabled.`, { hint: 'The app disables it until its form is valid, or by its own rule.' });
  // The widget's box covers its button: a person's click lands on the box, which passes it on.
  await b.click({ force: true });
  await h.settle(page);
});

/**
 * The app shows (or has shown, since the page loaded) a message with this text: the toast of an action such as
 * showAlert. Its kind (success, error, warning, info) may be named too.
 *
 * Example #1: Then the app should show the message "Hello Webship"
 * Example #2: Then the app should show the success message "Hello Webship"
 * Example #3: And the app should show the error message "Could not save"
 * Example #4: Then the app should show the message "Hello"
 * Example #5: Then the app should show the info message "Saved"
 *
 * Fails with: The app showed no message "Goodbye"; it showed "Hello Webship" (success).
 * Hint: A message shows for a few seconds after the action that sends it (showAlert).
 */
Then(/^the app should show the (?:(success|error|warning|info) )?message "([^"]*)"$/, async function (kind, text) {
  const page = this.page;
  const notes = async () => page.evaluate(() => (window.amNotes || []).slice()).catch(() => []);
  const ok = await h.until(async () => (await notes()).some((n) => h.holds(n.text, text) && (!kind || n.kind === kind)), h.WAIT.element);
  if (!ok) {
    const seen = (await notes()).map((n) => `"${n.text}" (${n.kind || 'plain'})`).join(', ');
    throw h.failure(page, `The app showed no ${kind ? `${kind} ` : ''}message "${text}"; it showed ${seen || 'none'}.`, { hint: 'A message shows for a few seconds after the action that sends it (showAlert).' });
  }
});

/**
 * The app's page shows (or does not show) this text in its widgets (a Text widget's value, bindings evaluated).
 *
 * Example #1: Then the app should show the text "Selected: Alpha Supplies"
 * Example #2: Then the app should show the text "Chosen status: Shipped"
 * Example #3: And the app should not show the text "Chosen status: none"
 * Example #4: Then the app should show the text "Orders"
 * Example #5: But the app should not show the text "Selected: none"
 *
 * Fails with: The app does not show the text "Selected: Beta Foods"; its texts are
 * Hint: A text shows its value once the app has evaluated its bindings; check the binding in the editor.
 */
Then(/^the app should( not)? show the text "([^"]*)"$/, async function (not, text) {
  const page = await inApp(this);
  const texts = async () => (await widgets(page, 'textwidget').allInnerTexts().catch(() => [])).map(h.fold);
  const ok = await h.until(async () => (await texts()).some((t) => h.holds(t, text)) === !not, not ? 3000 : h.WAIT.element);
  if (!ok) {
    throw h.failure(page, not ? `The app still shows the text "${text}".` : `The app does not show the text "${text}"; its texts are ${(await texts()).map((t) => `"${t}"`).join(', ') || 'none'}.`, { hint: 'A text shows its value once the app has evaluated its bindings; check the binding in the editor.' });
  }
});

/**
 * Choose an option of a select of the app (found by its label): open it, and pick the option by its text.
 *
 * Example #1: When I choose "Shipped" in the app select "Status"
 * Example #2: When we choose "Open" in the app select "Status"
 * Example #3: And I choose "Closed" in the app select "Status"
 * Example #4: When I choose "Shipped" in the app select "State"
 * Example #5: When choose "Open" in the app select "Status"
 *
 * Fails with: The app select "Status" offers no "Cancelled"; it offers "Open", "Shipped", "Closed".
 * Hint: The options are the ones the select shows when it opens.
 */
When(/^(I |we )*choose "([^"]*)" in the app select "([^"]*)"$/, async function (pronounCase, option, label) {
  const page = await inApp(this);
  const box = await select(page, label);
  await box.locator('button, .select-button, [role="button"]').first().click();
  const list = page.locator('.bp3-overlay-open .menu-item-text');
  await h.until(() => list.first().isVisible(), h.WAIT.element);
  const item = list.filter({ hasText: h.exactly(option) }).first();
  if (!(await item.isVisible().catch(() => false))) {
    const offered = (await list.allInnerTexts().catch(() => [])).map((t) => `"${h.fold(t)}"`).join(', ');
    await page.keyboard.press('Escape');
    throw h.failure(page, `The app select "${label}" offers no "${option}"; it offers ${offered || 'nothing'}.`, { hint: 'The options are the ones the select shows when it opens.' });
  }
  await item.click();
  await h.settle(page);
});

/**
 * A select of the app shows this option as chosen (or its placeholder).
 *
 * Example #1: Then the app select "Status" should show "Shipped"
 * Example #2: Then the app select "Status" should show "Choose a status"
 * Example #3: And the app select "Status" should show "Open"
 * Example #4: Then the app select "State" should show "Closed"
 * Example #5: Then the app select "Status" should show "Shipped"
 *
 * Fails with: The app select "Status" shows "Shipped", not "Closed".
 * Hint: Choose the option first ("When I choose "Closed" in the app select "Status"").
 */
Then(/^the app select "([^"]*)" should show "([^"]*)"$/, async function (label, expected) {
  const page = await inApp(this);
  const box = await select(page, label);
  const read = async () => h.fold((await box.innerText()).replace(label, ''));
  const ok = await h.until(async () => h.same(await read(), expected), h.WAIT.element);
  if (!ok) throw h.failure(page, `The app select "${label}" shows "${await read()}", not "${expected}".`, { hint: `Choose the option first ("When I choose "${expected}" in the app select "${label}"").` });
});

/**
 * Type into the search box of the app's table (it filters its rows).
 *
 * Example #1: When I search the app table for "Beta"
 * Example #2: When we search the app table for "Shipped"
 * Example #3: And I search the app table for ""
 * Example #4: When I search the app table for "nothing like this"
 * Example #5: When search the app table for "Alpha"
 *
 * Fails with: The app's table has no search box.
 * Hint: The table shows its search box when its "Allow searching" property is on.
 */
When(/^(I |we )*search the app table for "([^"]*)"$/, async function (pronounCase, text) {
  const page = await inApp(this);
  const t = await table(page);
  const box = t.locator('.t--search-input input').first();
  if (!(await box.isVisible().catch(() => false))) throw h.failure(page, 'The app\'s table has no search box.', { hint: 'The table shows its search box when its "Allow searching" property is on.' });
  const before = JSON.stringify(await rows(t));
  await box.fill(text);
  // The table filters as it is typed into, a moment later.
  await h.until(async () => JSON.stringify(await rows(t)) !== before, 3000);
  await h.settle(page);
});

/**
 * The app's table shows this many rows (after its search, on its page).
 *
 * Example #1: Then the app table should show 5 rows
 * Example #2: Then the app table should show 1 row
 * Example #3: And the app table should show 0 rows
 * Example #4: Then the app table should show 2 rows
 * Example #5: But the app table should show 5 rows
 *
 * Fails with: The app's table shows 5 rows, not 1:
 * Hint: The rows are the ones the table shows after its search, on its current page.
 */
Then(/^the app table should show (\d+) rows?$/, async function (count) {
  const page = await inApp(this);
  const t = await table(page);
  const n = Number(count);
  const ok = await h.until(async () => (await rows(t)).length === n, h.WAIT.element);
  if (!ok) {
    const now = await rows(t);
    throw h.failure(page, `The app's table shows ${now.length} rows, not ${n}: ${now.map((r) => r.join(' | ')).join('; ')}`, { hint: 'The rows are the ones the table shows after its search, on its current page.' });
  }
});

/**
 * The app's table shows (or does not show) a row with a cell of this text.
 *
 * Example #1: Then the app table should show a row with "Beta Foods"
 * Example #2: Then the app table should not show a row with "Alpha Supplies"
 * Example #3: And the app table should show a row with "Shipped"
 * Example #4: But the app table should not show a row with "Zeta"
 * Example #5: Then the app table should show a row with "Delta Books"
 *
 * Fails with: The app's table shows no row with "Zeta Goods"; its rows are
 * Hint: A cell matches when its text is the one the step names (letter case aside).
 */
Then(/^the app table should( not)? show a row with "([^"]*)"$/, async function (not, text) {
  const page = await inApp(this);
  const t = await table(page);
  const has = async () => (await rows(t)).some((r) => r.some((c) => h.same(c, text)));
  const ok = await h.until(async () => (await has()) === !not, not ? 3000 : h.WAIT.element);
  if (!ok) {
    const now = await rows(t);
    throw h.failure(page, not ? `The app's table still shows a row with "${text}".` : `The app's table shows no row with "${text}"; its rows are ${now.map((r) => r.join(' | ')).join('; ') || 'none'}.`, { hint: 'A cell matches when its text is the one the step names (letter case aside).' });
  }
});

/**
 * Select the row of the app's table that has a cell of this text (a click on the cell, as a person does).
 *
 * Example #1: When I select the app table row with "Gamma Tools"
 * Example #2: When we select the app table row with "Beta Foods"
 * Example #3: And I select the app table row with "4"
 * Example #4: When I select the app table row with "Delta Books"
 * Example #5: When select the app table row with "Alpha Supplies"
 *
 * Fails with: The app's table shows no row with "Zeta Goods"; its rows are
 * Hint: A cell matches when its text is the one the step names (letter case aside).
 */
When(/^(I |we )*select the app table row with "([^"]*)"$/, async function (pronounCase, text) {
  const page = await inApp(this);
  const t = await table(page);
  const cell = t.locator('.tbody .tr .td').filter({ hasText: h.exactly(text) }).first();
  if (!(await h.until(() => cell.isVisible(), h.WAIT.element))) {
    throw h.failure(page, `The app's table shows no row with "${text}"; its rows are ${(await rows(t)).map((r) => r.join(' | ')).join('; ') || 'none'}.`, { hint: 'A cell matches when its text is the one the step names (letter case aside).' });
  }
  await cell.click();
  const row = t.locator('.tbody .tr').filter({ has: cell });
  await h.until(async () => /selected-row/.test((await row.getAttribute('class').catch(() => '')) || ''), h.WAIT.element);
  await h.settle(page);
});

/**
 * The selected row of the app's table has a cell of this text.
 *
 * Example #1: Then the selected app table row should have "Gamma Tools"
 * Example #2: And the selected app table row should have "Open"
 * Example #3: Then the selected app table row should have "Alpha Supplies"
 * Example #4: But the selected app table row should have "3"
 * Example #5: Then the selected app table row should have "Beta Foods"
 *
 * Fails with: The selected row of the app's table is "1 | Alpha Supplies | Open | 120"; it has no "Gamma Tools".
 * Hint: Select the row first ("When I select the app table row with "Gamma Tools"").
 */
Then(/^the selected app table row should have "([^"]*)"$/, async function (text) {
  const page = await inApp(this);
  const t = await table(page);
  const read = async () => t.locator('.tbody .tr.selected-row').first().evaluate((tr) => [...tr.querySelectorAll('.td')].map((td) => td.innerText.trim())).catch(() => []);
  const ok = await h.until(async () => (await read()).some((c) => h.same(c, text)), h.WAIT.element);
  if (!ok) {
    const now = await read();
    throw h.failure(page, now.length ? `The selected row of the app's table is "${now.join(' | ')}"; it has no "${text}".` : 'The app\'s table has no selected row.', { hint: `Select the row first ("When I select the app table row with "${text}"").` });
  }
});

/**
 * Sort the app's table by a column: a click on the column's header (each click turns the order round).
 *
 * Example #1: When I sort the app table by "total"
 * Example #2: When we sort the app table by "customer"
 * Example #3: And I sort the app table by "id"
 * Example #4: When I sort the app table by "status"
 * Example #5: When sort the app table by "total"
 *
 * Fails with: The app's table has no column "price"; its columns are "id", "customer", "status", "total".
 * Hint: The name is the one the column's header shows.
 */
When(/^(I |we )*sort the app table by "([^"]*)"$/, async function (pronounCase, column) {
  const page = await inApp(this);
  const t = await table(page);
  const header = t.locator('.th[role="columnheader"]').filter({ has: page.locator('.header-title').filter({ hasText: h.exactly(column) }) }).first();
  if (!(await header.isVisible().catch(() => false))) {
    const cols = (await t.locator('.th .header-title').allInnerTexts().catch(() => [])).map((c) => `"${h.fold(c)}"`).join(', ');
    throw h.failure(page, `The app's table has no column "${column}"; its columns are ${cols || 'none'}.`, { hint: 'The name is the one the column\'s header shows.' });
  }
  const before = JSON.stringify(await rows(t));
  await header.locator('.header-title').click();
  await h.until(async () => JSON.stringify(await rows(t)) !== before, h.WAIT.element);
  await h.settle(page);
});

/**
 * A column of the app's table reads these values from the top down (comma-separated), as the table shows them now.
 *
 * Example #1: Then the app table column "total" should read "300, 150, 120, 80, 45"
 * Example #2: Then the app table column "customer" should read "Beta Foods"
 * Example #3: And the app table column "id" should read "1, 2, 3, 4, 5"
 * Example #4: Then the app table column "status" should read "Open, Shipped, Open, Closed, Shipped"
 * Example #5: Then the app table column "total" should read "45, 80, 120, 150, 300"
 *
 * Fails with: The app table column "total" reads "300, 150, 120, 80, 45", not "45, 80, 120, 150, 300".
 * Hint: The order is the table's now: after its sort, its search, on its current page.
 */
Then(/^the app table column "([^"]*)" should read "([^"]*)"$/, async function (column, expected) {
  const page = await inApp(this);
  const t = await table(page);
  const read = async () => {
    const titles = (await t.locator('.th .header-title').allInnerTexts()).map(h.fold);
    const i = titles.findIndex((c) => h.same(c, column));
    if (i < 0) return null;
    return (await rows(t)).map((r) => r[i]).join(', ');
  };
  const want = expected.split(',').map((v) => v.trim()).join(', ');
  const ok = await h.until(async () => (await read()) === want, h.WAIT.element);
  if (!ok) {
    const now = await read();
    if (now === null) throw h.failure(page, `The app's table has no column "${column}".`, { hint: 'The name is the one the column\'s header shows.' });
    throw h.failure(page, `The app table column "${column}" reads "${now}", not "${want}".`, { hint: 'The order is the table\'s now: after its sort, its search, on its current page.' });
  }
});

/**
 * The app shows (or no longer shows) a dialog, by a text it holds (its title).
 *
 * Example #1: Then the app should show the dialog "Order details"
 * Example #2: Then the app should not show the dialog "Order details"
 * Example #3: And the app should show the dialog "Order 4 for Delta Books"
 * Example #4: But the app should not show the dialog "Order details"
 * Example #5: Then the app should show the dialog "Order details"
 *
 * Fails with: The app shows no dialog "Order details".
 * Hint: A button of the app opens it (showModal); press it first.
 */
Then(/^the app should( not)? show the dialog "([^"]*)"$/, async function (not, text) {
  const page = await inApp(this);
  const shown = async () => (await dialog(page).isVisible().catch(() => false)) && h.holds(await dialog(page).innerText().catch(() => ''), text);
  const ok = await h.until(async () => (await shown()) === !not, h.WAIT.element);
  if (!ok) throw h.failure(page, not ? `The app still shows the dialog "${text}".` : `The app shows no dialog "${text}".`, { hint: 'A button of the app opens it (showModal); press it first.' });
});

/**
 * Go to a page of the deployed app by its name, through the app's own page tabs.
 *
 * Example #1: When I go to the app page "About"
 * Example #2: When we go to the app page "Orders"
 * Example #3: And I go to the app page "About"
 * Example #4: Then I go to the app page "Orders"
 * Example #5: When go to the app page "About"
 *
 * Fails with: The app has no page "Help"; its pages are "Orders", "About".
 * Hint: The pages are the tabs under the app's name.
 */
When(/^(I |we )*go to the app page "([^"]*)"$/, async function (pronounCase, name) {
  const page = await inApp(this);
  const tab = page.locator('.t--page-switch-tab').filter({ hasText: h.exactly(name) }).first();
  if (!(await h.until(() => tab.isVisible(), h.WAIT.element))) {
    const tabs = (await page.locator('.t--page-switch-tab').allInnerTexts().catch(() => [])).map((t) => `"${h.fold(t)}"`).join(', ');
    throw h.failure(page, `The app has no page "${name}"; its pages are ${tabs || 'none shown'}.`, { hint: 'The pages are the tabs under the app\'s name.' });
  }
  const before = page.url();
  await tab.click();
  await h.until(() => page.url() !== before, h.WAIT.page);
  await h.until(async () => /is-active/.test((await tab.getAttribute('class')) || ''), h.WAIT.element);
  await inApp(this);
});

/**
 * The page of the deployed app open now is this one (its tab is the active one).
 *
 * Example #1: Then the app page "About" should be open
 * Example #2: Then the app page "Orders" should be open
 * Example #3: And the app page "About" should be open
 * Example #4: But the app page "Orders" should be open
 * Example #5: Then the app page "About" should be open
 *
 * Fails with: The app's open page is "Orders", not "About".
 * Hint: Go to the page first ("When I go to the app page "About"").
 */
Then(/^the app page "([^"]*)" should be open$/, async function (name) {
  const page = await inApp(this);
  const active = async () => h.fold(await page.locator('.t--page-switch-tab.is-active').first().innerText().catch(() => ''));
  const ok = await h.until(async () => h.same(await active(), name), h.WAIT.element);
  if (!ok) throw h.failure(page, `The app's open page is "${await active()}", not "${name}".`, { hint: `Go to the page first ("When I go to the app page "${name}"").` });
});

/**
 * The site refused the page: its "page not found" answer, which it gives for a page the account may not open too.
 *
 * Example #1: Then the site should deny the page
 * Example #2: And the site should deny the page
 * Example #3: Then the site should deny the page
 * Example #4: But the site should deny the page
 * Example #5: Then the site should deny the page
 *
 * Fails with: The site opened the page; it should have denied it.
 * Hint: The site answers "Page not found" for a page the account may not open (an App Viewer's editor).
 */
Then(/^the site should deny the page$/, async function () {
  const page = this.page;
  const said = await h.until(() => h.notFound(page), h.WAIT.page);
  if (!said) throw h.failure(page, `The site opened the page (${page.url()}); it should have denied it.`, { hint: 'The site answers "Page not found" for a page the account may not open (an App Viewer\'s editor).' });
});

/**
 * Open the editor of the deployed app that is open now, by its address (the app's address and /edit): what a person
 * does who has the address. The site opens it, or denies it.
 *
 * Example #1: When I open the editor of this app
 * Example #2: When we open the editor of this app
 * Example #3: And I open the editor of this app
 * Example #4: Then I open the editor of this app
 * Example #5: When open the editor of this app
 *
 */
When(/^(I |we )*open the editor of this app$/, async function (pronounCase) {
  const page = await inApp(this);
  const address = page.url().split('?')[0].replace(/\/+$/, '');
  await h.go(page, `${address}/edit`);
  await h.editorReady(page);
});
