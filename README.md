<p align="center"><img src="https://raw.githubusercontent.com/webship/appsmith-steps/2.0.x/assets/logo.svg" alt="Appsmith logo" width="160"></p>

# appsmith-steps

[![Test](https://github.com/webship/appsmith-steps/actions/workflows/test.yml/badge.svg)](https://github.com/webship/appsmith-steps/actions/workflows/test.yml)

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/appsmith-steps) · [GitHub](https://github.com/webship/appsmith-steps) · [Issues](https://github.com/webship/appsmith-steps/issues) · [Changelog](https://github.com/webship/appsmith-steps/blob/2.0.x/CHANGELOG.md) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

Cucumber step definitions for testing Appsmith, the open-source low-code builder of internal apps (Apache-2.0), with
[webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser automation harness built on Playwright and
Cucumber-js. The pack covers what people do on the site and in the apps they build there:

- **signing in and out**: an account of the users registry by its handle, the sign-in form and its refusal, who the
  session is, signing out, the sign-up form's refusals, and the admin settings an account may or may not open;
- **workspaces and their apps**: the list of workspaces, the apps a workspace lists, what a role may do with them
  (edit, launch, create), creating and deleting an app, creating, renaming and deleting a workspace, the search, the
  members of a workspace with their roles, and an invitation's refusal;
- **the editor**: adding a widget from the list of UI elements (dragged onto the canvas, as a person does), naming and
  selecting widgets, setting a property or an event to text, a binding or an action, deleting a widget, adding a page,
  and deploying the app;
- **a deployed app**: its fields, buttons and selects by what a person sees, the messages it shows, its texts with
  their bindings evaluated, its table (search, rows, selection, sort), its dialogs and its pages, and the editor an
  App Viewer may not open.

The site is a single-page application. Its editor saves every change of a page by itself, and a deployed app evaluates
its bindings in the browser after it draws, so a text shows its value a moment later and a message shows for a few
seconds only (the pack notes each one as it shows). Every step waits for the page's load, for the requests to come back,
for the editor's save and for the value it looks for. No step waits on the clock.

What a scenario makes is removed at its end, even when it fails, through the site's own API by the manager account: the
apps and the workspaces it created (name them "Webship test ...").

No step phrase names the platform: a scenario reads `When I add the "Input" widget to the page` and
`Then the app should show the success message "Hello Webship"`.

The pack tests the open-source Community Edition only: no paid edition or licence, no cloud service, no account of the
vendor. Telemetry is off, and the sample datasources the site offers (hosted outside) are never used.

CI builds a real site with [DDEV](https://ddev.com) on the runner (the official image `appsmith/appsmith-ce` v2.8.1,
the accounts, the workspace and the test app of the suite), runs the whole suite against it twice on every push and
pull request, checks after each run that the site holds what it held before, then runs the assertions that must fail.
See [The test site](#the-test-site) and [`.github/workflows/test.yml`](.github/workflows/test.yml).

## Logging in first

Most scenarios start by logging in, so these are the steps to know first:

| Step | What it does |
| --- | --- |
| `Given I am a logged in user with the "developer" user` | Logs in as an account of the users registry, by its handle. The first time in a run through the form, then its session is put back |
| `When I log in with the "developer" user` | Fills and sends the sign-in form, and asserts nothing: for scenarios about the sign-in itself |
| `When I log in as an unknown account with the password "wrong"` | The sign-in form with an address the site does not have, new for each run |
| `When I log in as "nobody@example.com" with the password "wrong"` | The sign-in form with an email address and a password as typed |
| `Given I am not logged in` | The browser forgets its session: a visitor |
| `Then I should be logged in as "developer"` / `Then I should not be logged in` | The site's own API knows the session as that account, or none |
| `When I sign out` | The account menu and its "Sign out" |
| `Then the login should be refused with "…"` / `Then the sign-up should be refused with "…"` | The form refused what it was sent |
| `Then I should see the sign-in form` / `should not see` | The sign-in form |

```gherkin
Scenario: A developer signs in and out
  Given I am not logged in
  When I log in with the "developer" user
  Then I should be logged in as "developer"
  When I sign out
  Then I should not be logged in
```

## From nothing to a green run

What the machine needs: Docker, [DDEV](https://ddev.com), git, python3, and Node.js 24 or later with npm. The site runs
in one container of the project (its server, its databases and its editor together), capped at 3 GB; it uses about
1.5 GB. Its image is about 2.5 GB on disk.

**1. The site.** Either way makes the same site: the Community Edition v2.8.1, the accounts
`administrator@example.com`, `developer@example.com` and `viewer@example.com`, the workspace "Webship" with each
account in its role, and the test app "Webship Orders", deployed (see [The test site](#the-test-site)).

The pack's own build script (the one CI runs) makes it in a DDEV project; its accounts have the password `dD.123123ddd`:

```bash
git clone https://github.com/webship/appsmith-steps.git
SITE_DIR="$PWD/appsmith-site" appsmith-steps/.github/scripts/build-ddev-site.sh
```

The site answers at `https://appsmithsteps.ddev.site`.

In the [Webship Workspace](https://github.com/webship/workspace) (container-based, DDEV by default), its plugin for
this platform builds the same site in a sites folder and wires this pack into the testing setup of the site. Its
accounts are the same three, with the workspace's shared password. A new workspace has the `dev/` sites folder:

```bash
bash core/scripts/plugins.sh --require @webship.co/workspace-appsmith --with-needs
bash core/scripts/plugins.sh --activate appsmith --with-needs
bash core/scripts/plugins.sh --install appsmith
bash dev/cmd-appsmith-project.sh appsmithsite --install --add-users
bash dev/cmd-tools-testing.sh appsmithsite --run
```

That site answers at `https://appsmithsite.ddev.site`.

**2. A test project.**

```bash
mkdir site-tests && cd site-tests
npm init -y
npm install --save-dev webship-js @webship-js/appsmith-steps
npx init-webship-js
```

**3. `cucumber.js`.** Add the pack's step definitions after webship-js's own, and give the world its parameters:

```javascript
requireModule: ['tsx/cjs'],
require: [
  'node_modules/webship-js/tests/step-definitions/**/*.js',
  'node_modules/@webship-js/appsmith-steps/tests/step-definitions/**/*.js',
],
tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail',
worldParameters: {
  // Browser messages that are not the app's fault (see "What the site does that a suite meets").
  javascript: { mode: 'warn', levels: ['error'], ignore: 'Permissions policy violation: unload is not allowed|error setting the latest git branch' },
  launchUrl: process.env.LAUNCH_URL || 'https://appsmithsteps.ddev.site',
  // The account that removes what a scenario made, through the site's API: an Administrator of the workspace.
  manager: 'administrator',
  // The workspace of the test app.
  workspace: 'Webship',
  users: {
    administrator: { email: 'administrator@example.com', password: process.env.CMS_ADMINISTRATOR_PASSWORD || 'dD.123123ddd' },
    developer: { email: 'developer@example.com', password: process.env.CMS_DEVELOPER_PASSWORD || 'dD.123123ddd' },
    viewer: { email: 'viewer@example.com', password: process.env.CMS_VIEWER_PASSWORD || 'dD.123123ddd' },
  },
  // … webship-js's own parameters (minWaitTime, screenshot …)
},
```

This repository's own [`cucumber.js`](cucumber.js) is a whole example.

**4. A feature.** Copy one of the pack's features (they ship in
`node_modules/@webship-js/appsmith-steps/tests/features/`) into `tests/features/`, or write one:

```gherkin
Feature: The orders app
  Scenario: A user greets a customer
    Given I am a logged in user with the "viewer" user
    And I am using the app "Webship Orders" of the workspace "Webship"
    When I fill in the app field "Customer name" with "Webship"
    And I press the app button "Say hello"
    Then the app should show the success message "Hello Webship"
```

**5. Run.** Set `LAUNCH_URL` to the site's address (the default is the build script's), and run:

```bash
LAUNCH_URL=https://appsmithsteps.ddev.site npx cucumber-js
LAUNCH_URL=https://appsmithsite.ddev.site npx cucumber-js      # the Workspace's site
npx cucumber-js tests/features/app.feature                     # one feature
CUCUMBER_TAGS=@editor npx cucumber-js                          # one tag
```

## Install

```bash
npm install --save-dev webship-js @webship-js/appsmith-steps
```

Then add its steps to `cucumber.js`, after those of webship-js, as in [From nothing to a green run](#from-nothing-to-a-green-run).

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the [`@webship.co/workspace-appsmith`](https://github.com/webship/workspace-appsmith) plugin builds a site and wires this pack into its tests: see [its Install section](https://github.com/webship/workspace-appsmith#install).

## Steps

Each step's JSDoc in [`tests/step-definitions/`](tests/step-definitions) gives five ways to write it and what it says
when it fails.

### Workspaces and their apps

| Step | What it does |
| --- | --- |
| `When I go to the list of workspaces` / `When I open the workspace "Webship"` | The home page, and one workspace's apps |
| `Then the workspaces should include "Webship"` / `should not include` | The workspaces of the account |
| `Then the workspace "Webship" should list the app "Webship Orders"` / `should not list` | The apps of a workspace |
| `Then I should be able to edit the app "…" in the workspace "…"` / `should not be able to` | "Edit" on the app's card, or only "Launch" |
| `Then I should be able to create apps in the workspace "…"` / `should not be able to` | "Create new" |
| `When I create the app "Webship test app" in the workspace "Webship"` | "Create new", "Application", and its name in the editor; removed at the end |
| `When I delete the app "…" from the workspace "…"` | The card's menu, "Delete", "Are you sure?" |
| `When I create the workspace "Webship test space"` / `When I rename the workspace "…" to "…"` / `When I delete the workspace "…"` | The workspace's menu; removed at the end |
| `When I search the apps for "Orders"` / `Then the search should offer the app "Webship Orders"` | The search box at the top |
| `When I launch the app "…" from the workspace "…"` / `When I edit the app "…" from the workspace "…"` | The card's "Launch" and "Edit" |
| `When I open the members of the workspace "Webship"` / `Then the member "developer" should have the role "Developer"` | The members page |
| `When I invite "not-an-email" to the workspace "Webship"` / `Then the invitation should be refused with "…"` | The "Share" dialog's refusal |
| `When I open the admin settings` / `Then the admin settings should offer "General"` / `should be refused` | The instance's admin settings |

### The editor

| Step | What it does |
| --- | --- |
| `When I add the "Input" widget to the page` | The list of UI elements, the widget dragged onto the canvas |
| `When I name the widget "NameInput"` / `When I select the widget "NameInput"` | The selected widget's name; a widget of the page |
| `When I set the "Label" property to "Say hello"` | A property or an event, by the label the property pane shows: text, `{{ binding }}` or `{{ action() }}` |
| `Then the "Label" property should be "Say hello"` | A property of the selected widget |
| `Then the page should have the widget "NameInput"` / `Then the page should show "Say hello"` | The canvas |
| `When I delete the widget "NameInput"` | The property pane's delete button |
| `When I add a blank page to the app` / `Then the app should have the page "Page2"` | The list of pages |
| `When I deploy the app` | "Deploy", and the deployed app opened in this tab |

### A deployed app

| Step | What it does |
| --- | --- |
| `Given I am using the app "Webship Orders" of the workspace "Webship"` | The app's card, "Launch" |
| `Then the app should be named "Webship Orders"` | The app's header |
| `When I fill in the app field "Customer name" with "…"` / `Then the app field "…" should contain "…"` | A field by its label |
| `When I press the app button "Say hello"` | A button by its text (a dialog's buttons first) |
| `Then the app should show the success message "Hello Webship"` | A message (toast) shown since the page loaded; `success`, `error`, `warning`, `info` or none |
| `Then the app should show the text "Selected: Gamma Tools"` / `should not show` | A text of the page, bindings evaluated |
| `When I choose "Shipped" in the app select "Status"` / `Then the app select "Status" should show "Shipped"` | A select by its label |
| `When I search the app table for "Beta"` / `Then the app table should show 1 row` | The table's search and rows |
| `Then the app table should show a row with "Beta Foods"` / `should not show` | A row by a cell's text |
| `When I select the app table row with "Gamma Tools"` / `Then the selected app table row should have "…"` | Row selection |
| `When I sort the app table by "total"` / `Then the app table column "total" should read "300, 150, 120, 80, 45"` | Sorting by a header |
| `Then the app should show the dialog "Order details"` / `should not show` | A dialog (modal) by a text it holds |
| `When I go to the app page "About"` / `Then the app page "About" should be open` | The app's page tabs |
| `When I open the editor of this app` / `Then the site should deny the page` | The editor by its address, and the site's "Page not found" |

## Rules of a suite

- **Accounts are configuration.** The build makes them; a scenario never creates or deletes one. The sign-up form and
  the invitation are tested through their refusals only.
- **What a scenario makes, it removes**, at its end and even when it fails: name its apps and workspaces
  "Webship test ...".
- **A refused sign-in uses a new address the site does not have** (`I log in as an unknown account …`): the site
  suspends an address for a day after a few refused sign-ins, even one it does not have.
- **The manager is an administrator of the workspace**: the clean-up uses the site's API with its account, never a step.
- **The test app is read, never changed**: a scenario that builds creates an app of its own.

## What the site does that a suite meets

- A few refused sign-ins suspend the address for 24 hours, even an address the site does not have ("Your account is
  suspended for 24 hours. Please reset your password to continue"): a suite that runs again and again refuses a new
  address each time.
- A sign-up makes a workspace of the new account's own ("developer's apps") with a first app in it.
- An invitation needs the site's address (`APPSMITH_BASE_URL`): without it the site refuses every invitation. The build
  sets it.
- The first account of a new site is its administrator (the setup page `/setup/welcome`); the build makes it through
  the same form.
- The editor deploys an app in a new window; the step opens the deployed app in its own tab and closes that one.
- A widget's box covers its button in a deployed app, so a button is pressed through its box.
- A field's label is not tied to its input (no accessible name): the pack finds the field through its label's box.
- A table sorts descending on the first click of a header, ascending on the second.
- A text widget draws first and shows its evaluated value a moment later; the steps wait for the value.
- An App Viewer who opens an app's editor by its address gets "Page not found" ("Either this page doesn't exist, or you
  don't have access to this page"), and the browser logs the refused requests.
- The browser logs two messages that are not the app's fault, which `cucumber.js` leaves out: every page loads a
  bug-report script from outside the site, which logs "Permissions policy violation: unload is not allowed in this
  document", and the editor logs "There was an error setting the latest git branch" for an app with no git.

## Users and roles

The accounts this suite signs in as, each with a real role of Appsmith (the build makes them with its own tools).

| User | Role in Appsmith | What they can do |
| --- | --- | --- |
| `administrator` | Administrator | Workspace, members, admin settings |
| `developer` | Developer | Builds and deploys apps |
| `viewer` | App Viewer | Uses deployed apps |

Roles as Appsmith documents them: https://docs.appsmith.com/advanced-concepts/granular-access-control/reference/default-roles

## Test users

| Handle | Role | Used for |
| --- | --- | --- |
| `administrator` | the instance's administrator; Administrator of "Webship" | workspaces, members, the admin settings, and the clean-up through the site's API |
| `developer` | Developer of "Webship" (builds and deploys its apps) | the editor, creating and deleting apps |
| `viewer` | App Viewer of "Webship" (uses its apps) | the deployed app, and what a viewer may not do |

## The test site

[`.github/scripts/build-ddev-site.sh`](.github/scripts/build-ddev-site.sh) makes it in a DDEV project (`generic`, no
database container):

1. the official image `appsmith/appsmith-ce` v2.8.1 as a service of the project, capped at 3 GB, with its data in a
   volume of the project, telemetry off, and its mail sent to the project's mail catcher;
2. the project's web server passes every request on to it (`.ddev/nginx_full/nginx-site.conf`), with the upgrade its
   live connections need;
3. through the site's own setup form and API, by the site script ([`site/appsmith-site.py`](site/appsmith-site.py)):
   the first account (the administrator), the accounts `developer` and `viewer` through the sign-up form, the
   workspace "Webship" with each account in its role, and the test app imported from
   [`site/webship-orders.json`](site/webship-orders.json) and deployed.

The test app "Webship Orders" is the pack's own: a page "Orders" with a table of five orders, a field "Customer name",
a select "Status", the buttons "Say hello" (a message) and "Show details" (a dialog about the selected order) and two
texts bound to them, and a page "About".

The site script reads the password on stdin, never on a command line. `COUNTS_ONLY=1` prints what the site holds
(workspaces, apps with their pages, the members of "Webship"); `ACCOUNTS_ONLY=1` puts the accounts, the workspace and
the test app back; `TIDY_ONLY=1` removes what a stopped run may leave.

## Learned from the platform's own tests

The platform's own Cypress suite (`app/client/cypress` of appsmithorg/appsmith, Apache-2.0) gave these flows and their
waits: dragging a widget card onto the canvas's drop target, a property's code field filled as a whole and the save of
the page's layout waited for, the "JS" switch of an event, the widget's box in a deployed app, the card's "Edit" and
"Launch", the menus of a workspace and of an app, the sign-in, the sign-up and its first questions, and the roles of a
workspace. The pack's code is its own.

## The assertions that must fail

[`tests/must-fail/assertions.feature`](tests/must-fail/assertions.feature) asserts what the site is not (a role the
account does not have, an app the workspace does not list, a field the app does not have, a message it did not show, a
sort order it does not have …). `npm run test:must-fail` runs them and checks that each one fails with its message and
a hint, so a step that would pass anywhere is caught.

## Logo

The logo is the Appsmith mark from [Simple Icons](https://simpleicons.org) 16.37.0 (CC0-1.0), in the brand colour
`#2A2F3D` Simple Icons gives. Appsmith and its logo are trademarks of their owner; the logo is shown only to name the
software the pack tests, and is not covered by the pack's licence.

## Sponsor

Webship-js, its step packs, Webship Workspace and its plugins are free and open source. If they help your team, please [sponsor Webship](https://webship.co/sponsor). Sponsorship keeps them working with every new release of the platforms they test.

## License

MIT, see [LICENSE](LICENSE).
