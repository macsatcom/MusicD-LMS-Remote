/*
 * mallarddsp — the plugin's 64-bit float step before opusenc (owner, 4 Dec, bug-list item 184: "should be 64 bit float for
 * everything, which is what Roon and Mandarin does"). SoX keeps samples between its steps as 32-bit integers, so the
 * plugin's own program does the work instead, every sample in 64-bit float from the moment it is read to the moment it is
 * handed to the encoder:
 *
 *   WAV on stdin (PCM 16/24/32-bit or float 32/64-bit: what Lyrion's sox or decoders write, losslessly)
 *     -> 64-bit float -> gain (-g dB, the headroom) -> two channels (-> as SoX's `channels 2`: one doubled, more averaged)
 *     -> resampled to -r Hz by soxr at its very high quality, in double precision (built with its 64-bit engine ONLY)
 *     -> 32-bit float WAV on stdout, for opusenc (nothing clipped: a float carries a peak over 0 dBFS)
 *
 *   mallarddsp [-g dB] [-r rate]
 *
 * Built ONLY by .github/workflows/opusenc.yml (tools/opusenc/build.sh), with soxr 0.1.3 from its own release tarball,
 * pinned in tools/opusenc/SHA256SUMS. soxr is LGPL 2.1 (tools/opusenc/soxr-LICENCE); this file is the program it is in.
 * Exit 0 when every sample read was written; 1 with a line on stderr when it could not be.
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <math.h>
#include "soxr.h"
#ifdef _WIN32
#include <io.h>
#include <fcntl.h>
#endif

#define BLOCK 4096

static int fail(const char *why) { fprintf(stderr, "mallarddsp: %s\n", why); return 1; }

static int readAll(void *buf, size_t n) { return fread(buf, 1, n, stdin) == n; }
static uint32_t le32(const unsigned char *b) { return (uint32_t)b[0] | ((uint32_t)b[1] << 8) | ((uint32_t)b[2] << 16) | ((uint32_t)b[3] << 24); }
static uint16_t le16(const unsigned char *b) { return (uint16_t)(b[0] | (b[1] << 8)); }
static void put32(unsigned char *b, uint32_t v) { b[0] = v & 255; b[1] = (v >> 8) & 255; b[2] = (v >> 16) & 255; b[3] = (v >> 24) & 255; }
static void put16(unsigned char *b, uint16_t v) { b[0] = v & 255; b[1] = (v >> 8) & 255; }

/* One sample of the input as a 64-bit float, full scale +-1 (an integer sample exactly: 2^-15, 2^-23, 2^-31 steps). */
static double sampleAt(const unsigned char *p, int isFloat, int bytes) {
  if (isFloat) {
    if (bytes == 8) { double d; uint64_t u = 0; for (int i = 7; i >= 0; i--) u = (u << 8) | p[i]; memcpy(&d, &u, 8); return d; }
    float f; uint32_t u = le32(p); memcpy(&f, &u, 4); return (double)f;
  }
  if (bytes == 2) return (double)(int16_t)le16(p) / 32768.0;
  if (bytes == 3) { int32_t v = (int32_t)(((uint32_t)p[0] << 8) | ((uint32_t)p[1] << 16) | ((uint32_t)p[2] << 24)); return (double)(v >> 8) / 8388608.0; }
  return (double)(int32_t)le32(p) / 2147483648.0;
}

static int writeOut(const double *s, size_t frames, unsigned char *bytes) {
  for (size_t i = 0; i < frames * 2; i++) {
    float f = (float)s[i];
    uint32_t u; memcpy(&u, &f, 4); put32(bytes + i * 4, u);
  }
  return fwrite(bytes, 4, frames * 2, stdout) == frames * 2;
}

int main(int argc, char **argv) {
  double gainDb = 0, outRate = 48000;
  for (int i = 1; i < argc; i++) {
    if (!strcmp(argv[i], "-g") && i + 1 < argc) gainDb = atof(argv[++i]);
    else if (!strcmp(argv[i], "-r") && i + 1 < argc) outRate = atof(argv[++i]);
    else return fail("usage: mallarddsp [-g dB] [-r rate] < in.wav > out.wav");
  }
  if (!(outRate >= 8000 && outRate <= 768000)) return fail("the output rate isn't one");
#ifdef _WIN32
  _setmode(_fileno(stdin), _O_BINARY); _setmode(_fileno(stdout), _O_BINARY);
#endif

  /* The WAV header: RIFF/WAVE, its fmt chunk, then data (read to the end, whatever length it says: a pipe can't say). */
  unsigned char h[12], ch[8], fmt[40];
  if (!readAll(h, 12) || memcmp(h, "RIFF", 4) || memcmp(h + 8, "WAVE", 4)) return fail("not a WAV");
  int channels = 0, bytes = 0, isFloat = 0; double inRate = 0;
  for (;;) {
    if (!readAll(ch, 8)) return fail("no data in the WAV");
    uint32_t len = le32(ch + 4);
    if (!memcmp(ch, "fmt ", 4)) {
      if (len < 16 || len > sizeof fmt) return fail("an odd fmt chunk");
      if (!readAll(fmt, len + (len & 1))) return fail("a short fmt chunk");
      int tag = le16(fmt);
      channels = le16(fmt + 2); inRate = le32(fmt + 4); bytes = le16(fmt + 14) / 8;
      if (tag == 0xFFFE && len >= 26) tag = le16(fmt + 24);   /* WAVE_FORMAT_EXTENSIBLE: its sub-format */
      if (tag == 3) isFloat = 1; else if (tag != 1) return fail("neither PCM nor float");
      if (isFloat ? (bytes != 4 && bytes != 8) : (bytes < 2 || bytes > 4)) return fail("a sample size this can't read");
    } else if (!memcmp(ch, "data", 4)) {
      break;
    } else {   /* any other chunk, passed over */
      unsigned char skip[256]; uint32_t left = len + (len & 1);
      while (left) { uint32_t n = left > sizeof skip ? sizeof skip : left; if (!readAll(skip, n)) return fail("a short chunk"); left -= n; }
    }
  }
  if (!channels || !bytes || !(inRate > 0)) return fail("no fmt before the data");

  /* The output's header: 32-bit float, two channels, its lengths unknown (as sox writes one to a pipe). */
  unsigned char o[44];
  memcpy(o, "RIFF", 4); put32(o + 4, 0xFFFFFFFFu); memcpy(o + 8, "WAVEfmt ", 8); put32(o + 16, 16);
  put16(o + 20, 3); put16(o + 22, 2); put32(o + 24, (uint32_t)outRate); put32(o + 28, (uint32_t)outRate * 8); put16(o + 32, 8); put16(o + 34, 32);
  memcpy(o + 36, "data", 4); put32(o + 40, 0xFFFFFFFFu);
  if (fwrite(o, 1, sizeof o, stdout) != sizeof o) return fail("couldn't write");

  const double mult = pow(10.0, gainDb / 20.0);
  const int resample = fabs(inRate - outRate) > 0.5;
  soxr_t rs = NULL;
  if (resample) {
    soxr_error_t err;
    soxr_io_spec_t io = soxr_io_spec(SOXR_FLOAT64_I, SOXR_FLOAT64_I);
    soxr_quality_spec_t q = soxr_quality_spec(SOXR_VHQ, 0);
    rs = soxr_create(inRate, outRate, 2, &err, &io, &q, NULL);
    if (!rs) return fail(err ? err : "soxr wouldn't start");
  }
  const size_t frame = (size_t)channels * bytes;
  const size_t outCap = (size_t)(BLOCK * (outRate / inRate) + 64);
  unsigned char *raw = malloc(frame * BLOCK);
  double *two = malloc(sizeof(double) * 2 * BLOCK);
  double *res = malloc(sizeof(double) * 2 * (outCap > BLOCK ? outCap : BLOCK));
  unsigned char *ob = malloc(4 * 2 * (outCap > BLOCK ? outCap : BLOCK));
  if (!raw || !two || !res || !ob) return fail("no memory");

  size_t carry = 0;   /* bytes of a part frame kept for the next read */
  for (;;) {
    size_t got = fread(raw + carry, 1, frame * BLOCK - carry, stdin) + carry;
    size_t frames = got / frame;
    carry = got - frames * frame;
    for (size_t f = 0; f < frames; f++) {
      const unsigned char *p = raw + f * frame;
      double l, r;
      if (channels == 1) l = r = sampleAt(p, isFloat, bytes);
      else if (channels == 2) { l = sampleAt(p, isFloat, bytes); r = sampleAt(p + bytes, isFloat, bytes); }
      else {   /* as SoX's channels 2: each output the mean of the inputs it takes (even ones left, odd ones right) */
        double s[2] = { 0, 0 }; int n[2] = { 0, 0 };
        for (int c = 0; c < channels; c++) { s[c & 1] += sampleAt(p + (size_t)c * bytes, isFloat, bytes); n[c & 1]++; }
        l = s[0] / n[0]; r = s[1] / n[1];
      }
      two[2 * f] = l * mult; two[2 * f + 1] = r * mult;
    }
    int end = frames < BLOCK && feof(stdin);
    if (ferror(stdin)) return fail("couldn't read");
    if (!frames && !end) continue;   /* nothing yet (fread is short only at the end): never a flush before it */
    if (rs) {
      size_t done = 0;
      soxr_error_t e = soxr_process(rs, frames ? two : NULL, frames, NULL, res, outCap, &done);
      if (e) return fail(e);
      if (done && !writeOut(res, done, ob)) return fail("couldn't write");
      if (end) {   /* the resampler's tail */
        do {
          e = soxr_process(rs, NULL, 0, NULL, res, outCap, &done);
          if (e) return fail(e);
          if (done && !writeOut(res, done, ob)) return fail("couldn't write");
        } while (done);
      }
    } else if (frames && !writeOut(two, frames, ob)) return fail("couldn't write");
    if (end) break;
    if (carry) memmove(raw, raw + frames * frame, carry);
  }
  if (rs) soxr_delete(rs);
  if (fflush(stdout)) return fail("couldn't write");
  return 0;
}
