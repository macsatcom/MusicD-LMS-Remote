package Plugins::MallardHelper::SignalPath;

# THE SIGNAL PATH (owner, 4 Dec, item 180: "The signal path must be honest, and the phone can verify and confirm this back
# to the plugin, like mandarin and mandarin bridge"). Each track the phone plays away: what the plugin did to it, read from
# the files themselves — the source's own header (a FLAC's STREAMINFO; else what Lyrion's library says), the Opus file's own
# header gain — never from the settings; and what the phone reports it did (POST /mallard/api/phone/path: its decoder, what
# came out of it, the header gain it applied, its ReplayGain, where the sound went). A step the phone hasn't confirmed is
# said to be unconfirmed, and the tick on the first line is there only when the phone's report matches what was made.
# Mandarin's shape (now_playing.signal): { lines: [what plays, how], steps: [{ kind, title, detail, quality }] }, quality
# lossless (nothing changed), enhanced (changed on purpose), lossy, pending (not confirmed). Pure but for the readers.

use strict;
use Plugins::MallardHelper::Albums;

my $A = 'Plugins::MallardHelper::Albums';
my $DOT = " \x{b7} ";
my $MINUS = "\x{2212}";

# A FLAC file's own STREAMINFO: { rate, bits, ch }, or undef (not a FLAC, or unreadable). Its first metadata block always.
sub flacInfo {
	my $path = shift;
	open(my $fh, '<', $path) or return undef;
	binmode $fh;
	my $head = '';
	my $n = read($fh, $head, 4 + 4 + 18);
	close $fh;
	return undef unless defined $n && $n == 26 && substr($head, 0, 4) eq 'fLaC' && (ord(substr($head, 4, 1)) & 0x7f) == 0;
	my @b = map { ord } split //, substr($head, 8 + 10, 8);
	my $rate = ($b[0] << 12) | ($b[1] << 4) | ($b[2] >> 4);
	my $ch = (($b[2] >> 1) & 7) + 1;
	my $bits = ((($b[2] & 1) << 4) | ($b[3] >> 4)) + 1;
	return $rate ? { rate => 0 + $rate, bits => 0 + $bits, ch => 0 + $ch } : undef;
}

# One Ogg page's payload from [fh] (its header, lacing and body), or undef.
sub _page {
	my $fh = shift;
	my $h = '';
	my $n = read($fh, $h, 27);
	return undef unless defined $n && $n == 27 && substr($h, 0, 4) eq 'OggS';
	my $t = '';
	read($fh, $t, ord(substr($h, 26, 1)));
	my $l = 0; $l += ord for split //, $t;
	my $p = '';
	read($fh, $p, $l);
	return $p;
}
# How an Ogg Opus file was made, from the file itself: { gainDb: its header gain (OpusHead output gain, Q7.8 dB), mark: its
# MALLARD comment (OpusTags; "f64" when made in 64-bit float, Opus.pm), "" if none }, or undef (not an Ogg Opus).
sub opusMade {
	my $path = shift;
	open(my $fh, '<', $path) or return undef;
	binmode $fh;
	my $head = _page($fh);
	my $tags = _page($fh);
	close $fh;
	return undef unless defined $head && length($head) >= 19 && substr($head, 0, 8) eq 'OpusHead';
	my $g = unpack('v', substr($head, 16, 2));
	$g -= 65536 if $g >= 32768;
	my $mark = '';
	if (defined $tags && length($tags) >= 16 && substr($tags, 0, 8) eq 'OpusTags') {
		my $at = 12 + unpack('V', substr($tags, 8, 4));   # past the vendor string
		my $count = $at + 4 <= length $tags ? unpack('V', substr($tags, $at, 4)) : 0;
		$at += 4;
		for (1 .. $count) {
			last if $at + 4 > length $tags;
			my $len = unpack('V', substr($tags, $at, 4));
			last if $at + 4 + $len > length $tags;
			my $c = substr($tags, $at + 4, $len);
			$at += 4 + $len;
			if ($c =~ /^MALLARD=(.*)$/si) { $mark = $1; last }
		}
	}
	return { gainDb => $g / 256, mark => $mark };
}

sub _kHz { my $r = shift; my $s = $A->can('rateShort')->($r); defined $s ? "$s kHz" : '' }
sub _db { $A->can('dbText')->(shift) }
sub _pcm { my $p = shift // ''; $p eq 'float' ? 'float' : $p =~ /^(\d+)$/ ? $1 : '' }
sub _bitsOf { my $p = _pcm(shift); $p eq 'float' ? 24 : $p ne '' ? 0 + $p : 0 }
sub _step { my ($kind, $title, $detail, $quality) = @_; { kind => $kind, title => $title, detail => $detail, quality => $quality } }
sub _kbps { my $f = shift // ''; $f =~ /^opus(128|96)?$/ ? ($1 || 256) : 0 }

# The source in words: "Qobuz · FLAC 16-bit 44.1 kHz 2ch", and the short form the first line names ("FLAC 16/44.1").
sub _source {
	my $s = shift || {};
	my $short = $A->can('formatOf')->({ type => $s->{type}, rate => $s->{rate}, bits => $s->{bits}, bitrate => $s->{bitrate} });
	my $name = $short ? (split / /, $short->{text})[0] : uc($s->{type} // '');
	my $long = join ' ', grep { length } ($name, ($s->{bits} ? "$s->{bits}-bit" : ''), ($s->{rate} ? _kHz($s->{rate}) : ''), ($s->{ch} ? "$s->{ch}ch" : ''));
	$long = "$s->{service}$DOT$long" if $s->{service};
	$long .= $s->{read} && $s->{read} eq 'file' ? ', read from the file itself' : $s->{read} ? ", as Lyrion's library has it" : '';
	return ($short, $long);
}

# { format, signal } for one track: [f] { form, source, made, phone } (see the top). Short, in the order it is done (owner,
# 4 Dec, item 182): what the plugin did, each step once — its working precision first, the headroom, the rate, the Opus,
# the level given back in the file's header — then the phone confirming what it received. The +3 dB is said ONCE: the
# plugin writes it, the decoder applies it. WHICH WAY it was made is read from the file the phone played (its MALLARD
# comment, as the phone reports it; else the plugin's own copy): "f64", 64-bit float for everything (owner, 4 Dec, item 184:
# "64 bit float", the float and headroom steps with no note: they explain themselves), else SoX's way as it was.
sub build {
	my $f = shift;
	my $kbps = _kbps($f->{form});
	my $src = $f->{source} || {};
	my ($short, $long) = _source($src);
	my $ph = $f->{phone};
	my @steps = (_step('source', 'Source', length $long ? $long : 'Not known', $short && $short->{kind} eq 'lossy' ? 'lossy' : 'lossless'));
	my ($ok, $sent, @how);
	if ($kbps) {
		# What the plugin made: the file's own header gain says whether the headroom went in (Opus.pm makes the two together).
		my $gain = defined $f->{made} && defined $f->{made}{gainDb} ? $f->{made}{gainDb} : ($ph && defined $ph->{headerGainDb} ? $ph->{headerGainDb} : undef);
		my $room = defined $gain && $gain > 0.01 ? $gain : 0;
		my $db = sprintf('%g', $room);
		my $mark = $ph && defined $ph->{made} ? $ph->{made} : $f->{made} && defined $f->{made}{mark} ? $f->{made}{mark} : '';
		my $f64 = $mark eq 'f64';
		my $rate = $src->{rate} || 0;
		if ($f64) {   # Opus.pm's 64-bit float way: decoded to 64-bit float, mallarddsp's headroom and soxr resampling in it
			push @steps, _step('decode', '64-bit float', '', 'lossless');
			push @steps, _step('headroom', "Headroom ${MINUS}$db dB", '', 'enhanced') if $room;
		} else {   # SoX's way: SoX reads a FLAC itself; anything else comes through Lyrion's own decoder first
			push @steps, _step('decode', 'To 32-bit, 64-bit float maths', (($src->{type} // '') =~ /^(?:flc|flac)$/ ? 'SoX reads the FLAC'
				: "Lyrion's own decoder, then SoX") . ': 32-bit samples, its headroom and resampling worked in 64-bit float', 'lossless');
			push @steps, _step('headroom', "Headroom ${MINUS}$db dB", "Before resampling, so peaks between samples aren\x{2019}t clipped", 'enhanced') if $room;
		}
		push @steps, $rate == 48000 ? _step('resample', '48 kHz', 'Already 48 kHz: not resampled', 'lossless')
			: _step('resample', 'Resampled to 48 kHz', ($rate ? 'From ' . _kHz($rate) . ', ' : '') . ($f64 ? "by SoX\x{2019}s resampler" : 'by SoX') . ' at its very high quality', 'enhanced');
		push @steps, _step('encode', "Opus $kbps kbps", ($f64 ? 'The plugin hands opusenc 32-bit float, all Opus takes' : 'SoX hands opusenc 32-bit float')
			. '; VBR, lossy, as every Opus is', 'lossy');
		push @steps, _step('gain', "+$db dB", "Written in the Opus file\x{2019}s header, giving the level back; the decoder applies it", 'enhanced') if $room;
		push @how, "Headroom ${MINUS}$db dB${DOT}+$db dB in the header" if $room;
		my $bits = $ph ? _bitsOf($ph->{pcm}) : 24;
		$ok = $ph && ($ph->{rate} // 0) == 48000 && _pcm($ph->{pcm}) ne '' && (!$room || (defined $ph->{headerGainDb} && abs($ph->{headerGainDb} - $room) < 0.01));
		$sent = "Opus $kbps kbps$DOT" . ($bits || 24) . '/48';
	} else {
		push @steps, _step('sent', 'Sent as it is', 'The file itself, untouched by Lyrion or the plugin', 'lossless');
		my $bits = $ph ? _bitsOf($ph->{pcm}) : 0;
		$ok = $ph && $src->{rate} && ($ph->{rate} // 0) == $src->{rate} && (!$src->{bits} || $bits >= $src->{bits});
		$sent = $short ? $short->{text} : 'The file';
	}
	my $line0 = $sent . ($kbps ? ($short ? "${DOT}from $short->{text}" : '') : "${DOT}as it is");
	my $said = ', as the phone reports it';
	if ($ph) {
		my $pcm = _pcm($ph->{pcm});
		(my $dec = $ph->{decoder} // '') =~ s/^libopus(?=libopus)//;   # media3 names it "libopus" + its version, "libopus 1.5.2"
		my $out = ($pcm eq 'float' ? '32-bit float (24-bit precision)' : $pcm ne '' ? "$pcm-bit" : 'samples') . ($ph->{rate} ? ', ' . _kHz($ph->{rate}) : '') . ($ph->{ch} ? ", $ph->{ch}ch" : '');
		push @steps, _step('phone', 'On the phone: ' . ($ok ? "$sent \x{2713}" : 'not confirmed'), ($dec ne '' ? "Decoded by $dec to " : 'Decoded to ') . $out . $said, $ok ? 'lossless' : 'lossy');
		push @steps, _step('mismatch', 'Not what was sent', $kbps ? 'The phone decoded something other than the 48 kHz Opus the plugin made' : 'The phone decoded something other than the file', 'lossy') unless $ok;
		if (defined $ph->{gainDb} && abs($ph->{gainDb}) >= 0.05) {
			push @steps, _step('replaygain', 'ReplayGain ' . _db($ph->{gainDb}), 'Volume levelling on the phone, each sample in double precision' . $said, 'enhanced');
			push @how, 'ReplayGain ' . _db($ph->{gainDb});
		}
		if (($ph->{out} // '') eq 'usb') {
			my $w = ($ph->{outBits} ? "$ph->{outBits}-bit" : 'PCM') . ($ph->{outRate} ? ' ' . _kHz($ph->{outRate}) : '');
			push @steps, _step('output', 'USB DAC', "$w, by Mallard's own USB driver: each sample its own word, no mixer$said", 'lossless');
			push @how, 'USB DAC ' . ($ph->{outBits} && $ph->{outRate} ? "$ph->{outBits}/" . $A->can('rateShort')->($ph->{outRate}) : '');
		} else {
			push @steps, _step('output', "Android's audio", '32-bit float' . ($ph->{outRate} ? ' at ' . _kHz($ph->{outRate}) : '') . " to Android, whose mixer and the phone's volume take it from there$said", 'pending');
		}
	} else {
		push @steps, _step('phone', 'On the phone', 'Not confirmed by the phone yet', 'pending');
	}
	my @lines = ($line0 . ($ok ? " \x{2713}" : ''));
	push @lines, join($DOT, @how) if @how;
	my $kind = $kbps ? 'opus' : $short ? $short->{kind} : 'lossless';
	return { format => { kind => $kind, text => $line0 }, signal => { lines => \@lines, steps => \@steps }, confirmed => $ok ? 1 : 0 };
}

# What each phone's player last confirmed: { id, form, signal, format, confirmed }, for its Now playing (ApiZones).
my %SEEN;
sub seen { my ($player, $v) = @_; $SEEN{$player} = $v if @_ > 1; $SEEN{$player} }

1;
