#!/usr/bin/env bash
# Builds the site the suite runs against, in a DDEV project: the app builder's Community Edition from its official
# image (one container: the server, its databases and its editor), as a service of the project, behind the project's
# web server:
#
#   - https://<project>.ddev.site/                the site: sign in, the workspaces and their apps, the editor
#   - https://<project>.ddev.site/app/webship-orders/...   the test app "Webship Orders", deployed
#
# The site keeps its data in a volume of the project (removed with the project). Its mail goes to the project's local
# mail catcher. The service is capped at SITE_MEMORY; it uses about 1.5 GB.
#
# Settings (environment variables, all optional):
#   PROJECT_NAME      the DDEV project name                                          (default appsmithsteps)
#   SITE_DIR          the project folder                                             (default a new temporary folder)
#   APPSMITH_VERSION  the release of the official image, a tag such as v2.8.1        (default v2.8.1)
#   ACCOUNT_PASSWORD  the password of the accounts below                            (default dD.123123ddd)
#   SITE_MEMORY       the memory cap of the site's container                        (default 3g)
#   ACCOUNTS_ONLY     1: build nothing, put the accounts, the workspace and the test app of the site in SITE_DIR back
#   COUNTS_ONLY       1: build nothing, print what the site of SITE_DIR holds (workspaces, apps, members)
#   TIDY_ONLY         1: build nothing, remove what a stopped run of the suite may leave (apps and workspaces named
#                     "Webship test ...")
#   START_LOCK        a lock file to hold (flock) around the start of the project, on a machine where other builds
#                     start projects too                                             (default none)
#
# The accounts are configuration: this script makes them, through the site's own pages and API, and cucumber.js names
# them; the features never create or delete one. Each signs in with its email address.
#   administrator@example.com  the first account (the instance's administrator), Administrator of "Webship"
#   developer@example.com      Developer of "Webship" (builds and deploys its apps)
#   viewer@example.com         App Viewer of "Webship" (uses its deployed apps)
#
# No hosted service, no account anywhere, nothing that is not open source: telemetry is off, and the sample
# datasources the site offers (hosted outside) are never used.
set -euo pipefail

PROJECT_NAME="${PROJECT_NAME:-appsmithsteps}"
APPSMITH_VERSION="${APPSMITH_VERSION:-v2.8.1}"
ACCOUNT_PASSWORD="${ACCOUNT_PASSWORD:-dD.123123ddd}"
SITE_MEMORY="${SITE_MEMORY:-3g}"
SITE_DIR="${SITE_DIR:-$(mktemp -d)}"
PACK_SITE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../site" && pwd)"
HOST="${PROJECT_NAME}.ddev.site"
APP_URL="https://${HOST}"

case "$APPSMITH_VERSION" in v[0-9]*.[0-9]*.[0-9]*) ;; *) echo "APPSMITH_VERSION is an image tag such as v2.8.1, not ${APPSMITH_VERSION}." >&2; exit 1 ;; esac

# The site's own API, through the project's address; the password on standard input.
site_api() {
  printf '%s\n' "$ACCOUNT_PASSWORD" | python3 "${PACK_SITE}/appsmith-site.py" "$1" "$APP_URL"
}

# Wait until the site answers its health check (all its services up) and its API answers who is signed in (its
# database ready: the health check can pass a moment before), from inside the web container.
wait_for_site() {
  local attempt
  for attempt in $(seq 1 180); do
    if ddev exec "curl -fsS http://appsmith/api/v1/health" < /dev/null 2>/dev/null | grep -q '"success":true' \
      && ddev exec "curl -fsS -o /dev/null http://appsmith/api/v1/users/me" < /dev/null > /dev/null 2>&1; then
      return 0
    fi
    sleep 3
  done
  echo "The site did not come up; the end of its log:" >&2
  ddev logs -s appsmith --tail 80 < /dev/null >&2 || true
  return 1
}

mkdir -p "$SITE_DIR"
cd "$SITE_DIR"

if [ "${COUNTS_ONLY:-}" = "1" ]; then
  site_api counts
  exit 0
fi

if [ "${TIDY_ONLY:-}" = "1" ]; then
  site_api tidy
  exit 0
fi

if [ "${ACCOUNTS_ONLY:-}" = "1" ]; then
  site_api accounts
  exit 0
fi

# A project of this name from an earlier build goes first, with its containers and volumes.
if ddev describe "$PROJECT_NAME" > /dev/null 2>&1; then
  ddev delete -Oy "$PROJECT_NAME" < /dev/null
fi
rm -rf .ddev public

# A generic project whose web server sends every request to the site's container: no database of the container tool's
# own (the site keeps its data in its own databases, in a volume of the project), Node.js 24 for a test suite run in
# the web container.
mkdir -p public
ddev config --project-type=generic --webserver-type=nginx-fpm --docroot=public --project-name="$PROJECT_NAME" \
  --omit-containers=db --nodejs-version=24 < /dev/null

cat > .ddev/docker-compose.appsmith.yaml <<YAMLEOF
## The app builder of this project (its Community Edition, ${APPSMITH_VERSION}), as a service. The project's web server
## sends every request to it (.ddev/nginx_full/nginx-site.conf). It keeps its data in a volume of the project and sends
## its mail to the project's mail catcher. Written by the build script; build again rather than editing by hand.
services:
  appsmith:
    container_name: ddev-\${DDEV_SITENAME}-appsmith
    image: appsmith/appsmith-ce:${APPSMITH_VERSION}
    restart: "no"
    mem_limit: ${SITE_MEMORY}
    labels:
      com.ddev.site-name: \${DDEV_SITENAME}
      com.ddev.approot: \${DDEV_APPROOT}
    environment:
      - APPSMITH_BASE_URL=${APP_URL}
      - APPSMITH_DISABLE_TELEMETRY=true
      - APPSMITH_DISABLE_INTERCOM=true
      - APPSMITH_MAIL_ENABLED=true
      - APPSMITH_MAIL_HOST=web
      - APPSMITH_MAIL_PORT=1025
      - APPSMITH_MAIL_FROM=appsmith@example.com
      - APPSMITH_REPLY_TO=appsmith@example.com
      - APPSMITH_MAIL_SMTP_AUTH=false
      - APPSMITH_MAIL_SMTP_TLS_ENABLED=false
    expose:
      - "80"
    volumes:
      - appsmith-stacks:/appsmith-stacks
volumes:
  appsmith-stacks:
    name: ddev-\${DDEV_SITENAME}-appsmith-stacks
YAMLEOF

mkdir -p .ddev/nginx_full
cat > .ddev/nginx_full/nginx-site.conf <<'NGINXEOF'
# The whole site is the app builder's container (the appsmith service); the web server only passes requests on, with
# the upgrade its live connections (websockets) need. Written by the build script of the step pack.
map $http_upgrade $connection_upgrade {
    default upgrade;
    '' close;
}
server {
    listen 80 default_server;
    listen 443 ssl default_server;
    ssl_certificate /etc/ssl/certs/master.crt;
    ssl_certificate_key /etc/ssl/certs/master.key;
    client_max_body_size 150m;
    location / {
        proxy_pass http://appsmith:80;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 300s;
        proxy_buffering off;
    }
}
NGINXEOF

if [ -n "${START_LOCK:-}" ]; then
  flock -x "$START_LOCK" ddev start -y < /dev/null
else
  ddev start -y < /dev/null
fi
echo "Waiting for the site (${APPSMITH_VERSION}): its server, databases and editor start in its container."
wait_for_site

echo "Making the first account, the accounts, the workspace and the test app through the site's own API."
site_api setup
site_api accounts

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "LAUNCH_URL=$APP_URL" >> "$GITHUB_ENV"
fi
VERSION="$(ddev exec -s appsmith "cat /opt/appsmith/info.json" < /dev/null 2>/dev/null | python3 -c 'import json,sys; print(json.load(sys.stdin).get("githubRef","").split("/")[-1])' 2>/dev/null || true)"
echo "Built the app builder ${VERSION:-${APPSMITH_VERSION}} at ${APP_URL}, its mail at https://${HOST}:8026"
