'use strict';

// Home step definitions: the list of workspaces and their apps. Opening a workspace, the apps it lists, what the
// account may do with them (edit, launch, create), creating, renaming and deleting an app or a workspace, the search,
// and the members of a workspace with their roles (read only; an invitation is tested through its refusal).
//
// An app or a workspace a scenario creates is removed after it (appsmith-helpers.js): name it "Webship test ...".

const { When, Then } = require('@cucumber/cucumber');
const h = require('./appsmith-helpers');

/** Open the workspace if the page is not on it already. */
async function onWorkspace(world, name) {
  const page = world.page;
  const ws = (await h.myWorkspaces(world)).find((w) => h.same(w.name, name));
  if (ws && page.url().includes(`workspaceId=${ws.id}`)) return ws;
  return h.openWorkspace(page, world, name);
}

/** The card of an app on the open workspace, shown, or a failure that lists the apps it has. */
async function shownCard(world, app, workspace) {
  const page = world.page;
  const card = h.appCard(page, app);
  if (!(await h.until(() => card.isVisible(), h.WAIT.element))) {
    const names = (await h.appNames(page)).map((n) => `"${n}"`).join(', ') || 'none';
    throw h.failure(page, `The workspace "${workspace}" lists no app "${app}"; it lists ${names}.`, { hint: 'The build of the site imports the app "Webship Orders" into the workspace "Webship".' });
  }
  return card;
}

/** Wait for a rename field of the site (an editable text), type a name into it, and send it with Enter. */
async function typeName(page, holder, name, match) {
  const input = holder.locator('input').first();
  if (!(await h.until(() => input.isVisible(), h.WAIT.element))) {
    await holder.click();
    await holder.click();
  }
  if (!(await h.until(() => input.isVisible(), h.WAIT.element))) throw h.failure(page, 'The name could not be edited.', { hint: 'Click the name twice in a browser: it turns into a field.' });
  await input.fill(name);
  const [response] = await Promise.all([
    page.waitForResponse((r) => match(r.request().method(), r.url()), { timeout: h.WAIT.request }).catch(() => null),
    input.press('Enter'),
  ]);
  if (!response || response.status() >= 400) throw h.failure(page, `The site did not save the name "${name}"${response ? ` (${response.status()})` : ''}.`, { hint: 'Rename it in a browser and read the message.' });
  await h.settle(page);
}

/**
 * Open the list of workspaces and apps (the home page of a signed-in account).
 *
 * Example #1: When I go to the list of workspaces
 * Example #2: When we go to the list of workspaces
 * Example #3: Given I go to the list of workspaces
 * Example #4: And I go to the list of workspaces
 * Example #5: When go to the list of workspaces
 *
 * Fails with: The site asks to sign in instead of listing the workspaces.
 * Hint: Log in first ("Given I am a logged in user with the "developer" user").
 */
When(/^(I |we )*go to the list of workspaces$/, async function (pronounCase) {
  await h.goHome(this.page, this);
});

/**
 * Open a workspace of the signed-in account on the list of apps, by its name.
 *
 * Example #1: When I open the workspace "Webship"
 * Example #2: When we open the workspace "Webship"
 * Example #3: Given I open the workspace "Webship test space"
 * Example #4: And I open the workspace "Webship"
 * Example #5: When open the workspace "Webship"
 *
 * Fails with: The account has no workspace "Sales"; it has "Webship", "developer's apps".
 * Hint: The build of the site makes the workspace "Webship" with each account of the registry in it.
 */
When(/^(I |we )*open the workspace "([^"]*)"$/, async function (pronounCase, name) {
  await h.openWorkspace(this.page, this, name);
});

/**
 * The list of workspaces has (or has not) a workspace of this name.
 *
 * Example #1: Then the workspaces should include "Webship"
 * Example #2: Then the workspaces should not include "Webship test space"
 * Example #3: And the workspaces should include "Webship test renamed"
 * Example #4: But the workspaces should not include "Sales"
 * Example #5: Then the workspaces should include "Webship"
 *
 * Fails with: The workspaces do not include "Sales"; they are
 * Hint: The list shows the workspaces of the signed-in account only.
 */
Then(/^the workspaces should( not)? include "([^"]*)"$/, async function (not, name) {
  const ok = await h.until(async () => (await h.myWorkspaces(this)).some((w) => h.same(w.name, name)) === !not, h.WAIT.element);
  if (!ok) {
    const names = (await h.myWorkspaces(this)).map((w) => `"${w.name}"`).join(', ');
    throw h.failure(this.page, `The workspaces ${not ? 'still include' : 'do not include'} "${name}"; they are ${names}.`, { hint: 'The list shows the workspaces of the signed-in account only.' });
  }
  if (!not) {
    const shown = await h.until(() => this.page.getByText(h.exactly(name)).first().isVisible(), h.WAIT.element);
    if (!shown) throw h.failure(this.page, `The account has the workspace "${name}", but the page does not show it.`, { hint: 'Go to the list of workspaces first ("When I go to the list of workspaces").' });
  }
});

/**
 * The open workspace lists (or does not list) an app of this name.
 *
 * Example #1: Then the workspace "Webship" should list the app "Webship Orders"
 * Example #2: Then the workspace "Webship" should not list the app "Webship test app"
 * Example #3: And the workspace "Webship" should list the app "Webship test app"
 * Example #4: But the workspace "Webship" should not list the app "Sales"
 * Example #5: Then the workspace "Webship test space" should list the app "Webship test app"
 *
 * Fails with: The workspace "Webship" lists no app "Sales"; it lists "Webship Orders".
 * Hint: The build of the site imports the app "Webship Orders" into the workspace "Webship".
 */
Then(/^the workspace "([^"]*)" should( not)? list the app "([^"]*)"$/, async function (workspace, not, app) {
  await onWorkspace(this, workspace);
  if (not) {
    const gone = await h.until(async () => !(await h.appCard(this.page, app).isVisible().catch(() => false)), h.WAIT.element);
    if (!gone) throw h.failure(this.page, `The workspace "${workspace}" still lists the app "${app}".`, { hint: 'Delete the app first, or check its name.' });
    return;
  }
  await shownCard(this, app, workspace);
});

/**
 * The account may (or may not) edit an app of the open workspace: its card offers "Edit" when the pointer is over it,
 * or only "Launch".
 *
 * Example #1: Then I should be able to edit the app "Webship Orders" in the workspace "Webship"
 * Example #2: Then I should not be able to edit the app "Webship Orders" in the workspace "Webship"
 * Example #3: And we should be able to edit the app "Webship Orders" in the workspace "Webship"
 * Example #4: But I should not be able to edit the app "Webship Orders" in the workspace "Webship"
 * Example #5: Then I should be able to edit the app "Webship test app" in the workspace "Webship"
 *
 * Fails with: The card of the app "Webship Orders" offers "Edit"; the account should only launch it.
 * Hint: A workspace's App Viewers launch its apps; its Developers and Administrators edit them too.
 */
Then(/^(I |we )*should( not)? be able to edit the app "([^"]*)" in the workspace "([^"]*)"$/, async function (pronounCase, not, app, workspace) {
  await onWorkspace(this, workspace);
  const card = await shownCard(this, app, workspace);
  await card.hover();
  const launch = card.locator('a.t--application-view-link');
  await h.until(() => launch.isVisible(), h.WAIT.element);
  const edit = await card.locator('a.t--application-edit-link').isVisible().catch(() => false);
  if (edit === Boolean(not)) {
    throw h.failure(this.page, not ? `The card of the app "${app}" offers "Edit"; the account should only launch it.` : `The card of the app "${app}" offers no "Edit".`, { hint: 'A workspace\'s App Viewers launch its apps; its Developers and Administrators edit them too.' });
  }
});

/**
 * The account may (or may not) create apps in the open workspace: its "Create new" button is there or not.
 *
 * Example #1: Then I should be able to create apps in the workspace "Webship"
 * Example #2: Then I should not be able to create apps in the workspace "Webship"
 * Example #3: And we should be able to create apps in the workspace "Webship"
 * Example #4: But I should not be able to create apps in the workspace "Webship"
 * Example #5: Then I should be able to create apps in the workspace "Webship test space"
 *
 * Fails with: The workspace "Webship" offers "Create new"; the account should not create apps in it.
 * Hint: A workspace's App Viewers only use its apps.
 */
Then(/^(I |we )*should( not)? be able to create apps in the workspace "([^"]*)"$/, async function (pronounCase, not, workspace) {
  await onWorkspace(this, workspace);
  const button = this.page.getByRole('button', { name: 'Create new' });
  const ok = await h.until(async () => (await button.isVisible().catch(() => false)) === !not, h.WAIT.element);
  if (!ok) throw h.failure(this.page, not ? `The workspace "${workspace}" offers "Create new"; the account should not create apps in it.` : `The workspace "${workspace}" offers no "Create new".`, { hint: 'A workspace\'s App Viewers only use its apps.' });
});

/**
 * Create an app in a workspace (its "Create new" menu, "Application"), give it a name in the editor that opens, and
 * stay in the editor. The app is removed after the scenario.
 *
 * Example #1: When I create the app "Webship test app" in the workspace "Webship"
 * Example #2: When we create the app "Webship test editor" in the workspace "Webship"
 * Example #3: And I create the app "Webship test app" in the workspace "Webship test space"
 * Example #4: Given I create the app "Webship test deploy" in the workspace "Webship"
 * Example #5: When create the app "Webship test app" in the workspace "Webship"
 *
 * Fails with: The workspace "Webship" offers no "Create new".
 * Hint: A workspace's App Viewers only use its apps; log in as a Developer or an Administrator.
 */
When(/^(I |we )*create the app "([^"]*)" in the workspace "([^"]*)"$/, async function (pronounCase, app, workspace) {
  const page = this.page;
  await onWorkspace(this, workspace);
  const create = page.getByRole('button', { name: 'Create new' });
  if (!(await h.until(() => create.isVisible(), h.WAIT.element))) throw h.failure(page, `The workspace "${workspace}" offers no "Create new".`, { hint: 'A workspace\'s App Viewers only use its apps; log in as a Developer or an Administrator.' });
  await create.click();
  this.amApps.add(app);
  const made = await h.clickAndAwait(page, page.getByTestId('t--workspace-action-create-app'), (m, u) => m === 'POST' && /\/api\/v1\/applications(\?|$)/.test(u));
  if (!made || made.status() >= 400) throw h.failure(page, `The site did not create the app${made ? ` (${made.status()})` : ''}.`, { hint: 'Create an app in a browser and read the message.' });
  await h.editorReady(page);
  const name = page.locator('.t--application-name').first();
  await name.click();
  const rename = page.getByRole('menuitem', { name: 'Rename' });
  if (!(await h.until(() => rename.isVisible(), h.WAIT.element))) throw h.failure(page, 'The menu of the app\'s name offers no "Rename".', { hint: 'Click the app\'s name at the top of the editor in a browser.' });
  await rename.click();
  await typeName(page, name, app, (m, u) => m === 'PUT' && /\/api\/v1\/applications\/[^/]+$/.test(u.split('?')[0]));
  const shown = await h.until(async () => h.same(await name.innerText(), app), h.WAIT.element);
  if (!shown) throw h.failure(page, `The editor names the app "${await name.innerText()}", not "${app}".`, { hint: 'Rename the app in a browser and read the message.' });
});

/**
 * Delete an app of a workspace from its card's menu ("Delete", then "Are you sure?").
 *
 * Example #1: When I delete the app "Webship test app" from the workspace "Webship"
 * Example #2: When we delete the app "Webship test editor" from the workspace "Webship"
 * Example #3: And I delete the app "Webship test app" from the workspace "Webship test space"
 * Example #4: Then I delete the app "Webship test deploy" from the workspace "Webship"
 * Example #5: When delete the app "Webship test app" from the workspace "Webship"
 *
 * Fails with: The menu of the app "Webship Orders" offers no "Delete".
 * Hint: Only a workspace's Developers and Administrators delete its apps.
 */
When(/^(I |we )*delete the app "([^"]*)" from the workspace "([^"]*)"$/, async function (pronounCase, app, workspace) {
  const page = this.page;
  await onWorkspace(this, workspace);
  const card = await shownCard(this, app, workspace);
  await card.hover();
  await card.locator('button').last().click();
  const del = page.getByTestId('t--delete-confirm');
  if (!(await h.until(() => del.isVisible(), h.WAIT.element))) {
    await page.keyboard.press('Escape');
    throw h.failure(page, `The menu of the app "${app}" offers no "Delete".`, { hint: 'Only a workspace\'s Developers and Administrators delete its apps.' });
  }
  await del.click();
  const sure = page.getByTestId('t--delete');
  await h.until(() => sure.isVisible(), h.WAIT.element);
  const gone = await h.clickAndAwait(page, sure, (m, u) => m === 'DELETE' && /\/api\/v1\/applications\//.test(u));
  if (!gone || gone.status() >= 400) throw h.failure(page, `The site did not delete the app "${app}"${gone ? ` (${gone.status()})` : ''}.`, { hint: 'Delete the app in a browser and read the message.' });
});

/**
 * Create a workspace (the button beside "Workspaces"), and name it through its menu. The workspace is removed after the
 * scenario.
 *
 * Example #1: When I create the workspace "Webship test space"
 * Example #2: When we create the workspace "Webship test team"
 * Example #3: And I create the workspace "Webship test space"
 * Example #4: Given I create the workspace "Webship test space"
 * Example #5: When create the workspace "Webship test space"
 *
 */
When(/^(I |we )*create the workspace "([^"]*)"$/, async function (pronounCase, name) {
  const page = this.page;
  if (!/\/applications/.test(page.url())) await h.goHome(page, this);
  this.amWorkspaces.add(name);
  const made = await h.clickAndAwait(page, page.getByTestId('t--workspace-new-workspace-auto-create'), (m, u) => m === 'POST' && /\/api\/v1\/workspaces(\?|$)/.test(u));
  if (!made || made.status() >= 400) throw h.failure(page, `The site did not create the workspace${made ? ` (${made.status()})` : ''}.`, { hint: 'Create a workspace in a browser and read the message.' });
  const first = (((await made.json().catch(() => ({}))) || {}).data || {}).name || '';
  this.amWorkspaces.add(first);
  await renameOpenWorkspace(this, first, name);
});

/** Rename the open workspace through its menu (the name at the top of the menu turns into a field). */
async function renameOpenWorkspace(world, from, to) {
  const page = world.page;
  await h.until(() => page.getByText(h.exactly(from)).first().isVisible(), h.WAIT.element);
  await page.locator('.t--options-icon').first().click();
  const holder = page.locator('.t--workspace-rename-input').first();
  if (!(await h.until(() => holder.isVisible(), h.WAIT.element))) throw h.failure(page, `The menu of the workspace "${from}" offers no way to rename it.`, { hint: 'Only a workspace\'s Administrators rename it.' });
  await typeName(page, holder, to, (m, u) => m === 'PUT' && /\/api\/v1\/workspaces\/[^/]+$/.test(u.split('?')[0]));
  await page.keyboard.press('Escape');
  const shown = await h.until(() => page.getByText(h.exactly(to)).first().isVisible(), h.WAIT.element);
  if (!shown) throw h.failure(page, `The workspace was not renamed "${to}".`, { hint: 'Rename it in a browser and read the message.' });
}

/**
 * Rename a workspace through its menu. A workspace a scenario renames is removed after it under both names.
 *
 * Example #1: When I rename the workspace "Webship test space" to "Webship test renamed"
 * Example #2: When we rename the workspace "Webship test space" to "Webship test team"
 * Example #3: And I rename the workspace "Webship test team" to "Webship test space"
 * Example #4: Then I rename the workspace "Webship test space" to "Webship test renamed"
 * Example #5: When rename the workspace "Webship test space" to "Webship test renamed"
 *
 * Fails with: The menu of the workspace "Webship" offers no way to rename it.
 * Hint: Only a workspace's Administrators rename it.
 */
When(/^(I |we )*rename the workspace "([^"]*)" to "([^"]*)"$/, async function (pronounCase, from, to) {
  if (this.amWorkspaces.has(from)) this.amWorkspaces.add(to);
  await h.openWorkspace(this.page, this, from);
  await renameOpenWorkspace(this, from, to);
});

/**
 * Delete a workspace through its menu ("Delete workspace", then "Are you sure?"). The site offers it for a workspace
 * without apps only.
 *
 * Example #1: When I delete the workspace "Webship test space"
 * Example #2: When we delete the workspace "Webship test renamed"
 * Example #3: And I delete the workspace "Webship test space"
 * Example #4: Then I delete the workspace "Webship test team"
 * Example #5: When delete the workspace "Webship test space"
 *
 * Fails with: The menu of the workspace "Webship" offers no "Delete workspace".
 * Hint: The site deletes a workspace without apps only, and only for its Administrators.
 */
When(/^(I |we )*delete the workspace "([^"]*)"$/, async function (pronounCase, name) {
  const page = this.page;
  await h.openWorkspace(page, this, name);
  await page.locator('.t--options-icon').first().click();
  const menu = page.getByRole('menu').first();
  const del = menu.getByText('Delete workspace', { exact: true });
  if (!(await h.until(() => del.isVisible(), h.WAIT.element))) {
    await page.keyboard.press('Escape');
    throw h.failure(page, `The menu of the workspace "${name}" offers no "Delete workspace".`, { hint: 'The site deletes a workspace without apps only, and only for its Administrators.' });
  }
  await del.click();
  const sure = menu.getByText('Are you sure?', { exact: true });
  await h.until(() => sure.isVisible(), h.WAIT.element);
  const gone = await h.clickAndAwait(page, sure, (m, u) => m === 'DELETE' && /\/api\/v1\/workspaces\//.test(u));
  if (!gone || gone.status() >= 400) throw h.failure(page, `The site did not delete the workspace "${name}"${gone ? ` (${gone.status()})` : ''}.`, { hint: 'Delete it in a browser and read the message.' });
});

/**
 * Type into the search box at the top of the list of workspaces.
 *
 * Example #1: When I search the apps for "Orders"
 * Example #2: When we search the apps for "Webship"
 * Example #3: And I search the apps for "Orders"
 * Example #4: When I search the apps for "nothing like this"
 * Example #5: When search the apps for "Orders"
 *
 * Fails with: The page shows no search box.
 * Hint: Go to the list of workspaces first ("When I go to the list of workspaces").
 */
When(/^(I |we )*search the apps for "([^"]*)"$/, async function (pronounCase, text) {
  const page = this.page;
  if (!/\/applications/.test(page.url())) await h.goHome(page, this);
  const box = page.getByRole('textbox', { name: 'Search' }).first();
  if (!(await h.until(() => box.isVisible(), h.WAIT.element))) throw h.failure(page, 'The page shows no search box.', { hint: 'Go to the list of workspaces first ("When I go to the list of workspaces").' });
  await box.fill('');
  await Promise.all([
    page.waitForResponse((r) => /\/api\/v1\/search/.test(r.url()), { timeout: h.WAIT.request }).catch(() => null),
    box.pressSequentially(text, { delay: 30 }),
  ]);
  await h.settle(page);
});

/**
 * The search's results (the list under the search box) offer, or do not offer, an app of this name.
 *
 * Example #1: Then the search should offer the app "Webship Orders"
 * Example #2: Then the search should not offer the app "Webship Orders"
 * Example #3: And the search should offer the app "Webship Orders"
 * Example #4: But the search should not offer the app "Sales"
 * Example #5: Then the search should offer the app "Webship Orders"
 *
 * Fails with: The search offers no app "Sales".
 * Hint: The search finds the apps of the account's workspaces by their names.
 */
Then(/^the search should( not)? offer the app "([^"]*)"$/, async function (not, app) {
  const page = this.page;
  const result = async () => page.locator('body *').filter({ hasText: h.exactly(app) })
    .evaluateAll((els) => els.some((e) => !e.childElementCount && !e.closest('.t--application-card') && e.getClientRects().length));
  const ok = await h.until(async () => (await result()) === !not, h.WAIT.element);
  if (!ok) throw h.failure(page, not ? `The search still offers the app "${app}".` : `The search offers no app "${app}".`, { hint: 'The search finds the apps of the account\'s workspaces by their names.' });
});

/**
 * Open an app of a workspace from its card: "Launch" opens the deployed app, "Edit" the editor.
 *
 * Example #1: When I launch the app "Webship Orders" from the workspace "Webship"
 * Example #2: When I edit the app "Webship Orders" from the workspace "Webship"
 * Example #3: And we launch the app "Webship Orders" from the workspace "Webship"
 * Example #4: Given I launch the app "Webship Orders" from the workspace "Webship"
 * Example #5: When edit the app "Webship test app" from the workspace "Webship"
 *
 * Fails with: The card of the app "Webship Orders" offers no "Edit".
 * Hint: A workspace's App Viewers launch its apps; its Developers and Administrators edit them too.
 */
When(/^(I |we )*(launch|edit) the app "([^"]*)" from the workspace "([^"]*)"$/, async function (pronounCase, how, app, workspace) {
  const page = this.page;
  await onWorkspace(this, workspace);
  const card = await shownCard(this, app, workspace);
  await card.hover();
  const link = card.locator(how === 'edit' ? 'a.t--application-edit-link' : 'a.t--application-view-link');
  if (!(await h.until(() => link.isVisible(), h.WAIT.element))) {
    throw h.failure(page, `The card of the app "${app}" offers no "${how === 'edit' ? 'Edit' : 'Launch'}".`, { hint: 'A workspace\'s App Viewers launch its apps; its Developers and Administrators edit them too.' });
  }
  await link.click();
  await h.until(() => /\/app\//.test(page.url()), h.WAIT.page);
  if (how === 'edit') await h.editorReady(page);
  else await h.appReady(page);
});

/**
 * Open the members of a workspace (its menu, "Members").
 *
 * Example #1: When I open the members of the workspace "Webship"
 * Example #2: When we open the members of the workspace "Webship"
 * Example #3: And I open the members of the workspace "Webship"
 * Example #4: Given I open the members of the workspace "Webship test space"
 * Example #5: When open the members of the workspace "Webship"
 *
 * Fails with: The menu of the workspace "Webship" offers no "Members".
 * Hint: A workspace's App Viewers do not manage its members.
 */
When(/^(I |we )*open the members of the workspace "([^"]*)"$/, async function (pronounCase, workspace) {
  const page = this.page;
  await h.openWorkspace(page, this, workspace);
  await page.locator('.t--options-icon').first().click();
  const item = page.getByRole('menu').getByText('Members', { exact: true });
  if (!(await h.until(() => item.isVisible(), h.WAIT.element))) {
    await page.keyboard.press('Escape');
    throw h.failure(page, `The menu of the workspace "${workspace}" offers no "Members".`, { hint: 'A workspace\'s App Viewers do not manage its members.' });
  }
  await item.click();
  await h.until(() => /\/settings\/members/.test(page.url()), h.WAIT.page);
  await h.until(() => page.locator('tbody tr').nth(1).isVisible(), h.WAIT.page);
  await h.settle(page);
});

/**
 * The members page lists this account (an email address, or a handle of the users registry) with this role.
 *
 * Example #1: Then the member "developer" should have the role "Developer"
 * Example #2: Then the member "viewer" should have the role "App Viewer"
 * Example #3: And the member "administrator" should have the role "Administrator"
 * Example #4: Then the member "developer@example.com" should have the role "Developer"
 * Example #5: And the member "viewer@example.com" should have the role "App Viewer"
 *
 * Fails with: The member "developer@example.com" has the role "Developer", not "Administrator".
 * Hint: The build of the site gives each account of the registry its role in the workspace "Webship".
 */
Then(/^the member "([^"]*)" should have the role "([^"]*)"$/, async function (who, role) {
  const page = this.page;
  const users = (this.parameters && this.parameters.users) || {};
  const email = users[who] ? h.resolveUser(this, who).email : who;
  const row = page.locator('tbody tr').filter({ hasText: email }).first();
  if (!(await h.until(() => row.isVisible(), h.WAIT.element))) {
    const rows = (await page.locator('tbody tr').allInnerTexts().catch(() => [])).map((t) => h.fold(t)).join('; ');
    throw h.failure(page, `The members page lists no "${email}"; it lists ${rows || 'nobody'}.`, { hint: 'Open the members of the workspace first ("When I open the members of the workspace "Webship"").' });
  }
  const cells = (await row.locator('td').allInnerTexts()).map(h.fold);
  const has = cells.find((c) => ['Administrator', 'Developer', 'App Viewer'].some((r) => h.same(c, r))) || cells.slice(-2).join(' ');
  if (!h.same(has, role)) throw h.failure(page, `The member "${email}" has the role "${has}", not "${role}".`, { hint: 'The build of the site gives each account of the registry its role in the workspace "Webship".' });
});

/**
 * Invite an address to a workspace (its "Share" button) and send the invitation, for the dialog's refusals; a suite
 * never invites an address that would make a new account.
 *
 * Example #1: When I invite "not-an-email" to the workspace "Webship"
 * Example #2: When we invite "nobody" to the workspace "Webship"
 * Example #3: And I invite "someone@" to the workspace "Webship"
 * Example #4: When I invite "a b c" to the workspace "Webship"
 * Example #5: When invite "not-an-email" to the workspace "Webship"
 *
 * Fails with: The workspace "Webship" offers no "Share".
 * Hint: Log in as a member of the workspace.
 */
When(/^(I |we )*invite "([^"]*)" to the workspace "([^"]*)"$/, async function (pronounCase, address, workspace) {
  const page = this.page;
  await onWorkspace(this, workspace);
  const share = page.getByRole('button', { name: 'Share' }).first();
  if (!(await h.until(() => share.isVisible(), h.WAIT.element))) throw h.failure(page, `The workspace "${workspace}" offers no "Share".`, { hint: 'Log in as a member of the workspace.' });
  await share.click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Invite users to' }).first();
  await h.until(() => dialog.isVisible(), h.WAIT.element);
  const field = dialog.locator('input[type="email"], input[placeholder^="Enter email"]').first();
  await field.click();
  await field.pressSequentially(address, { delay: 20 });
  await dialog.getByRole('button', { name: 'Invite' }).click({ force: true });
  await h.settle(page);
});

/**
 * The invitation dialog refused, and says so with this message.
 *
 * Example #1: Then the invitation should be refused with "Invalid email address(es) found"
 * Example #2: And the invitation should be refused with "Invalid email address"
 * Example #3: Then the invitation should be refused with "Invalid email address(es) found"
 * Example #4: But the invitation should be refused with "Invalid"
 * Example #5: Then the invitation should be refused with "found"
 *
 * Fails with: The invitation was not refused with "Already a member"; the dialog says
 * Hint: The message is the dialog's own; type an address that is not one and press "Invite" in a browser.
 */
Then(/^the invitation should be refused with "([^"]*)"$/, async function (expected) {
  const page = this.page;
  const dialog = page.getByRole('dialog').filter({ hasText: 'Invite users to' }).first();
  const said = await h.until(async () => {
    const t = h.fold(await dialog.innerText().catch(() => ''));
    return h.holds(t, expected) ? t : '';
  }, h.WAIT.element);
  if (!said) {
    const t = h.fold(await dialog.innerText().catch(() => '')).slice(0, 200);
    throw h.failure(page, `The invitation was not refused with "${expected}"; the dialog says "${t}".`, { hint: 'The message is the dialog\'s own; type an address that is not one and press "Invite" in a browser.' });
  }
  await page.keyboard.press('Escape');
});
