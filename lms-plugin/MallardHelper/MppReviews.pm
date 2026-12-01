package Plugins::MallardHelper::MppReviews;

# THE MPP'S HOOKS FOR PITCHFORK REVIEWS AND LISTENBRAINZ FRESH RELEASES, IN THE PLUGIN (bug-list item 70, Step 3): ports
# of the hook halves of lib/pitchforkreviews.js (a review row cut to its first line: "Album" over "Artist · 8.4" — the
# ONLY thing read from the second line is the score at its very start; the review text never leaves) and of
# lib/listenbrainzfresh.js (releases as the album grid, its headers as folders, its tiles named by picture).
# lib/plugin-parity.test.js holds them to the server's. Change one, change both.

use strict;
use utf8;
use Encode ();
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::MppLater;

use constant WHOLE => 500;
my $WS = $Plugins::MallardHelper::JS::WS;
my $DOT = qr/[^\n\r\x{2028}\x{2029}]/;   # JavaScript's . (no line terminators)
my $SCORE = qr/^$WS*\p{L}{2,20} ([0-9]{1,2}\.[0-9])\/10(?=$WS*(?:\x{b7}|-|\z))/;
my $LBF_ICON = qr{plugins/ListenBrainzFreshReleases/html/images/ListenBrainzFreshReleasesIcon}i;
my @TILES = ([qr/menu-new-releases\./i, 'For You'], [qr/menu-playlists\./i, 'Playlists'], [qr/menu-all-releases\./i, 'All Releases']);

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _s { Plugins::MallardHelper::JS::str(@_) }
sub _type { Plugins::MallardHelper::MppLater::_type(@_) }
sub _text { Plugins::MallardHelper::MppLater::_text(@_) }
sub _loop { Plugins::MallardHelper::MppLater::_loop(@_) }
sub _isItems { Plugins::MallardHelper::MppLater::_isItems(@_) }
sub _trim { Plugins::MallardHelper::JS::trim(@_) }

# --- Pitchfork Reviews ---

sub score { my $m = $_[0] =~ $SCORE; $m ? $1 : undef }

sub favUrl {
	my $it = shift;
	return '' unless ref $it eq 'HASH';
	my $v = ref $it->{presetParams} eq 'HASH' && _t($it->{presetParams}{favorites_url}) ? $it->{presetParams}{favorites_url} : $it->{favorites_url};
	return _t($v) ? _s($v) : '';
}

# URLSearchParams(query).get(name): the first, "+" a space, %XX decoded (a stray % kept, bad UTF-8 as U+FFFD).
sub _qsGet {
	my ($query, $name) = @_;
	for my $pair (split /&/, $query) {
		next unless length $pair;
		my ($k, $v) = split /=/, $pair, 2;
		$v //= '';
		for ($k, $v) { tr/+/ /; my $b = Encode::encode('UTF-8', $_); $b =~ s/%([0-9a-fA-F]{2})/chr(hex $1)/ge; $_ = Encode::decode('UTF-8', $b) }
		return $v if $k eq $name;
	}
	return undef;
}

sub favNames {
	my $url = shift;
	my $q = index($url, '?');
	return undef if $q < 0;
	my $query = substr($url, $q + 1);
	my ($artist, $title) = map { _trim(_qsGet($query, $_) // '') } 'a', 'al';
	return length $artist && length $title ? { artist => $artist, title => $title } : undef;
}

sub reviewNames {
	my ($first, $artist) = @_;
	my ($rank, $rest) = $first =~ /^([0-9]{1,3})\.$WS+($DOT*)\z/ ? ($1, $2) : (undef, $first);
	if (length $artist && index($rest, "$artist - ") == 0) { return { rank => $rank, artist => $artist, album => _trim(substr($rest, length($artist) + 3)) } }
	my $at = index($rest, ' - ');
	return $at > 0 ? { rank => $rank, artist => _trim(substr($rest, 0, $at)), album => _trim(substr($rest, $at + 3)) } : undef;
}

sub asReview {
	my $it = shift;
	return $it unless _type($it) eq 'playlist' || _type($it) eq 'link';
	my ($first, $second) = split /\n/, _text($it), 3;
	my $fav = favNames(favUrl($it));
	my $n = reviewNames($first // '', $fav ? $fav->{artist} : '');
	return $it if !$n || !defined $second;   # a folder, a toggle: one line
	my $s = score($second);
	my $out = { %$it, text => $first, mpp_title => (defined $n->{rank} ? "$n->{rank}. " : '') . $n->{album}, mpp_subtitle => $n->{artist} . (defined $s ? " \x{b7} $s" : '') };
	delete @$out{qw(name line1 line2 title)};
	return $out;
}

sub pfPages {
	my ($tag, $act) = @_;
	return undef unless $tag eq 'pitchforkreviews' && _isItems($act);
	return { send => $act, start => 0, count => WHOLE, after => sub {
		my $r = shift;
		my @items = map { asReview($_) } grep { ref $_ eq 'HASH' && _type($_) ne 'text' && _s($_->{style} // '') ne 'itemNoAction' } @{ _loop($r) };
		my $reviews = grep { _t($_->{mpp_title}) } @items;
		return { %{ ref $r eq 'HASH' ? $r : {} }, item_loop => \@items, count => 0 + @items, offset => 0, ($reviews >= 2 ? (mpp_layout => 'albums') : ()) };
	} };
}

sub _byExt { Plugins::MallardHelper::MppLater::_byExt(@_) }

sub pfAlbumFinder {
	my ($records, $byName) = @_;
	return sub {
		my ($tag, $item) = @_;
		return undef unless $tag eq 'pitchforkreviews' && (_type($item) eq 'playlist' || _type($item) eq 'link');
		my $ext = _t($item->{extid}) ? _s($item->{extid}) : '';
		if ($ext =~ /:album:./) { my $r = _byExt($records, Plugins::MallardHelper::MppLater::extids($ext)); return $r if $r }
		my $fav = favNames(favUrl($item));
		if ($fav) { my $r = $byName->($fav->{title}, $fav->{artist}); return $r if $r }
		my $n = reviewNames((split /\n/, (_t($item->{text}) ? _s($item->{text}) : ''), 2)[0] // '', $fav ? $fav->{artist} : '') or return undef;
		return $byName->($n->{album}, $n->{artist});
	};
}

# --- ListenBrainz Fresh Releases ---

sub _pic { my $it = shift; ref $it eq 'HASH' ? _s(_t($it->{image}) ? $it->{image} : _t($it->{icon}) ? $it->{icon} : _t($it->{'icon-id'}) ? $it->{'icon-id'} : '') : '' }
sub _label { _trim((split /\n/, _text(shift), 2)[0] // '') }

sub releaseNames {
	my $it = shift;
	return undef unless _type($it) eq 'link' || _type($it) eq 'text';
	my ($first, $second) = split /\n/, _text($it), 3;
	my $f = _trim($first // '');
	return undef unless defined $second && $f =~ /^($DOT+?) \x{2013} ($DOT+?)(?: \(([0-9]{4})\))?\z/;
	my ($artist, $album, $year) = ($1, $2, $3);
	(my $type = (split / \x{b7} /, $second, 2)[0] // '') =~ s/$WS*\x{2605}+$WS*\z//;
	return { artist => _trim($artist), album => _trim($album), year => (defined $year ? 0 + $year : undef), type => _trim($type) };
}

sub asRelease {
	my $it = shift;
	my $n = releaseNames($it) or return $it;
	my ($primary, @rest) = grep { length } map { _trim($_) } split m{ / }, $n->{type}, -1;
	my $kind = ($primary // '') =~ /^album\z/i ? join(' / ', @rest) : ($primary // '');
	my $out = { %$it, mpp_title => $n->{album}, mpp_subtitle => $n->{artist} . (length $kind ? " \x{b7} $kind" : '') };
	if (_pic($it) =~ $LBF_ICON) { delete @$out{ 'image', 'icon', 'icon-id' } }
	return $out;
}

sub _lbfHeader {
	my $it = shift;
	return 0 unless ref $it eq 'HASH' && (_type($it) eq 'text' || _type($it) eq 'header');
	return 0 if ref $it->{actions} eq 'HASH' && _t($it->{actions}{go});
	return _pic($it) =~ $LBF_ICON ? 1 : 0;
}

sub asTile {
	my $it = shift;
	my ($t) = grep { _pic($it) =~ $_->[0] } @TILES;
	return $it unless $t && _type($it) eq 'link';
	my $span = join " \x{b7} ", split /\n/, _text($it), -1;
	return { %$it, mpp_title => $t->[1], mpp_subtitle => (length $span ? $span : undef) };
}

# JavaScript's items.slice(start, start + count).
sub _slice {
	my ($items, $start, $count) = @_;
	my $n = @$items;
	my $norm = sub { my $x = Plugins::MallardHelper::JS::num(shift); $x = 0 unless defined $x && $x == $x; $x = int($x); $x < 0 ? ($n + $x < 0 ? 0 : $n + $x) : ($x > $n ? $n : $x) };
	my ($s, $e) = ($norm->($start), $norm->(Plugins::MallardHelper::JS::num($start) + Plugins::MallardHelper::JS::num($count)));
	return $s < $e ? [ @$items[$s .. $e - 1] ] : [];
}

sub lbfPages {
	my ($tag, $act, $start, $count) = @_;
	return undef unless $tag eq 'listenbrainzfreshreleases' && _isItems($act);
	my $params = ref $act->{params} eq 'HASH' ? $act->{params} : {};
	my $sections = sub { Plugins::MallardHelper::MppLater::sectionsOf(_loop(shift), \&_lbfHeader) };
	if (exists $params->{mpp_section}) {   # a folder: the top menu read again, only its own section kept
		my $n = Plugins::MallardHelper::MppLater::_section($params->{mpp_section});
		my %rest = %$params; delete $rest{mpp_section};
		return { send => { %$act, params => \%rest }, start => 0, count => WHOLE, after => sub {
			my $r = shift;
			my $sec = $n >= 0 ? $sections->($r)->{sections}[$n] : undef;
			my @rows = map { asTile($_) } @{ $sec ? $sec->{rows} : [] };
			return { %{ ref $r eq 'HASH' ? $r : {} }, item_loop => \@rows, count => 0 + @rows, offset => 0, window => { %{ Plugins::MallardHelper::MppLater::_win($r) }, text => ($sec ? _label($sec->{head}) : '') } };
		} };
	}
	my $top = !exists $params->{item_id} && !grep { /^lbf_/ } keys %$params;
	return { send => $act, start => 0, count => WHOLE, after => sub {
		my $r = shift;
		my $base = ref $r eq 'HASH' ? $r : {};
		my $items = _loop($r);
		if ($top) {   # each header (Created for You, All Releases, People You Follow, Settings) a folder of its rows
			my $s = $sections->($r);
			my $i = -1;
			my @loop = ((map { asTile($_) } @{ $s->{before} }), map { $i++; +{ text => _label($_->{head}), type => 'link', image => _pic($_->{head}),
				actions => { go => { cmd => $act->{cmd}, params => { %$params, mpp_section => $i } } } } } @{ $s->{sections} });
			return { %$base, item_loop => \@loop, count => 0 + @loop, offset => 0 };
		}
		my $releases = grep { releaseNames($_) } @$items;
		return { %$base, item_loop => _slice($items, $start, $count), count => 0 + @$items, offset => $start } if $releases < 2;   # a release's own page, a picker
		my @kept = map { asRelease($_) } grep { ref $_ eq 'HASH' && (releaseNames($_) || _type($_) ne 'text') } @$items;
		return { %$base, item_loop => \@kept, count => 0 + @kept, offset => 0, mpp_layout => 'albums' };
	} };
}

sub lbfAlbumFinder {
	my ($records, $byName) = @_;
	return sub {
		my ($tag, $item) = @_;
		return undef unless $tag eq 'listenbrainzfreshreleases';
		my $n = releaseNames($item) or return undef;
		if (_pic($item) =~ m{/release/([0-9a-fA-F-]{36})/}) {
			my $id = lc $1;
			my ($r) = grep { _t($_->{mbid}) && lc(_s($_->{mbid})) eq $id } @{ $records->() };
			return $r if $r;
		}
		return $byName->($n->{album}, $n->{artist});
	};
}

1;
