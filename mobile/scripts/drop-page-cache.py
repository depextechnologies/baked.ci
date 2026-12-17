import os, sys, time

ROOTS = ['/opt/android', '/opt/gradle-home/caches', '/opt/baked-build/mobile/node_modules', '/opt/baked-build/mobile/android']


def drop():
    n = 0
    for r in ROOTS:
        for d, _, fs in os.walk(r):
            for f in fs:
                p = os.path.join(d, f)
                try:
                    fd = os.open(p, os.O_RDONLY)
                    os.posix_fadvise(fd, 0, 0, os.POSIX_FADV_DONTNEED)
                    os.close(fd)
                    n += 1
                except OSError:
                    pass
    return n


while True:
    drop()
    if len(sys.argv) > 1:
        break
    if os.path.exists('/tmp/baked-build-done'):
        break
    time.sleep(45)
