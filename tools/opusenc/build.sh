#!/bin/bash
# opusenc for one platform Lyrion runs on (bug-list item 70, Step 78; owner: "the plugin will have to bring Opus support
# as LMS does not … I want it in the plugin, that's the whole idea"). Run ONLY by .github/workflows/opusenc.yml, never by
# hand: the binaries the plugin carries (lms-plugin/MallardHelper/Bin/<Lyrion's arch>/opusenc) come from that workflow's
# log, built from Xiph's own release tarballs, each checked against tools/opusenc/SHA256SUMS before it is unpacked.
#   tools/opusenc/build.sh <target> <out file, absolute>
# <target> is a Zig target (Linux, Windows: cross-compiled, static) or "darwin" (a macOS runner, both CPUs in one file).
# opusenc only: it reads WAV (Lyrion's own sox hands it 48 kHz float), so no FLAC. opus-tools' configure insists on
# opusfile (for opusdec/opusinfo), so it is built too, without its network code.
set -euo pipefail
TARGET=$1; OUT=$2; HERE=$(cd "$(dirname "$0")" && pwd)
case $OUT in /*) ;; *) echo "the out file must be an absolute path" >&2; exit 2 ;; esac
WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT
URLS=(
  "https://github.com/xiph/ogg/releases/download/v1.3.5/libogg-1.3.5.tar.gz"
  "https://github.com/xiph/opus/releases/download/v1.5.2/opus-1.5.2.tar.gz"
  "https://github.com/xiph/opusfile/releases/download/v0.12/opusfile-0.12.tar.gz"
  "https://downloads.xiph.org/releases/opus/libopusenc-0.2.1.tar.gz"
  "https://downloads.xiph.org/releases/opus/opus-tools-0.2.tar.gz"
)
mkdir -p "$WORK/src"
for u in "${URLS[@]}"; do curl -sSfL --retry 5 --retry-all-errors -o "$WORK/src/$(basename "$u")" "$u"; done
(cd "$WORK/src" && shasum -a 256 -c "$HERE/SHA256SUMS")   # stops here if any source isn't the one pinned

build_for() {   # <cc> <host triple> <prefix> [extra LDFLAGS]
  local cc=$1 host=$2 prefix=$3 ldflags=${4:-}
  mkdir -p "$prefix"
  local one
  for one in libogg-1.3.5 opus-1.5.2 opusfile-0.12 libopusenc-0.2.1 opus-tools-0.2; do
    rm -rf "$WORK/b" && mkdir -p "$WORK/b" && tar xzf "$WORK/src/$one.tar.gz" -C "$WORK/b"
    local flags=(--host="$host" --prefix="$prefix" --enable-static --disable-shared)
    case $one in
      opus-1*) flags+=(--disable-doc --disable-extra-programs) ;;
      opusfile*) flags+=(--disable-http --disable-doc --disable-examples) ;;
      libopusenc*) flags+=(--disable-doc --disable-examples) ;;
      opus-tools*) flags+=(--without-flac) ;;
    esac
    (cd "$WORK/b/$one" && CC="$cc" CFLAGS="-O2" LDFLAGS="$ldflags" PKG_CONFIG_PATH="$prefix/lib/pkgconfig" PKG_CONFIG_LIBDIR="$prefix/lib/pkgconfig" \
      ./configure "${flags[@]}" && make -j"$(nproc 2>/dev/null || sysctl -n hw.ncpu)" && make install)
  done
}

mkdir -p "$(dirname "$OUT")"
case $TARGET in
  darwin)   # both CPUs, one file, as Lyrion's own Bin/darwin programs
    build_for "clang -arch x86_64 -mmacosx-version-min=10.13" x86_64-apple-darwin "$WORK/x86_64"
    build_for "clang -arch arm64 -mmacosx-version-min=11.0" aarch64-apple-darwin "$WORK/arm64"
    lipo -create "$WORK/x86_64/bin/opusenc" "$WORK/arm64/bin/opusenc" -output "$OUT"
    strip "$OUT" ;;
  *windows*)
    build_for "zig cc -target $TARGET" x86_64-w64-mingw32 "$WORK/p"
    cp "$WORK/p/bin/opusenc.exe" "$OUT" ;;
  *)
    case $TARGET in
      x86_64-*) host=x86_64-linux-musl ;; aarch64-*) host=aarch64-linux-musl ;;
      arm-*eabihf*) host=arm-linux-musleabihf ;; arm-*) host=arm-linux-musleabi ;; x86-*) host=i686-linux-musl ;;
      *) echo "unknown target $TARGET" >&2; exit 2 ;;
    esac
    build_for "zig cc -target $TARGET" "$host" "$WORK/p" "-static -s"
    cp "$WORK/p/bin/opusenc" "$OUT" ;;
esac
echo "built $OUT ($(wc -c < "$OUT") bytes)"
