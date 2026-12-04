# What mallarddsp made of tone.py's 44.1 kHz tone with -g -3 -r 48000 (the opusenc workflow's smoke test): a 48 kHz 32-bit
# float stereo WAV, exactly 3 s, its peak 0.5 turned down 3 dB. Usage: python3 dspcheck.py <out.wav>
import struct, sys
d = open(sys.argv[1], "rb").read()
assert d[:4] == b"RIFF" and d[8:16] == b"WAVEfmt ", "not a WAV"
tag, ch, rate, _, _, bits = struct.unpack("<HHIIHH", d[20:36])
assert (tag, ch, rate, bits) == (3, 2, 48000, 32), (tag, ch, rate, bits)
assert d[36:40] == b"data", "no data chunk"
s = struct.unpack("<%df" % ((len(d) - 44) // 4), d[44:])
peak, want = max(abs(x) for x in s), 0.5 * 10 ** (-3 / 20)
assert len(s) == 2 * 144000, len(s) // 2
assert abs(peak - want) < 0.002, peak
print("mallarddsp: %d frames at 48 kHz, peak %.5f (want %.5f)" % (len(s) // 2, peak, want))
