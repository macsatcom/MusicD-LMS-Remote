#!/usr/bin/perl
# The plugin's Opus (lms-plugin/MallardHelper/Opus.pm, bug-list item 70, Step 78): which programs make each kind of track
# Opus, in order, and the shell line they make (quoted for sh and for Windows' cmd). Where Lyrion's own tools and opusenc
# are at hand (MALLARD_LMS_BIN: a Lyrion Bin/<arch> folder), each kind of track is made for real and read back as Opus at
# 48 kHz, two channels, of the source's length; elsewhere (CI) that part says it was skipped.
use strict;
use warnings;
use FindBin;
use File::Temp qw(tempdir);

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }
unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
require Plugins::MallardHelper::Opus;
my $O = 'Plugins::MallardHelper::Opus';

my $bins = sub { my $c = shift; [ map { $_->[0] } @$c ] };
my $flac = Plugins::MallardHelper::Opus::chain('flc', '/m/a b.flac');
ok("FLAC: sox reads it, opusenc writes", join(',', @{ $bins->($flac) }) eq 'sox,opusenc');
ok("…48 kHz from float, two channels, very-high-quality resampling",
	join(' ', @{ $flac->[0] }) eq 'sox -q -t flac /m/a b.flac -t wav -e floating-point -b 32 - channels 2 rate -v 48000');
ok("…256 kbps VBR, Ogg Opus on stdout", join(' ', @{ $flac->[1] }) eq 'opusenc --quiet --bitrate 256 --vbr - -');
for my $t (qw(mp3 ogg ops wav aif wvp dsf dff)) { ok("$t: sox reads it itself", join(',', @{ $bins->(Plugins::MallardHelper::Opus::chain($t, 'x')) }) eq 'sox,opusenc') }
for my $t (qw(mp4 aac)) {
	my $c = Plugins::MallardHelper::Opus::chain($t, 'x.m4a');
	ok("$t (AAC): faad first (WAV, float), then sox reads its WAV", join(',', @{ $bins->($c) }) eq 'faad,sox,opusenc'
		&& join(' ', @{ $c->[0] }) eq 'faad -q -w -f 1 -b 4 x.m4a' && join(' ', @{ $c->[1] })=~ /^sox -q -t wav - /);
}
my $alc = Plugins::MallardHelper::Opus::chain('alc', 'x.m4a');
ok("alc (ALAC): faad first at the file's own depth (asked for float, Lyrion's faad writes nothing for ALAC)",
	join(' ', @{ $alc->[0] }) eq 'faad -q -w -f 1 x.m4a' && join(',', @{ $bins->($alc) }) eq 'faad,sox,opusenc');
ok("ape: Monkey's Audio's own decoder first", join(',', @{ $bins->(Plugins::MallardHelper::Opus::chain('ape', 'x')) }) eq 'mac,sox,opusenc');
ok("no way for wma or an unknown kind", !defined Plugins::MallardHelper::Opus::chain('wma', 'x') && !defined Plugins::MallardHelper::Opus::chain('', 'x'));
ok("canMake says so too", Plugins::MallardHelper::Opus::canMake('FLC') && !Plugins::MallardHelper::Opus::canMake('wma'));

my $find = sub { "/bin dir/$_[0]" };
my $l = Plugins::MallardHelper::Opus::line($flac, "/c/it's.part", $find, 0);
ok("sh: each path quoted where it must be, a quote inside a quote escaped",
	$l eq q{'/bin dir/sox' -q -t flac '/m/a b.flac' -t wav -e floating-point -b 32 - channels 2 rate -v 48000 | '/bin dir/opusenc' --quiet --bitrate 256 --vbr - - > '/c/it'\''s.part'});
my $w = Plugins::MallardHelper::Opus::line($flac, 'C:\\c\\x.part', sub { "C:\\Program Files\\$_[0].exe" }, 1);
ok("Windows: double quotes", $w =~ /^"C:\\Program Files\\sox\.exe" -q -t flac "\/m\/a b\.flac" .* \| "C:\\Program Files\\opusenc\.exe" .* > "C:\\c\\x\.part"$/);
ok("a program missing: no line at all", !defined Plugins::MallardHelper::Opus::line($flac, 'o', sub { $_[0] eq 'opusenc' ? undef : "/b/$_[0]" }, 0));

# ---- for real, where the tools are -------------------------------------------------------------------------------------
my $bin = $ENV{MALLARD_LMS_BIN};
my $opusenc = `command -v opusenc 2>/dev/null`; chomp $opusenc;
my $ffmpeg = `command -v ffmpeg 2>/dev/null`; chomp $ffmpeg;
if ($bin && -x "$bin/sox" && $opusenc && $ffmpeg) {
	my $d = tempdir(CLEANUP => 1);
	my $find2 = sub { my $b = shift; -x "$bin/$b" ? "$bin/$b" : $b eq 'opusenc' ? $opusenc : undef };
	my %src = (flc => ['-c:a flac -sample_fmt s32 -ar 96000', 'flac'], alc => ['-c:a alac -sample_fmt s32p -ar 96000', 'm4a'], aac => ['-c:a aac -b:a 256k -ar 44100', 'm4a'],
		mp3 => ['-c:a libmp3lame -b:a 320k -ar 44100', 'mp3'], wav => ['-c:a pcm_s24le -ar 88200', 'wav'], aif => ['-c:a pcm_s16be -ar 44100', 'aif'], ogg => ['-c:a libvorbis -ar 44100', 'ogg']);
	for my $t (sort keys %src) {
		my ($args, $ext) = @{ $src{$t} };
		my $in = "$d/in-$t.$ext";
		system("$ffmpeg -hide_banner -loglevel error -y -f lavfi -i 'sine=f=440:d=5' -ac 2 $args '$in'") == 0 or do { ok("$t: test file made", 0); next };
		my $line = Plugins::MallardHelper::Opus::line(Plugins::MallardHelper::Opus::chain($t, $in), "$d/$t.opus", $find2, 0);
		my $made = $line && system('/bin/sh', '-c', "$line 2>/dev/null") == 0 && -s "$d/$t.opus";
		my $info = $made ? `ffprobe -v error -show_entries stream=codec_name,sample_rate,channels:format=duration -of default=nw=1 '$d/$t.opus' 2>/dev/null` : '';
		my ($dur) = $info =~ /duration=([\d.]+)/;
		ok("$t made for real: Opus, 48 kHz, two channels, 5 s", $info =~ /codec_name=opus/ && $info =~ /sample_rate=48000/ && $info =~ /channels=2/ && $dur && abs($dur - 5) < 0.1);
	}
} else { print "  [SKIP] the real runs: no Lyrion Bin folder (MALLARD_LMS_BIN), opusenc or ffmpeg here\n" }

print "\n$pass/" . ($pass + $fail) . " Opus tests passed.\n";
exit($fail ? 1 : 0);
