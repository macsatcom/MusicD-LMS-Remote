package Plugins::MallardHelper::PitchforkList;

# PITCHFORK'S REVIEW LISTINGS, IN THE PLUGIN (bug-list item 70, Step 5): lib/pitchforklist.js's pure half — a listing
# page's review cards (its __PRELOADED_STATE__, braces matched), the RSS feed standing in for the Latest tab, the order
# (newest first, then by address), and the outside search's match. COMPLIANCE (UK law): score, Best New Music flag, cover
# and link only; the cards carry no review text. lib/plugin-parity-apps.test.js holds it to the server's. Change one,
# change both. A JavaScript object's keys are walked in name order here (Perl keeps none): only which of two cards with
# one address is kept could differ, and the order never does.

use strict;
use utf8;
use JSON::XS ();
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Pitchfork;

my $WS = $Plugins::MallardHelper::JS::WS;
my $W = $Plugins::MallardHelper::JS::W;
my $json = JSON::XS->new;   # the page is text already

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _isStr { my $v = shift; defined $v && !ref $v && !Plugins::MallardHelper::JS::isNum($v) }
sub _trim { Plugins::MallardHelper::JS::trim(shift) }
sub _strip { Plugins::MallardHelper::Pitchfork::_strip(@_) }
sub _first { my ($s) = @_; my @p = split /[?#]/, $s, -1; @p ? $p[0] : '' }   # String.split(/[?#]/)[0]

sub _unCdata { my $s = shift; return $s unless defined $s; $s = Plugins::MallardHelper::JS::str($s); $s =~ s/^$WS*<!\[CDATA\[//; $s =~ s/\]\]>$WS*\z//; _trim($s) }

# A review address's artist when the listing gave none: the album's slug off the end of "<artist>-<album>", title-cased.
sub artistFromReviewUrl {
	my ($url, $album) = @_;
	my ($slug) = (_t($url) ? Plugins::MallardHelper::JS::str($url) : '') =~ m{/reviews/albums/([^/?#]+)} or return undef;
	my $albumSlug = Plugins::MallardHelper::Pitchfork::slug(_t($album) ? $album : '');
	$slug = substr($slug, 0, length($slug) - length($albumSlug) - 1) if length $albumSlug && length($slug) > length($albumSlug) && substr($slug, -length($albumSlug) - 1) eq "-$albumSlug";
	my @w = grep { length } split /-/, $slug;
	return @w ? join(' ', map { ucfirst } @w) : undef;
}

# The album-reviews feed: [{ url, album, cover, date }].
sub parseRss {
	my $xml = shift;
	$xml = _t($xml) ? Plugins::MallardHelper::JS::str($xml) : '';
	my @out;
	while ($xml =~ /(<item(?![$W])[\s\S]*?<\/item>)/gi) {
		my $block = $1;
		my $pick = sub { my $re = shift; $block =~ $re ? _unCdata($1) : undef };
		my $link = $pick->(qr/<link>([\s\S]*?)<\/link>/i);
		next unless _t($link) && $link =~ m{/reviews/albums/};
		my $title = $pick->(qr/<title>([\s\S]*?)<\/title>/i);
		my $album = _trim(_strip(_t($title) ? $title : ''));
		my ($cover) = $block =~ /<media:thumbnail[^>]*(?<![$W])url=["']([^"']+)["']/i;
		my $date = $pick->(qr/<pubDate>([\s\S]*?)<\/pubDate>/i);
		push @out, { url => _first($link), album => $album, cover => $cover, date => $date } if length $album;
	}
	return \@out;
}

# window.__PRELOADED_STATE__ = {...}, braces matched outside strings; undef if none.
sub extractPreloadedState {
	my $html = shift;
	my $marker = index($html, '__PRELOADED_STATE__');
	return undef if $marker < 0;
	my $start = index($html, '{', $marker);
	return undef if $start < 0;
	my $depth = 0;
	pos($html) = $start;
	while (pos($html) < length $html) {
		if ($html =~ /\G[^"{}]+/gc) { next }
		if ($html =~ /\G"(?:[^"\\]|\\[\s\S])*"/gc) { next }
		if ($html =~ /\G\{/gc) { $depth++; next }
		if ($html =~ /\G\}/gc) { return substr($html, $start, pos($html) - $start) if --$depth == 0; next }
		return undef;   # a string that never ends
	}
	return undef;
}

sub _cover {
	my $n = shift;
	my $s = ref $n->{image} eq 'HASH' ? $n->{image}{sources} : undef;
	return undef unless ref $s eq 'HASH';
	for my $k (qw(lg xxl md sm)) { my $u = ref $s->{$k} eq 'HASH' ? $s->{$k}{url} : undef; return $u if _t($u) }
	return undef;
}

# parseFloat(v), or undef for NaN.
sub _parseFloat {
	my $v = shift;
	return 0 + $v if Plugins::MallardHelper::JS::isNum($v);
	return undef if ref $v || !defined $v;
	(my $s = $v) =~ s/^$WS+//;
	return $s =~ /^([+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?)/ ? 0 + $1 : undef;
}

# The review cards anywhere in the state: contentType "review", a rating, an address; one per address.
sub collectReviewItems {
	my $state = shift;
	my (@out, %seen);
	my @stack = ($state);
	my $guard = 0;
	while (@stack && $guard++ < 500000) {
		my $n = pop @stack;
		next unless ref $n eq 'HASH' || ref $n eq 'ARRAY';
		if (ref $n eq 'ARRAY') { push @stack, grep { ref $_ eq 'HASH' || ref $_ eq 'ARRAY' } @$n; next }
		if (_isStr($n->{contentType}) && $n->{contentType} eq 'review' && _t($n->{ratingValue}) && _isStr($n->{url})) {
			my $full = _first($n->{url} =~ /^http/ ? $n->{url} : "https://pitchfork.com$n->{url}");
			unless ($seen{$full}++) {
				my $album = _isStr($n->{dangerousHed}) ? _trim(_strip($n->{dangerousHed})) : '';
				if (!length $album && ref $n->{source} eq 'HASH' && _isStr($n->{source}{hed})) { ($album = $n->{source}{hed}) =~ s/\*//g; $album = _trim($album) }
				my $artist = ref $n->{subHed} eq 'HASH' && _isStr($n->{subHed}{name}) ? _trim($n->{subHed}{name}) : undef;
				my $rv = $n->{ratingValue};
				my $sc = ref $rv eq 'HASH' ? $rv->{score} : undef;
				my $score = defined $sc && !(_isStr($sc) && $sc eq '') ? _parseFloat($sc) : undef;
				my $bnm = ref $rv eq 'HASH' && (_t($rv->{isBestNewMusic}) || _t($rv->{isBestNewReissue})) ? 1 : 0;
				push @out, { url => $full, album => $album, artist => $artist, score => $score, isBestNewMusic => $bnm, cover => _cover($n), date => (_t($n->{pubDate}) ? $n->{pubDate} : undef) };
			}
		}
		push @stack, grep { ref $_ eq 'HASH' || ref $_ eq 'ARRAY' } map { $n->{$_} } sort keys %$n;
	}
	return \@out;
}

# A listing page's cards, or [] (no state, or it won't parse).
sub listingItems { my $raw = extractPreloadedState(Plugins::MallardHelper::JS::str(_t($_[0]) ? $_[0] : '')); return [] unless defined $raw; my $s = eval { $json->decode($raw) }; defined $s ? collectReviewItems($s) : [] }

sub _out {
	my $x = shift;
	{ url => $x->{url}, album => (_t($x->{album}) ? $x->{album} : ''), artist => (_t($x->{artist}) ? $x->{artist} : undef), cover => (_t($x->{cover}) ? $x->{cover} : undef),
	  score => $x->{score}, isBestNewMusic => (_t($x->{isBestNewMusic}) ? \1 : \0), date => (_t($x->{date}) ? $x->{date} : undef) }
}
sub _s { my $v = shift; _t($v) ? Plugins::MallardHelper::JS::str($v) : '' }

# The tab from a listing's cards: newest first (as text), then by address.
sub fromListing { [ sort { _s($b->{date}) cmp _s($a->{date}) || Plugins::MallardHelper::JS::str($a->{url}) cmp Plugins::MallardHelper::JS::str($b->{url}) } grep { length $_->{album} } map { _out($_) } @{ shift() } ] }
# The Latest tab from the feed.
sub fromRss { [ grep { length $_->{album} } map { _out({ url => $_->{url}, album => $_->{album}, artist => artistFromReviewUrl($_->{url}, $_->{album}), cover => $_->{cover}, date => $_->{date} }) } @{ shift() } ] }

# Both tabs' items matching [q] (album or artist contains it), each address once, at most [limit].
sub matchReviews {
	my ($latest, $best, $q, $limit) = @_;
	my $nq = Plugins::MallardHelper::Pitchfork::normalize($q);
	return [] unless length $nq;
	my (%seen, @out);
	for my $it (@$latest, @$best) {
		next if $seen{ $it->{url} }++;
		next unless index(Plugins::MallardHelper::Pitchfork::normalize($it->{album}), $nq) >= 0 || index(Plugins::MallardHelper::Pitchfork::normalize($it->{artist}), $nq) >= 0;
		push @out, $it;
		last if @out >= $limit;
	}
	return \@out;
}

# For the parity test: a page's tab, the feed's tab.
sub _tab { fromListing(listingItems(shift)) }
sub _rss { fromRss(parseRss(shift)) }

1;
