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

# An Ogg Opus file's own header gain (OpusHead output gain, Q7.8 dB), or undef.
sub opusGain {
	my $path = shift;
	open(my $fh, '<', $path) or return undef;
	binmode $fh;
	my $h = '';
	my $n = read($fh, $h, 27);
	if (!defined $n || $n != 27 || substr($h, 0, 4) ne 'OggS') { close $fh; return undef }
	my $segs = ord(substr($h, 26, 1));
	my $t = '';
	read($fh, $t, $segs);
	my $p = '';
	read($fh, $p, 19);
	close $fh;
	return undef unless length($p) == 19 && substr($p, 0, 8) eq 'OpusHead';
	my $g = unpack('v', substr($p, 16, 2));
	$g -= 65536 if $g >= 32768;
	return $g / 256;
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

# { format, signal } for one track: [f] { form, source, made, phone } (see the top).
sub build {
	my $f = shift;
	my $kbps = _kbps($f->{form});
	my $src = $f->{source} || {};
	my ($short, $long) = _source($src);
	my $ph = $f->{phone};
	my @steps = (_step('source', 'Source', length $long ? $long : 'Not known', $short && $short->{kind} eq 'lossy' ? 'lossy' : 'lossless'));
	my ($ok, $line0, @how);
	my $said = " \x{2014} as the phone reports it";
	if ($kbps) {
		# What the plugin made: the file's own header gain says whether the headroom went in (Opus.pm makes the two together).
		my $gain = defined $f->{made} && defined $f->{made}{gainDb} ? $f->{made}{gainDb} : ($ph && defined $ph->{headerGainDb} ? $ph->{headerGainDb} : undef);
		# Opus.pm: SoX reads a FLAC itself; anything else comes through Lyrion's own decoder, as for its own players.
		push @steps, ($src->{type} // '') =~ /^(?:flc|flac)$/ ? _step('decode', 'Read', 'The FLAC read by SoX', 'lossless')
			: _step('decode', 'Read', "Decoded by Lyrion's own decoder, as for its own players", 'lossless');
		my $room = defined $gain && $gain > 0.01 ? $gain : 0;
		push @steps, _step('headroom', 'Headroom', "${MINUS}" . sprintf('%g', $room) . ' dB before resampling, so peaks between samples aren' . "\x{2019}" . 't clipped', 'enhanced') if $room;
		my $rate = $src->{rate} || 0;
		push @steps, $rate == 48000 ? _step('resample', 'Sample rate', '48 kHz already: not resampled', 'lossless')
			: _step('resample', 'Resampling', ($rate ? _kHz($rate) . ' ' : '') . "\x{2192} 48 kHz, by SoX at its very high quality", 'enhanced');
		push @steps, _step('float', 'To 32-bit float', 'For the encoder, by SoX', 'enhanced');
		push @steps, _step('encode', 'Opus', "$kbps kbps VBR, by opusenc: lossy, as every Opus is", 'lossy');
		push @steps, _step('gain', 'Level given back', '+' . sprintf('%g', $room) . " dB in the file's own header (OpusHead output gain), applied by the decoder", 'enhanced') if $room;
		push @how, "Headroom ${MINUS}" . sprintf('%g', $room) . ' dB' . $DOT . '+' . sprintf('%g', $room) . ' dB header gain' if $room;
		my $bits = $ph ? _bitsOf($ph->{pcm}) : 24;
		$ok = $ph && ($ph->{rate} // 0) == 48000 && _pcm($ph->{pcm}) ne '' && (!$room || (defined $ph->{headerGainDb} && abs($ph->{headerGainDb} - $room) < 0.01));
		$line0 = "Opus $kbps kbps$DOT" . ($bits || 24) . '/48' . ($short ? "${DOT}from $short->{text}" : '');
	} else {
		push @steps, _step('sent', 'Sent as it is', 'The file itself, untouched by Lyrion or the plugin', 'lossless');
		my $bits = $ph ? _bitsOf($ph->{pcm}) : 0;
		$ok = $ph && $src->{rate} && ($ph->{rate} // 0) == $src->{rate} && (!$src->{bits} || $bits >= $src->{bits});
		$line0 = ($short ? $short->{text} : 'The file') . "${DOT}as it is";
	}
	if ($ph) {
		my $pcm = _pcm($ph->{pcm});
		my $out = ($pcm eq 'float' ? '32-bit float' : $pcm ne '' ? "$pcm-bit" : 'samples') . ($ph->{rate} ? ', ' . _kHz($ph->{rate}) : '') . ($ph->{ch} ? ", $ph->{ch}ch" : '');
		my $hg = $kbps && defined $ph->{headerGainDb} && abs($ph->{headerGainDb}) >= 0.01 ? ', its header gain ' . _db($ph->{headerGainDb}) . ' applied' : '';
		push @steps, _step('phone', 'Decoded on the phone', ($ph->{decoder} ? "$ph->{decoder}: " : '') . $out . $hg . $said, $ok ? ($kbps ? 'enhanced' : 'lossless') : 'lossy');
		push @steps, _step('mismatch', 'Not what was made', $kbps ? 'The phone decoded something other than the 48 kHz Opus the plugin made' : 'The phone decoded something other than the file', 'lossy') unless $ok;
		if (defined $ph->{gainDb} && abs($ph->{gainDb}) >= 0.05) {
			push @steps, _step('replaygain', 'Volume levelling', 'ReplayGain ' . _db($ph->{gainDb}) . ', on each sample in double precision' . $said, 'enhanced');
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
