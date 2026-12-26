#!/usr/bin/env bash
cd "$(dirname "$0")/../.."
DIAG=1 node dev/tests/assoc_long_hint.js
