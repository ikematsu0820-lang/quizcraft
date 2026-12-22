#!/usr/bin/env bash
cd "$(dirname "$0")/../.."
DEBUG=1 node dev/tests/fix_1222_pm.js
