package Plugins::MallardHelper::ApiReviews;

# A PITCHFORK REVIEW CARD'S ALBUM IN THE LIBRARY, SERVED BY LYRION (bug-list item 70, Step 5): GET
# /mallard/api/pitchfork/review?url=&album=&artist= — a port of lib/reviewmatch.js. COMPLIANCE (UK law): the written
# review is never served — `review` is always null; the client links to pitchfork.com. Held to the server's by
# lib/plugin-parity-apps.test.js.

use strict;
# (Index.pm is called at run time: Api.pm loads it. Not `use`d, so the pure part loads without Lyrion.)
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Search;

sub routes { ('pitchfork/review' => \&_review) }

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }
sub _s { my $v = shift; Plugins::MallardHelper::JS::truthy($v) ? Plugins::MallardHelper::JS::str($v) : '' }   # String(v || "")

# A confident library match for a review's [album] and [artist], or undef: the search box's own search, its top three,
# the first whose title is the same or one a prefix of the other.
sub matchLibraryAlbum {
	my ($index, $album, $artist) = @_;
	return undef unless length($album // '') && $index && @{ $index->{records} };
	my $want = Plugins::MallardHelper::Search::normalize($album) // '';
	return undef unless length $want;
	for my $h (@{ Plugins::MallardHelper::Search::searchAlbums($index, (length($artist // '') ? "$artist " : '') . $album, 3) }) {
		my $got = Plugins::MallardHelper::Search::normalize($h->{title}) // '';
		next unless length $got;
		return { offset => $h->{offset}, title => $h->{title}, subtitle => $h->{subtitle}, image_key => $h->{image_key} }
			if $got eq $want || index($got, $want) == 0 || index($want, $got) == 0;
	}
	return undef;
}

# Why [url] isn't a Pitchfork album review's address, or undef when it is (as WHATWG's URL reads it: a scheme; for http(s)
# a host, lower-cased, without its user or port; the path up to its query).
sub reviewUrlProblem {
	my $url = _s(shift);
	my $WS = $Plugins::MallardHelper::JS::WS;
	$url =~ s/^$WS+|$WS+$//g;
	return 'Invalid url' unless $url =~ m{^([A-Za-z][A-Za-z0-9+.\-]*):(.*)\z}s;
	my ($scheme, $rest) = (lc $1, $2);
	my ($host, $path) = ('', '');
	if ($rest =~ m{^//([^/?#]*)([^?#]*)}) {   # an authority: userinfo and port off, the host lower-cased
		($host, $path) = ($1, $2);
		$host =~ s/^.*\@//s; $host =~ s/:[0-9]*\z//; $host = lc $host;
		$path = '/' if $path eq '' && $scheme =~ /^(?:https?|ftp|wss?)\z/;
	}
	return 'Invalid url' if $host eq '' && $scheme =~ /^(?:https?|ftp|wss?)\z/;   # a special scheme needs its host
	return $host ne 'pitchfork.com' || index($path, '/reviews/albums/') != 0 ? 'Not a Pitchfork album-review URL' : undef;
}

sub _review {
	my ($q, $done) = @_;
	my $problem = reviewUrlProblem(_q($q->{url}));
	return $done->(400, { error => $problem }) if $problem;
	my ($album, $artist) = (_s(_q($q->{album})), _s(_q($q->{artist})));
	Plugins::MallardHelper::Index::ready(sub { $done->(200, { review => undef, match => matchLibraryAlbum(shift, $album, $artist) }) });
}

# For the parity test.
sub _match { my ($records, $album, $artist) = @_; my $ix = Plugins::MallardHelper::Search::makeIndex(); Plugins::MallardHelper::Search::loadRecords($ix, $records); matchLibraryAlbum($ix, $album, $artist) }

1;
