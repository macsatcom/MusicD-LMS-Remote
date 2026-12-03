package Plugins::MallardHelper::QobuzMenu;

# WHAT THE QOBUZ PLUGIN'S MENUS SAY, IN THE PLUGIN (bug-list item 70, Step 3): a port of lib/qobuzmenu.js — the Qobuz plugin
# has no search, favourite or album verb of its own, so everything is read from its XMLBrowser menus and replayed from
# their actions: the search node and its "New search" input, the albums category ("Releases"), album rows ("Album\nArtist
# (Year)"), an album's tracks and its favourite row, the favourites node. lib/plugin-parity-apps.test.js holds it to the
# server's. Change one, change both. The Qobuz plugin itself is never touched.

use strict;
use Plugins::MallardHelper::Search;
use utf8;
use Plugins::MallardHelper::Albums;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Fold;

my $FAV_RE = qr/favou?rite/i;
my $REMOVE_RE = qr/remove|delete|unfavou?rite/i;
my $WS = $Plugins::MallardHelper::JS::WS;

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _s { Plugins::MallardHelper::JS::str(@_) }
sub _h { my $v = shift; ref $v eq 'HASH' ? $v : {} }
sub _loop { my $r = shift; ref $r eq 'HASH' && ref $r->{item_loop} eq 'ARRAY' ? $r->{item_loop} : [] }
sub _first { for (@_) { return $_ if _t($_) } return undef }   # a || b || …

# A number, or undef.
sub num { my $v = shift; return undef if !defined $v || (!ref $v && do { my $c = $v; $c eq '' }); my $n = Plugins::MallardHelper::JS::num($v); defined $n && $n == $n && abs($n) != 9**9**9 ? $n : undef }

# One row's runnable action: the row's own, else the base's, its params (its [itemsParams] when named) over the action's.
sub menuAction {
	my ($base, $item, $which) = @_;
	my $a = _first(_h(_h($item)->{actions})->{$which}, _h(_h($base)->{actions})->{$which});
	return undef unless ref $a eq 'HASH' && ref $a->{cmd} eq 'ARRAY';
	my $ip = _t($a->{itemsParams}) && _t($item->{ $a->{itemsParams} }) ? $item->{ $a->{itemsParams} } : $item->{params};
	my %params = (%{ _h($a->{params}) }, %{ _h($ip) });
	delete @params{qw(isContextMenu touchToPlay)};   # per-row menu hints, never wanted in a replayed play/add/go
	return { cmd => $a->{cmd}, params => \%params };
}

sub qLabel { my $it = shift; _s(_first(ref $it eq 'HASH' ? (map { $it->{$_} } qw(text name title line1)) : ()) // '') }

sub qobuzTitleArtist {
	my $it = shift;
	return { title => (_t($it->{line1}) ? $it->{line1} : ''), artist => (_t($it->{line2}) ? $it->{line2} : '') } if defined $it->{line1} || defined $it->{line2};
	my $line = qLabel($it);
	if (index($line, "\n") >= 0) { my @p = split /\n/, $line, -1; return { title => Plugins::MallardHelper::JS::trim($p[0]), artist => Plugins::MallardHelper::JS::trim($p[1] // '') } }
	my @p = split /$WS+[\x{2013}-]$WS+/, $line, -1;
	return @p > 1 ? { title => join(' - ', @p[1 .. $#p]), artist => $p[0] } : { title => $line, artist => '' };
}

sub isAlbumRow {
	my $it = shift;
	return 0 unless ref $it eq 'HASH';
	my $type = _s($it->{type} // '');
	my $a = _h($it->{actions});
	return $type eq 'playlist' || $type eq 'audio' || _t($a->{play}) || _t($a->{add}) || defined $it->{play_index} ? 1 : 0;
}

sub britishise { (my $s = _s(_t($_[0]) ? $_[0] : '')) =~ s/Favorite/Favourite/g; $s =~ s/Color/Colour/g; $s }

sub qobuzNotice {
	my $r = shift;
	my $ta = ref $r eq 'HASH' && ref $r->{window} eq 'HASH' ? $r->{window}{textarea} : undef;
	return _s($ta) if _t($ta) && _s($ta) =~ /re-?authenticat|remove and add|expired|password/i;
	my $items = _loop($r);
	return "Qobuz needs re-authentication. In LMS: Settings \x{2192} Advanced \x{2192} Qobuz \x{2014} remove and re-add your account."
		if @$items && !grep { !(ref $_ eq 'HASH' && (_s($_->{type} // '') eq 'search' || _t($_->{input}))) } @$items;
	return undef;
}

sub isAlbumCategory {
	my $it = shift;
	return 0 if isAlbumRow($it);
	my $l = qLabel($it);
	return ($l =~ /(?<![A-Za-z0-9_])(?:album|release)/i || _s(ref $it eq 'HASH' && _t($it->{icon}) ? $it->{icon} : '') =~ /albums\.png/i) && $l !~ /artist|song|track|playlist/i ? 1 : 0;
}

sub qobuzItemId {
	my ($base, $it) = @_;
	my $go = menuAction($base, $it, 'go');
	return _s($go->{params}{item_id}) if $go && defined $go->{params}{item_id};
	return ref $it eq 'HASH' && defined $it->{id} ? _s($it->{id}) : undef;
}

sub searchNodeId {
	my $r = shift;
	my ($node) = grep { _s($_->{type} // '') eq 'search' || qLabel($_) =~ /search/i } grep { ref $_ eq 'HASH' } @{ _loop($r) };
	return $node ? qobuzItemId($r->{base}, $node) : undef;
}

sub searchRun {
	my ($r, $term) = @_;
	my $base = ref $r eq 'HASH' ? $r->{base} : undef;
	my ($input) = grep { my $go = menuAction($base, $_, 'go'); $go && defined $go->{params}{search} && !ref $go->{params}{search}
		&& !Plugins::MallardHelper::JS::isNum($go->{params}{search}) && $go->{params}{search} =~ /TAGGEDINPUT/i } grep { ref $_ eq 'HASH' } @{ _loop($r) };
	return undef unless $input;
	my $go = menuAction($base, $input, 'go');
	my %params = (%{ $go->{params} }, search => $term);
	delete $params{menu};   # re-added as menu:1
	return { cmd => $go->{cmd}, params => \%params };
}

sub albumsCategoryId {
	my $r = shift;
	my $items = _loop($r);
	return undef if !@$items || grep { isAlbumRow($_) } @$items;
	my ($cat) = grep { isAlbumCategory($_) } @$items;
	return $cat ? qobuzItemId($r->{base}, $cat) : undef;
}

sub _image { my $it = shift; _first(map { $it->{$_} } qw(image icon artwork_url)) }   # map, never a slice: a slice passed to a sub CREATES the missing keys

sub searchAlbums {
	my $r = shift;
	my $base = ref $r eq 'HASH' ? $r->{base} : undef;
	return [ grep { $_->{play} } map { my $ta = qobuzTitleArtist($_);
		+{ title => $ta->{title}, artist => $ta->{artist}, image => _image($_), play => menuAction($base, $_, 'play'), add => menuAction($base, $_, 'add'), favItemId => qobuzItemId($base, $_) } }
		grep { isAlbumRow($_) } @{ _loop($r) } ];
}

sub browseShape {
	my ($r, $start) = @_;
	my $base = ref $r eq 'HASH' ? $r->{base} : undef;
	my @items = grep { $_ } map {
		my $it = $_;
		my $type = ref $it eq 'HASH' ? _s($it->{type} // '') : '';
		ref $it ne 'HASH' || $type eq 'search' || _t($it->{input}) ? undef : do {
			my $isNode = _s($it->{addAction} // '') eq 'go' || $type eq 'link';
			my $play = menuAction($base, $it, 'play');
			if (!$isNode && ($type eq 'playlist' || $type eq 'audio' || $type eq 'track') && $play) {
				my $ta = qobuzTitleArtist($it);
				+{ kind => 'album', title => $ta->{title}, artist => $ta->{artist}, image => _image($it), play => $play, add => menuAction($base, $it, 'add'), favItemId => qobuzItemId($base, $it) };
			}
			else { my $id = qobuzItemId($base, $it); defined $id ? +{ kind => 'node', item_id => $id, title => britishise(qLabel($it)), icon => (_t($it->{icon}) ? $it->{icon} : undef) } : undef }
		};
	} @{ _loop($r) };
	my $count = num(ref $r eq 'HASH' ? $r->{count} : undef);
	return { title => britishise(ref $r eq 'HASH' ? $r->{title} : undef), total => ($count || 0 + @items), start => $start, items => \@items, notice => qobuzNotice($r) };
}

sub albumTracks {
	my $r = shift;
	my $base = ref $r eq 'HASH' ? $r->{base} : undef;
	my @rows = grep { ref $_ eq 'HASH' } @{ _loop($r) };
	my ($favRow) = grep { qLabel($_) =~ $FAV_RE } @rows;
	my $isTrack = sub {
		my $it = shift;
		my $type = _s($it->{type} // '');
		return 0 if _s($it->{addAction} // '') eq 'go' || $type eq 'link' || $type eq 'text';
		return 0 if _s($it->{action} // '') eq 'none' || _s($it->{style} // '') eq 'itemNoAction';
		return 0 if _t($it->{input}) || $type eq 'search';
		return 0 if qLabel($it) =~ $FAV_RE;
		return menuAction($base, $it, 'play') ? 1 : 0;
	};
	my @tracks = grep { $_->{play} } map {
		my $label = qLabel($_);
		my ($first, $second) = split /\n/, $label, -1;
		my $title = Plugins::MallardHelper::JS::trim($first // '');
		my $d = num($_->{duration});
		+{ title => (length $title ? $title : $label), artist => Plugins::MallardHelper::JS::trim((split / - /, $second // '', 2)[0] // ''), duration => ($d || undef),
			play => menuAction($base, $_, 'play'), add => menuAction($base, $_, 'add') };
	} grep { $isTrack->($_) } @rows;
	return { favorite => ($favRow ? (qLabel($favRow) =~ $REMOVE_RE ? \1 : \0) : undef), tracks => \@tracks, notice => qobuzNotice($r) };
}

sub favouriteRow {
	my $r = shift;
	my $base = ref $r eq 'HASH' ? $r->{base} : undef;
	my ($fav) = grep { ref $_ eq 'HASH' && qLabel($_) =~ $FAV_RE } @{ _loop($r) };
	return undef unless $fav;
	return { isFav => (qLabel($fav) =~ $REMOVE_RE ? \1 : \0), act => (menuAction($base, $fav, 'go') || menuAction($base, $fav, 'do') || menuAction($base, $fav, 'play')) };
}

sub favouritesNodeId {
	my $root = shift;
	my ($node) = grep { ref $_ eq 'HASH' && qLabel($_) =~ $FAV_RE && qLabel($_) !~ /playlist|track|artist/i } @{ _loop($root) };
	return $node ? qobuzItemId($root->{base}, $node) : undef;
}

sub favouriteAlbums {
	my ($base, $items) = @_;
	return [ grep { _t($_->{title}) && _t($_->{itemId}) } map { my $ta = qobuzTitleArtist($_); +{ title => $ta->{title}, artist => $ta->{artist}, itemId => qobuzItemId($base, $_) } } grep { isAlbumRow($_) } @$items ];
}

sub paramArgs { my $p = shift; [ map { "$_:" . _s($p->{$_}) } sort keys %{ _h($p) } ] }   # (Lyrion reads tagged words in any order)

# A favourite's key: title (its " (Hi-Res)", " [E]" marks off) and artist, lower case, a trailing year off, words only
# (index.js qobuzFavKey; favourite rows carry no id).
sub favKey {
	my ($title, $artist) = @_;
	# accents off (item 139: a Smart Pick's "Emilíana Torrini" is Qobuz's "Emiliana Torrini"), as lib/qobuzmenu.js favKey
	my $norm = sub { (my $s = lc _s(_t($_[0]) ? $_[0] : '')) =~ s/$WS*\([0-9]{4}\)$WS*\z//; $s = Plugins::MallardHelper::Fold::nfkd($s);
		$s =~ s/[\x{0300}-\x{036f}]//g; $s =~ s/[^a-z0-9]+/ /g; Plugins::MallardHelper::JS::trim($s) };
	return $norm->(Plugins::MallardHelper::Albums::bareTitle($title)) . '|' . $norm->($artist);
}

# A Qobuz row's year, and the library's album when it has it (lib/qobuzlibrary.js inLibrary; [byName]: findRecordByName).
sub inLibrary {
	my ($title, $artistLine, $byName) = @_;
	my $line = _s(_t($artistLine) ? $artistLine : '');
	my $year = $line =~ /$WS*\(([0-9]{4})\)$WS*\z/ ? 0 + $1 : undef;
	(my $artist = $line) =~ s/$WS*\([0-9]{4}\)$WS*\z//;
	my $rec = _t($title) ? $byName->(Plugins::MallardHelper::Albums::bareTitle($title), Plugins::MallardHelper::JS::trim($artist)) : undef;
	return { year => $year } unless $rec && defined $rec->{offset} && Plugins::MallardHelper::JS::isNum($rec->{offset}) && $rec->{offset} == int($rec->{offset});
	return { year => $year, album_offset => 0 + $rec->{offset}, album => { offset => 0 + $rec->{offset}, title => (_t($rec->{title}) ? $rec->{title} : ''), subtitle => (_t($rec->{subtitle}) ? $rec->{subtitle} : ''), image_key => (_t($rec->{image_key}) ? $rec->{image_key} : undef) } };
}

# For the parity test: inLibrary over [records].
sub _inLibrary { my ($records, $title, $line) = @_; require Plugins::MallardHelper::Browse; my $ix = Plugins::MallardHelper::Browse::_index($records); inLibrary($title, $line, sub { Plugins::MallardHelper::Browse::findAlbumByName($ix, @_) }) }

# The first of [records] whose title and artist make Qobuz favourite key [want], or undef: through a table built once per
# list (a Smart Pick's card asked this of every album, for each pick, on every request).
sub recordByFavKey {
	my ($records, $want) = @_;
	return undef unless defined $want && $records;
	my $t = Plugins::MallardHelper::Search::tableOf('qobuzFavKey', $records, sub { my %m; for (@{ $_[0] }) { my $k = favKey($_->{title}, $_->{subtitle}); $m{$k} //= $_ } \%m });
	return $t->{$want};
}

1;
