#!/usr/bin/env bash
# 作業用ブランチだけ: 重さの測定だけを流す
cd "$(dirname "$0")/../.."
node dev/tests/perf_measure.js
