import struct, sys, zipfile

f = sys.argv[1]
z = zipfile.ZipFile(f)
raw = open(f, 'rb').read()
bad_zip, bad_elf, sizes = [], [], {}
for i in z.infolist():
    if not i.filename.startswith('lib/') or not i.filename.endswith('.so'):
        continue
    abi = i.filename.split('/')[1]
    sizes[abi] = sizes.get(abi, 0) + i.compress_size
    # data offset in zip
    off = i.header_offset
    n, e = struct.unpack('<HH', raw[off + 26:off + 30])
    data_off = off + 30 + n + e
    if i.compress_type == 0 and data_off % 16384:
        bad_zip.append((i.filename, data_off % 16384))
    d = z.read(i.filename)
    is64 = d[4] == 2
    if is64:
        phoff, = struct.unpack('<Q', d[32:40]); phentsize, phnum = struct.unpack('<HH', d[54:58])
    else:
        phoff, = struct.unpack('<I', d[28:32]); phentsize, phnum = struct.unpack('<HH', d[42:46])
    for k in range(phnum):
        p = d[phoff + k * phentsize: phoff + (k + 1) * phentsize]
        ptype, = struct.unpack('<I', p[:4])
        if ptype != 1:
            continue
        align = struct.unpack('<Q', p[48:56])[0] if is64 else struct.unpack('<I', p[28:32])[0]
        if is64 and align < 16384:
            bad_elf.append((i.filename, align)); break
comp = {i.compress_type for i in z.infolist() if i.filename.startswith('lib/')}
print('so compress types', comp)
print('ABI MB', {k: round(v / 1e6, 1) for k, v in sizes.items()})
print('64-bit ELF not 16KB aligned:', bad_elf[:10], len(bad_elf))
print('stored .so not 16KB zip-aligned:', bad_zip[:5], len(bad_zip))
