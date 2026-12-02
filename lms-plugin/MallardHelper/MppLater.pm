package Plugins::MallardHelper::MppLater;

# THE MPP'S HOOKS FOR LISTEN LATER AND LISTENING HISTORY, IN THE PLUGIN (bug-list item 70, Step 3): ports of the hook
# halves of lib/listenlater.js (its top menu's sections as FOLDERS, known by place; a saved album found in the library)
# and lib/listeninghistory.js (entry lists stay lists, releases are the album grid; its own icon is never a cover).
# lib/plugin-parity.test.js holds them to the server's. Change one, change both. Other plugins' own files are never
# touched: only their menus are read.

use strict;
use utf8;
use Encode ();
use MIME::Base64 ();
use Time::HiRes ();
use Plugins::MallardHelper::Albums;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Search;

use constant WHOLE => 500;
my @FOLDER_ICONS = qw(later wishlist played);
my $LL_ICON = qr{plugins/ListenLater/html/images/}i;
my $LH_ICON = qr{plugins/ListeningHistory/html/images/}i;
my $LH_PLUGIN_ICON = qr{plugins/ListeningHistory/html/images/ListeningHistoryIcon}i;
my $WS = $Plugins::MallardHelper::JS::WS;

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _s { Plugins::MallardHelper::JS::str(@_) }
sub _type { my $it = shift; ref $it eq 'HASH' && defined $it->{type} && !ref $it->{type} ? $it->{type} : '' }
sub _text { my $it = shift; ref $it eq 'HASH' ? _s(_t($it->{text}) ? $it->{text} : _t($it->{name}) ? $it->{name} : '') : '' }
sub _first { (split /\n/, shift, 2)[0] // '' }
sub _pic { my $it = shift; ref $it eq 'HASH' ? _s(_t($it->{image}) ? $it->{image} : _t($it->{icon}) ? $it->{icon} : '') : '' }
sub _bare { my $it = shift; my %o = %$it; delete @o{ 'image', 'icon', 'icon-id' }; \%o }
sub _isItems { my $act = shift; $act && ref $act->{cmd} eq 'ARRAY' && $act->{cmd}[-1] eq 'items' && !_t($act->{menu}) }
sub _section { my $n = Plugins::MallardHelper::JS::num(shift); defined $n && $n == int($n) && $n >= 0 ? $n : -1 }

# --- Listen Later ---

# Covers for saved albums that came with none (item 124; lib/listenlatercovers.js coversMore): each `mpp_cover` row's
# album asked of its service (ById::cover) after the folder is read — the engine's `more` step. At most 2.5 s for all;
# a lookup still running goes on, kept for the next visit. A cover found is kept for good, a miss 6 hours.
use constant COVER_WAIT => 2.5;
use constant COVER_MISS => 6 * 3600;
my (%COVER, %COVER_FLYING);
sub llCoversMore {
	my ($r, $peek, $cb, $client) = @_;
	my @todo = grep { ref $_ eq 'HASH' && ref $_->{mpp_cover} eq 'HASH' } @{ ref $r eq 'HASH' && ref $r->{item_loop} eq 'ARRAY' ? $r->{item_loop} : [] };
	return $cb->($r) unless @todo;
	my ($left, $done) = (0 + @todo, 0);
	my $finish = sub { return if $done++; $cb->($r) };
	my $one = sub { $finish->() if --$left <= 0 };
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + COVER_WAIT, sub { $finish->() });
	for my $it (@todo) {
		my $c = delete $it->{mpp_cover};
		my ($service, $id) = (_s($c->{service}), _s($c->{id}));
		my $k = "$service:$id";
		my $hit = $COVER{$k};
		if ($hit && ($hit->[1] || time() - $hit->[0] < COVER_MISS)) { $it->{image} = $hit->[1] if $hit->[1]; $one->(); next }
		my $got = sub { my $url = shift; $it->{image} = $url if $url; $one->() };
		if ($COVER_FLYING{$k}) { push @{ $COVER_FLYING{$k} }, $got; next }
		$COVER_FLYING{$k} = [$got];
		Plugins::MallardHelper::ById::cover($service, $id, $client, sub {
			my $u = shift;
			my $url = defined $u && !ref $u && $u =~ m{^https?://}i ? $u : undef;
			%COVER = () if keys %COVER > 2000;
			$COVER{$k} = [ time(), $url ];
			$_->($url) for @{ delete $COVER_FLYING{$k} || [] };
		});
	}
}

# "Artist – Album (Year)": the artist, and the title with its year off and on (a title of its own can end in a year).
sub rowNames {
	my $first = _first(_s(_t($_[0]) ? $_[0] : ''));
	my $at = index($first, " \x{2013} ");
	return undef if $at <= 0;
	my $artist = Plugins::MallardHelper::JS::trim(substr($first, 0, $at));
	my $whole = Plugins::MallardHelper::JS::trim(substr($first, $at + 3));
	(my $bare = $whole) =~ s/$WS*\([0-9]{4}\)$WS*\z//;
	return { artist => $artist, titles => (length $bare && $bare ne $whole ? [ $bare, $whole ] : [$whole]) };
}

sub _llHeader {
	my $it = shift;
	return 0 unless ref $it eq 'HASH';
	my $type = _type($it);
	return 0 unless $type eq 'text' || $type =~ /^header/;
	my $a = ref $it->{actions} eq 'HASH' ? $it->{actions} : {};
	return 0 if _t($a->{go}) || _t($a->{play});
	return _first(_text($it)) =~ /\([0-9]+\)$WS*\z/ ? 1 : 0;
}

sub sectionsOf {
	my ($items, $isHeader) = @_;
	$isHeader ||= \&_llHeader;
	my (@before, @sections);
	for my $it (@{ $items || [] }) {
		if ($isHeader->($it)) { push @sections, { head => $it, rows => [] } }
		elsif (@sections) { push @{ $sections[-1]{rows} }, $it }
		else { push @before, $it }
	}
	return { before => \@before, sections => \@sections };
}

sub llAsAlbum {
	my $it = shift;
	return $it unless ref $it eq 'HASH' && _type($it) eq 'playlist';
	my $n = rowNames(_t($it->{text}) ? $it->{text} : $it->{name});
	my $out = { %$it };
	if ($n) { $out->{mpp_title} = $n->{titles}[0]; $out->{mpp_subtitle} = $n->{artist} }
	$out = _bare($out) if _pic($it) =~ $LL_ICON;
	# no picture (saved before item 110 sent one): its cover is looked for by its album id (item 124, llCoversMore)
	my ($svc, $id) = _s($it->{extid} // '') =~ /^(qobuz|tidal|wimp):album:([A-Za-z0-9_.-]+)\z/;
	$out->{mpp_cover} = { service => ($svc eq 'wimp' ? 'tidal' : $svc), id => $id }
		if defined $svc && !grep { _t($out->{$_}) } qw(image icon icon-id);
	return $out;
}

# The plugin's `add` words for an album an app's row names (lib/listenlater.js albumWords; owner, 2 Dec): the library's
# album [rec] when it has it, else the album on its service (`service`, else its url's scheme), its id from the url.
my %SOURCES = (qobuz => 'qobuz', tidal => 'tidal', wimp => 'tidal', deezer => 'deezer', spotty => 'spotify', spotify => 'spotify');
sub albumWords {
	my ($b, $list, $rec) = @_;
	$b = {} unless ref $b eq 'HASH';
	my $artist = Plugins::MallardHelper::JS::trim(_s(_t($b->{artist}) ? $b->{artist} : ''));
	my $album = Plugins::MallardHelper::Albums::bareTitle(_s(_t($b->{album}) ? $b->{album} : ''));
	return undef unless length $artist && length $album;
	my $artwork = artworkOf($b);
	return addWords($rec, $list, $artwork) if $rec;
	my $url = _s(_t($b->{url}) ? $b->{url} : '');
	my ($scheme) = $url =~ /^([A-Za-z]+):/;
	my $service = lc(_t($b->{service}) ? _s($b->{service}) : $scheme // '');
	my ($id) = $url =~ /album[:\/]+([A-Za-z0-9_-]+)/i;
	return serviceWords({ source => $SOURCES{$service} // '', albumid => $id, artist => $artist, album => $album, year => $b->{year}, artwork => $artwork }, $list);
}

# The picture Listen Later keeps for a saved album (lib/listenlater.js artworkOf, item 110): an absolute picture (image_key
# "url-…"), a Lyrion cover id (as "music/<id>/cover"), or a Lyrion path to a cover or a proxied picture; else undef.
sub artworkOf {
	my $b = shift;
	$b = {} unless ref $b eq 'HASH';
	my ($key, $path) = map { _t($_) ? _s($_) : '' } $b->{image_key}, $b->{image_path};
	my $out;
	if ($key =~ /^url-([A-Za-z0-9_-]+)\z/) {
		(my $b64 = $1) =~ tr{-_}{+/};
		my $u = Encode::decode('UTF-8', MIME::Base64::decode_base64($b64));
		$out = $u if $u =~ m{^https?://(?:(?!$WS).)+\z}is;
	}
	elsif ($key =~ /^(?:[0-9a-f]{8}|[0-9]+)\z/i) { $out = "music/$key/cover" }
	elsif ($path =~ m{^/?(?:music/[0-9a-f]+/cover|imageproxy/)(?:(?!$WS).)*\z}is) { ($out = $path) =~ s{^/+}{} }
	return defined $out && length($out) <= 2000 ? $out : undef;
}

# Home's tiles for one list, in the plugin's order (lib/listenlater.js homeTiles; owner, 2 Dec): [rows] the section's saved
# rows, [tiles] beside each the library's tile (an `offset`) or undef, [folder] the engine's rows of the list's folder. A
# library album once; another saved album as its folder row, { title, subtitle, image_key, app => { title, go } }; a row
# with neither counted in `others`.
sub homeTiles {
	my ($rows, $tiles, $folder) = @_;
	my (@albums, %seen, %used);
	my $others = 0;
	for my $i (0 .. $#$rows) {
		my ($it, $t) = ($rows->[$i], $tiles->[$i]);
		if ($t) { push @albums, $t unless $seen{ _s($t->{offset}) }++; next }
		unless (ref $it eq 'HASH' && _type($it) eq 'playlist') { $others++; next }
		my $a = llAsAlbum($it);
		my $title = _t($a->{mpp_title}) ? _s($a->{mpp_title}) : _first(_text($it));
		my $sub = _t($a->{mpp_subtitle}) ? _s($a->{mpp_subtitle}) : '';
		my ($j) = grep {
			my $r = $folder->[$_];
			!$used{$_} && ref $r eq 'HASH' && !_t($r->{album}) && _t($r->{go}) && _s($r->{title} // '') eq $title && _s($r->{subtitle} // '') eq $sub
		} 0 .. $#$folder;
		unless (defined $j) { $others++; next }
		$used{$j} = 1;
		my $r = $folder->[$j];
		my ($cover) = _s($r->{image_path} // '') =~ m{^/music/([0-9a-f]+)/cover}i;   # a Lyrion cover id the image route serves
		push @albums, { title => $title, subtitle => $sub, image_key => (_t($r->{image_key}) ? $r->{image_key} : $cover), app => { title => $title, go => $r->{go} } };
	}
	return { albums => \@albums, others => 0 + $others };
}

sub _loop { my $r = shift; ref $r eq 'HASH' && ref $r->{item_loop} eq 'ARRAY' ? $r->{item_loop} : [] }
sub _win { my $r = shift; ref $r eq 'HASH' && ref $r->{window} eq 'HASH' ? $r->{window} : {} }

# Listen Later's top menu: each header a folder; a folder is the top menu again with only its section kept.
sub folders {
	my ($tag, $act) = @_;
	return undef unless $tag eq 'listenlater' && _isItems($act);
	my $params = ref $act->{params} eq 'HASH' ? $act->{params} : {};
	if (exists $params->{mpp_section}) {
		my $n = _section($params->{mpp_section});
		my %rest = %$params; delete $rest{mpp_section};
		return { send => { %$act, params => \%rest }, start => 0, count => WHOLE, after => sub {
			my $r = shift;
			my $sec = $n >= 0 ? sectionsOf(_loop($r))->{sections}[$n] : undef;
			(my $name = $sec ? _first(_text($sec->{head})) : '') =~ s/$WS*\([0-9]+\)$WS*\z//;
			my @rows = map { llAsAlbum($_) } @{ $sec ? $sec->{rows} : [] };
			return { %{ ref $r eq 'HASH' ? $r : {} }, item_loop => \@rows, count => 0 + @rows, offset => 0, mpp_layout => 'albums', window => { %{ _win($r) }, text => $name } };
		} };
	}
	return undef if exists $params->{item_id};   # inside an album: as the plugin draws it
	return { send => $act, start => 0, count => WHOLE, after => sub {
		my $r = shift;
		my $s = sectionsOf(_loop($r));
		return $r unless @{ $s->{sections} };
		my @own = map { _pic($_) =~ $LL_ICON ? { %$_, mpp_icon => 'settings' } : $_ } @{ $s->{before} };
		my $i = -1;
		my @loop = (@own, map { $i++; +{ text => (_t($_->{head}{text}) ? $_->{head}{text} : $_->{head}{name}), mpp_icon => ($FOLDER_ICONS[$i] || 'later'), type => 'link',
			actions => { go => { cmd => $act->{cmd}, params => { %$params, mpp_section => $i } } } } } @{ $s->{sections} });
		return { %$r, item_loop => \@loop, count => 0 + @loop, offset => 0 };
	} };
}

# The first record with one of [want] as its extid (through a table built once per list: the first of each extid, as the
# list's own order would find it).
sub _byExt {
	my ($records, @want) = @_;
	my $t = Plugins::MallardHelper::Search::tableOf('extid', $records->(), sub {
		my %m; my $i = 0; for (@{ $_[0] }) { $m{ _s($_->{extid}) } //= [ $_, $i ] if _t($_->{extid}); $i++ } \%m });
	my ($first) = sort { $a->[1] <=> $b->[1] } grep { defined } map { $t->{$_} } @want;
	return $first ? $first->[0] : undef;
}

sub llAlbumFinder {
	my ($records, $byName) = @_;
	return sub {
		my ($tag, $item) = @_;
		return undef unless $tag eq 'listenlater' && _type($item) eq 'playlist';
		my $ext = _t($item->{extid}) ? _s($item->{extid}) : '';
		if ($ext =~ /:album:./) { my $r = _byExt($records, $ext); return $r if $r }
		my $n = rowNames(_t($item->{text}) ? $item->{text} : $item->{name}) or return undef;
		for my $t (@{ $n->{titles} }) { my $r = $byName->($t, $n->{artist}); return $r if $r }
		return undef;
	};
}

# The plugin's `add` words for a library album [rec] on [list] (by its LMS album id: a merge's first part), or undef.
sub addWords {
	my ($rec, $list, $artwork) = @_;
	my $id = ref $rec->{partIds} eq 'ARRAY' && @{ $rec->{partIds} } ? $rec->{partIds}[0] : $rec->{id};
	return undef unless defined $id && _s($id) =~ /^[0-9]+\z/;
	my @words = ('listenlater', 'add', 'source:library', 'albumid:' . _s($id));
	my $artist = Plugins::MallardHelper::JS::trim(_s(_t($rec->{origArtist}) ? $rec->{origArtist} : _t($rec->{artist}) ? $rec->{artist} : ''));
	my $album = Plugins::MallardHelper::JS::trim(_s(_t($rec->{origTitle}) ? $rec->{origTitle} : _t($rec->{title}) ? $rec->{title} : ''));
	push @words, "artist:$artist" if length $artist;
	push @words, "album:$album" if length $album;
	push @words, 'year:' . _s($rec->{year}) if _t($rec->{year});
	my $art = artworkOf({ image_key => $rec->{image_key} }) // $artwork;
	push @words, "artwork:$art" if defined $art && length $art;
	push @words, "list:$list";
	return \@words;
}

# The `add` words for an album on a streaming service (a Smart Pick): its id when the service gave one, else names only.
sub serviceWords {
	my ($o, $list) = @_;
	my ($source, $artist, $album) = (_s(_t($o->{source}) ? $o->{source} : ''), map { Plugins::MallardHelper::JS::trim(_s(_t($_) ? $_ : '')) } $o->{artist}, $o->{album});
	return undef unless $source =~ /^[a-z]+\z/ && length $artist && length $album;
	my @words = ('listenlater', 'add', "source:$source", "svc:$source");
	push @words, 'albumid:' . _s($o->{albumid}) if _t($o->{albumid}) && _s($o->{albumid}) =~ /^[A-Za-z0-9_-]+\z/;
	push @words, "artist:$artist", "album:$album";
	push @words, 'year:' . _s($o->{year}) if _t($o->{year});
	push @words, 'artwork:' . _s($o->{artwork}) if _t($o->{artwork});
	push @words, 'list:' . (defined $list && !ref $list && $list eq 'wishlist' ? 'wishlist' : 'later');
	return \@words;
}

# --- Listening History ---

sub twoLines {
	my ($first, $second) = split /\n/, _s(_t($_[0]) ? $_[0] : ''), 3;
	my ($title, $artist) = map { Plugins::MallardHelper::JS::trim($_ // '') } $first, $second;
	return length $title && length $artist ? { title => $title, artist => $artist } : undef;
}

sub extids { my $ext = shift; $ext =~ /^(?:tidal|wimp):album:([^\n\r\x{2028}\x{2029}]+)\z/i ? ("tidal:album:$1", "wimp:album:$1") : ($ext) }

sub lhAlbumFinder {
	my ($records, $byName) = @_;
	return sub {
		my ($tag, $item) = @_;
		return undef unless $tag eq 'listeninghistory' && (_type($item) eq 'playlist' || _type($item) eq 'link');
		my $n = twoLines(_t($item->{text}) ? $item->{text} : $item->{name}) or return undef;   # a folder has one line
		my $ext = _t($item->{extid}) ? _s($item->{extid}) : '';
		if ($ext =~ /:album:./) { my $r = _byExt($records, extids($ext)); return $r if $r }
		return $byName->($n->{title}, $n->{artist});
	};
}

sub isReleases {
	my @rows = grep { ref $_ eq 'HASH' && _type($_) ne 'text' } @{ shift() };
	return 0 unless @rows;
	return (grep { _type($_) eq 'link' && twoLines(_t($_->{text}) ? $_->{text} : $_->{name}) } @rows) / @rows >= 0.8 ? 1 : 0;
}
sub isEntries { (grep { _type($_) eq 'playlist' || _type($_) eq 'audio' } @{ shift() }) ? 1 : 0 }

sub noOwnCover { my $it = shift; return $it unless ref $it eq 'HASH' && (_type($it) eq 'playlist' || _type($it) eq 'audio') && _pic($it) =~ $LH_PLUGIN_ICON; _bare($it) }

sub lhAsAlbum {
	my $it = shift;
	my $n = twoLines(ref $it eq 'HASH' ? (_t($it->{text}) ? $it->{text} : $it->{name}) : undef) or return $it;
	my $out = { %$it, mpp_title => $n->{title}, mpp_subtitle => $n->{artist} };
	return _pic($it) =~ $LH_ICON ? _bare($out) : $out;
}

sub lists {
	my ($tag, $act, $start, $count) = @_;
	return undef unless $tag eq 'listeninghistory' && _isItems($act);
	return undef unless ref $act->{params} eq 'HASH' && exists $act->{params}{item_id};   # the top menu: the engine draws it
	return { send => $act, start => $start, count => $count, after => sub {
		my $r = shift;
		my $items = _loop($r);
		my $base = ref $r eq 'HASH' ? $r : {};
		return { %$base, item_loop => [ map { noOwnCover($_) } @$items ], mpp_layout => 'list' } if isEntries($items);
		return { %$base, item_loop => [ map { lhAsAlbum($_) } @$items ], mpp_layout => 'albums' } if isReleases($items);
		return $r;
	} };
}

1;
