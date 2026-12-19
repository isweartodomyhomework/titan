#!/usr/bin/env python3
"""Read a Source BSP: entity lump, entity outputs, and sound durations from the pak lump."""
import io, json, re, struct, sys, zipfile

def lumps(data):
    assert data[:4] == b"VBSP", "not a VBSP file"
    out = []
    for i in range(64):
        ofs, ln, ver, cc = struct.unpack_from("<iiii", data, 8 + i * 16)
        out.append((ofs, ln))
    return out

def lump_bytes(data, i):
    ofs, ln = lumps(data)[i]
    b = data[ofs:ofs + ln]
    if b[:4] == b"LZMA":  # Source LZMA lump: id, actual size, lzma size, 5 property bytes, stream
        import lzma
        actual, = struct.unpack_from("<I", b, 4)
        alone = b[12:17] + struct.pack("<Q", actual) + b[17:]
        b = lzma.decompress(alone, format=lzma.FORMAT_ALONE)[:actual]
    return b

def entities(data):
    text = lump_bytes(data, 0).decode("latin-1")
    ents, cur = [], None
    for m in re.finditer(r'\{|\}|"((?:[^"\\]|\\.)*)"\s*"((?:[^"\\]|\\.)*)"', text):
        t = m.group(0)
        if t == "{":
            cur = []
        elif t == "}":
            if cur is not None:
                ents.append(cur)
            cur = None
        elif cur is not None:
            cur.append((m.group(1), m.group(2)))
    return ents

def parse_output(v):
    sep = "\x1b" if "\x1b" in v else ","
    p = v.split(sep)
    if len(p) < 5:
        return None
    try:
        delay = float(p[-2]); times = int(float(p[-1]))
    except ValueError:
        return None
    return {"target": p[0], "input": p[1], "param": sep.join(p[2:-2]), "delay": delay, "times": times, "sep": sep}

def pak(data):
    ofs, ln = lumps(data)[40]
    if not ln:
        return None
    return zipfile.ZipFile(io.BytesIO(data[ofs:ofs + ln]))

def wav_len(b):
    if b[:4] != b"RIFF" or b[8:12] != b"WAVE":
        return None
    i, rate, data_len, fmt = 12, None, None, None
    while i + 8 <= len(b):
        cid, sz = b[i:i + 4], struct.unpack_from("<I", b, i + 4)[0]
        if cid == b"fmt ":
            fmt = struct.unpack_from("<HHIIHH", b, i + 8)
            rate = fmt[3]
        elif cid == b"data":
            data_len = min(sz, len(b) - i - 8)
        i += 8 + sz + (sz & 1)
    if rate and data_len is not None:
        if fmt[0] == 2 and fmt[2]:  # ADPCM: byte rate is still bytes per second
            return data_len / rate
        return data_len / rate
    return None

BR = {1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]}
SR = {3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000]}

def mp3_len(b):
    i, t, n = 0, 0.0, 0
    if b[:3] == b"ID3":
        i = 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9])
    while i + 4 <= len(b):
        if b[i] != 0xFF or (b[i + 1] & 0xE0) != 0xE0:
            i += 1; continue
        ver = (b[i + 1] >> 3) & 3; layer = (b[i + 1] >> 1) & 3
        bri = b[i + 2] >> 4; sri = (b[i + 2] >> 2) & 3; pad = (b[i + 2] >> 1) & 1
        if ver == 1 or layer != 1 or bri in (0, 15) or sri == 3:
            i += 1; continue
        rate = SR[ver][sri]; br = BR[1 if ver == 3 else 2][bri] * 1000
        spf = 1152 if ver == 3 else 576
        size = (spf // 8) * br // rate + pad
        if size < 4:
            i += 1; continue
        t += spf / rate; n += 1; i += size
    return t if n > 5 else None

def sounds(z):
    out = {}
    if z is None:
        return out
    for n in z.namelist():
        ln = n.lower()
        if not ln.startswith("sound/"):
            continue
        b = z.read(n)
        d = wav_len(b) if ln.endswith(".wav") else mp3_len(b) if ln.endswith(".mp3") else None
        if d is not None:
            out[ln[6:]] = round(d, 2)
    return out

if __name__ == "__main__":
    data = open(sys.argv[1], "rb").read()
    ents = entities(data)
    z = pak(data)
    snd = sounds(z)
    pakfiles = z.namelist() if z else []
    scripts = {}
    if z:
        for n in pakfiles:
            if n.lower().endswith((".nut", ".vcd")) or n.lower().startswith("scripts/talker"):
                scripts[n] = z.read(n).decode("latin-1")
    json.dump({"entities": ents, "sounds": snd, "pak": pakfiles, "scripts": scripts,
               "lzma_entities": lumps(data)[0][1] and data[lumps(data)[0][0]:lumps(data)[0][0] + 4] == b"LZMA"}, sys.stdout)
