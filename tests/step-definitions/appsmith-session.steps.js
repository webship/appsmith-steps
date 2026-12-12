'use strict';

// Session step definitions: logging in with the users registry, the sign-in form and its refusals, the sign-up form's
// refusals (a suite never completes a sign-up), signing out, who the session is, and the admin settings an account
// may or may not open.
//
// The other step files: appsmith-home.steps.js (the workspaces, their apps and members), appsmith-editor.steps.js (the
// editor: widgets, their properties, pages, deploying) and appsmith-app.steps.js (a deployed app).

const { Given, When, Then } = require('@cucumber/cucumber');
const h = require('./appsmith-helpers');

/**
 * Log in with an account of the users registry in cucumber.js (`worldParameters.users`), by its handle, and make sure
 * the session is that account's. The first time in a run the account goes through the sign-in form; after that its
 * session is put back.
 *
 * Example #1: Given I am a logged in user with the "administrator" user
 * Example #2: Given I am a logged in user with the "developer" user
 * Example #3: Given we are a logged in user with the "viewer" user
 * Example #4: And I am a logged in user with the "developer" user
 * Example #5: When I am a logged in user with the "administrator" user
 *
 * Fails with: The "developer" user could not log in: It looks like you may have entered incorrect/invalid credentials. Please try again or reset password using the button below.
 * Hint: Check its email and password in worldParameters.users; the build of the site makes the account "developer@example.com".
 */
Given(/^(I am|we are) a logged in user with the "([^"]*)" user$/, async function (pronounCase, handle) {
  await h.signInAs(this, handle);
});

/**
 * Log in through the sign-in form with the email address and the password of an account of the users registry, and
 * assert nothing: the step to use when the scenario is about the sign-in itself.
 *
 * Example #1: When I log in with the "developer" user
 * Example #2: When I log in with the "viewer" user
 * Example #3: When we log in with the "administrator" user
 * Example #4: And I log in with the "developer" user
 * Example #5: When log in with the "viewer" user
 *
 */
When(/^(I |we )*log in with the "([^"]*)" user$/, async function (pronounCase, handle) {
  const user = h.resolveUser(this, handle);
  await h.dropSession(this);
  await h.submitLogin(this.page, this, user.email, user.password);
});

/**
 * Fill in the sign-in form with an email address and a password as typed in the step, and send it. It asserts nothing.
 * The site suspends an address for a day after a few refused sign-ins (even one it does not have): for a refusal a
 * suite runs again and again, use "I log in as an unknown account with the password ...".
 *
 * Example #1: When I log in as "nobody@example.com" with the password "not-the-right-one"
 * Example #2: When I log in as "nobody@example.org" with the password "whatever1"
 * Example #3: When we log in as "someone@example.com" with the password "wrong-password"
 * Example #4: And I log in as "nobody@example.com" with the password "x1234567"
 * Example #5: When log in as "nobody@example.com" with the password "nope12345"
 *
 */
When(/^(I |we )*log in as "([^"]*)" with the password "([^"]*)"$/, async function (pronounCase, email, password) {
  if (!this.amSecrets.includes(password)) this.amSecrets.push(password);
  await h.dropSession(this);
  await h.submitLogin(this.page, this, email, password);
});

/**
 * Fill in the sign-in form with an address the site does not have, new for each run (nobody-<time>@example.com), and a
 * password as typed, and send it. It asserts nothing. The site suspends an address for a day after a few refused
 * sign-ins, even one it does not have, so a suite that runs again and again refuses a new address each time.
 *
 * Example #1: When I log in as an unknown account with the password "not-the-right-one"
 * Example #2: When we log in as an unknown account with the password "whatever1"
 * Example #3: And I log in as an unknown account with the password "wrong-password"
 * Example #4: When log in as an unknown account with the password "x1234567"
 * Example #5: When I log in as an unknown account with the password "nope12345"
 *
 */
When(/^(I |we )*log in as an unknown account with the password "([^"]*)"$/, async function (pronounCase, password) {
  if (!this.amSecrets.includes(password)) this.amSecrets.push(password);
  const address = `nobody-${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}@example.com`;
  await h.dropSession(this);
  await h.submitLogin(this.page, this, address, password);
});

/**
 * Forget the browser's session on the site: a visitor.
 *
 * Example #1: Given I am not logged in
 * Example #2: Given we are not logged in
 * Example #3: And I am not logged in
 * Example #4: When I am not logged in
 * Example #5: Given I am not logged in
 *
 */
Given(/^(I am|we are) not logged in$/, async function (pronounCase) {
  await h.dropSession(this);
});

/**
 * The sign-in form (or the sign-up form) refused, and says so with this message.
 *
 * Example #1: Then the login should be refused with "It looks like you may have entered incorrect/invalid credentials."
 * Example #2: Then the login should be refused with "incorrect/invalid credentials"
 * Example #3: And the login should be refused with "Please try again or reset password using the button below."
 * Example #4: Then the sign-up should be refused with "There is already an account registered with this email"
 * Example #5: And the sign-up should be refused with "Please sign in instead"
 *
 * Fails with: The login was not refused with "Your account is locked."; the form says "It looks like you may have entered incorrect/invalid credentials. Please try again or reset password using the button below."
 * Hint: The message is the form's own; open /user/login and send a wrong password to read it.
 */
Then(/^the (login|sign-up) should be refused with "([^"]*)"$/, async function (form, expected) {
  const said = await h.until(() => h.formError(this.page), h.WAIT.element);
  if (!h.holds(said, expected)) {
    throw h.failure(this.page, `The ${form} was not refused with "${expected}"; ${said ? `the form says "${said}"` : 'the form shows no refusal'}.`, { hint: `The message is the form's own; open ${form === 'login' ? '/user/login and send a wrong password' : '/user/signup and use a taken address'} to read it.` });
  }
});

/**
 * The page shows the sign-in form.
 *
 * Example #1: Then I should see the sign-in form
 * Example #2: Then we should see the sign-in form
 * Example #3: And I should see the sign-in form
 * Example #4: Then I should not see the sign-in form
 * Example #5: And we should not see the sign-in form
 *
 * Fails with: The page shows no sign-in form
 * Hint: Open /user/login in a browser, or sign out first ("Given I am not logged in").
 */
Then(/^(I |we )*should( not)? see the sign-in form$/, async function (pronounCase, not) {
  const form = h.loginForm(this.page);
  const shown = await h.until(async () => (await form.email.isVisible().catch(() => false)) === !not, not ? h.WAIT.element : h.WAIT.page);
  if (!shown) {
    throw h.failure(this.page, not ? 'The page shows the sign-in form.' : `The page shows no sign-in form (it is ${this.page.url()}).`, { hint: not ? 'Log in first ("Given I am a logged in user with the "developer" user").' : 'Open /user/login in a browser, or sign out first ("Given I am not logged in").' });
  }
});

/**
 * The site knows the browser's session as this account of the users registry (asked from its API), or as nobody.
 *
 * Example #1: Then I should be logged in as "developer"
 * Example #2: Then we should be logged in as "administrator"
 * Example #3: And I should be logged in as "viewer"
 * Example #4: Then I should be logged in as "administrator"
 * Example #5: And we should be logged in as "developer"
 *
 * Fails with: The session is "developer@example.com", not the "viewer" user's (viewer@example.com).
 * Hint: Log in with the account the step names first.
 */
Then(/^(I |we )*should be logged in as "([^"]*)"$/, async function (pronounCase, handle) {
  const user = h.resolveUser(this, handle);
  const who = await h.until(async () => {
    const me = await h.currentUser(this);
    return h.same(me, user.email) ? me : '';
  }, h.WAIT.element);
  if (!who) {
    const me = await h.currentUser(this);
    throw h.failure(this.page, `The session is ${me ? `"${me}"` : 'a visitor\'s'}, not the "${handle}" user's (${user.email}).`, { hint: 'Log in with the account the step names first.' });
  }
});

/**
 * The site knows the browser's session as nobody: a visitor.
 *
 * Example #1: Then I should not be logged in
 * Example #2: Then we should not be logged in
 * Example #3: And I should not be logged in
 * Example #4: Then I should not be logged in
 * Example #5: And we should not be logged in
 *
 * Fails with: The session is "developer@example.com"; it should be a visitor's.
 * Hint: Sign out first ("When I sign out").
 */
Then(/^(I |we )*should not be logged in$/, async function (pronounCase) {
  const out = await h.until(async () => !(await h.currentUser(this)), h.WAIT.element);
  if (!out) throw h.failure(this.page, `The session is "${await h.currentUser(this)}"; it should be a visitor's.`, { hint: 'Sign out first ("When I sign out").' });
});

/**
 * Sign out through the account menu (the avatar at the top of the list of workspaces), and wait for the sign-in form.
 *
 * Example #1: When I sign out
 * Example #2: When we sign out
 * Example #3: And I sign out
 * Example #4: Then I sign out
 * Example #5: When sign out
 *
 * Fails with: The account menu has no "Sign out".
 * Hint: Log in first; the menu is the avatar at the top right of the list of workspaces.
 */
When(/^(I |we )*sign out$/, async function (pronounCase) {
  const page = this.page;
  if (!/\/applications/.test(page.url())) await h.goHome(page, this);
  const avatar = page.locator('.t--profile-menu-icon').first();
  if (!(await h.until(() => avatar.isVisible(), h.WAIT.element))) throw h.failure(page, 'The page shows no account menu.', { hint: 'Log in first; the menu is the avatar at the top right of the list of workspaces.' });
  await avatar.click();
  const out = page.locator('.t--sign-out').first();
  if (!(await h.until(() => out.isVisible(), h.WAIT.element))) throw h.failure(page, 'The account menu has no "Sign out".', { hint: 'Log in first; the menu is the avatar at the top right of the list of workspaces.' });
  await h.clickAndAwait(page, out, (m, u) => m === 'POST' && u.includes('/api/v1/logout'));
  await h.until(() => /\/user\/login/.test(page.url()), h.WAIT.page);
  this.amSignedIn = '';
});

/**
 * Fill in the sign-up form with an email address and a password, and send it. It asserts nothing. A suite only sends
 * what the form refuses (an address of an account the build made), never a sign-up that makes a new account.
 *
 * Example #1: When I sign up as "developer@example.com" with the password "another-one-1"
 * Example #2: When we sign up as "viewer@example.com" with the password "another-one-1"
 * Example #3: And I sign up as "administrator@example.com" with the password "x1234567"
 * Example #4: When sign up as "developer@example.com" with the password "nope12345"
 * Example #5: When I sign up as "viewer@example.com" with the password "whatever1"
 *
 * Fails with: The sign-up form keeps its button disabled
 * Hint: The form takes a valid email address and a password of 6 characters or more.
 */
When(/^(I |we )*sign up as "([^"]*)" with the password "([^"]*)"$/, async function (pronounCase, email, password) {
  const page = this.page;
  if (!this.amSecrets.includes(password)) this.amSecrets.push(password);
  await h.dropSession(this);
  await h.go(page, h.url(this, '/user/signup'));
  const emailField = page.getByRole('textbox', { name: 'Enter your email' });
  if (!(await h.until(() => emailField.isVisible(), h.WAIT.page))) throw h.failure(page, 'The site shows no sign-up form.', { hint: 'Open /user/signup in a browser: the site may not allow signing up.' });
  await emailField.fill(email);
  await page.getByRole('textbox', { name: 'Enter your password' }).fill(password);
  const button = page.getByRole('button', { name: 'Sign up', exact: true });
  if (!(await h.until(() => button.isEnabled(), h.WAIT.element))) throw h.failure(page, `The sign-up form keeps its button disabled for "${email}".`, { hint: 'The form takes a valid email address and a password of 6 characters or more.' });
  await h.clickAndAwait(page, button, (m, u) => m === 'POST' && /\/api\/v1\/users(\?|$)/.test(u));
  await h.until(async () => /error=/.test(page.url()) || !/\/user\/signup/.test(page.url()), h.WAIT.page);
});

/**
 * Type an email address and a password into the sign-up form without sending it, for the form's own checks (a button
 * that stays disabled, a field's message).
 *
 * Example #1: When I type "not-an-email" and the password "short" into the sign-up form
 * Example #2: When we type "nobody" and the password "x" into the sign-up form
 * Example #3: And I type "someone@" and the password "12" into the sign-up form
 * Example #4: When type "a@b" and the password "abc" into the sign-up form
 * Example #5: When I type "" and the password "" into the sign-up form
 *
 */
When(/^(I |we )*type "([^"]*)" and the password "([^"]*)" into the sign-up form$/, async function (pronounCase, email, password) {
  const page = this.page;
  await h.dropSession(this);
  await h.go(page, h.url(this, '/user/signup'));
  const emailField = page.getByRole('textbox', { name: 'Enter your email' });
  if (!(await h.until(() => emailField.isVisible(), h.WAIT.page))) throw h.failure(page, 'The site shows no sign-up form.', { hint: 'Open /user/signup in a browser: the site may not allow signing up.' });
  await emailField.fill(email);
  await page.getByRole('textbox', { name: 'Enter your password' }).fill(password);
  await emailField.blur();
});

/**
 * The button of the sign-in or the sign-up form is enabled (the form would send) or disabled.
 *
 * Example #1: Then the sign-up button should be disabled
 * Example #2: Then the sign-up button should be enabled
 * Example #3: And the sign-in button should be disabled
 * Example #4: Then the sign-in button should be enabled
 * Example #5: And the sign-up button should be disabled
 *
 * Fails with: The "Sign up" button is disabled; it should be enabled.
 * Hint: The form enables its button once the email address is valid and a password is typed.
 */
Then(/^the (sign-up|sign-in) button should be (enabled|disabled)$/, async function (form, state) {
  const name = form === 'sign-up' ? 'Sign up' : 'Sign in';
  const button = this.page.getByRole('button', { name, exact: true });
  const ok = await h.until(async () => (await button.isEnabled().catch(() => null)) === (state === 'enabled'), h.WAIT.element);
  if (!ok) {
    const now = (await button.isVisible().catch(() => false)) ? ((await button.isEnabled()) ? 'enabled' : 'disabled') : 'not on the page';
    throw h.failure(this.page, `The "${name}" button is ${now}; it should be ${state}.`, { hint: 'The form enables its button once the email address is valid and a password is typed.' });
  }
});

/**
 * Open the admin settings of the instance (its general settings), as the signed-in account.
 *
 * Example #1: When I open the admin settings
 * Example #2: When we open the admin settings
 * Example #3: And I open the admin settings
 * Example #4: Given I open the admin settings
 * Example #5: When open the admin settings
 *
 */
When(/^(I |we )*open the admin settings$/, async function (pronounCase) {
  await h.go(this.page, h.url(this, '/settings/general'));
  await h.until(async () => !/\/settings\//.test(this.page.url()) || this.page.locator('[data-testid="admin-settings-form-group"], [data-testid="admin-settings-group-wrapper"]').first().isVisible(), h.WAIT.page);
});

/**
 * The admin settings are open, and offer this setting group in their side list (or they are not open: the site sent
 * the account back to its workspaces).
 *
 * Example #1: Then the admin settings should offer "General"
 * Example #2: Then the admin settings should offer "Authentication"
 * Example #3: And the admin settings should offer "Configuration"
 * Example #4: Then the admin settings should offer "Email"
 * Example #5: And the admin settings should offer "User settings"
 *
 * Fails with: The admin settings are open, but offer no "Backups"; they offer
 * Hint: Only the instance's administrators open the admin settings; the build makes "administrator" one.
 */
Then(/^the admin settings should offer "([^"]*)"$/, async function (group) {
  const page = this.page;
  if (!/\/settings\//.test(page.url())) {
    throw h.failure(page, `The admin settings are not open (the page is ${page.url()}).`, { hint: 'Only the instance\'s administrators open the admin settings; the build makes "administrator" one.' });
  }
  const found = await h.until(() => page.getByText(h.exactly(group)).first().isVisible(), h.WAIT.element);
  if (!found) {
    const side = h.fold(await page.locator('body').innerText().catch(() => '')).slice(0, 300);
    throw h.failure(page, `The admin settings are open, but offer no "${group}"; they offer ${side}`, { hint: 'Only the instance\'s administrators open the admin settings; the build makes "administrator" one.' });
  }
});

/**
 * The site refused the admin settings: it sent the account back to its workspaces.
 *
 * Example #1: Then the admin settings should be refused
 * Example #2: And the admin settings should be refused
 * Example #3: Then the admin settings should be refused
 * Example #4: But the admin settings should be refused
 * Example #5: Then the admin settings should be refused
 *
 * Fails with: The admin settings are open; the account should be refused them.
 * Hint: Only the instance's administrators open the admin settings: log in as an account that is not one.
 */
Then(/^the admin settings should be refused$/, async function () {
  const page = this.page;
  const refused = await h.until(() => !/\/settings\//.test(page.url()), h.WAIT.page);
  if (!refused) throw h.failure(page, 'The admin settings are open; the account should be refused them.', { hint: 'Only the instance\'s administrators open the admin settings: log in as an account that is not one.' });
});
