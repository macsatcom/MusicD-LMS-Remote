package Plugins::MallardHelper::Albums;

# WHAT AN ALBUM IS, IN THE PLUGIN (bug-list item 70, Step 3): ports of the server's small pure album rules, so the plugin
# answers as the server does — lib/plugin-parity.test.js runs both over one table. Change one, change both.
#   splitVersion   lib/album-version.js   the edition a title ends with ("(Deluxe Edition)", " - Remastered 2019")
#   bareTitle      lib/qobuzlibrary.js    a Qobuz row's title without the plugin's marks ("* ", " (Hi-Res)", " [E]")
#   baseOf         lib/discography.js     a title without its editions and bracketed year (Versions groups by it)
#   kindsOf        lib/albumkinds.js      the Shelf's release kinds from Lyrion's release_type and compilation flag
#   albumQualityLabel, albumIsHiRes, formatOf, appliedGain, qualityLine, dbText   lib/nowquality.js
#   editKey, applyEdit   lib/albumedits.js   an owner's edit (kept in the store) laid over a Lyrion row
# JavaScript's \b, \w and \d are ASCII and its \s is Unicode's: the ports say so in classes (JS.pm's $W, $WS; never /a,
# which needs Perl 5.14 and makes \s ASCII too), or an accented letter would join a word here and not there.

use strict;
use utf8;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::JS;

my ($W, $WS) = ($Plugins::MallardHelper::JS::W, $Plugins::MallardHelper::JS::WS);

my $VERSION_WORDS = qr/(?<![$W])(?:deluxe|edition|editions|remaster|remastered|remasters|remastering|expanded|anniversary|limited|special|collector'?s|bonus|reissue|reissued|version|mono|stereo|legacy|centenary|definitive|super|box$WS+set|hi-?res|24[- ]?bit|bit|mqa|sacd|vinyl|soundtrack|motion$WS+picture|original$WS+score|ost|remix|remixes|remixed|instrumental|instrumentals|ac3|e-?ac-?3|dts|dts-hd|dolby|atmos|dsd[0-9]*|dxd|flac|alac|l?pcm|surround|multi-?channel|quad|quadraphonic|[0-9]+ch|[57]\.1|(?:16|24|32)[\/-](?:44|48|88|96|176|192|352|384)(?:\.[0-9]+)?|[0-9]+(?:\.[0-9]+)?$WS?khz|shm-?cd|shm|hdcd|blu-?spec(?:(?:$WS|-)?cd2?)?|xrcd|uhqcd|k2hd|import|pressing)(?![$W])/i;

sub _trim { my $s = shift // ''; $s =~ s/^\s+|\s+$//g; $s }

# Titles (normalised) that name no one record (album-version.js GENERIC).
our %GENERIC = map { ($_ => 1) } ('greatest hits', 'the greatest hits', 'best of', 'the best of', 'hits', 'the hits', 'singles', 'the singles', 'live', 'live album',
	'collection', 'the collection', 'anthology', 'the anthology', 'essential', 'the essential', 'unplugged', 'demos', 'b sides', 'rarities', 'untitled');

# An edition with no brackets at the very end (album-version.js BARE): only these exact phrases.
my $BARE = qr/\s+((?:[0-9]{4}\s+)?(?:super\s+)?deluxe(?:\s+edition)?|(?:[0-9]{4}\s+)?remaster(?:ed)?(?:\s+[0-9]{4})?|expanded\s+edition|anniversary\s+edition)$/i;

# A bracket that only says again what the title says (album-version.js repeats): every word of it already in the title.
sub _words { grep { length } split /[^a-z0-9]+/, lc(shift // '') }
sub _repeats {
	my ($inner, $before) = @_;
	my %had = map { ($_ => 1) } _words($before);
	my @its = _words($inner);
	return @its && !grep { !$had{$_} } @its;
}

# A bracket that starts by saying the whole title again (album-version.js leads, item 112).
sub _leads {
	my ($inner, $before) = @_;
	my @t = _words($before);
	my @its = _words($inner);
	return 0 unless @t && @its > @t;
	for my $i (0 .. $#t) { return 0 unless $its[$i] eq $t[$i] }
	return 1;
}

sub splitVersion {
	my $rest = _trim(shift);
	my @parts;
	for (1 .. 4) {
		my ($inner, $at);
		if ($rest =~ /\s*(?:\(([^()]*)\)|\[([^\[\]]*)\])\s*$/) { $inner = defined $1 ? $1 : $2; $at = $-[0] }
		elsif ($rest =~ /\s+[-–—]\s+([^-–—]+)$/) { $inner = $1; $at = $-[0] }
		elsif ($rest =~ $BARE) { $inner = $1; $at = $-[0] }
		else { last }
		$inner = _trim($inner);
		last unless length $inner && ($inner =~ $VERSION_WORDS || _repeats($inner, substr($rest, 0, $at)) || _leads($inner, substr($rest, 0, $at)));
		unshift @parts, $inner;
		$rest = _trim(substr($rest, 0, $at));
	}
	return undef unless @parts && length $rest;
	return { base => $rest, version => join(' · ', @parts) };
}

sub bareTitle {
	my $t = shift // '';
	$t =~ s/^\*\s+//; $t =~ s/\s*\(hi-?res\)//gi; $t =~ s/\s*\[(?:e|ai)\]//gi;
	return _trim($t);
}

sub baseOf {
	my $t = _trim(bareTitle(shift));
	my $edition = '';
	for (1 .. 3) {
		if ($t =~ /$WS*[(\[]((?:19|20)[0-9][0-9])[)\]]$WS*$/ && $-[0] > 0) {
			$edition = $1 . (length $edition ? " · $edition" : '');
			$t = _trim(substr($t, 0, $-[0]));
			next;
		}
		my $v = splitVersion($t) or last;
		$edition = $v->{version} . (length $edition ? " · $edition" : '');
		$t = $v->{base};
	}
	# every other bracket, anywhere, is the record's edition too, except one that names a disc (item 121, discography.js)
	my @kept;
	my $rest = $t;
	for (1 .. 3) {
		$rest =~ s{$WS*(?:\(([^()]*)\)|\[([^\[\]]*)\]|\{([^{}]*)\})}{ _bracket($&, defined $1 ? $1 : defined $2 ? $2 : $3, \@kept) }ge;
	}
	$rest =~ s/$WS+/ /g;
	$rest = Plugins::MallardHelper::JS::trim($rest);
	if (@kept && length $rest) { $t = $rest; $edition = join(' · ', @kept) . (length $edition ? " · $edition" : '') }
	return { base => $t, edition => $edition };
}
sub _bracket {
	my ($all, $inner, $kept) = @_;
	$inner = Plugins::MallardHelper::JS::trim($inner);
	return $all if isDiscMark($inner);
	push @$kept, $inner if length $inner;
	return ' ';
}

# A bracket's words that name a disc, or a bare number (discsets.js isDiscMark).
my $WSC = $Plugins::MallardHelper::JS::WSC;
my $DISC_WORDS = qr/^(?:(?:discs?|disks?|cd)[$WSC]*\.?[$WSC]*(?:[0-9]{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|[a-h])(?:[$WSC]*(?:of|\/)[$WSC]*[0-9]{1,3})?|[0-9]{1,3})\z/i;
sub isDiscMark { Plugins::MallardHelper::JS::trim(defined $_[0] ? $_[0] : '') =~ $DISC_WORDS ? 1 : 0 }

# The kinds, in the order the tiles are drawn: id, one, many (lib/albumkinds.js KINDS; the Shelf's Types, the Library's facet).
our @KINDS = (map { { id => $_->[0], one => $_->[1], many => $_->[2] } } (['album', 'Album', 'Albums'], ['ep', 'EP', 'EPs'], ['single', 'Single', 'Singles'],
	['compilation', 'Compilation', 'Compilations'], ['live', 'Live', 'Live'], ['soundtrack', 'Soundtrack', 'Soundtracks'], ['remix', 'Remix', 'Remixes'], ['other', 'Other', 'Other']));

my %TYPE_KIND = (ALBUM => 'album', LP => 'album', EP => 'ep', EPMINI => 'ep', SINGLE => 'single', COMPILATION => 'compilation',
	BESTOF => 'compilation', 'BEST OF' => 'compilation', COLLECTION => 'compilation', LIVE => 'live', SOUNDTRACK => 'soundtrack',
	REMIX => 'remix', MIXTAPE => 'remix', 'DJ MIX' => 'remix');

sub kindsOf {
	my ($type, $comp) = @_;
	my $t = uc(_trim(defined $type ? "$type" : ''));
	$t =~ s/[^A-Z0-9]+/ /g; $t = _trim($t);
	my $kind = length $t ? ($TYPE_KIND{$t} || 'other') : undef;
	my $c = defined $comp && ("$comp" eq '1' || (ref $comp && $$comp));
	$kind = 'compilation' if $c && (!defined $kind || $kind eq 'album');
	my @out = defined $kind ? ($kind) : ();
	push @out, 'compilation' if $c && !grep { $_ eq 'compilation' } @out;
	return @out ? \@out : undef;
}

my %LOSSLESS = map { $_ => 1 } qw(flc flac alc alac aif aiff wav wvp wv ape mpc dsf dff ogf);
my %LABEL = (flc => 'FLAC', flac => 'FLAC', alc => 'ALAC', alac => 'ALAC', aif => 'AIFF', aiff => 'AIFF', wav => 'WAV', dsf => 'DSD',
	dff => 'DSD', mp3 => 'MP3', mp4 => 'AAC', aac => 'AAC', ogg => 'OGG', ops => 'Opus', wma => 'WMA', wv => 'WavPack', wvp => 'WavPack',
	ape => 'APE', ogf => 'FLAC');

sub _jsround { my $x = shift; my $r = int($x); $r += 1 if $x - $r >= 0.5; $r -= 1 if $x - $r < -0.5; $r }   # Math.round: .5 up

# A channel count as the Focus sheet says it (item 84; lib/nowquality.js channelsLabel).
sub channelsLabel {
	my $n = 0 + (shift // 0);
	return $n == 1 ? 'Mono' : $n == 2 ? 'Stereo' : $n == 6 ? '5.1' : $n == 8 ? '7.1' : "$n channels";
}

sub rateShort {
	my $hz = shift;
	return undef unless $hz;
	my $k = $hz / 1000;
	return '' . ($k == int($k) ? int($k) : _jsround($k * 10) / 10);
}

sub _type { lc(defined $_[0] ? "$_[0]" : '') }

sub albumQualityLabel {
	my $f = shift or return undef;
	my $t = _type($f->{type});
	my $label = $LABEL{$t} || (length $t ? uc $t : undef);
	return $label if length $t && !$LOSSLESS{$t};
	return "$f->{bits}/" . rateShort($f->{rate}) if $f->{bits} && $f->{rate};
	return rateShort($f->{rate}) . ' kHz' if $f->{rate};
	return $label;
}

sub albumIsHiRes {
	my $f = shift or return 0;
	my $t = _type($f->{type});
	return 0 if length $t && !$LOSSLESS{$t};
	return (($f->{bits} && $f->{bits} > 16) || ($f->{rate} && $f->{rate} > 48000)) ? 1 : 0;
}

sub _kbps {
	my $b = defined $_[0] ? "$_[0]" : '';
	$b =~ /([0-9]+(?:\.[0-9]+)?)$WS*([kK])?/ or return undef;
	my $n = $1 + 0;
	return $n > 0 ? _jsround(($2 || $n < 10000) ? $n : $n / 1000) : undef;
}

sub formatOf {
	my $f = shift or return undef;
	my $t = _type($f->{type});
	my $name = $LABEL{$t} || (length $t ? uc $t : '');
	my $rate = ($f->{rate} // 0) + 0; my $bits = ($f->{bits} // 0) + 0;
	return { kind => 'lossless', text => $rate ? 'DSD ' . (_jsround($rate / 100000) / 10) . ' MHz' : 'DSD' } if $t eq 'dsf' || $t eq 'dff';
	if (length $t && !$LOSSLESS{$t}) {
		my $k = _kbps($f->{bitrate});
		return length $name ? { kind => 'lossy', text => $k ? "$name $k kbps" : $name } : undef;
	}
	my $res = $bits && $rate ? "$bits/" . rateShort($rate) : $rate ? rateShort($rate) . ' kHz' : '';
	my $text = join ' ', grep { length } ($name, $res);
	return length $text ? { kind => 'lossless', text => $text } : undef;
}

sub dbText { my $db = shift; return ($db < 0 ? "\x{2212}" : '+') . sprintf('%.1f', abs(_jsround($db * 10) / 10)) . ' dB' }

sub _numOrUndef { my $v = shift; return (defined $v && $v ne '' && $v =~ /^\s*-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?\s*$/i) ? $v + 0 : undef }

sub appliedGain {
	my ($mode, $f) = @_;
	return undef unless $mode && $f;
	my $track = _numOrUndef($f->{gain});
	my $album = _numOrUndef($f->{albumGain});
	return defined $album ? $album : $track if $mode == 2 || $mode == 3;
	return $track;
}

sub qualityLine {
	my $o = shift;
	# This phone away with Opus: what it really plays, and the file it is made from (owner, 2 Dec: "show exactly what the
	# format is, including when transcoded to Opus").
	my $src = formatOf($o->{fmt});
	# Its bitrate as the phone plays it: "opus" is 256 kbps, "opus128" and "opus96" the lighter ones (item 177).
	my $kbps = $o->{phone} && ($o->{phone}{form} // '') =~ /^opus(128|96)?$/ ? ($1 || 256) : undef;
	my $base = $kbps
		? { kind => 'opus', text => "Opus $kbps kbps \x{b7} 24/48" . ($src ? " \x{b7} from $src->{text}" : '') } : $src;
	my $gain = $o->{phone} ? $o->{phone}{gainDb} : appliedGain(($o->{mode} // 0) + 0, $o->{fmt});
	my $g = defined $gain && abs($gain) >= 0.05 ? 'ReplayGain ' . dbText($gain) : undef;
	return undef unless $base || $g;
	return { kind => $base ? $base->{kind} : 'gain', text => join(" \x{b7} ", grep { defined && length } ($base ? $base->{text} : undef, $g)) };
}

sub editKey { my ($t, $a) = @_; Plugins::MallardHelper::Search::normalize($t) . '||' . Plugins::MallardHelper::Search::normalize($a) }

# The owner's edit for [row] (from the store's album-edits: { entries: [[key, entry]…] }, keyed by Lyrion's own title
# and artist) laid over it, as lib/albumedits.js applyToRow; the row keeps what Lyrion said (orig…) for "Remove edits".
sub applyEdit {
	my ($row, $edits) = @_;
	my $e = $edits->{ editKey($row->{title}, $row->{subtitle}) } or return $row;
	$row->{origTitle} = $row->{title};
	$row->{origArtist} = $row->{subtitle};
	$row->{title} = $e->{title} if defined $e->{title};
	$row->{subtitle} = $e->{artist} if defined $e->{artist};
	if (defined $e->{year}) { $row->{origYear} = $row->{year}; $row->{year} = $e->{year} }
	if (defined $e->{art})  { $row->{origCoverId} = $row->{coverId} || undef; $row->{coverId} = $e->{art} }
	$row->{edited} = 1;
	return $row;
}

1;
