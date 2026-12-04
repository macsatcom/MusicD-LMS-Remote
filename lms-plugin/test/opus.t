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
# Away streaming's lighter bitrates (item 177): 128 and 96 as asked, anything else 256 — the downloads' and the default.
ok("128 and 96 kbps as asked", join(' ', @{ Plugins::MallardHelper::Opus::chain('flc', 'x', 128)->[1] }) eq 'opusenc --quiet --bitrate 128 --vbr - -'
	&& join(' ', @{ Plugins::MallardHelper::Opus::fedChain('flc', 'a', 'b', 96)->[2] }) eq 'opusenc --quiet --bitrate 96 --vbr - -');
ok("any other bitrate is 256", join(',', map { Plugins::MallardHelper::Opus::bitrate($_) } undef, '', 1, 64, 320, '96', ' 128') eq '256,256,256,256,256,96,128');
ok("a request's form: q=opus alone is 256, with kbps 128/96; anything but opus is the file",
	join(',', map { Plugins::MallardHelper::Opus::kbpsOf(@$_) } ['opus'], ['opus', '128'], ['opus', 96], ['opus', '48'], [undef, 96], ['flac', 128]) eq '256,128,96,256,0,0');
ok("its name as the phone reports it", join(',', map { Plugins::MallardHelper::Opus::form($_) } 0, undef, 1, 256, 128, 96) eq 'orig,orig,opus,opus,opus128,opus96');
# HEADROOM (item 178): 3 dB down before the resampler (true peaks over 0 dBFS were cut off in SoX's integer steps), and the
# Opus header's output gain +3 dB, written after opusenc, so every decoder plays it at its own level with its peaks whole.
my $room = Plugins::MallardHelper::Opus::chain('flc', 'x', 256, 1);
ok("with headroom: 3 dB down BEFORE the resampler, then the header gain written last",
	join(' ', @{ $room->[0] }) eq 'sox -q -t flac x -t wav -e floating-point -b 32 - gain -3 channels 2 rate -v 48000'
	&& join(',', @{ $bins->($room) }) eq 'sox,opusenc,perl' && $room->[2][3] eq '768');
ok("…fed as it downloads too", join(',', @{ $bins->(Plugins::MallardHelper::Opus::fedChain('flc', 'a', 'b', 96, 1)) }) eq 'perl,sox,opusenc,perl');
# 64-bit float for everything (item 184): SoX only decodes, to 64-bit float; mallarddsp does the headroom and the 48 kHz in
# 64-bit float; opusenc marks the file; the header gain last.
my $f64 = Plugins::MallardHelper::Opus::chain('flc', 'x', 256, 1, 1);
ok("64-bit float: SoX decodes to 64-bit float WAV, no effect at all", join(' ', @{ $f64->[0] }) eq 'sox -q -t flac x -t wav -e floating-point -b 64 -');
ok("…mallarddsp turns it down 3 dB and resamples to 48 kHz", join(' ', @{ $f64->[1] }) eq 'mallarddsp -g -3 -r 48000');
ok("…opusenc marks the file MALLARD=f64, the header gain written last",
	join(' ', @{ $f64->[2] }) eq 'opusenc --quiet --bitrate 256 --vbr --comment MALLARD=f64 - -' && join(',', @{ $bins->($f64) }) eq 'sox,mallarddsp,opusenc,perl' && $f64->[3][3] eq '768');
ok("…without the header gain (Windows) no headroom either", join(' ', @{ Plugins::MallardHelper::Opus::chain('flc', 'x', 256, 0, 1)->[1] }) eq 'mallarddsp -r 48000'
	&& join(',', @{ $bins->(Plugins::MallardHelper::Opus::chain('flc', 'x', 256, 0, 1)) }) eq 'sox,mallarddsp,opusenc');
ok("…a decoder first where SoX can't read it", join(',', @{ $bins->(Plugins::MallardHelper::Opus::chain('alc', 'x', 128, 1, 1)) }) eq 'faad,sox,mallarddsp,opusenc,perl'
	&& join(' ', @{ Plugins::MallardHelper::Opus::chain('alc', 'x', 128, 1, 1)->[1] }) eq 'sox -q -t wav - -t wav -e floating-point -b 64 -');
ok("…and fed as it downloads", join(',', @{ $bins->(Plugins::MallardHelper::Opus::fedChain('flc', 'a', 'b', 96, 1, 1)) }) eq 'perl,sox,mallarddsp,opusenc,perl');
ok("…and without it (Windows' Lyrion, no Perl to run the last step) as before",
	join(' ', @{ Plugins::MallardHelper::Opus::chain('flc', 'x', 256, 0)->[0] }) !~ /gain/ && @{ Plugins::MallardHelper::Opus::chain('flc', 'x', 256, 0) } == 2);
{
	# opusenc's own first page (OpusHead, output gain 0) through the step, then a page of audio
	my $page = pack('H*', '4f6767530002000000000000000050909b590000000035cc0a0501134f707573486561640102380180bb0000000000');
	my $crc = sub {   # Ogg's CRC, written out here on its own
		my $p = shift; substr($p, 22, 4) = "\0" x 4; my $c = 0;
		for my $byte (unpack 'C*', $p) { $c ^= $byte << 24; for (1 .. 8) { $c = $c & 0x80000000 ? (($c << 1) ^ 0x04c11db7) & 0xffffffff : ($c << 1) & 0xffffffff } }
		return $c;
	};
	ok("the test's CRC agrees with opusenc's page", $crc->($page) == unpack('V', substr($page, 22, 4)));
	my $d = tempdir(CLEANUP => 1);
	open(my $w, '>', "$d/in"); binmode $w; print $w $page, 'OggS-the-rest'; close $w;
	open(my $pl, '>', "$d/raise.pl"); print $pl Plugins::MallardHelper::Opus::RAISE(); close $pl;
	my $out = `"$^X" "$d/raise.pl" 768 < "$d/in"`;
	my $p = substr($out, 0, length $page);
	ok("the header gain becomes +3 dB (768 in Q7.8)", unpack('v', substr($p, 27 + 1 + 16, 2)) == 768);
	ok("…the page's CRC made again, right", $crc->($p) == unpack('V', substr($p, 22, 4)) && unpack('V', substr($p, 22, 4)) != unpack('V', substr($page, 22, 4)));
	ok("…nothing else of the page changed, and the rest passes as it is", substr($p, 0, 22) eq substr($page, 0, 22)
		&& substr($p, 26, 18) eq substr($page, 26, 18) && substr($p, 46) eq substr($page, 46) && substr($out, length $page) eq 'OggS-the-rest');
}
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

# Made AS IT DOWNLOADS (the first track at once): a Perl reader of the growing file, then sox from the pipe, then opusenc.
my $fed = Plugins::MallardHelper::Opus::fedChain('flc', '/c/x.flc.part', '/c/x.flc');
ok("fed: the reader, sox from stdin, opusenc", join(',', @{ $bins->($fed) }) eq 'perl,sox,opusenc' && $fed->[0][1] eq '-e'
	&& "@{ $fed->[0] }[3,4]" eq '/c/x.flc.part /c/x.flc' && join(' ', @{ $fed->[1] }) =~ /^sox -q -t flac - /);
ok("fed: MP3 too; not what sox can't read from a pipe (AAC, ALAC)", Plugins::MallardHelper::Opus::fedChain('mp3', 'a', 'b') && !Plugins::MallardHelper::Opus::fedChain('mp4', 'a', 'b') && !Plugins::MallardHelper::Opus::fedChain('alc', 'a', 'b'));
ok("canFeed: FLAC and MP3 where Perl runs it (not Windows)", ($^O =~ /Win32/ ? 1 : Plugins::MallardHelper::Opus::canFeed('flc')) && !Plugins::MallardHelper::Opus::canFeed('mp4'));
my $st = Plugins::MallardHelper::Opus::line($flac, '/o.part', $find, 0, '/o.st');
ok("with status: each program but the last says how it ended, and every program's errors are kept",
	$st =~ m{^\{ \{ '/bin dir/sox' .*; echo \$\? > /o\.st1; \} \| '/bin dir/opusenc' .* > /o\.part; \} 2> /o\.sterr$});

# ---- for real, where the tools are -------------------------------------------------------------------------------------
my $bin = $ENV{MALLARD_LMS_BIN};
my $opusenc = `command -v opusenc 2>/dev/null`; chomp $opusenc;
my $dsp = $ENV{MALLARD_DSP};   # a mallarddsp built from tools/opusenc/mallarddsp.c, for the 64-bit float way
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
		if ($dsp && -x $dsp) {   # the 64-bit float way, with the header gain
			my $f = sub { $_[0] eq 'perl' ? $^X : $_[0] eq 'mallarddsp' ? $dsp : $find2->($_[0]) };
			my $c = Plugins::MallardHelper::Opus::chain($t, $in, 256, 1, 1);
			my $l = Plugins::MallardHelper::Opus::line($c, "$d/$t-f64.opus", $f, 0, "$d/$t-f64.st");
			my $ok = $l && system('/bin/sh', '-c', $l) == 0 && -s "$d/$t-f64.opus" && !defined Plugins::MallardHelper::Opus::_verdict("$d/$t-f64.st", 0 + @$c);
			my $i = $ok ? `ffprobe -v error -show_entries stream=codec_name,sample_rate,channels:stream_tags=MALLARD:format=duration -of default=nw=1 '$d/$t-f64.opus' 2>/dev/null` : '';
			my ($dd) = $i =~ /duration=([\d.]+)/;
			ok("$t made for real the 64-bit float way: Opus, 48 kHz, two channels, 5 s, marked", $i =~ /codec_name=opus/ && $i =~ /sample_rate=48000/
				&& $i =~ /channels=2/ && $i =~ /TAG:MALLARD=f64/ && $dd && abs($dd - 5) < 0.1);
		}
	}
	# A download arriving a piece at a time, made as it comes: whole, then given up half-way (the reader says so).
	my $src = "$d/fed-src.flac";
	system("$ffmpeg -hide_banner -loglevel error -y -f lavfi -i 'sine=f=440:d=20' -ac 2 -c:a flac -sample_fmt s32 -ar 192000 '$src'") == 0;
	for my $case ('whole', 'given up') {
		my ($part, $final) = ("$d/dl.flac.part", "$d/dl.flac");
		unlink $part, $final, "$d/fed.opus", map { "$d/fed.st$_" } 1, 2, 'err';
		my $line = Plugins::MallardHelper::Opus::line(Plugins::MallardHelper::Opus::fedChain('flc', $part, $final), "$d/fed.opus",
			sub { $_[0] eq 'perl' ? $^X : $find2->($_[0]) }, 0, "$d/fed.st");
		my $pid = fork;
		if (!$pid) {
			open(my $in, '<', $src) or exit 1; binmode $in; open(my $out, '>', $part) or exit 1; binmode $out; select((select($out), $| = 1)[0]);
			my $n = 0;
			while (read($in, my $b, 200_000)) { print $out $b; select(undef, undef, undef, 0.03); if ($case ne 'whole' && ++$n == 5) { close $out; unlink $part; exit 0 } }
			close $out; rename $part, $final; exit 0;
		}
		system('/bin/sh', '-c', $line); waitpid($pid, 0);
		my $why = Plugins::MallardHelper::Opus::_verdict("$d/fed.st", 3);
		my $info = `ffprobe -v error -show_entries format=duration -of default=nw=1 '$d/fed.opus' 2>/dev/null`;
		my ($dur) = $info =~ /duration=([\d.]+)/;
		if ($case eq 'whole') { ok("fed for real: made as it downloaded, all 20 s of it", !defined $why && $dur && abs($dur - 20) < 0.1) }
		else { ok("fed for real: a download given up half-way is a failure (" . ($why // 'none') . "), never half a track kept as whole", defined $why) }
	}
} else { print "  [SKIP] the real runs: no Lyrion Bin folder (MALLARD_LMS_BIN), opusenc or ffmpeg here\n" }

print "\n$pass/" . ($pass + $fail) . " Opus tests passed.\n";
exit($fail ? 1 : 0);
