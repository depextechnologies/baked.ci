#!/usr/bin/env bash
# Logs memory + /opt disk use every 20s to a persistent file (survives pod moves) for build diagnostics.
while [ ! -f /tmp/baked-build-done ]; do
  cur=$(( $(cat /sys/fs/cgroup/memory.current)/1000000 ))
  ina=$(( $(awk '/^inactive_file /{print $2}' /sys/fs/cgroup/memory.stat)/1000000 ))
  anon=$(( $(awk '/^anon /{print $2}' /sys/fs/cgroup/memory.stat)/1000000 ))
  opt=$(du -sxm /opt 2>/dev/null | cut -f1)
  echo "$(date +%T) cur=${cur} ws=$((cur-ina)) anon=${anon} optMB=${opt} tasks=$(grep -c '> Task' /var/log/baked-build.log 2>/dev/null)" >> /app/.buildmon.log
  sleep 20
done
