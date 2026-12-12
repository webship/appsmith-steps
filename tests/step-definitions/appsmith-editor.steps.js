'use strict';

// Editor step definitions: building a page of an app. Adding a widget from the list of UI elements (dragged onto the
// canvas, as a person does), naming and selecting widgets, setting a property or an event of the selected widget,
// deleting a widget, adding a page, and deploying the app.
//
// The editor saves every change of a page by itself, with a PUT of the page's layout; each step that changes the page
// waits for that save to come back. A property is a code field: a step fills it as a whole (bindings such as
// {{ Input1.text }} and actions such as {{ showAlert('Saved') }} included); a property that offers a choice first
// (an event, the data of a table) is switched to its code field ("JS") the way a person does.

const { When, Then } = require('@cucumber/cucumber');
const h = require('./appsmith-helpers');

/** Whether the request is a save of a page by the editor (or a rename of a widget, which saves through refactor). */
const SAVE = (m, u) => (m === 'PUT' || m === 'POST') && /\/api\/v1\/(layouts\/|refactor)/.test(u);

/** Make sure the page is the editor. */
async function inEditor(world) {
  const page = world.page;
  if (!/\/edit(\/|$|\?)/.test(page.url())) throw h.failure(page, `The page is not the editor of an app (it is ${page.url()}).`, { hint: 'Open the editor first ("When I edit the app "Webship Orders" from the workspace "Webship"").' });
  if ((await h.editorReady(page)) === 'denied') throw h.failure(page, 'The site does not let the account edit this app.', { hint: 'A workspace\'s App Viewers only use its apps.' });
  return page;
}

/** The widgets on the canvas of the editor, by name. */
async function canvasWidgets(page) {
  return page.locator('.t--canvas-artboard [data-widgetname-cy]').evaluateAll((els) => els.map((e) => e.getAttribute('data-widgetname-cy'))).catch(() => []);
}

/** The name of the widget the property pane shows (the selected one), or ''. */
async function selected(page) {
  return h.fold(await page.locator('.t--property-pane-title').first().innerText().catch(() => ''));
}

/** Select a widget by its name, in the list of the page's UI elements. */
async function selectWidget(world, name) {
  const page = await inEditor(world);
  if (h.same(await selected(page), name)) return;
  const item = page.getByTestId(`t--entity-item-${name}`);
  if (!(await item.isVisible().catch(() => false))) {
    const ui = page.getByText('UI', { exact: true }).first();
    if (await ui.isVisible().catch(() => false)) await ui.click();
  }
  if (!(await h.until(() => item.isVisible(), h.WAIT.element))) {
    throw h.failure(page, `The page has no widget "${name}"; it has ${(await canvasWidgets(page)).map((n) => `"${n}"`).join(', ') || 'none'}.`, { hint: 'A widget is named after its kind and a number (Input1) until it is renamed.' });
  }
  await item.click();
  if (!(await h.until(async () => h.same(await selected(page), name), h.WAIT.element))) throw h.failure(page, `The widget "${name}" could not be selected.`, { hint: 'Click it in the list of the page\'s UI elements in a browser.' });
}

/** The control of a property in the property pane of the selected widget, by its label as the pane shows it. */
async function control(page, label) {
  const find = () => page.locator('div.t--property-control-wrapper').filter({ has: page.locator('label.t--property-control-label').filter({ hasText: h.exactly(label) }) }).first();
  if (await h.until(() => find().isVisible(), 3000)) return find();
  // A property of another tab (Style) or of a closed section: the pane's own search finds it.
  const search = page.getByPlaceholder('Search for controls, labels etc');
  if (await search.isVisible().catch(() => false)) {
    await search.fill(label);
    if (await h.until(() => find().isVisible(), h.WAIT.element)) return find();
  }
  const labels = (await page.locator('label.t--property-control-label').allInnerTexts().catch(() => [])).map(h.fold).filter(Boolean);
  throw h.failure(page, `The widget "${await selected(page)}" has no property "${label}"; it has ${labels.map((l) => `"${l}"`).join(', ') || 'none'}.`, { hint: 'The label is the one the property pane shows (an Input\'s label is its "Text").' });
}

/**
 * Add a widget from the list of UI elements onto the canvas (dragged there, as a person does), by the name the list
 * shows. The editor selects the new widget.
 *
 * Example #1: When I add the "Input" widget to the page
 * Example #2: When I add the "Button" widget to the page
 * Example #3: And we add the "Text" widget to the page
 * Example #4: When I add the "Table" widget to the page
 * Example #5: When add the "Select" widget to the page
 *
 * Fails with: The list of UI elements has no "Calendar"; for "Calendar" it offers
 * Hint: The name is the one the list shows under "New UI element".
 */
When(/^(I |we )*add the "([^"]*)" widget to the page$/, async function (pronounCase, kind) {
  const page = await inEditor(this);
  const search = page.getByRole('textbox', { name: 'Search UI elements' });
  if (!(await search.isVisible().catch(() => false))) {
    const ui = page.getByText('UI', { exact: true }).first();
    if (await ui.isVisible().catch(() => false)) await ui.click();
    const add = page.getByTestId('t--add-item').first();
    if (await h.until(() => add.isVisible(), h.WAIT.element)) await add.click();
  }
  if (!(await h.until(() => search.isVisible(), h.WAIT.element))) throw h.failure(page, 'The editor shows no list of UI elements.', { hint: 'Open the UI tab of the editor and press "New UI element" in a browser.' });
  await search.fill(kind);
  const card = page.locator('.t--widget-card-draggable').filter({ hasText: h.exactly(kind) }).first();
  if (!(await h.until(() => card.isVisible(), h.WAIT.element))) {
    const offered = (await page.locator('.t--widget-card-draggable').evaluateAll((els) => els.filter((e) => e.getClientRects().length).map((e) => e.innerText.trim()))).map((n) => `"${n}"`).join(', ');
    throw h.failure(page, `The list of UI elements has no "${kind}"; for "${kind}" it offers ${offered || 'nothing'}.`, { hint: 'The name is the one the list shows under "New UI element".' });
  }
  const before = await canvasWidgets(page);
  const drop = page.locator('.t--drop-target').first();
  const box = await drop.boundingBox();
  if (!box) throw h.failure(page, 'The canvas has no place to drop a widget.', { hint: 'Open a page of the app in the editor.' });
  // Below what the page holds already, a third of the way in.
  const bottom = await page.locator('.t--canvas-artboard [data-widgetname-cy]').evaluateAll((els) => els.reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom), 0)).catch(() => 0);
  const x = box.x + box.width / 3;
  const y = Math.max(box.y + 60, bottom + 40);
  const [saved] = await Promise.all([
    page.waitForResponse((r) => SAVE(r.request().method(), r.url()), { timeout: h.WAIT.request }).catch(() => null),
    (async () => {
      await card.dispatchEvent('dragstart');
      await page.mouse.move(x - 10, y - 10);
      await page.mouse.move(x - 5, y - 5);
      await page.mouse.move(x, y);
      await page.mouse.up();
    })(),
  ]);
  const added = await h.until(async () => (await canvasWidgets(page)).find((n) => !before.includes(n)), h.WAIT.element);
  if (!added || !saved) throw h.failure(page, `The "${kind}" widget did not land on the canvas${saved ? '' : ' (the editor saved nothing)'}.`, { hint: 'Drag it from the list of UI elements onto the canvas in a browser.' });
  if (saved.status() >= 400) throw h.failure(page, `The editor could not save the page (${saved.status()}).`, { hint: 'Read the message the editor shows.' });
  await h.until(async () => h.same(await selected(page), added), h.WAIT.element);
  await h.settle(page);
});

/**
 * Give the selected widget a name (its name at the top of the property pane). Bindings and actions use the name.
 *
 * Example #1: When I name the widget "NameInput"
 * Example #2: When I name the widget "GreetButton"
 * Example #3: And we name the widget "GreetingText"
 * Example #4: Then I name the widget "OrdersTable"
 * Example #5: When name the widget "NameInput"
 *
 * Fails with: The editor kept the name "Input1"; it did not take "Name Input".
 * Hint: A name is one word of letters, digits and underscores, and unique in the app.
 */
When(/^(I |we )*name the widget "([^"]*)"$/, async function (pronounCase, name) {
  const page = await inEditor(this);
  const title = page.locator('.t--property-pane-title').first();
  if (!(await h.until(() => title.isVisible(), h.WAIT.element))) throw h.failure(page, 'No widget is selected.', { hint: 'Add a widget or select one first ("When I select the widget "Input1"").' });
  const before = await selected(page);
  await title.click();
  const input = title.locator('input').first();
  if (!(await h.until(() => input.isVisible(), h.WAIT.element))) throw h.failure(page, 'The name of the widget could not be edited.', { hint: 'Click the name at the top of the property pane in a browser.' });
  await input.fill(name);
  await Promise.all([
    page.waitForResponse((r) => SAVE(r.request().method(), r.url()), { timeout: h.WAIT.request }).catch(() => null),
    input.press('Enter'),
  ]);
  const ok = await h.until(async () => h.same(await selected(page), name) && (await canvasWidgets(page)).includes(name), h.WAIT.element);
  if (!ok) throw h.failure(page, `The editor kept the name "${before}"; it did not take "${name}".`, { hint: 'A name is one word of letters, digits and underscores, and unique in the app.' });
  await h.settle(page);
});

/**
 * Select a widget of the page by its name (in the list of the page's UI elements); the property pane shows it.
 *
 * Example #1: When I select the widget "NameInput"
 * Example #2: When I select the widget "Button1"
 * Example #3: And we select the widget "GreetingText"
 * Example #4: Given I select the widget "Input1"
 * Example #5: When select the widget "NameInput"
 *
 * Fails with: The page has no widget "Calendar1"; it has
 * Hint: A widget is named after its kind and a number (Input1) until it is renamed.
 */
When(/^(I |we )*select the widget "([^"]*)"$/, async function (pronounCase, name) {
  await selectWidget(this, name);
});

/**
 * Set a property (or an event) of the selected widget, by the label the property pane shows, to a value: plain text,
 * a binding ({{ NameInput.text }}) or an action ({{ showAlert('Hello', 'success') }}). The editor saves the page.
 *
 * Example #1: When I set the "Text" property to "Customer name"
 * Example #2: When I set the "Label" property to "Say hello"
 * Example #3: And I set the "onClick" property to "{{showAlert('Hello ' + NameInput.text, 'success')}}"
 * Example #4: When we set the "Placeholder" property to "Type a name"
 * Example #5: When set the "Text" property to "Hello {{NameInput.text}}"
 *
 * Fails with: The widget "Button1" has no property "Colour"; it has
 * Hint: The label is the one the property pane shows (an Input's label is its "Text").
 */
When(/^(I |we )*set the "([^"]*)" property to "([^"]*)"$/, async function (pronounCase, label, value) {
  const page = await inEditor(this);
  if (!(await selected(page))) throw h.failure(page, 'No widget is selected.', { hint: 'Add a widget or select one first ("When I select the widget "Input1"").' });
  const ctl = await control(page, label);
  await ctl.scrollIntoViewIfNeeded();
  const code = ctl.locator('.t--code-editor-wrapper, .t--lazyCodeEditor-editor').first();
  if (!(await code.isVisible().catch(() => false))) {
    // A property that offers a choice first (an event, a table's data): its code field is behind "JS".
    const js = ctl.locator('.t--js-toggle').first();
    if (!(await js.isVisible().catch(() => false))) throw h.failure(page, `The property "${label}" takes no typed value (it is a switch or a list).`, { hint: 'Set it in a browser; this step fills code fields.' });
    await js.click({ force: true });
    if (!(await h.until(() => code.isVisible(), h.WAIT.element))) throw h.failure(page, `The property "${label}" did not open its code field.`, { hint: 'Press "JS" beside it in a browser.' });
  }
  await code.click({ force: true });
  const editor = ctl.locator('.CodeMirror').first();
  await h.until(() => editor.isVisible(), h.WAIT.element);
  const already = await editor.evaluate((el) => el.CodeMirror.getValue()).catch(() => null);
  if (already === value) return;
  const [saved] = await Promise.all([
    page.waitForResponse((r) => SAVE(r.request().method(), r.url()), { timeout: h.WAIT.request }).catch(() => null),
    editor.evaluate((el, v) => { el.CodeMirror.focus(); el.CodeMirror.setValue(v); }, value),
  ]);
  await editor.evaluate((el) => el.CodeMirror.getInputField().blur()).catch(() => {});
  if (!saved) throw h.failure(page, `The editor did not save the property "${label}".`, { hint: 'Type the value in a browser and watch the editor save the page.' });
  if (saved.status() >= 400) throw h.failure(page, `The editor could not save the property "${label}" (${saved.status()}).`, { hint: 'Read the message the editor shows.' });
  await h.settle(page);
});

/**
 * A property of the selected widget holds this value (its code field, as typed).
 *
 * Example #1: Then the "Text" property should be "Customer name"
 * Example #2: Then the "Label" property should be "Say hello"
 * Example #3: And the "onClick" property should be "{{showAlert('Hello ' + NameInput.text, 'success')}}"
 * Example #4: Then the "Placeholder" property should be "Type a name"
 * Example #5: And the "Text" property should be "Hello {{NameInput.text}}"
 *
 * Fails with: The property "Label" is "Submit", not "Say hello".
 * Hint: Select the widget first ("When I select the widget "Button1"").
 */
Then(/^the "([^"]*)" property should be "([^"]*)"$/, async function (label, expected) {
  const page = await inEditor(this);
  const ctl = await control(page, label);
  const code = ctl.locator('.t--code-editor-wrapper, .t--lazyCodeEditor-editor').first();
  const read = async () => {
    const editor = ctl.locator('.CodeMirror').first();
    if (await editor.count()) return editor.evaluate((el) => el.CodeMirror.getValue());
    return h.fold(await code.innerText());
  };
  const ok = await h.until(async () => (await read()) === expected, h.WAIT.element);
  if (!ok) throw h.failure(page, `The property "${label}" is "${await read().catch(() => '')}", not "${expected}".`, { hint: 'Select the widget first ("When I select the widget "Button1"").' });
});

/**
 * The canvas of the editor has (or has not) a widget of this name.
 *
 * Example #1: Then the page should have the widget "NameInput"
 * Example #2: Then the page should not have the widget "Input1"
 * Example #3: And the page should have the widget "GreetButton"
 * Example #4: But the page should not have the widget "GreetButton"
 * Example #5: Then the page should have the widget "Text1"
 *
 * Fails with: The page has no widget "Calendar1"; it has
 * Hint: A widget is named after its kind and a number (Input1) until it is renamed.
 */
Then(/^the page should( not)? have the widget "([^"]*)"$/, async function (not, name) {
  const page = await inEditor(this);
  const ok = await h.until(async () => (await canvasWidgets(page)).includes(name) === !not, h.WAIT.element);
  if (!ok) {
    const names = (await canvasWidgets(page)).map((n) => `"${n}"`).join(', ') || 'none';
    throw h.failure(page, not ? `The page still has the widget "${name}".` : `The page has no widget "${name}"; it has ${names}.`, { hint: 'A widget is named after its kind and a number (Input1) until it is renamed.' });
  }
});

/**
 * The canvas of the editor shows this text (a label, a button's text, a Text widget's value, as evaluated).
 *
 * Example #1: Then the page should show "Customer name"
 * Example #2: Then the page should show "Say hello"
 * Example #3: And the page should show "Hello"
 * Example #4: Then the page should not show "Submit"
 * Example #5: But the page should not show "Label"
 *
 * Fails with: The canvas does not show "Calendar".
 * Hint: The canvas shows what the widgets show, bindings evaluated.
 */
Then(/^the page should( not)? show "([^"]*)"$/, async function (not, text) {
  const page = await inEditor(this);
  const canvas = page.locator('.t--canvas-artboard').first();
  const ok = await h.until(async () => h.holds(await canvas.innerText().catch(() => ''), text) === !not, h.WAIT.element);
  if (!ok) throw h.failure(page, not ? `The canvas still shows "${text}".` : `The canvas does not show "${text}".`, { hint: 'The canvas shows what the widgets show, bindings evaluated.' });
});

/**
 * Delete a widget of the page (select it, then its delete button in the property pane). The editor saves the page.
 *
 * Example #1: When I delete the widget "NameInput"
 * Example #2: When I delete the widget "Button1"
 * Example #3: And we delete the widget "GreetingText"
 * Example #4: Then I delete the widget "Input1"
 * Example #5: When delete the widget "NameInput"
 *
 */
When(/^(I |we )*delete the widget "([^"]*)"$/, async function (pronounCase, name) {
  await selectWidget(this, name);
  const page = this.page;
  const del = page.getByTestId('t--delete-widget').first();
  if (!(await h.until(() => del.isVisible(), h.WAIT.element))) throw h.failure(page, 'The property pane shows no delete button.', { hint: 'Select the widget in a browser: the bin is at the top of the property pane.' });
  const saved = await h.clickAndAwait(page, del, SAVE);
  if (!saved || saved.status() >= 400) throw h.failure(page, `The editor did not save the page without "${name}"${saved ? ` (${saved.status()})` : ''}.`, { hint: 'Delete the widget in a browser and read the message.' });
});

/**
 * Add a blank page to the app (the list of pages, its add button, "New blank page"); the editor opens it.
 *
 * Example #1: When I add a blank page to the app
 * Example #2: When we add a blank page to the app
 * Example #3: And I add a blank page to the app
 * Example #4: Then I add a blank page to the app
 * Example #5: When add a blank page to the app
 *
 */
When(/^(I |we )*add a blank page to the app$/, async function (pronounCase) {
  const page = await inEditor(this);
  await page.getByTestId('t--pages-switcher').click();
  const panel = page.locator('[data-radix-popper-content-wrapper]').filter({ hasText: /All Pages/ }).first();
  if (!(await h.until(() => panel.isVisible(), h.WAIT.element))) throw h.failure(page, 'The list of pages did not open.', { hint: 'Click "Pages" at the top left of the editor in a browser.' });
  await panel.locator('button[aria-haspopup="menu"]').first().click();
  const blank = page.getByRole('menuitem', { name: 'New blank page' });
  if (!(await h.until(() => blank.isVisible(), h.WAIT.element))) throw h.failure(page, 'The list of pages offers no "New blank page".', { hint: 'Only a workspace\'s Developers and Administrators add pages.' });
  const made = await h.clickAndAwait(page, blank, (m, u) => m === 'POST' && /\/api\/v1\/pages(\?|$)/.test(u));
  if (!made || made.status() >= 400) throw h.failure(page, `The site did not add the page${made ? ` (${made.status()})` : ''}.`, { hint: 'Add a page in a browser and read the message.' });
  await h.editorReady(page);
});

/**
 * The app has (or has not) a page of this name in the editor's list of pages.
 *
 * Example #1: Then the app should have the page "Page2"
 * Example #2: Then the app should not have the page "Page3"
 * Example #3: And the app should have the page "Page1"
 * Example #4: But the app should not have the page "Page2"
 * Example #5: Then the app should have the page "Page1"
 *
 * Fails with: The app has no page "Page3"; it has
 * Hint: A new page is named "Page" and a number until it is renamed.
 */
Then(/^the app should( not)? have the page "([^"]*)"$/, async function (not, name) {
  const page = await inEditor(this);
  const names = async () => {
    await page.getByTestId('t--pages-switcher').click();
    const panel = page.locator('[data-radix-popper-content-wrapper]').filter({ hasText: /All Pages/ }).first();
    await h.until(() => panel.isVisible(), h.WAIT.element);
    const out = await panel.locator('[data-testid^="t--entity-item-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid').replace('t--entity-item-', '')));
    await page.keyboard.press('Escape');
    return out;
  };
  const ok = await h.until(async () => (await names()).includes(name) === !not, h.WAIT.element);
  if (!ok) throw h.failure(page, not ? `The app still has the page "${name}".` : `The app has no page "${name}"; it has ${(await names()).map((n) => `"${n}"`).join(', ')}.`, { hint: 'A new page is named "Page" and a number until it is renamed.' });
});

/**
 * Deploy the app (the editor's "Deploy" button), wait until the site has published it, and open the deployed app in
 * this tab (the editor opens it in a new one; that one is closed).
 *
 * Example #1: When I deploy the app
 * Example #2: When we deploy the app
 * Example #3: And I deploy the app
 * Example #4: Then I deploy the app
 * Example #5: When deploy the app
 *
 * Fails with: The site did not deploy the app (403).
 * Hint: A workspace's Developers and Administrators deploy its apps.
 */
When(/^(I |we )*deploy the app$/, async function (pronounCase) {
  const page = await inEditor(this);
  const context = page.context();
  const deploy = page.getByRole('button', { name: 'Deploy', exact: true }).first();
  if (!(await h.until(() => deploy.isVisible(), h.WAIT.element))) throw h.failure(page, 'The editor shows no "Deploy" button.', { hint: 'A workspace\'s Developers and Administrators deploy its apps.' });
  const [published, opened] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/v1\/applications\/publish\//.test(r.url()), { timeout: h.WAIT.page }).catch(() => null),
    context.waitForEvent('page', { timeout: h.WAIT.page }).catch(() => null),
    deploy.click(),
  ]);
  if (!published || published.status() >= 400) throw h.failure(page, `The site did not deploy the app${published ? ` (${published.status()})` : ''}.`, { hint: 'A workspace\'s Developers and Administrators deploy its apps.' });
  let address = '';
  if (opened) {
    await opened.waitForLoadState('domcontentloaded').catch(() => {});
    address = opened.url();
    await opened.close().catch(() => {});
  }
  if (!address || address === 'about:blank') address = page.url().replace(/\/edit(\/.*)?$/, '');
  await h.go(page, address);
  await h.appReady(page);
});
