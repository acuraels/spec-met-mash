#!/bin/sh
set -eu

mkdir -p /srv/uploads /srv/site/releases
chown -R node:node /srv/uploads /srv/site

exec su-exec node "$@"
