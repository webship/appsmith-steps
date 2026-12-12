'use strict';

// Shared helpers for the step files of this pack.
//
// Not a step file: it registers no step definitions, only two hooks. Before a scenario it sets up what the steps note;
// after it, it removes what the scenario made on the site: the apps and the workspaces it created. It holds what the
// steps share, and what a project can require for steps of its own: the settings (worldParameters), the users registry,
// logging in with a session kept per account, the waits on the site's own signals, its API (for the clean-up and for
// reading only), and the masking of every secret.
//
// The site is a single-page application. It talks to its API (/api/v1/...) with fetch requests and keeps the session in
// a cookie; a form it posts itself (the login, the sign-up) answers with a redirect. The editor saves each change of a
// page with a PUT of the page's layout, and deploys an app with a POST of /applications/publish. A deployed app
// evaluates its bindings ({{ ... }}) in the browser after it renders, so a text shows its value a moment later. A step
// waits for the page's load, for the requests to come back (webship-js's settle), and for those signals, never on the
// clock.

const { Before, After } = require('@cucumber/cucumber');
const webship = require('webship-js/tests/step-definitions/webship');

// The scenario that runs now: a failure's whole text is masked.
let current = null;

// The budgets of the waits (milliseconds): each is a ceiling, not a pause.
// The step timeout is webship-js's (45 s): a step's waits stay well within it.
const WAIT = { element: 10000, request: 20000, page: 30000 };

// The sessions of the accounts, by handle, for the run: an account goes through the login form once, and its
// session's cookies are put back after that.
const sessions = new Map();

// The site's API, signed in as the manager, through a request client of its own (its cookies are its own: the
// browser's session is never touched by the clean-up).
let apiClient = null;

/** webship-js's failure, its whole message masked. */
function failure(page, message, options) {
  const e = webship.failure(page, message, options);
  if (current && e && e.message) e.message = hide(current, e.message);
  if (current && e && e.stack) e.stack = hide(current, e.stack);
  return e;
}

/** webship-js's friendly error (a mistake in the feature or the configuration), its whole message masked. */
function friendly(options) {
  const e = webship.friendly(options);
  if (current && e && e.message) e.message = hide(current, e.message);
  if (current && e && e.stack) e.stack = hide(current, e.stack);
  return e;
}

/** Every secret taken out of a text: the passwords of the registry and of the steps. */
function hide(world, text) {
  let out = String(text === undefined || text === null ? '' : text);
  for (const s of (world && world.amSecrets) || []) if (s && s.length >= 6) out = out.split(s).join('…');
  return out;
}

/** The site's address, the launch URL of cucumber.js, without a trailing slash. */
function base(world) {
  const address = (world.parameters && world.parameters.launchUrl) || '';
  if (!address) throw friendly({ message: 'No launch URL is set, so the site has no address.', hint: 'Set worldParameters.launchUrl in cucumber.js, or LAUNCH_URL in the environment.' });
  return String(address).replace(/\/+$/, '');
}

/** An address of the site: a path (with a leading slash) on the launch URL. */
function url(world, path) {
  return `${base(world)}${path && path.startsWith('/') ? path : `/${path || ''}`}`;
}

/**
 * The settings of the pack in worldParameters: `manager`, the handle of the users registry whose account removes what
 * a scenario made ("administrator" by default; an Administrator of the workspaces the suite works in), and `workspace`,
 * the workspace of the test app ("Webship").
 */
function settings(world) {
  const p = world.parameters || {};
  return { manager: p.manager || 'administrator', workspace: p.workspace || 'Webship' };
}

/**
 * An account of the users registry (worldParameters.users) by its handle; its password is noted as a secret. An
 * account has `email` (it signs in with it) and `password`.
 */
function resolveUser(world, handle) {
  const users = (world.parameters && world.parameters.users) || {};
  const user = users[handle];
  if (!user) {
    throw friendly({ message: `The users registry has no account "${handle}".`, hint: `Add it to worldParameters.users in cucumber.js; it has ${Object.keys(users).map((u) => `"${u}"`).join(', ') || 'none'}.` });
  }
  if (!user.email || !user.password) throw friendly({ message: `The account "${handle}" of the users registry has no email or password.`, hint: 'Give it both in worldParameters.users.' });
  if (!world.amSecrets.includes(user.password)) world.amSecrets.push(user.password);
  return user;
}

/** Wait until fn() gives a truthy value (polled every 100 ms within the budget); returns the last value. */
async function until(fn, budget = WAIT.element) {
  const end = Date.now() + budget;
  let value;
  for (;;) {
    try { value = await fn(); } catch (e) { value = undefined; }
    if (value || Date.now() > end) return value;
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** A text with its white space folded. */
function fold(s) {
  return String(s === undefined || s === null ? '' : s).replace(/\s+/g, ' ').trim();
}

/** Whether a text holds another, letter case and white space ignored. */
function holds(haystack, needle) {
  return fold(haystack).toLowerCase().includes(fold(needle).toLowerCase());
}

/** Whether two texts are the same, letter case and white space ignored. */
function same(a, b) {
  return fold(a).toLowerCase() === fold(b).toLowerCase();
}

/** A regular expression that matches a text exactly, white space folded (for Playwright's hasText). */
function exactly(text) {
  return new RegExp(`^\\s*${fold(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')}\\s*$`, 'i');
}

/** Whether the site shows its full-page loader. */
async function loading(page) {
  return page.locator('#loading, .t--loader, [data-testid="t--loader"]').first().isVisible().catch(() => false);
}

/** Wait until the page has loaded, its requests have come back (webship-js's settle), and its loader has gone. */
async function settle(page, budget = WAIT.page) {
  await page.waitForLoadState('load', { timeout: budget }).catch(() => {});
  await webship.smartSettle(page, Math.min(budget, 5000)).catch(() => {});
  const quiet = await until(async () => !(await loading(page)), budget);
  if (!quiet) throw failure(page, 'The page kept loading.', { hint: 'Open the page in a browser and look at what keeps loading.' });
}

/** Open an address of the site and wait until its page has settled; returns the response. */
async function go(page, address) {
  let response = null;
  for (let i = 0; ; i += 1) {
    try {
      response = await page.goto(address, { waitUntil: 'domcontentloaded', timeout: WAIT.page });
      break;
    } catch (e) {
      // A redirect of the site's own (after a login or a logout) cuts the first navigation short.
      if (i >= 2 || !/ERR_ABORTED|interrupted|ERR_NETWORK_CHANGED/i.test(e.message)) throw e;
    }
  }
  await settle(page);
  return response;
}

/**
 * Click something and wait for the response of the request it sends (a request whose method and address match), then
 * for the page to settle. Returns the response, or null when no such request went out within the budget.
 */
async function clickAndAwait(page, locator, match, budget = WAIT.request, options = {}) {
  const [response] = await Promise.all([
    page.waitForResponse((r) => match(r.request().method(), r.url()), { timeout: budget }).catch(() => null),
    locator.click(options),
  ]);
  await settle(page);
  return response;
}

/** The hostname of the site, for its cookies. */
function host(world) {
  return new URL(base(world)).hostname;
}

/** The cookies of the site in the browser. */
async function siteCookies(world) {
  const h = host(world);
  return (await world.page.context().cookies()).filter((c) => h.endsWith(c.domain.replace(/^\./, '')));
}

/** Forget the browser's session on the site: a visitor. */
async function dropSession(world) {
  const context = world.page.context();
  await context.clearCookies({ domain: host(world) }).catch(async () => {
    const keep = (await context.cookies()).filter((c) => !host(world).endsWith(c.domain.replace(/^\./, '')));
    await context.clearCookies();
    if (keep.length) await context.addCookies(keep);
  });
  world.amSignedIn = '';
}

/** The account the site knows this browser's session as (its email address), asked from its API, or ''. */
async function currentUser(world) {
  const r = await world.page.context().request.get(url(world, '/api/v1/users/me'), { failOnStatusCode: false, headers: { Accept: 'application/json', 'X-Requested-By': 'Appsmith' } }).catch(() => null);
  if (!r || r.status() !== 200) return '';
  const me = ((await r.json().catch(() => ({}))) || {}).data || {};
  return me.isAnonymous || me.email === 'anonymousUser' ? '' : (me.email || '');
}

/** The sign-in form on the page: its fields and its button. */
function loginForm(page) {
  return {
    email: page.getByRole('textbox', { name: 'Enter your email' }),
    password: page.getByRole('textbox', { name: 'Enter your password' }),
    button: page.getByRole('button', { name: 'Sign in', exact: true }),
  };
}

/** The refusal the sign-in or the sign-up form shows on the page, or ''. */
async function formError(page) {
  // The message is above the form, on the page the form's redirect opened (?error=...).
  const text = fold(await page.locator('body').innerText().catch(() => ''));
  const m = text.match(/(It looks like[^.]*\.[^.]*\.|Your account is suspended[^.]*\.[^.]*\.|There is already an account[^"]*"Forgot password"[^.]*\.|[^.\n]*(?:invalid|incorrect|locked|disabled|not allowed)[^.\n]*\.)/i);
  return m ? m[1].trim() : '';
}

/** Fill in the sign-in form with an email address and a password, and send it. It asserts nothing. */
async function submitLogin(page, world, email, password) {
  await go(page, url(world, '/user/login'));
  const form = loginForm(page);
  if (!(await until(() => form.email.isVisible(), WAIT.page))) {
    if (await currentUser(world)) throw failure(page, 'The site shows no sign-in form: the browser is signed in already.', { hint: 'Sign out first ("Given I am not logged in").' });
    throw failure(page, 'The site shows no sign-in form.', { hint: 'Open /user/login in a browser; its scripts may have failed to load.' });
  }
  await form.email.fill(email);
  await form.password.fill(password);
  await until(() => form.button.isEnabled(), WAIT.element);
  await clickAndAwait(page, form.button, (m, u) => m === 'POST' && u.includes('/api/v1/login'));
  await until(async () => !/\/user\/login/.test(page.url()) || /error=/.test(page.url()) || Boolean(await formError(page)), WAIT.page);
  await settle(page);
}

/**
 * Log in with an account of the users registry: the first time in a run through the sign-in form, after that by
 * putting its session back. Either way the site must then know the session as that account's.
 */
async function signInAs(world, handle) {
  const page = world.page;
  const user = resolveUser(world, handle);
  const check = async () => same(await currentUser(world), user.email);
  if (world.amSignedIn === handle && (await check())) return;
  await dropSession(world);
  const kept = sessions.get(handle);
  if (kept) {
    await page.context().addCookies(kept);
    if (await check()) {
      world.amSignedIn = handle;
      return;
    }
    sessions.delete(handle);
    await dropSession(world);
  }
  await submitLogin(page, world, user.email, user.password);
  if (!(await until(check, WAIT.element))) {
    const said = await formError(page);
    throw failure(page, `The "${handle}" user could not log in${said ? `: ${said}` : '.'}`, { hint: `Check its email and password in worldParameters.users; the build of the site makes the account "${user.email}".` });
  }
  sessions.set(handle, await siteCookies(world));
  world.amSignedIn = handle;
}

/** Open the list of workspaces and apps, and wait until it has drawn. */
async function goHome(page, world) {
  await go(page, url(world, '/applications'));
  const ready = await until(async () => {
    if (/\/user\/login/.test(page.url())) return 'login';
    if (await page.getByText('Workspaces', { exact: true }).first().isVisible().catch(() => false)) return 'home';
    return '';
  }, WAIT.page);
  if (ready === 'login') throw failure(page, 'The site asks to sign in instead of listing the workspaces.', { hint: 'Log in first ("Given I am a logged in user with the "developer" user").' });
  if (!ready) throw failure(page, 'The list of workspaces did not show.', { hint: 'Open /applications in a browser.' });
  await settle(page);
}

/** The workspaces the signed-in account has, from the site's API (as the browser's session): [{ id, name }]. */
async function myWorkspaces(world) {
  const r = await world.page.context().request.get(url(world, '/api/v1/workspaces/home'), { failOnStatusCode: false, headers: { 'X-Requested-By': 'Appsmith' } });
  const out = ((await r.json().catch(() => ({}))) || {}).data || [];
  return out.map((w) => ({ id: w.id, name: w.name }));
}

/** Open a workspace of the signed-in account on the list of apps, by its name. */
async function openWorkspace(page, world, name) {
  const ws = (await myWorkspaces(world)).find((w) => same(w.name, name));
  if (!ws) {
    const names = (await myWorkspaces(world)).map((w) => `"${w.name}"`).join(', ') || 'none';
    throw failure(page, `The account has no workspace "${name}"; it has ${names}.`, { hint: 'The build of the site makes the workspace "Webship" with each account of the registry in it.' });
  }
  await go(page, url(world, `/applications?workspaceId=${ws.id}`));
  const shown = await until(() => page.locator('.t--applications-container, [data-testid="t--applications-container"]').first().isVisible()
    .then((v) => v || page.getByText('Applications', { exact: true }).first().isVisible()), WAIT.page);
  if (!shown) throw failure(page, `The workspace "${name}" did not show its apps.`, { hint: 'Open the workspace in a browser.' });
  await settle(page);
  return ws;
}

/** The card of an app on the open workspace, by the app's name. */
function appCard(page, name) {
  // A card is drawn twice over: an outer box (named after the app in its classes) around the card itself.
  return page.locator('.t--application-card:not(.bp3-card)').filter({ has: page.getByText(exactly(name)) }).first();
}

/** The names of the apps on the open workspace. */
async function appNames(page) {
  return page.locator('.t--application-card:not(.bp3-card)').evaluateAll((cards) => cards.map((c) => {
    const leaf = [...c.querySelectorAll('*')].find((e) => !e.childElementCount && e.textContent.trim() && !/t--application-edited-text/.test(e.className));
    return leaf ? leaf.textContent.trim() : '';
  }).filter(Boolean)).catch(() => []);
}

/** Wait until the editor of an app has drawn its canvas. */
async function editorReady(page) {
  const ready = await until(async () => {
    if (await page.locator('[data-testid="t--canvas-artboard"], .t--canvas-artboard').first().isVisible().catch(() => false)) return 'editor';
    if (await notFound(page)) return 'denied';
    return '';
  }, WAIT.page);
  if (!ready) throw failure(page, 'The editor did not draw its canvas.', { hint: 'Open the app in the editor in a browser; its scripts may have failed to load.' });
  await settle(page);
  return ready;
}

/** Wait until a deployed app has drawn its page. */
async function appReady(page) {
  const ready = await until(async () => {
    if (await page.locator('[data-testid="t--app-viewer-page"], .t--app-viewer-page').first().isVisible().catch(() => false)) return 'app';
    if (await page.locator('.positioned-widget, [data-testid="test-widget"]').first().isVisible().catch(() => false)) return 'app';
    if (await notFound(page)) return 'denied';
    return '';
  }, WAIT.page);
  if (!ready) throw failure(page, 'The app did not draw its page.', { hint: 'Open the app in a browser; its scripts may have failed to load.' });
  await settle(page);
  return ready;
}

/** The site's "page not found" answer on the page (a page that does not exist or that the account may not open), or ''. */
async function notFound(page) {
  const t = fold(await page.locator('body').innerText().catch(() => ''));
  const m = t.match(/(Either this page doesn't exist, or you don't have access to this page|Page not found)/i);
  return m ? m[1] : '';
}

/**
 * The site's API, as the manager (worldParameters.manager), through a request client of its own (its cookies never mix
 * with the browser's). For the clean-up and for reading what the pages do not show; no step makes anything through it.
 */
async function api(world, method, path, body, retried = false) {
  if (!apiClient) {
    const { request } = require('playwright');
    const manager = resolveUser(world, settings(world).manager);
    const client = await request.newContext({ baseURL: base(world), ignoreHTTPSErrors: true, extraHTTPHeaders: { Origin: base(world), 'X-Requested-By': 'Appsmith' } });
    await client.get('/api/v1/users/me', { failOnStatusCode: false });
    const xsrf = ((await client.storageState()).cookies.find((c) => c.name === 'XSRF-TOKEN') || {}).value || '';
    const r = await client.post('/api/v1/login', { form: { username: manager.email, password: manager.password, _csrf: xsrf }, maxRedirects: 0, failOnStatusCode: false });
    if (/error=/.test(r.headers().location || '')) {
      await client.dispose();
      throw failure(world.page, 'The manager could not sign in to the site\'s API.', { hint: 'Check the email and password of the manager in worldParameters.users.' });
    }
    apiClient = client;
  }
  const xsrf = ((await apiClient.storageState()).cookies.find((c) => c.name === 'XSRF-TOKEN') || {}).value || '';
  const r = await apiClient.fetch(`/api/v1${path}`, { method, data: body, headers: { Accept: 'application/json', 'X-XSRF-TOKEN': xsrf }, failOnStatusCode: false });
  // The session of the client ends when the site restarts: sign in again, once.
  if (r.status() === 401 && !retried) {
    await apiClient.dispose().catch(() => {});
    apiClient = null;
    return api(world, method, path, body, true);
  }
  const out = await r.json().catch(() => ({}));
  if (r.status() >= 400) throw failure(world.page, `The site's API refused ${method} ${path} (${r.status()}): ${((out.responseMeta || {}).error || {}).message || ''}`, { hint: 'Read the site\'s log.' });
  return out.data;
}

/** Every workspace the manager has, with its apps: [{ id, name, apps: [{ id, name }] }]. */
async function managerWorkspaces(world) {
  const out = [];
  for (const ws of (await api(world, 'GET', '/workspaces/home')) || []) {
    const apps = (await api(world, 'GET', `/applications/home?workspaceId=${ws.id}`)) || [];
    out.push({ id: ws.id, name: ws.name, apps: apps.map((a) => ({ id: a.id, name: a.name })) });
  }
  return out;
}

Before(async function () {
  current = this;
  this.amSecrets = [];
  this.amSignedIn = '';
  // What the scenario made, removed after it: the apps and the workspaces it created (by name).
  this.amApps = new Set();
  this.amWorkspaces = new Set();
  // The messages (toasts) a deployed app or the site shows stay a few seconds only: each page notes every one.
  if (this.page && !this.page.amNotesNoted) {
    this.page.amNotesNoted = true;
    await this.page.addInitScript(() => {
      window.amNotes = [];
      const seen = new WeakSet();
      const scan = () => {
        for (const n of document.querySelectorAll('.Toastify__toast')) {
          if (seen.has(n)) continue;
          const t = (n.textContent || '').replace(/\s+/g, ' ').trim();
          if (!t) continue;
          seen.add(n);
          const kind = (String(n.className).match(/Toastify__toast--(\w+)/) || [])[1] || '';
          window.amNotes.push({ text: t, kind });
        }
      };
      new MutationObserver(scan).observe(document, { childList: true, subtree: true, characterData: true });
    }).catch(() => {});
  }
});

After(async function () {
  if (!this.page || (!this.amApps.size && !this.amWorkspaces.size)) return;
  const apps = [...this.amApps];
  const spaces = [...this.amWorkspaces];
  for (const ws of await managerWorkspaces(this).catch(() => [])) {
    for (const app of ws.apps.filter((a) => apps.some((n) => same(n, a.name)) || spaces.some((n) => same(n, ws.name)))) {
      await api(this, 'DELETE', `/applications/${app.id}`).catch(() => {});
    }
    if (spaces.some((n) => same(n, ws.name))) await api(this, 'DELETE', `/workspaces/${ws.id}`).catch(() => {});
  }
});

module.exports = {
  WAIT, failure, friendly, hide, base, url, settings, resolveUser, until, fold, holds, same, exactly, loading, settle,
  go, clickAndAwait, siteCookies, dropSession, currentUser, loginForm, formError, submitLogin, signInAs, goHome,
  myWorkspaces, openWorkspace, appCard, appNames, editorReady, appReady, notFound, api, managerWorkspaces,
};
