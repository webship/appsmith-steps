#!/usr/bin/env python3
"""The accounts, the workspace, the test app and the counts of a test site, through the site's own API.

Usage:
  appsmith-site.py setup <site address> < password      the first account of a new site (the instance's administrator)
  appsmith-site.py accounts <site address> < password   make (or put back) the accounts below, the workspace "Webship"
                                                        with each account in its role, and the test app "Webship Orders"
                                                        (imported from webship-orders.json beside this script, deployed)
  appsmith-site.py cancel <site address> < password     take the accounts out of the workspace again (the site has no
                                                        way to delete an account: they stay, with no workspace of ours)
  appsmith-site.py counts <site address> < password     what the site holds, one line each (a run of the suite must
                                                        leave it as it found it)
  appsmith-site.py tidy <site address> < password       remove what a stopped run may leave: the apps and the
                                                        workspaces named "Webship test ..."

The password, read on standard input, is the one of every account here. It is never put on a command line or in a file.

The site keeps its session in a cookie: POST /api/v1/login (a form, with the XSRF-TOKEN cookie as _csrf) signs in, and
every later request carries the cookie and the X-XSRF-TOKEN and X-Requested-By headers, the way the site's own client does.

The accounts (each signs in with its email address):
  administrator@example.com  the first account (the instance's administrator), Administrator of the workspace
  developer@example.com      Developer of the workspace (builds and deploys its apps)
  viewer@example.com         App Viewer of the workspace (uses its deployed apps)

No address but the site's, no account anywhere else. Only the Python standard library.
"""
import http.cookiejar
import json
import os
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

WORKSPACE = 'Webship'
APP = 'Webship Orders'
APP_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'webship-orders.json')
ADMIN = {'email': 'administrator@example.com', 'first': 'Administrator', 'last': 'Account'}
MEMBERS = [
    {'email': 'developer@example.com', 'role': 'Developer'},
    {'email': 'viewer@example.com', 'role': 'App Viewer'},
]
TEST_PREFIX = 'Webship test'


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class Site:
    def __init__(self, base):
        self.base = base.rstrip('/')
        self.jar = http.cookiejar.CookieJar()
        context = ssl.create_default_context()
        host = urllib.parse.urlparse(self.base).hostname or ''
        if host.endswith('.ddev.site') or host in ('localhost', '127.0.0.1'):
            # The local container tool's own certificate authority: the machine may not trust it.
            context = ssl._create_unverified_context()
        handlers = [urllib.request.HTTPCookieProcessor(self.jar), urllib.request.HTTPSHandler(context=context)]
        self.opener = urllib.request.build_opener(*handlers)
        self.plain = urllib.request.build_opener(NoRedirect(), *handlers)

    def xsrf(self):
        for cookie in self.jar:
            if cookie.name == 'XSRF-TOKEN':
                return cookie.value
        # The site may still be starting its database: a server error is tried again, for a minute.
        for attempt in range(30):
            try:
                self.opener.open(self.base + '/api/v1/users/me').read()
                break
            except urllib.error.HTTPError as error:
                if error.code < 500 or attempt == 29:
                    raise
                time.sleep(2)
        for cookie in self.jar:
            if cookie.name == 'XSRF-TOKEN':
                return cookie.value
        raise SystemExit('The site gave no XSRF-TOKEN cookie: is it an app builder site of this kind?')

    def form(self, path, fields):
        """POST a form the way the site's own pages do; answer (status, Location)."""
        data = urllib.parse.urlencode(dict(fields, _csrf=self.xsrf())).encode()
        request = urllib.request.Request(self.base + path, data=data, headers={'Origin': self.base})
        try:
            response = self.plain.open(request)
            return response.status, response.headers.get('Location', '')
        except urllib.error.HTTPError as error:
            return error.code, error.headers.get('Location', '')

    def api(self, method, path, body=None, raw=None, content_type=None):
        headers = {'X-Requested-By': 'Appsmith', 'X-XSRF-TOKEN': self.xsrf(), 'Origin': self.base}
        data = None
        if body is not None:
            data = json.dumps(body).encode()
            headers['Content-Type'] = 'application/json'
        if raw is not None:
            data = raw
            headers['Content-Type'] = content_type
        request = urllib.request.Request(self.base + path, data=data, method=method, headers=headers)
        try:
            with self.opener.open(request) as response:
                text = response.read()
        except urllib.error.HTTPError as error:
            raise SystemExit(f'{method} {path} answered {error.code}: {error.read()[:300]!r}')
        return json.loads(text).get('data') if text else None

    def login(self, email, password):
        status, location = self.form('/api/v1/login', {'username': email, 'password': password})
        if 'error' in location or status not in (302, 303):
            raise SystemExit(f'{email} could not sign in ({status} {location}).')

    def me(self):
        return self.api('GET', '/api/v1/users/me')


def read_password():
    password = sys.stdin.readline().rstrip('\n')
    if not password:
        raise SystemExit('The password is read on standard input.')
    return password


def setup(site, password):
    me = site.me()
    if me and me.get('email') not in (None, 'anonymousUser'):
        print('Signed in already as', me['email'])
        return
    status, location = site.form('/api/v1/users/super', {
        'firstName': ADMIN['first'], 'lastName': ADMIN['last'], 'name': ADMIN['first'] + ' ' + ADMIN['last'],
        'email': ADMIN['email'], 'password': password, 'proficiency': 'Advanced', 'useCase': 'work project',
        'allowCollectingAnonymousData': 'false', 'signupForNewsletter': 'false',
    })
    if 'error' in location:
        # The site has its first account already: sign in with it instead.
        site.login(ADMIN['email'], password)
    print(f'The first account is {ADMIN["email"]}.')


def workspace(site, create=False):
    for ws in site.api('GET', '/api/v1/workspaces/home') or []:
        if ws['name'] == WORKSPACE:
            return ws
    if create:
        return site.api('POST', '/api/v1/workspaces', {'name': WORKSPACE})
    return None


def apps(site, ws_id):
    return site.api('GET', '/api/v1/applications/home?workspaceId=' + ws_id) or []


def roles(site, ws_id):
    return {g['name'].split(' - ')[0]: g['id'] for g in site.api('GET', f'/api/v1/workspaces/{ws_id}/permissionGroups')}


def members(site, ws_id):
    """The members of a workspace: email -> (role id, role name such as Developer)."""
    found = {}
    for member in site.api('GET', f'/api/v1/workspaces/{ws_id}/members') or []:
        role = (member.get('roles') or [{}])[0]
        found[member['username']] = (role.get('id'), role.get('name', '').split(' - ')[0])
    return found


def sign_up(base, email, password):
    """A new account through the site's own sign-up form (a session of its own); an existing one is left as it is."""
    other = Site(base)
    status, location = other.form('/api/v1/users', {'email': email, 'password': password})
    if 'already' in urllib.parse.unquote(location):
        return False
    if 'error' in location:
        raise SystemExit(f'The sign-up of {email} was refused: {urllib.parse.unquote(location)}')
    return True


def accounts(site, password):
    site.login(ADMIN['email'], password)
    ws = workspace(site, create=True)
    groups = roles(site, ws['id'])
    current = members(site, ws['id'])
    for member in MEMBERS:
        made = sign_up(site.base, member['email'], password)
        role_id = groups[member['role']]
        existing = current.get(member['email'])
        if existing is None:
            site.api('POST', '/api/v1/users/invite', {'usernames': [member['email']], 'permissionGroupId': role_id})
        elif existing[0] != role_id:
            site.api('PUT', f'/api/v1/workspaces/{ws["id"]}/permissionGroup',
                     {'username': member['email'], 'newPermissionGroupId': role_id})
        print(f'{member["email"]}: {member["role"]} of {WORKSPACE}' + (' (new account)' if made else ''))
    if not any(a['name'] == APP for a in apps(site, ws['id'])):
        boundary = uuid.uuid4().hex
        content = open(APP_FILE, 'rb').read()
        body = (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="webship-orders.json"\r\n'
                f'Content-Type: application/json\r\n\r\n').encode() + content + f'\r\n--{boundary}--\r\n'.encode()
        site.api('POST', f'/api/v1/applications/import/{ws["id"]}', raw=body,
                 content_type=f'multipart/form-data; boundary={boundary}')
    app = [a for a in apps(site, ws['id']) if a['name'] == APP][0]
    site.api('POST', f'/api/v1/applications/publish/{app["id"]}')
    print(f'{APP} is in {WORKSPACE}, deployed ({len(app["pages"])} pages).')


def cancel(site, password):
    site.login(ADMIN['email'], password)
    ws = workspace(site)
    if not ws:
        return
    current = members(site, ws['id'])
    for member in MEMBERS:
        if member['email'] in current:
            site.api('PUT', f'/api/v1/workspaces/{ws["id"]}/permissionGroup',
                     {'username': member['email'], 'newPermissionGroupId': None})
            print(f'{member["email"]} is out of {WORKSPACE}.')


def counts(site, password):
    site.login(ADMIN['email'], password)
    spaces = site.api('GET', '/api/v1/workspaces/home') or []
    print('workspaces:', ', '.join(sorted(w['name'] for w in spaces)))
    for ws in sorted(spaces, key=lambda w: w['name']):
        listed = apps(site, ws['id'])
        print(f'apps of {ws["name"]}:', ', '.join(sorted(f'{a["name"]} ({len(a["pages"])} pages)' for a in listed)) or '-')
    ws = workspace(site)
    if ws:
        people = members(site, ws['id'])
        print(f'members of {WORKSPACE}:', ', '.join(sorted(f'{m} ({role})' for m, (_, role) in people.items())))


def tidy(site, password):
    site.login(ADMIN['email'], password)
    for ws in site.api('GET', '/api/v1/workspaces/home') or []:
        for app in apps(site, ws['id']):
            if app['name'].startswith(TEST_PREFIX):
                site.api('DELETE', f'/api/v1/applications/{app["id"]}')
                print('Removed the app', app['name'])
        if ws['name'].startswith(TEST_PREFIX):
            for app in apps(site, ws['id']):
                site.api('DELETE', f'/api/v1/applications/{app["id"]}')
            site.api('DELETE', f'/api/v1/workspaces/{ws["id"]}')
            print('Removed the workspace', ws['name'])


def main():
    if len(sys.argv) != 3 or sys.argv[1] not in ('setup', 'accounts', 'cancel', 'counts', 'tidy'):
        raise SystemExit(__doc__)
    action, base = sys.argv[1], sys.argv[2]
    password = read_password()
    globals()[action](Site(base), password)


if __name__ == '__main__':
    main()
