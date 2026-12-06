package Plugins::MallardHelper::Rows;

# LYRION'S ALBUM ROWS AS THE LIBRARY'S RECORDS, IN THE PLUGIN (bug-list item 70, Step 3): ports of lib/lms.js albumRecord
# (with coverKey: a real cover id, else an absolute artwork address as "url-<base64url>", never a streaming track's
# negative pseudo-id nor a relative path that would resolve to a placeholder) and of index.js's fact stamping (added time,
# the first track's format and genre, the quality badge — lib/helperfacts.js's shape). lib/plugin-parity.test.js holds
# them to the server's. Change one, change both.

use strict;
use utf8;
use Encode ();
use MIME::Base64 ();
use Plugins::MallardHelper::Albums;
use Plugins::MallardHelper::AlbumGenres;

sub _num { my $v = shift; return (defined $v && $v ne '' && $v =~ /^\s*-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?\s*$/i) ? $v + 0 : undef }

sub isRemotePseudoCoverId { my $id = shift; return defined $id && "$id" =~ /^-\d+$/ }

# LMS's own image proxy unwrapped: "/imageproxy/<encoded absolute url>/image.jpg" → the absolute url.
sub unwrapImageProxy {
	my $s = defined $_[0] ? "$_[0]" : '';
	return $s unless $s =~ m{^/?imageproxy/([^/]+)/image}i;
	my $enc = $1;
	(my $bytes = $enc) =~ s/%([0-9A-Fa-f]{2})/chr(hex($1))/ge;
	return $s if $enc =~ /%(?![0-9A-Fa-f]{2})/;   # malformed: decodeURIComponent throws, the original is kept
	my $u = eval { Encode::decode('UTF-8', $bytes, Encode::FB_CROAK()) };
	return defined $u && $u =~ m{^https?://}i ? $u : $s;
}

sub coverKey {
	my $row = shift;
	my $raw = $row->{coverid} || $row->{artwork_track_id};
	return "$raw" if defined $raw && length "$raw" && !isRemotePseudoCoverId($raw);
	if (my $u = $row->{artwork_url}) {
		my $abs = unwrapImageProxy($u);
		if ($abs =~ m{^https?://}i) {
			(my $b = MIME::Base64::encode_base64(Encode::encode('UTF-8', $abs), '')) =~ tr{+/}{-_};
			$b =~ s/=+$//;
			return "url-$b";
		}
	}
	return undef;
}

sub albumSource {
	my $row = shift;
	my $e = lc('' . ($row->{extid} || $row->{url} || ''));
	return 'qobuz' if index($e, 'qobuz') >= 0;
	return 'tidal' if $e =~ /^(?:tidal|wimp):/ || index($e, 'tidal') >= 0;
	return 'spotify' if $e =~ /^spotify:/;
	return $1 if $e =~ /^music247e:(yousee|telmore):/;
	return undef;
}

sub albumGenre {
	my $row = shift;
	my $raw = $row->{genre} || $row->{genres} || $row->{genre_name} || '';
	my ($first) = split /[;,]/, "$raw";
	$first //= ''; $first =~ s/^\s+|\s+$//g;
	return length $first ? $first : undef;
}

# An `albums` row as the library's record, [offset] its place in the whole list sorted by album (Offsets.pm then keeps an album's own).
sub albumRecord {
	my ($row, $offset) = @_;
	return {
		id => '' . $row->{id}, offset => $offset, title => $row->{album} || '', subtitle => $row->{artist} || $row->{albumartist} || '',
		year => _num($row->{year}), coverId => coverKey($row), source => albumSource($row), extid => $row->{extid} || undef,
		mbid => $row->{musicbrainz_id} || undef, genre => albumGenre($row), favUrl => $row->{favorites_url} || undef,
		artistId => defined $row->{artist_id} ? '' . $row->{artist_id} : undef,
		kinds => Plugins::MallardHelper::Albums::kindsOf($row->{release_type}, $row->{compilation}),
	};
}

# Each record's facts ([facts]: Lyrion album id → `mallard albums` facts) stamped on, as index.js stampAddedTimes and
# stampAlbumFormats do: the added time; its genres (AlbumGenres.pm stamp); the format and its badge when it has one.
sub stampFacts {
	my ($records, $facts) = @_;
	for my $rec (@$records) {
		my $f = $facts->{ $rec->{id} } or next;
		$rec->{addedAt} = $f->{added} + 0 if defined $f->{added};
		Plugins::MallardHelper::AlbumGenres::stamp($rec, sub { $facts->{ $_[0] } });   # every genre, a merged set's parts too
		next unless $f->{type} || $f->{samplerate};
		my $fmt = { type => $f->{type} || undef, bitrate => $f->{bitrate} || undef, rate => _num($f->{samplerate}), bits => _num($f->{samplesize}) };
		my $q = Plugins::MallardHelper::Albums::albumQualityLabel($fmt) or next;
		$rec->{quality} = $q;
		$rec->{hires} = Plugins::MallardHelper::Albums::albumIsHiRes($fmt) ? 1 : 0;   # plain 1/0: a reference is always true
		$rec->{fmtType} = $fmt->{type} ? lc $fmt->{type} : undef;
		$rec->{fmtRate} = $fmt->{rate} ? 0 + $fmt->{rate} : undef;   # 0 +: the label above wrote them as text (JSON::XS would quote them)
		$rec->{fmtBits} = $fmt->{bits} ? 0 + $fmt->{bits} : undef;
		$rec->{fmtChans} = $f->{channels} ? 0 + $f->{channels} : undef;   # the Channels facet, the Shelf's Multichannel (item 84)
	}
	return $records;
}

1;
