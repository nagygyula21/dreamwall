#!/bin/sh
set -e
cd "$(dirname "$0")/.."

if [ ! -x /usr/libexec/mutter-devkit ]; then
    echo "mutter-devkit not found, install the mutter-dev-bin package" >&2
    exit 1
fi

glib-compile-schemas extension/schemas/

export MUTTER_DEBUG_DUMMY_MODE_SPECS="${MUTTER_DEBUG_DUMMY_MODE_SPECS:-1920x1080}"
exec dbus-run-session gnome-shell --devkit --wayland
