package Plugins::MallardHelper::Slimproto;

# THE PLAYER SIDE OF LYRION'S SLIMPROTO, AS BYTES (bug-list item 70, Step 78c; = lib/slimproto.js, held to it by
# lib/plugin-parity-relay.test.js — change one, change both). For the phone's relay player (Relay.pm), which talks to
# this Lyrion as a player like any other. Verified against squeezelite's slimproto.c/.h and Lyrion 9.2's
# Slim/Networking/Slimproto.pm + Slim/Player/Squeezebox.pm.
#   player → server: op(4) len(u32 BE) payload.   server → player: len(u16 BE, counting op and payload) op(4) payload.
# Every frame is a byte string; a 64-bit count is written as two 32-bit halves (Perl 5.10, a 32-bit Perl included).

use strict;
use Encode ();

my $TWO32 = 4294967296;

# A player→server frame.
sub frame { my ($op, $payload) = @_; $payload = '' unless defined $payload; return substr($op . '    ', 0, 4) . pack('N', length $payload) . $payload }

# "02:6d:…" → its six bytes; undef when it isn't a MAC.
sub macBytes {
	my @b = split /:/, '' . (defined $_[0] ? $_[0] : '');
	return undef unless @b == 6 && !grep { !/^[0-9A-Fa-f]{1,2}$/ } @b;
	return pack('C6', map { hex } @b);
}

sub _u64 { my $n = shift || 0; $n = 0 if $n < 0; $n = int $n; my $hi = int($n / $TWO32); return pack('NN', $hi, $n - $hi * $TWO32) }

# HELO: device id 12 (SqueezePlay, as squeezelite), revision 0, the MAC, then the capabilities. {reconnect} sets the wlan
# field's 0x4000 (squeezelite's reconnect flag), so Lyrion carries on with the player as it was.
sub helo {
	my $o = shift;
	my $mac = macBytes($o->{mac});
	die "bad MAC: $o->{mac}\n" unless defined $mac;
	my $p = pack('CC', 12, 0) . $mac . ("\0" x 16) . pack('n', $o->{reconnect} ? 0x4000 : 0) . _u64($o->{bytes}) . 'en';
	return frame('HELO', $p . $o->{caps});
}

# The capabilities. FORMAT ORDER MATTERS: Lyrion tries a file against the player's formats in this order and the first
# rule that exists wins, so with flc first every WAV/ALAC file would be re-encoded; in this order each of flac, wav,
# alac, ogg, opus and mp3 meets its own "X X * * -" passthrough (convert.conf). {maxRate}: above it Lyrion resamples.
sub capabilities {
	my $o = shift;
	my $r = int($o->{maxRate} || 192000);
	$r = 44100 if $r < 44100; $r = 768000 if $r > 768000;
	return "Model=mallard,ModelName=Mallard,Firmware=1,MaxSampleRate=$r,HasDigitalOut=1,AccuratePlayPoints=1,wav,alc,ogg,ops,flc,mp3,aif,pcm";
}

sub _u32 { my $n = int(shift || 0); $n = $n % $TWO32; $n += $TWO32 if $n < 0; return pack('N', $n) }

# STAT: {event} (STMc, STMs, STMt, …) with the player's state. {elapsedMs} is time played since THIS stream's first
# sample (Lyrion adds the seek offset itself); {jiffies} the player's millisecond clock; {serverTs} echoed back raw.
sub stat {
	my $s = shift;
	my $ms = int($s->{elapsedMs} || 0); $ms = 0 if $ms < 0;
	my $p = substr($s->{event} . '    ', 0, 4) . ("\0" x 3)
		. _u32($s->{streamSize}) . _u32($s->{streamFull}) . _u64($s->{bytes})
		. pack('n', 0xffff)                                   # signal strength: wired
		. _u32($s->{jiffies}) . _u32($s->{outSize}) . _u32($s->{outFull})
		. _u32(int($ms / 1000)) . pack('n', 0)                # voltage: 0
		. _u32($ms) . _u32($s->{serverTs}) . pack('n', 0);   # error code: 0
	return frame('STAT', $p);
}

# DSCO: the HTTP stream ended ({reason} 0: ok).
sub dsco { return frame('DSCO', pack('C', (shift || 0) & 0xff)) }
# RESP: the stream's HTTP response headers, as received.
sub resp { return frame('RESP', shift) }
# SETD id 0: the player's name (UTF-8).
sub setdName { my $n = shift; $n = Encode::encode('UTF-8', $n) if utf8::is_utf8($n); return frame('SETD', "\0" . $n . "\0") }

# Server→player frames out of a byte stream: a reader that takes chunks and calls [onFrame](op, payload); it dies on a
# frame too short to be one.
sub reader {
	my $onFrame = shift;
	my $buf = '';
	return sub {
		$buf .= shift;
		while (length($buf) >= 2) {
			my $len = unpack('n', $buf);
			die "slimproto frame too short: $len\n" if $len < 4;
			last if length($buf) < 2 + $len;
			my $op = substr($buf, 2, 4);
			my $payload = substr($buf, 6, $len - 4);
			substr($buf, 0, 2 + $len) = '';
			$onFrame->($op, $payload);
		}
	};
}

# Every whole frame in [bytes], as [op, payload] each (the reader over one chunk; for tests and logs).
sub frames { my @f; reader(sub { push @f, [@_] })->(shift); return \@f }

# A strm frame's fields (Squeezebox.pm stream_s, pack "aaaaaaaCCCaCCCNnN") and its HTTP request; undef when too short.
sub parseStrm {
	my $p = shift;
	return undef if length($p) < 24;
	my $ch = sub { substr($p, $_[0], 1) };
	my $by = sub { 0 + ord substr($p, $_[0], 1) };
	return {
		command => $ch->(0), autostart => $by->(1) - 48, format => $ch->(2),
		pcmSize => $ch->(3), pcmRate => $ch->(4), pcmChannels => $ch->(5), pcmEndian => $ch->(6),
		threshold => $by->(7), transitionPeriod => $by->(9), transitionType => $ch->(10),
		flags => $by->(11), outputThreshold => $by->(12),
		replayGain => 0 + unpack('N', substr($p, 14, 4)),   # also the interval (p/a), the jiffies (u), the timestamp to echo (t)
		serverPort => 0 + unpack('n', substr($p, 18, 2)),
		serverIp => 0 + unpack('N', substr($p, 20, 4)),      # 0: the slimproto server's own address
		request => substr($p, 24),
	};
}

# The MIME type a strm format's passthrough bytes are.
sub mimeFor {
	my ($f, $pcmSize) = @_;
	$f = '' unless defined $f;
	return $pcmSize && $pcmSize eq 'o' ? 'audio/ogg' : 'audio/flac' if $f eq 'f';
	return 'audio/mp4' if $f eq 'l';
	return 'audio/ogg' if $f eq 'o' || $f eq 'u';
	return 'audio/mpeg' if $f eq 'm';
	return 'audio/aac' if $f eq 'a';
	return 'audio/wav' if $f eq 'p';
	return 'application/octet-stream';
}

# Lyrion's content type for a strm format's bytes (what Opus.pm reads), undef when there is none it can make Opus from.
# PCM ("p") is a WAV or an AIFF file passed on whole, told apart by its first bytes [head] (the endian byte can't say:
# Lyrion sends an AIFF little-endian when its tags say so).
sub typeFor {
	my ($f, $pcmSize, $head) = @_;
	$f = '' unless defined $f;
	return defined $head && $head =~ /^FORM/ ? 'aif' : 'wav' if $f eq 'p';
	return $pcmSize && $pcmSize eq 'o' ? 'ogg' : 'flc' if $f eq 'f';
	my %t = (l => 'alc', o => 'ogg', u => 'ops', m => 'mp3', a => 'aac');
	return $t{$f};
}

1;
