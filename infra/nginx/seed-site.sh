#!/bin/sh
set -eu

site_root=/srv/site
build_id="$(cat /opt/site-build-id)"
release="$site_root/releases/image-$build_id"

mkdir -p "$site_root/releases"

if [ ! -d "$release" ]; then
  mkdir -p "$release"
  cp -a /opt/site-seed/. "$release/"
fi

if [ ! -f "$site_root/.catalog-managed" ]; then
  if [ -L "$site_root/current" ]; then
    ln -sfn "$release" "$site_root/current"
  elif [ ! -e "$site_root/current" ]; then
    ln -s "$release" "$site_root/current"
  fi
fi
