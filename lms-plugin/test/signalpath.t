#!/usr/bin/perl
# The signal path (lms-plugin/MallardHelper/SignalPath.pm, item 180): read from the files themselves (a FLAC's STREAMINFO,
# an Opus file's header gain), every step the phone hasn't confirmed said to be unconfirmed, and the tick only when the
# phone's report matches what was made.
use strict;
use warnings;
use utf8;
use FindBin;
binmode STDOUT, ":utf8";
use File::Temp qw(tempdir);

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }
unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
require Plugins::MallardHelper::SignalPath;
my $S = 'Plugins::MallardHelper::SignalPath';
my $d = tempdir(CLEANUP => 1);
sub put { my ($n, $b) = @_; open(my $fh, '>', "$d/$n") or die; binmode $fh; print $fh $b; close $fh; "$d/$n" }

# A FLAC's STREAMINFO: 44.1 kHz, 2 channels, 16 bits (and 96 kHz/24-bit): rate 20 bits, channels-1 3 bits, bits-1 5 bits.
sub streaminfo { my ($rate, $ch, $bits) = @_; my $v = ($rate << 12) | (($ch - 1) << 9) | (($bits - 1) << 4);
	'fLaC' . pack('C4', 0x80, 0, 0, 34) . ("\0" x 10) . pack('C4', ($v >> 24) & 255, ($v >> 16) & 255, ($v >> 8) & 255, $v & 255) . ("\0" x 24) }
my $f = $S->can('flacInfo')->(put('a.flac', streaminfo(44100, 2, 16)));
ok('a FLAC read from its own header: 44.1 kHz, 16-bit, 2ch', $f && $f->{rate} == 44100 && $f->{bits} == 16 && $f->{ch} == 2);
$f = $S->can('flacInfo')->(put('b.flac', streaminfo(96000, 2, 24)));
ok('…96 kHz 24-bit', $f && $f->{rate} == 96000 && $f->{bits} == 24);
ok('not a FLAC: nothing said', !defined $S->can('flacInfo')->(put('c.mp3', 'ID3' . ("\0" x 40))) && !defined $S->can('flacInfo')->("$d/none"));

# An Ogg Opus file's first two pages: the OpusHead's output gain (Q7.8) at byte 16 of its payload; then OpusTags, its
# comments as opusenc writes them (the vendor string, a count, each comment's length and text).
sub page { my $p = shift; my @lace = ((255) x int(length($p) / 255), length($p) % 255);
	'OggS' . pack('C', 0) . pack('C', 2) . ("\0" x 20) . pack('C', 0 + @lace) . pack('C*', @lace) . $p }
sub opushead { my ($g, @tags) = @_; my $p = 'OpusHead' . pack('C', 1) . pack('C', 2) . pack('v', 312) . pack('V', 48000) . pack('v', $g & 0xffff) . pack('C', 0);
	my $v = 'libopus 1.5.2'; my $t = 'OpusTags' . pack('V', length $v) . $v . pack('V', 0 + @tags) . join('', map { pack('V', length $_) . $_ } @tags);
	page($p) . page($t . ("\0" x 300)) }
my $m = $S->can('opusMade')->(put('a.ogg', opushead(768)));
ok('the Opus header gain: +3 dB, no mark', $m->{gainDb} == 3 && $m->{mark} eq '');
ok('…−1.5 dB, and none', $S->can('opusMade')->(put('b.ogg', opushead(-384)))->{gainDb} == -1.5 && $S->can('opusMade')->(put('c.ogg', opushead(0)))->{gainDb} == 0);
$m = $S->can('opusMade')->(put('e.ogg', opushead(768, 'ENCODER=opusenc from opus-tools 0.2', 'MALLARD=f64', 'ENCODER_OPTIONS=--bitrate 96 --vbr')));
ok('…made in 64-bit float: its MALLARD comment read from the file (item 184)', $m->{gainDb} == 3 && $m->{mark} eq 'f64');
ok('not an Ogg Opus: nothing said', !defined $S->can('opusMade')->(put('d.ogg', 'OggS' . ("\0" x 22) . "\1\x13OpusTags" . ("\0" x 11))));
ok('…nor a file cut short in its comments', $S->can('opusMade')->(put('f.ogg', substr(opushead(768, 'MALLARD=f64'), 0, 90)))->{mark} eq '');

my $src = { type => 'flc', rate => 44100, bits => 16, ch => 2, service => 'Qobuz', read => 'file' };
my $phone = { decoder => 'libopuslibopus 1.5.2', pcm => 'float', rate => 48000, ch => 2, headerGainDb => 3, gainDb => -3.2, out => 'android', outRate => 48000 };
my $r = $S->can('build')->({ form => 'opus96', source => $src, made => { gainDb => 3 }, phone => $phone });
my @k = map { $_->{kind} } @{ $r->{signal}{steps} };
ok('Opus 96 confirmed: the tick, and the source it is made from', $r->{signal}{lines}[0] eq "Opus 96 kbps \x{b7} 24/48 \x{b7} from FLAC 16/44.1 \x{2713}" && $r->{confirmed});
ok('…every step in order', join(',', @k) eq 'source,decode,headroom,resample,encode,gain,phone,replaygain,output');
ok('…SoX\'s precision BEFORE the headroom (owner, item 182)', $r->{signal}{steps}[1]{title} eq 'To 32-bit, 64-bit float maths' && $r->{signal}{steps}[2]{title} eq "Headroom \x{2212}3 dB");
ok('…the +3 dB said ONCE', (grep { /\+3/ } map { ($_->{title}, $_->{detail}) } @{ $r->{signal}{steps} }) == 1);
ok('…how: the headroom given back, the levelling', $r->{signal}{lines}[1] eq "Headroom \x{2212}3 dB \x{b7} +3 dB in the header \x{b7} ReplayGain \x{2212}3.2 dB");
ok('…the source as read from the file', $r->{signal}{steps}[0]{detail} eq "Qobuz \x{b7} FLAC 16-bit 44.1 kHz 2ch, read from the file itself");
ok('…Opus is lossy, said so', (grep { $_->{kind} eq 'encode' && $_->{quality} eq 'lossy' && $_->{title} eq 'Opus 96 kbps' } @{ $r->{signal}{steps} }) == 1);
ok("…the phone confirms what was sent, its decoder named once, its report said to be its own",
	(grep { $_->{kind} eq 'phone' && $_->{title} eq "On the phone: Opus 96 kbps \x{b7} 24/48 \x{2713}"
		&& $_->{detail} eq "Decoded by libopus 1.5.2 to 32-bit float (24-bit precision), 48 kHz, 2ch, as the phone reports it" } @{ $r->{signal}{steps} }) == 1);
ok("…Android's mixer never called untouched", (grep { $_->{kind} eq 'output' && $_->{quality} eq 'pending' } @{ $r->{signal}{steps} }) == 1);
ok('…the format line as before', $r->{format}{text} eq "Opus 96 kbps \x{b7} 24/48 \x{b7} from FLAC 16/44.1" && $r->{format}{kind} eq 'opus');

$r = $S->can('build')->({ form => 'opus', source => $src, made => { gainDb => 3 }, phone => undef });
ok('not yet confirmed: no tick, the phone step pending', $r->{signal}{lines}[0] !~ /\x{2713}/ && !$r->{confirmed}
	&& (grep { $_->{kind} eq 'phone' && $_->{quality} eq 'pending' && $_->{detail} eq 'Not confirmed by the phone yet' } @{ $r->{signal}{steps} }) == 1);
$r = $S->can('build')->({ form => 'opus', source => $src, made => { gainDb => 3 }, phone => { %$phone, headerGainDb => 0 } });
ok('the phone applied no header gain: no tick, and said', !$r->{confirmed} && (grep { $_->{kind} eq 'mismatch' } @{ $r->{signal}{steps} }) == 1);
$r = $S->can('build')->({ form => 'opus', source => $src, made => { gainDb => 3 }, phone => { %$phone, pcm => '16' } });
ok("Android's 16-bit decoder: said as 16/48", $r->{signal}{lines}[0] =~ m{^Opus 256 kbps \x{b7} 16/48 });
$r = $S->can('build')->({ form => 'opus', source => $src, made => { gainDb => 0 }, phone => { %$phone, headerGainDb => 0 } });
ok('made without headroom (Windows): no headroom step, still confirmed', $r->{confirmed} && !(grep { $_->{kind} =~ /^(?:headroom|gain)$/ } @{ $r->{signal}{steps} }));
$r = $S->can('build')->({ form => 'opus', source => { %$src, rate => 48000 }, made => { gainDb => 3 }, phone => $phone });
ok('48 kHz already: not resampled', (grep { $_->{kind} eq 'resample' && $_->{detail} =~ /not resampled/ } @{ $r->{signal}{steps} }) == 1);

my $usb = { decoder => 'libflac', pcm => '24', rate => 96000, ch => 2, gainDb => 0, out => 'usb', outRate => 96000, outBits => 24 };
$r = $S->can('build')->({ form => 'orig', source => { type => 'flc', rate => 96000, bits => 24, ch => 2, read => 'file' }, phone => $usb });
ok('the file as it is, to a USB DAC: confirmed', $r->{signal}{lines}[0] eq "FLAC 24/96 \x{b7} as it is \x{2713}" && $r->{signal}{lines}[1] eq 'USB DAC 24/96');
ok('…sent untouched, decoded, the DAC fed, no levelling step at 0 dB', join(',', map { $_->{kind} } @{ $r->{signal}{steps} }) eq 'source,sent,phone,output'
	&& $r->{signal}{steps}[3]{quality} eq 'lossless');
$r = $S->can('build')->({ form => 'orig', source => { type => 'flc', rate => 96000, bits => 24, read => 'file' }, phone => { %$usb, rate => 48000 } });
ok('the phone decoded another rate: no tick', !$r->{confirmed} && $r->{signal}{lines}[0] !~ /\x{2713}/);
$r = $S->can('build')->({ form => 'orig', source => { type => 'mp3', bitrate => 320000, read => 'lyrion' }, phone => { %$usb, pcm => '16', rate => 44100 } });
ok("an MP3: lossy at the source, from Lyrion's library", $r->{signal}{steps}[0]{quality} eq 'lossy' && $r->{signal}{steps}[0]{detail} =~ /as Lyrion's library has it$/);
# 64-BIT FLOAT FOR EVERYTHING (owner, 4 Dec, item 184): the float and headroom steps say what they are and nothing under
# them; resampling, the codec, the +3 dB and the phone's two as before; which way it was made is the file's own word.
my $f64 = { gainDb => 3, mark => 'f64' };
$r = $S->can('build')->({ form => 'opus96', source => $src, made => $f64, phone => { %$phone, made => 'f64' } });
my %st = map { $_->{kind} => $_ } @{ $r->{signal}{steps} };
ok('64-bit float: the same steps in the same order', join(',', map { $_->{kind} } @{ $r->{signal}{steps} }) eq 'source,decode,headroom,resample,encode,gain,phone,replaygain,output' && $r->{confirmed});
ok('…"64-bit float", no note', $st{decode}{title} eq '64-bit float' && $st{decode}{detail} eq '' && $st{decode}{quality} eq 'lossless');
ok("…\"Headroom \x{2212}3 dB\", no note", $st{headroom}{title} eq "Headroom \x{2212}3 dB" && $st{headroom}{detail} eq '');
ok("…resampled by SoX's resampler (soxr, in mallarddsp)", $st{resample}{title} eq 'Resampled to 48 kHz' && $st{resample}{detail} eq "From 44.1 kHz, by SoX\x{2019}s resampler at its very high quality");
ok('…the plugin hands opusenc 32-bit float', $st{encode}{detail} eq 'The plugin hands opusenc 32-bit float, all Opus takes; VBR, lossy, as every Opus is');
ok('…the +3 dB and the summary as before', $st{gain}{title} eq '+3 dB' && $r->{signal}{lines}[1] eq "Headroom \x{2212}3 dB \x{b7} +3 dB in the header \x{b7} ReplayGain \x{2212}3.2 dB");
$r = $S->can('build')->({ form => 'opus96', source => $src, made => $f64, phone => { %$phone, made => '' } });
ok("the phone played a copy made SoX's way: SoX's way said, whatever the plugin's own copy is", $r->{signal}{steps}[1]{title} eq 'To 32-bit, 64-bit float maths');
$r = $S->can('build')->({ form => 'opus96', source => $src, made => $f64, phone => $phone });
ok('an older Mallard says nothing of it: the plugin\'s own copy decides', $r->{signal}{steps}[1]{title} eq '64-bit float');
$r = $S->can('build')->({ form => 'opus', source => $src, made => { gainDb => 0, mark => 'f64' }, phone => { %$phone, headerGainDb => 0, made => 'f64' } });
ok('64-bit float without headroom (Windows): no headroom step', join(',', map { $_->{kind} } @{ $r->{signal}{steps} }) =~ /^source,decode,resample,encode,phone/);
ok('"bit-perfect" is never said', !grep { /bit-perfect/i } map { ($_->{title}, $_->{detail}) } map { @{ $S->can('build')->({ form => $_, source => $src, phone => $phone })->{signal}{steps} } } qw(orig opus));


# The route (ApiSignal.pm): the phone's report in, the path read from the plugin's own files out, kept for Now playing.
{ package Plugins::MallardHelper::PhoneFiles; our %F; sub opusFile { $F{"o:$_[0]:$_[1]"} } sub srcFile { $F{"s:$_[0]:$_[1]"} } }
{ package Plugins::MallardHelper::Opus; sub bitrate { my $k = shift; ($k == 96 || $k == 128) ? $k : 256 } }
{ package Slim::Utils::Log; our @L; sub logger { bless {}, 'Slim::Utils::Log' } sub info { push @L, $_[1] } }
$INC{"Plugins/MallardHelper/$_.pm"} = 1 for qw(PhoneFiles Opus);
require Plugins::MallardHelper::ApiSignal;
my %post = Plugins::MallardHelper::ApiSignal::posts();
sub path { my $q = shift; my @a; $post{'phone/path'}->($q, sub { @a = @_ }); @a }
$Plugins::MallardHelper::PhoneFiles::F{'s:qobuz-5:flc'} = put('q5.flc', streaminfo(44100, 2, 16));
$Plugins::MallardHelper::PhoneFiles::F{'o:qobuz-5:96'} = put('q5.ogg', opushead(768, 'MALLARD=f64'));
my $said = { decoder => 'libopus', pcm => 'float', rate => 48000, ch => 2, header_gain_db => 3, out => 'android', out_rate => 48000 };
my ($code, $a) = path({ player_id => '02:6d:00:00:00:01', id => 'qobuz-5', form => 'opus96', phone => $said });
ok('a Qobuz track as Opus 96, the phone agreeing: ticked, its source read from the fetched file', $code == 200 && ${ $a->{confirmed} }
	&& $a->{signal}{lines}[0] eq "Opus 96 kbps \x{b7} 24/48 \x{b7} from FLAC 16/44.1 \x{2713}"
	&& $a->{signal}{steps}[0]{detail} eq "Qobuz \x{b7} FLAC 16-bit 44.1 kHz 2ch, read from the file itself");
my $kept = Plugins::MallardHelper::SignalPath::seen('02:6d:00:00:00:01');
ok('…kept for that player, said once in the log', $kept && $kept->{id} eq 'qobuz-5' && $kept->{signal}{lines}[0] =~ /\x{2713}$/ && @Slim::Utils::Log::L == 1);
($code, $a) = path({ player_id => '02:6d:00:00:00:01', id => 'qobuz-5', form => 'opus96', phone => { %$said, header_gain_db => 0 } });
ok('the phone\'s decoder without the header gain the file carries: no tick', $code == 200 && !${ $a->{confirmed} } && $a->{signal}{lines}[0] !~ /\x{2713}/
	&& (grep { $_->{kind} eq 'mismatch' } @{ $a->{signal}{steps} }) == 1);
($code) = path({ id => '../etc', form => 'opus96' });
ok('an id that names no track: refused', $code == 400);
($code, $a) = path({ player_id => 'p2', id => 'qobuz-5', form => 'opus96', phone => $said });
ok('the plugin\'s file made in 64-bit float, an older Mallard: "64-bit float"', $code == 200 && $a->{signal}{steps}[1]{title} eq '64-bit float');
($code, $a) = path({ player_id => 'p2', id => 'qobuz-5', form => 'opus96', phone => { %$said, made => '' } });
ok('…the phone playing an older copy, unmarked: SoX\'s way', $code == 200 && $a->{signal}{steps}[1]{title} eq 'To 32-bit, 64-bit float maths');

print "\n$pass/" . ($pass + $fail) . " signal path tests passed.\n";
exit($fail ? 1 : 0);
