package Plugins::MallardHelper::Opus;

# OPUS FROM THE PLUGIN (bug-list item 70, Step 78; owner: Lyrion has no Opus encoder, the plugin brings its own). A
# track becomes Opus as the server made it (lib/relayplayer.js opusArgs: 48 kHz from float, two channels, 256 kbps VBR,
# Ogg; 128 or 96 kbps when the phone asks for less, item 177): Lyrion's OWN decoders and sox (rate -v, as soxr's very-high quality), then opusenc — the plugin's own
# (Bin/<arch>/opusenc, built by .github/workflows/opusenc.yml) or one already on the machine; Lyrion's findbin finds
# either. Measured the same as the server's ffmpeg Opus.
#   chain($type, $file, $kbps, $room, $f64)  the programs (with [room], the headroom below; with [f64], the 64-bit float way
#                                     below), each [bin, args…], in order (pure: lms-plugin/test/opus.t)
#   make($type, $file, $out, $done, $feed, $kbps)   runs it in the background, $done->(1) once $out is whole, ->(0, why) if
#                                     not; with [feed] = [part, final], read from a download AS IT ARRIVES (fedChain)
#   fedChain($type, $part, $final, $kbps, $room, $f64)   the same programs fed from a growing download (FLAC, MP3: sox reads a pipe)
#   bitrate($kbps)  256, 128 or 96 (anything else is 256);  kbpsOf($q, $kbps)  a request's form: 0 the file, else its bitrate
#   form($kbps)     what the phone calls it: "orig", "opus" (256), "opus128", "opus96"
# HEADROOM (owner, 4 Dec, item 178): SoX carries samples between its steps as 32-bit integers, so a peak between samples
# that resampling brings over 0 dBFS was CUT OFF (a hot master's true peaks). The level goes down HEADROOM_DB before the
# resampler and the Opus file's own header gain (OpusHead output gain, which every Opus decoder applies — Mallard's
# libopus in float) says +HEADROOM_DB, so it plays at its own level with its peaks whole. Written by a small Perl step
# after opusenc (RAISE; opusenc has no option for it), so only where Perl runs it (canRaise: not Windows' Lyrion).
# 64-BIT FLOAT FOR EVERYTHING (owner, 4 Dec, item 184: "which is what Roon and Mandarin does"): SoX only DECODES, to 64-bit
# float WAV with no effect (nothing held as 32-bit integers, nothing dithered); the plugin's own mallarddsp (Bin/<arch>,
# built by opusenc.yml: tools/opusenc/mallarddsp.c with soxr's 64-bit engine only) turns it down HEADROOM_DB and resamples
# it to 48 kHz at soxr's very high quality, every sample in 64-bit float, and hands opusenc 32-bit float (the most Opus
# takes). opusenc marks the file MALLARD=f64 in its OpusTags, which the signal path reads back (SignalPath.pm opusMade).
# Without mallarddsp (findbin can't find it) the SoX way above, unmarked.

use strict;
use Time::HiRes ();
use Plugins::MallardHelper::Perf;

# What sox reads itself, by Lyrion's content type; the rest have a decoder in front.
my %SOX = (flc => 'flac', mp3 => 'mp3', ogg => 'ogg', ops => 'opus', wav => 'wav', aif => 'aiff', wvp => 'wv', dsf => 'dsf', dff => 'dff');
my %DECODE = (
	alc  => sub { [ 'faad', '-q', '-w', '-f', '1', $_[0] ] },   # ALAC: WAV at its own depth (Lyrion's faad writes nothing for ALAC asked "-b 4")
	alcx => sub { [ 'faad', '-q', '-w', '-f', '1', $_[0] ] },
	mp4  => sub { [ 'faad', '-q', '-w', '-f', '1', '-b', '4', $_[0] ] },   # AAC: WAV, float (its decoder's default is 16-bit)
	mp4x => sub { [ 'faad', '-q', '-w', '-f', '1', '-b', '4', $_[0] ] },
	aac  => sub { [ 'faad', '-q', '-w', '-f', '1', '-b', '4', $_[0] ] },
	ape  => sub { [ 'mac', $_[0], '-', '-d' ] },
);
my @SOX_OUT = ('-t', 'wav', '-e', 'floating-point', '-b', '32', '-', 'channels', '2', 'rate', '-v', '48000');
use constant HEADROOM_DB => 3;
sub _soxOut { $_[0] ? (@SOX_OUT[0 .. 6], 'gain', '-' . HEADROOM_DB, @SOX_OUT[7 .. $#SOX_OUT]) : @SOX_OUT }
my @F64_OUT = ('-t', 'wav', '-e', 'floating-point', '-b', '64', '-');
sub _out { my ($room, $f64) = @_; $f64 ? @F64_OUT : _soxOut($room) }
sub _dsp { [ 'mallarddsp', ($_[0] ? ('-g', '-' . HEADROOM_DB) : ()), '-r', '48000' ] }
use constant MARK => 'MALLARD=f64';
# The header gain written: the first Ogg page (OpusHead alone) gets output gain + [arg] (Q7.8 dB) and its CRC again;
# the rest passes as it is. Anything that isn't Ogg Opus passes untouched.
use constant RAISE => 'binmode STDIN;binmode STDOUT;my $q=0+$ARGV[0];my $h;exit 1 unless read(STDIN,$h,27)==27;'
	. 'my $n=ord substr($h,26,1);read(STDIN,my $t,$n);my $l=0;$l+=ord for split //,$t;read(STDIN,my $d,$l);'
	. 'if(substr($h,0,4) eq "OggS" && length($d)>=19 && substr($d,0,8) eq "OpusHead"){'
	. 'my $g=unpack("v",substr($d,16,2));$g-=65536 if $g>=32768;$g+=$q;$g=32767 if $g>32767;substr($d,16,2)=pack("v",$g&65535);'
	. 'my @T=map{my $r=$_<<24;for(1..8){$r=($r&0x80000000)?((($r<<1)^0x04c11db7)&0xffffffff):(($r<<1)&0xffffffff)}$r}0..255;'
	. 'substr($h,22,4)="\0\0\0\0";my $p=$h.$t.$d;my $c=0;$c=((($c<<8)&0xffffffff)^$T[(($c>>24)^ord $_)&255]) for split //,$p;'
	. 'substr($p,22,4)=pack("V",$c);print $p}else{print $h,$t,$d}'
	. 'while(read(STDIN,my $b,65536)){print $b or exit 1}';
# Whether the header gain can be written here: Perl to run it (every Lyrion but Windows').
sub canRaise { return 0 if $^O =~ /Win32/ || !$^X || $^X !~ /perl[^\/\\]*$/i; 1 }
sub _raise { [ 'perl', '-e', RAISE, '' . (HEADROOM_DB * 256) ] }
# AWAY STREAMING'S BITRATES (owner, 4 Dec, item 177): 256 kbps (the default, and every download's), 128 or 96 — all 24/48.
sub bitrate { my $k = shift; $k = defined $k && "$k" =~ /^\s*(\d+)/ ? 0 + $1 : 0; ($k == 96 || $k == 128) ? $k : 256 }
sub _enc { my ($kbps, $f64) = @_; ('--quiet', '--bitrate', '' . bitrate($kbps), '--vbr', ($f64 ? ('--comment', MARK) : ()), '-') }
# A request's form ([q] "opus", [kbps] 96|128|256): 0 for the file itself, else the Opus bitrate. A bare q=opus is 256.
sub kbpsOf { my ($q, $kbps) = @_; (defined $q && $q eq 'opus') ? bitrate($kbps) : 0 }
# The form's name, as the phone reports it (Now playing): "orig", "opus" (256), "opus128", "opus96".
sub form { my $k = shift; return 'orig' unless $k; my $b = bitrate($k); $b == 256 ? 'opus' : "opus$b" }

# Whether a track of [type] can be made Opus here.
sub canMake { my $t = lc(shift // ''); exists $SOX{$t} || exists $DECODE{$t} }

# The programs for [type] from [file], in order: [bin, args…] each; the last writes Ogg Opus to stdout ("-"). Undef when
# there is no way (a format Lyrion's tools can't read).
sub chain {
	my ($type, $file, $kbps, $room, $f64) = @_;
	$type = lc($type // '');
	my @c;
	if (my $s = $SOX{$type}) { push @c, [ 'sox', '-q', '-t', $s, $file, _out($room, $f64) ] }
	elsif (my $d = $DECODE{$type}) { push @c, $d->($file), [ 'sox', '-q', '-t', 'wav', '-', _out($room, $f64) ] }
	else { return undef }
	push @c, _dsp($room) if $f64;
	push @c, [ 'opusenc', _enc($kbps, $f64), '-' ];
	push @c, _raise() if $room;
	return \@c;
}

# THE FIRST TRACK AT ONCE (owner, 2 Dec: "as soon as I start playing an album the plugin plays that album's first track to
# the phone instantly"): a streaming track's Opus is made AS IT DOWNLOADS, not after — a small Perl reader hands sox the
# download's growing "<file>.part" (then the file it is renamed to) until all of it is read; it fails (exit 1) when the
# download is given up (both gone) or nothing comes for 90 s. Perl is the one program every Lyrion but Windows' runs on.
use constant FEED => '$|=1;binmode STDOUT;my($p,$f)=@ARGV;my($o,$t)=(0,time);while(1){my $g=0;for my $s($p,$f){next unless -e $s;'
	. 'if(open(my $h,"<",$s)){binmode $h;seek($h,$o,0);while((my $n=read($h,my $b,65536))>0){print $b or exit 1;$o+=$n;$g=1}close $h}last}'
	. 'if(!-e $p){exit 0 if -e $f && -s $f==$o;exit 1 if !-e $f && ($o || time-$t>30)}'
	. 'if($g){$t=time}elsif(time-$t>90){exit 1}select(undef,undef,undef,0.2) unless $g}';
# Whether a download of [type] can be made Opus as it arrives here.
sub canFeed {
	my $t = lc(shift // '');
	return 0 if $^O =~ /Win32/ || !$^X || $^X !~ /perl[^\/\\]*$/i;
	return ($t eq 'flc' || $t eq 'mp3') ? 1 : 0;
}
sub fedChain {
	my ($type, $part, $final, $kbps, $room, $f64) = @_;
	my $s = $SOX{ lc($type // '') };
	return undef unless $s && (lc $type eq 'flc' || lc $type eq 'mp3');
	return [ [ 'perl', '-e', FEED, $part, $final ], [ 'sox', '-q', '-t', $s, '-', _out($room, $f64) ], ($f64 ? _dsp($room) : ()),
		[ 'opusenc', _enc($kbps, $f64), '-' ], $room ? _raise() : () ];
}

# One argument for the shell: as is when plain, else quoted (sh: single quotes; Windows cmd: double quotes).
sub quote {
	my ($a, $windows) = @_;
	return $a if $a =~ m{^[A-Za-z0-9_./:=+,-]+$};
	if ($windows) { (my $w = $a) =~ s/"/""/g; return qq{"$w"} }
	(my $q = $a) =~ s/'/'\\''/g;
	return "'$q'";
}

# [chain] as one shell line, each program at the path [find] gives (undef: a program missing — no line), into [out].
# With [status] (sh only): each program but the last writes its exit code to "<status><n>", and every program's errors
# go to "<status>err" — a pipeline's own exit code is only its last program's, and a decoder that stopped half-way
# would otherwise leave half a track looking whole.
sub line {
	my ($chain, $out, $find, $windows, $status) = @_;
	my @parts;
	my $n = 0;
	for my $c (@$chain) {
		my ($bin, @args) = @$c;
		my $path = $find->($bin) or return undef;
		my $cmd = join(' ', map { quote($_, $windows) } $path, @args);
		$n++;
		$cmd = '{ ' . $cmd . '; echo $? > ' . quote("$status$n") . '; }' if $status && $n < @$chain;
		push @parts, $cmd;
	}
	my $line = join(' | ', @parts) . ' > ' . quote($out, $windows);
	return $status ? '{ ' . $line . '; } 2> ' . quote("${status}err") : $line;
}

# Whether every program but the last ended well ([status] files as line writes them), else why not.
sub _verdict {
	my ($status, $count) = @_;
	for my $n (1 .. $count - 1) {
		my $code = '';
		if (open(my $fh, '<', "$status$n")) { $code = <$fh> // ''; close $fh }
		$code =~ s/\s+//g;
		return "step $n ended $code" unless $code eq '0';
	}
	return undef;
}
sub _said {
	my $f = shift;
	open(my $fh, '<', $f) or return '';
	local $/; my $t = <$fh> // ''; close $fh;
	$t =~ s/\s+/ /g; $t =~ s/^ | $//g;
	return length $t > 300 ? substr($t, -300) : $t;
}

my %jobs;   # out → { proc, done: [subs], started }

# Make [file] (of [type]) into Opus at [out] in the background, once however often asked; [done]->(1) when it is whole
# there, ->(0, why) when it couldn't be made. Written to "<out>.part" first, renamed when whole. [feed] = [part, final]:
# read from that download as it arrives instead (fedChain; [file] unused). [kbps]: 256 (the default), 128 or 96 — a
# different bitrate needs a different [out].
sub make {
	my ($type, $file, $out, $done, $feed, $kbps) = @_;
	return $done->(1) if -s $out;
	if (my $j = $jobs{$out}) { push @{ $j->{done} }, $done; return }
	my $room = canRaise();
	my $f64 = Slim::Utils::Misc::findbin('mallarddsp') ? 1 : 0;
	my $chain = ($feed ? fedChain($type, @$feed, $kbps, $room, $f64) : chain($type, $file, $kbps, $room, $f64)) or return $done->(0, "no way to make Opus of $type");
	my $windows = $^O =~ /Win32/ ? 1 : 0;
	my $part = "$out.part";
	my $status = $windows ? undef : "$out.st";
	my $find = sub { $_[0] eq 'perl' ? $^X : Slim::Utils::Misc::findbin($_[0]) };
	my $line = line($chain, $part, $find, $windows, $status) or return $done->(0, 'a program is missing (' . join(', ', map { $_->[0] } @$chain) . ')');
	unlink $part;
	unlink map { "$status$_" } 1 .. @$chain, 'err' if $status;
	my $proc = eval { require Proc::Background; $windows ? Proc::Background->new("cmd /c \"$line\"") : Proc::Background->new('/bin/sh', '-c', $line) };
	return $done->(0, "couldn't start: " . ($@ || 'no process')) unless $proc;
	my $j = $jobs{$out} = { proc => $proc, done => [$done], started => time(), hr => Time::HiRes::time() };
	my $check; $check = sub {
		return Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 0.5, $check) if $proc->alive && time() - $j->{started} < 30 * 60;
		$proc->die if $proc->alive;
		my $code = $proc->exit_code;
		my $why = $code ? "the encoder ended $code" : $status ? _verdict($status, 0 + @$chain) : undef;
		$why = 'nothing was made' if !$why && !-s $part;
		my $ok = !$why && rename($part, $out) ? 1 : 0;
		$why = "couldn't keep it" if !$ok && !$why;
		if (!$ok) { my $said = $status ? _said("${status}err") : ''; $why .= " — $said" if length $said; unlink $part }
		unlink map { "$status$_" } 1 .. @$chain, 'err' if $status;
		delete $jobs{$out};
		undef $check;
		Plugins::MallardHelper::Perf::job('Opus from ' . lc($type // '?'), Time::HiRes::time() - $j->{hr}, $ok ? int((-s $out || 0) / 1024) . ' KB' : $why);
		$_->($ok, $ok ? undef : $why) for @{ $j->{done} };
	};
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 0.5, $check);
}

# How many are being made now.
sub busy { 0 + keys %jobs }

1;
