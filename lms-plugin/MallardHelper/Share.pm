package Plugins::MallardHelper::Share;

# PLAYLIST SHARES, IN THE PLUGIN (bug-list item 70, Step 3): ports of lib/share.js — the `MDRP1:` interchange format,
# base64url(gzip(JSON)), a JSPF document, AN INTEROP CONTRACT with the sibling Roon build — and of lib/shareimport.js
# (a stored playlist's tracks as entries, a share's entries resolved to this library's albums, the tracks a save adds).
# lib/plugin-parity.test.js holds both to the server's; a blob made by either decodes in the other. Change one, change both.
# JavaScript's rules are kept where Perl's differ: its \s (no U+0085, with U+FEFF), lengths in UTF-16 units, parseInt,
# and Node's gunzip (the checksum checked, trailing bytes after the member ignored unless they start another).
# gzip is written by hand over raw zlib, as Lyrion's own Slim::Utils::Compress does: Lyrion bundles an OLD
# IO::Compress::Gzip::Constants (2.015) that a system IO::Compress::Gzip refuses to load beside, so the plugin didn't load.

use strict;
use B ();
use Compress::Raw::Zlib ();
use Encode ();
use MIME::Base64 ();
use POSIX ();
use Time::HiRes ();
use Plugins::MallardHelper::Browse;
use Plugins::MallardHelper::Search;

use constant MAGIC => 'MDRP1';
use constant TRACK_MAX => 2000;
use constant INPUT_MAX => 5000;
use constant TEXT_MAX => 500;
use constant NAME_MAX => 200;
use constant URI_MAX => 4;
use constant NS_TRACK => 'https://musicbrainz.org/doc/jspf#track';
use constant NS_PLAYLIST => 'https://musicbrainz.org/doc/jspf#playlist';

my $WS = qr/[\t\n\x{0B}\f\r \x{A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]/;   # JavaScript's \s
my $JSONC = eval { require JSON::XS; 'JSON::XS' } || do { require JSON::PP; 'JSON::PP' };   # Lyrion has XS; the parity test, plain Perl
my $JSON = $JSONC->new->utf8;

sub _isNum { my $v = shift; my $f = B::svref_2object(\$v)->FLAGS; ($f & (B::SVf_IOK() | B::SVf_NOK())) && !($f & B::SVf_POK()) }
sub _isStr { my $v = shift; defined $v && !ref $v && !_isNum($v) }
sub _isBool { my $v = shift; ref $v && (ref $v eq 'JSON::PP::Boolean' || ref $v eq 'JSON::XS::Boolean' || ref $v eq 'Types::Serialiser::Boolean') }
sub _trim { my $s = shift; $s =~ s/^$WS+//; $s =~ s/$WS+$//; $s }

# JavaScript's String(v).
sub _jsStr {
	my $v = shift;
	return 'null' unless defined $v;   # (undefined is "undefined": both are no number and no text here)
	return ($$v ? 'true' : 'false') if _isBool($v);
	return join(',', map { defined $_ ? _jsStr($_) : '' } @$v) if ref $v eq 'ARRAY';
	return '[object Object]' if ref $v;
	return "$v";
}

# The first [max] UTF-16 units of [s] (a character beyond the BMP counts two; one cut in half is left out).
sub _slice16 {
	my ($s, $max) = @_;
	my ($n, $i) = (0, 0);
	for my $c (split //, $s) { my $w = ord($c) > 0xFFFF ? 2 : 1; last if $n + $w > $max; $n += $w; $i++ }
	return substr($s, 0, $i);
}
sub _len16 { my $s = shift; my $n = length $s; $n++ for grep { ord($_) > 0xFFFF } split //, $s; $n }

sub shareText {
	my ($v, $max) = @_;
	return '' unless _isStr($v);
	(my $s = $v) =~ s/$WS+/ /g;
	return _trim(_slice16(_trim($s), $max || TEXT_MAX));
}

sub shareInt {
	my ($v, $min, $max) = @_;
	my ($n) = _jsStr($v) =~ /^$WS*([+-]?[0-9]+)/ or return undef;
	$n = 0 + $n;
	return $n >= $min && $n <= $max ? $n : undef;
}

sub shareUriList {
	my $v = shift;
	return [] unless ref $v eq 'ARRAY';
	my (@out, %seen);
	for my $item (@$v) {
		next unless _isStr($item);
		my $s = _trim($item);
		next unless $s =~ /^[a-zA-Z][a-zA-Z0-9+.\-]*:/;   # a scheme makes it a URI, not free text
		next if _len16($s) > TEXT_MAX;
		push @out, $s unless $seen{$s}++;
		last if @out >= URI_MAX;
	}
	return \@out;
}

# Empty values OMITTED, never "": in JSPF an empty string is a claim that the field is empty. [pairs] in order.
sub sharePrune {
	my @pairs = @_;
	my %out;
	while (my ($k, $v) = splice @pairs, 0, 2) {
		next if !defined $v || (!ref $v && do { my $c = $v; $c eq '' });   # a COPY: `eq` on a number makes it text (JSON::XS quotes it)
		next if ref $v eq 'ARRAY' && !@$v;
		next if ref $v eq 'HASH' && !%$v;
		$out{$k} = $v;
	}
	return \%out;
}

# One track, built from a fixed field list: nothing passes through, so no local identifier rides along.
sub shareTrackEntry {
	my $t = shift;
	return undef unless ref $t eq 'HASH';
	my $title = shareText($t->{title}, TEXT_MAX);
	return undef unless length $title;
	my $extra = sharePrune(isrc => shareText($t->{isrc}, 32), upc => shareText($t->{upc}, 32), qobuz_album_id => shareText($t->{qobuz_album_id}, 64),
		tidal_album_id => shareText($t->{tidal_album_id}, 64), year => shareInt($t->{year}, 1000, 2999), disc => shareInt($t->{disc}, 1, 99));
	return sharePrune(title => $title, creator => shareText($t->{artist}, TEXT_MAX), album => shareText($t->{album}, TEXT_MAX),
		trackNum => shareInt($t->{track_no}, 1, 999), duration => shareInt($t->{duration_ms}, 1, 24 * 60 * 60 * 1000),
		identifier => shareUriList($t->{identifier}), location => shareUriList($t->{location}),
		extension => (%$extra ? { NS_TRACK() => { additional_metadata => $extra } } : undef));
}

sub _isoNow { my $t = Time::HiRes::time(); POSIX::strftime('%Y-%m-%dT%H:%M:%S', gmtime($t)) . sprintf('.%03dZ', int(($t - int($t)) * 1000)) }

# { doc, track_count, skipped, truncated }; [date] for the parity test (else now).
sub buildShareDoc {
	my ($meta, $entries, $version, $date) = @_;
	my @track; my ($skipped, $truncated) = (0, 0);
	for my $e (ref $entries eq 'ARRAY' ? @$entries : ()) {
		if (@track >= TRACK_MAX) { $truncated = 1; last }
		my $one = shareTrackEntry($e);
		if ($one) { push @track, $one } else { $skipped++ }
	}
	$meta = {} unless ref $meta eq 'HASH';
	my $playlist = sharePrune(title => (shareText($meta->{name}, NAME_MAX) || 'Shared playlist'), annotation => shareText($meta->{annotation}, TEXT_MAX),
		date => $date // _isoNow(), extension => { NS_PLAYLIST() => { additional_metadata => { generator => 'MusicD LMS Remote', generator_version => '' . ($version // '') } } });
	$playlist->{track} = \@track;   # AFTER pruning: absent means malformed, empty means no tracks
	return { doc => { playlist => $playlist }, track_count => scalar @track, skipped => $skipped, truncated => ($truncated ? \1 : \0) };
}

sub encodeSharePayload {
	my $doc = shift;
	my $json = $JSON->encode($doc);
	my $gz = _gzip($json) // die "gzip failed\n";
	(my $b = MIME::Base64::encode_base64($gz, '')) =~ tr{+/}{-_};
	$b =~ s/=+$//;
	return MAGIC . ':' . $b;
}

use constant GZIP_HEADER => pack('CCCCVCC', 0x1F, 0x8B, 8, 0, 0, 0, 3);   # RFC 1952's minimal header (Slim::Utils::Compress's)

sub _gzip {
	my $in = shift;
	my ($d) = Compress::Raw::Zlib::Deflate->new(-AppendOutput => 1, -Level => 9, -WindowBits => -Compress::Raw::Zlib::MAX_WBITS());
	my ($copy, $out) = ($in, '');
	return undef unless $d && $d->deflate($copy, $out) == Compress::Raw::Zlib::Z_OK() && $d->flush($out) == Compress::Raw::Zlib::Z_OK();
	return GZIP_HEADER . $out . pack('VV', Compress::Raw::Zlib::crc32($in), length($in) % 4294967296);
}

# One gzip member off the front of [buf] (consumed): its bytes, or undef when it is not one whole, checked member.
sub _member {
	my $buf = shift;
	return undef if length($$buf) < 10;
	my ($id1, $id2, $cm, $flg) = unpack('CCCC', $$buf);
	return undef unless $id1 == 0x1F && $id2 == 0x8B && $cm == 8 && !($flg & 0xE0);
	my $at = 10;
	if ($flg & 4) { return undef if length($$buf) < $at + 2; $at += 2 + unpack('v', substr($$buf, $at, 2)) }   # extra field
	for my $bit (8, 16) { next unless $flg & $bit; my $end = index($$buf, "\0", $at); return undef if $end < 0; $at = $end + 1 }   # name, comment
	$at += 2 if $flg & 2;   # header checksum
	return undef if length($$buf) < $at;
	substr($$buf, 0, $at) = '';
	my ($z) = Compress::Raw::Zlib::Inflate->new(-WindowBits => -Compress::Raw::Zlib::MAX_WBITS());
	my $out = '';
	return undef unless $z && $z->inflate($$buf, $out) == Compress::Raw::Zlib::Z_STREAM_END() && length($$buf) >= 8;
	my ($crc, $size) = unpack('VV', substr($$buf, 0, 8, ''));
	return $crc == Compress::Raw::Zlib::crc32($out) && $size == length($out) % 4294967296 ? $out : undef;
}

# Node's gunzipSync: each member checked; after one, more input is another member only if it starts 0x1f.
sub _gunzip {
	my $in = shift;
	my $out = '';
	while (1) {
		my $part = _member(\$in);
		return undef unless defined $part;
		$out .= $part;
		last unless length $in && substr($in, 0, 1) eq "\x1f";
	}
	return $out;
}

# Node's base64url, padded as base64 wants it (a last lone character is no byte, to both).
sub _b64url { (my $s = shift) =~ tr{-_}{+/}; $s .= '=' x ((4 - length($s) % 4) % 4); MIME::Base64::decode_base64($s) }

# The document, or dies with the words for the person holding the blob.
sub decodeSharePayload {
	my $blob = shift;
	(my $compact = ($blob && !ref $blob ? "$blob" : (defined $blob && ref $blob ? _jsStr($blob) : ''))) =~ s/$WS+//g;
	my $at = index(uc $compact, MAGIC . ':');
	die "That doesn't look like a MusicD playlist \x{2014} it should contain \"" . MAGIC . ":\"\n" if $at < 0;
	(my $payload = substr($compact, $at + length(MAGIC) + 1)) =~ s/[^A-Za-z0-9_\-]//g;
	die "That playlist is empty \x{2014} nothing followed the marker\n" unless length $payload;
	# trailing prose can't be told from the payload by its letters, only by gzip's checksum: shave and retry, bounded
	my $json;
	for (my $cut = 0; $cut <= 40 && $cut < length $payload; $cut++) {
		my $bytes = _gunzip(_b64url(substr($payload, 0, length($payload) - $cut)));
		if (defined $bytes) { $json = Encode::decode('UTF-8', $bytes); last }
	}
	die "That playlist is damaged \x{2014} it may have been cut short in transit\n" unless defined $json;
	my $doc = eval { $JSONC->new->allow_nonref->decode($json) };
	die "That playlist is damaged \x{2014} the contents didn't parse\n" if $@;
	die "That playlist has no tracks in it\n" unless ref $doc eq 'HASH' && ref $doc->{playlist} eq 'HASH' && ref $doc->{playlist}{track} eq 'ARRAY';
	return $doc;
}

# --- against this library (lib/shareimport.js) ---

sub _field { my ($e, $k) = @_; ref $e eq 'HASH' ? $e->{$k} : undef }

# A stored playlist's tracks (Album.pm trackRecord's) as a share's entries.
sub playlistEntries {
	my $tracks = shift;
	my $i = 0;
	return [ map { $i++; +{ title => $_->{title}, artist => $_->{artist} || '', album => $_->{album} || '', track_no => $_->{trackNum} || $i,
		duration_ms => (_isNum($_->{duration}) ? _jsRound($_->{duration} * 1000) : undef), year => $_->{year} || undef } } @$tracks ];
}
sub _jsRound { my $x = shift; POSIX::floor($x + 0.5) }

# One shared entry's album in this library ([index]), or undef: never a coin toss.
sub resolveEntry {
	my ($index, $entry) = @_;
	my $title = shareText(_field($entry, 'title'), TEXT_MAX);
	return undef unless length $title;
	my $album = shareText(_field($entry, 'album'), TEXT_MAX);
	my $artist = shareText(_field($entry, 'creator'), TEXT_MAX);
	return undef unless length $album;
	my $rec = Plugins::MallardHelper::Browse::findRecordByName($index, $album, $artist);
	my $key = length $artist ? Plugins::MallardHelper::Search::artistKey($artist) // '' : '';
	if (!$rec && length $key) {   # a credit listing several artists, where the share names one (a name of symbols alone has no key)
		my $nt = Plugins::MallardHelper::Search::normalize($album);
		my @byCredit = grep { my $r = $_; grep { ($_->{k} // '') eq $key } @{ Plugins::MallardHelper::Search::splitArtistNames($r->{subtitle} || '') } }
			grep { $_->{nTitle} eq $nt } @{ $index->{records} };
		$rec = $byCredit[0] if @byCredit == 1;
	}
	return undef unless $rec;
	return { offset => 0 + $rec->{offset}, title => $title, artist => $artist, album_title => $rec->{title}, album_subtitle => $rec->{subtitle},
		image_key => $rec->{image_key} || undef, track_no => shareInt(_field($entry, 'trackNum'), 1, 999) };
}

# POST /api/share/import's answer for a decoded share: what was found, and what wasn't (reported, never dropped).
sub importAnswer {
	my ($index, $doc) = @_;
	my $all = $doc->{playlist}{track};
	my (@resolved, @missing);
	for my $e (@$all[0 .. (@$all > TRACK_MAX ? TRACK_MAX : scalar @$all) - 1]) {
		my $hit = resolveEntry($index, $e);
		if ($hit) { push @resolved, $hit }
		else { push @missing, { title => shareText(_field($e, 'title'), 200), artist => shareText(_field($e, 'creator'), 200), album => shareText(_field($e, 'album'), 200) } }
	}
	return { ok => \1, name => (shareText($doc->{playlist}{title}, 200) || 'Shared playlist'), total => scalar @$all,
		truncated => (@$all > TRACK_MAX ? \1 : \0), resolved => \@resolved, missing => \@missing };
}

# A save's item's album ([recOf] by a NUMBER offset, as the server's Map is keyed).
sub _recOf { my ($recOf, $it) = @_; my $o = _field($it, 'offset'); _isNum($o) ? $recOf->($o) : undef }
sub _first500 { my $items = shift; [ @$items[0 .. (@$items > 500 ? 500 : scalar @$items) - 1] ] }

# The albums a save reads, each once, in order.
sub saveAlbums {
	my ($items, $recOf) = @_;
	my (@out, %seen);
	for my $it (@{ _first500($items) }) { my $rec = _recOf($recOf, $it) or next; push @out, $rec unless $seen{ $rec->{offset} }++ }
	return \@out;
}

# The tracks a save adds, each by its url, matched on its album by title; { picked, skipped }.
sub pickTracks {
	my ($items, $recOf, $tracksOf) = @_;
	my @picked; my $skipped = 0;
	for my $it (@{ _first500($items) }) {
		my $rec = _recOf($recOf, $it);
		if (!$rec) { $skipped++; next }
		my $t = _field($it, 'title');
		my $want = Plugins::MallardHelper::Search::normalize($t ? _jsStr($t) : '');
		my ($hit) = grep { Plugins::MallardHelper::Search::normalize($_->{title} || '') eq $want } @{ $tracksOf->($rec) };
		if ($hit && $hit->{url}) { push @picked, { title => $hit->{title}, url => $hit->{url} } } else { $skipped++ }
	}
	return { picked => \@picked, skipped => $skipped };
}

# For the parity test.
sub _prune { my $o = shift; sharePrune(map { ($_ => $o->{$_}) } sort keys %$o) }
sub _build { my ($meta, $entries) = @_; my $b = buildShareDoc($meta, $entries, '1.0', 'D'); $b }
sub _roundTrip { my $doc = shift; decodeSharePayload(encodeSharePayload($doc)) }
sub _decode { my $blob = shift; my $d = eval { decodeSharePayload($blob) }; $d ? { doc => $d } : { error => do { (my $m = $@) =~ s/\n$//; $m } } }
sub _ix { my $recs = shift; { records => $recs, shown => $recs, byOffset => { map { ($_->{offset} => $_) } @$recs } } }
sub _import { my ($recs, $doc) = @_; importAnswer(_ix($recs), $doc) }
sub _pick {
	my ($recs, $items, $tracks) = @_;
	my $ix = _ix($recs);
	my $recOf = sub { $ix->{byOffset}{ $_[0] } };
	return { albums => [ map { $_->{offset} } @{ saveAlbums($items, $recOf) } ], %{ pickTracks($items, $recOf, sub { $tracks->{ $_[0]{offset} } || [] }) } };
}

1;
