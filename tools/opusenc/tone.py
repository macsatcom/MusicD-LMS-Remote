# A 3-second 440 Hz stereo tone as 48 kHz 32-bit float WAV (what Lyrion's sox hands opusenc), for the opusenc workflow's
# smoke test: plain Python, so no runner needs ffmpeg. Usage: python3 tone.py <out.wav>
import math, struct, sys
rate, secs, ch = 48000, 3, 2
frames = b"".join(struct.pack("<ff", s, s) for s in (0.5 * math.sin(2 * math.pi * 440 * i / rate) for i in range(rate * secs)))
fmt = struct.pack("<HHIIHH", 3, ch, rate, rate * ch * 4, ch * 4, 32)   # WAVE_FORMAT_IEEE_FLOAT
body = b"WAVE" + b"fmt " + struct.pack("<I", len(fmt)) + fmt + b"data" + struct.pack("<I", len(frames)) + frames
with open(sys.argv[1], "wb") as f: f.write(b"RIFF" + struct.pack("<I", len(body)) + body)
