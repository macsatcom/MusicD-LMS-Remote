# A 3-second 440 Hz stereo tone (amplitude 0.5) as float WAV, for the opusenc workflow's smoke tests: plain Python, so no
# runner needs ffmpeg. Usage: python3 tone.py <out.wav> [rate, 48000] [bits, 32 or 64]
# 48 kHz 32-bit is what mallarddsp hands opusenc; 44.1 kHz 64-bit is what Lyrion's sox hands mallarddsp.
import math, struct, sys
rate = int(sys.argv[2]) if len(sys.argv) > 2 else 48000
bits = int(sys.argv[3]) if len(sys.argv) > 3 else 32
secs, ch, code = 3, 2, "d" if bits == 64 else "f"
frames = b"".join(struct.pack("<" + code * 2, s, s) for s in (0.5 * math.sin(2 * math.pi * 440 * i / rate) for i in range(rate * secs)))
fmt = struct.pack("<HHIIHH", 3, ch, rate, rate * ch * bits // 8, ch * bits // 8, bits)   # WAVE_FORMAT_IEEE_FLOAT
body = b"WAVE" + b"fmt " + struct.pack("<I", len(fmt)) + fmt + b"data" + struct.pack("<I", len(frames)) + frames
with open(sys.argv[1], "wb") as f: f.write(b"RIFF" + struct.pack("<I", len(body)) + body)
