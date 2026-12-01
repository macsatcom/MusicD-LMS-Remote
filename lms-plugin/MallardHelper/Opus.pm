package Plugins::MallardHelper::Opus;

# OPUS FROM THE PLUGIN (bug-list item 70, Step 78; owner: Lyrion has no Opus encoder, the plugin brings its own). A
# track becomes Opus as the server made it (lib/relayplayer.js opusArgs: 48 kHz from float, two channels, 256 kbps VBR,
# Ogg): Lyrion's OWN decoders and sox (rate -v, as soxr's very-high quality), then opusenc — the plugin's own
# (Bin/<arch>/opusenc, built by .github/workflows/opusenc.yml) or one already on the machine; Lyrion's findbin finds
# either. Measured the same as the server's ffmpeg Opus.
#   chain($type, $file)  the programs, each [bin, args…], in order (pure: lms-plugin/test/opus.t)
#   make($type, $file, $out, $done)   runs it in the background, $done->(1|0) once $out is whole (or not)

use strict;
use Time::HiRes ();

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
my @OPUSENC = ('--quiet', '--bitrate', '256', '--vbr', '-');

# Whether a track of [type] can be made Opus here.
sub canMake { my $t = lc(shift // ''); exists $SOX{$t} || exists $DECODE{$t} }

# The programs for [type] from [file], in order: [bin, args…] each; the last writes Ogg Opus to stdout ("-"). Undef when
# there is no way (a format Lyrion's tools can't read).
sub chain {
	my ($type, $file) = @_;
	$type = lc($type // '');
	my @c;
	if (my $s = $SOX{$type}) { push @c, [ 'sox', '-q', '-t', $s, $file, @SOX_OUT ] }
	elsif (my $d = $DECODE{$type}) { push @c, $d->($file), [ 'sox', '-q', '-t', 'wav', '-', @SOX_OUT ] }
	else { return undef }
	push @c, [ 'opusenc', @OPUSENC, '-' ];
	return \@c;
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
sub line {
	my ($chain, $out, $find, $windows) = @_;
	my @parts;
	for my $c (@$chain) {
		my ($bin, @args) = @$c;
		my $path = $find->($bin) or return undef;
		push @parts, join(' ', map { quote($_, $windows) } $path, @args);
	}
	return join(' | ', @parts) . ' > ' . quote($out, $windows);
}

my %jobs;   # out → { proc, done: [subs], started }

# Make [file] (of [type]) into Opus at [out] in the background, once however often asked; [done]->(1) when it is whole
# there, ->(0) when it couldn't be made. Written to "<out>.part" first, renamed when whole.
sub make {
	my ($type, $file, $out, $done) = @_;
	return $done->(1) if -s $out;
	if (my $j = $jobs{$out}) { push @{ $j->{done} }, $done; return }
	my $chain = chain($type, $file) or return $done->(0);
	my $windows = $^O =~ /Win32/ ? 1 : 0;
	my $part = "$out.part";
	my $line = line($chain, $part, sub { Slim::Utils::Misc::findbin($_[0]) }, $windows) or return $done->(0);
	unlink $part;
	my $proc = eval { require Proc::Background; $windows ? Proc::Background->new("cmd /c \"$line\"") : Proc::Background->new('/bin/sh', '-c', $line) };
	return $done->(0) unless $proc;
	my $j = $jobs{$out} = { proc => $proc, done => [$done], started => time() };
	my $check; $check = sub {
		return Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 1, $check) if $proc->alive && time() - $j->{started} < 30 * 60;
		$proc->die if $proc->alive;
		my $ok = !$proc->exit_code && -s $part && rename($part, $out) ? 1 : 0;
		unlink $part unless $ok;
		delete $jobs{$out};
		undef $check;
		$_->($ok) for @{ $j->{done} };
	};
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 1, $check);
}

# How many are being made now.
sub busy { 0 + keys %jobs }

1;
