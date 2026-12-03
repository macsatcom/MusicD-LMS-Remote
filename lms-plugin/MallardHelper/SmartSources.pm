package Plugins::MallardHelper::SmartSources;

# WHERE A SMART PICK IS HEARD, KEPT AND SAVED, IN THE PLUGIN (bug-list item 70, Step 5): lib/smartsources.js — found on
# Qobuz first (its plugin's search), then TIDAL, Deezer, Spotify through each app's OWN search (AppSearch.pm); a pick
# stores names, never a handle, so it is found again on its own service when it is played or kept. By its id first through
# the helper's own `mallard search|play|library` (ById.pm; this IS the helper); Into the library: Qobuz's album menu row,
# TIDAL's `tidal_action add`; Listen Later by the plugin's own `listenlater add` (MppLater.pm). The rules that say which
# row is the pick are pure (`match_*`): lib/plugin-parity-smart.test.js holds them to the server's. Change one, change both.

use strict;
use utf8;
use Plugins::MallardHelper::Albums;
use Plugins::MallardHelper::Ask;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::StreamingLib;

our @ORDER = qw(qobuz tidal deezer spotty);
our %NAMES = (qobuz => 'Qobuz', tidal => 'TIDAL', deezer => 'Deezer', spotty => 'Spotify');
our %LATER_SOURCE = (qobuz => 'qobuz', tidal => 'tidal', deezer => 'deezer', spotty => 'spotify');
my %ADD_TO = map { ($_ => 1) } qw(off library later);

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _s { my $v = shift; _t($v) ? Plugins::MallardHelper::JS::str($v) : '' }   # String(v || "")
sub _key { my $k = Plugins::MallardHelper::Search::artistKey(shift); defined $k ? $k : '' }
sub _bare { my $n = Plugins::MallardHelper::Search::normalize(Plugins::MallardHelper::Albums::bareTitle(shift)); defined $n ? $n : '' }
sub _rowArtist { Plugins::MallardHelper::StreamingLib::rowArtist(@_) }
sub nameOf { my $s = shift; $NAMES{$s} // $s }

# The service's own album id in a favourites url (tidal://album:<id>), or undef.
sub albumIdOf { _s(shift) =~ m{^[a-z]+://album:([A-Za-z0-9_-]+)}i ? $1 : undef }

# The auto-add setting: smartPicksAddTo, else the older yes/no smartPicksAutoAdd (yes: library).
sub addToOf {
	my $s = ref $_[0] eq 'HASH' ? $_[0] : {};
	my $v = $s->{smartPicksAddTo};
	return $v if defined $v && !ref $v && $ADD_TO{$v};
	return Plugins::MallardHelper::JS::isBool($s->{smartPicksAutoAdd}) && ${ $s->{smartPicksAutoAdd} } ? 'library' : 'off';
}

sub rowNames { my $r = shift; (my $a = _s($r->{subtitle})) =~ s/$Plugins::MallardHelper::JS::WS*\([0-9]{4}\)$Plugins::MallardHelper::JS::WS*\z//; { album => _s($r->{title}), artist => Plugins::MallardHelper::JS::trim($a) } }

# What a card sends, read.
sub pickOf {
	my $b = ref $_[0] eq 'HASH' ? $_[0] : {};
	my $svc = defined $b->{service} ? Plugins::MallardHelper::JS::str($b->{service}) : 'undefined';
	return { artist => Plugins::MallardHelper::JS::trim(_s($b->{artist})), album => Plugins::MallardHelper::JS::trim(_s($b->{album})),
		service => ((grep { $_ eq $svc } @ORDER) ? $svc : 'qobuz'), url => (_t($b->{url}) ? $b->{url} : undef),
		image_key => (defined $b->{image_key} && !ref $b->{image_key} && !Plugins::MallardHelper::JS::isNum($b->{image_key}) ? $b->{image_key} : undef) };
}

# --- which row is the pick (pure) ---
sub match_qobuzResolve { my ($rows, $name) = @_; my $c = _key($name); my ($r) = grep { _t($_) && _t($_->{title}) && _key(_rowArtist($_->{artist})) eq $c } @{ $rows || [] }; $r }
sub match_appResolve { my ($rows, $name) = @_; my $c = _key($name); my ($r) = grep { my $n = rowNames($_); _key($n->{artist}) eq $c && length $n->{album} } @$rows; $r }
sub match_qobuzFind { my ($rows, $artist, $album) = @_; my ($w, $t) = (_key($artist), _bare($album)); my ($r) = grep { _t($_) && _key(_rowArtist($_->{artist})) eq $w && _bare($_->{title}) eq $t } @{ $rows || [] }; $r }
sub match_appFind { my ($rows, $artist, $album) = @_; my ($w, $t) = (_key($artist), _bare($album)); my ($r) = grep { my $n = rowNames($_); _key($n->{artist}) eq $w && _bare($n->{album}) eq $t } @$rows; $r }
sub match_byId {
	my ($found, $artist, $album) = @_;
	my ($w, $t) = (_key($artist), _bare($album));
	my ($a) = grep { _key(_s($_->{artist})) eq $w && (_bare($_->{title}) eq $t || (_t($_->{version}) && _bare(_s($_->{title}) . ' (' . _s($_->{version}) . ')') eq $t)) } @$found;
	return $a;
}
sub match_tidalIn {
	my $r = shift;
	my ($row) = grep { ref $_ eq 'HASH' && ref $_->{actions} eq 'HASH' && ref $_->{actions}{go} eq 'HASH' && ref $_->{actions}{go}{cmd} eq 'ARRAY' && ($_->{actions}{go}{cmd}[0] // '') eq 'tidal_action' }
		@{ ref $r eq 'HASH' && ref $r->{item_loop} eq 'ARRAY' ? $r->{item_loop} : [] };
	my $word = $row ? Plugins::MallardHelper::JS::str($row->{actions}{go}{cmd}[1]) : '';
	return $word eq 'remove' ? \1 : $word eq 'add' ? \0 : undef;
}

# --- finding, keeping, saving ---
sub _client { my $id = shift; my $c = defined $id && length $id ? Slim::Player::Client::getClient($id) : undef; $c }

# The services player [pid] can find a pick on, to [cb]: Qobuz when usable, then the apps Lyrion lists, in ORDER.
sub services {
	my ($pid, $cb) = @_;
	Plugins::MallardHelper::ApiServices::services(0, sub {
		my ($q) = grep { $_->{tag} eq 'qobuz' } @{ shift() || [] };
		my @out = $q && _t($q->{usable}) ? ('qobuz') : ();
		return $cb->(\@out) unless length($pid // '');
		Plugins::MallardHelper::AppSearch::apps($pid, sub { my %has = map { ($_->{tag} => 1) } @{ shift() || [] }; $cb->([ @out, grep { $_ ne 'qobuz' && $has{$_} } @ORDER ]) });
	});
}

# An app's album rows for [term], to [cb]: its search's album folder, or its answer's album rows; (undef, error) on a failure.
sub appAlbums {
	my ($tag, $term, $pid, $cb) = @_;
	Plugins::MallardHelper::AppSearch::search($tag, $term, $pid, sub {
		my ($r, @err) = @_;
		return $cb->(undef, $err[1] // $err[0] // 'no answer') unless $r;
		return $cb->([]) if _t($r->{none});
		return $cb->($r->{albums}{rows} || []) if ref $r->{albums} eq 'HASH';
		$cb->([ grep { Plugins::MallardHelper::AppSearch::isAlbum($_) } @{ ref $r->{menu} eq 'HASH' ? $r->{menu}{rows} || [] : [] } ]);
	});
}

# A pick's album again, now, on its own service, to [cb]: { service, row } (Qobuz's menu row, or the engine's), or undef;
# (undef, error) when the service failed.
sub find {
	my ($pid, $artist, $album, $service, $cb) = @_;
	my $tag = $service || 'qobuz';
	if ($tag eq 'qobuz') {
		# the artist's first 20, then the artist and album together: an orchestra's 21st album is found too (item 146)
		my @q = ($artist, "$artist $album");
		my $q; $q = sub {
			my $term = shift @q;
			unless (defined $term) { undef $q; return $cb->(undef) }
			Plugins::MallardHelper::ApiQobuz::searchAlbums(_client($pid), $term, 20, sub {
				my $row = match_qobuzFind(shift, $artist, $album);
				return $q->() unless $row;
				undef $q; $cb->({ service => $tag, row => $row });
			});
		};
		return $q->();
	}
	my @terms = ("$artist $album", $artist);   # the artist and album together first, then the artist alone (as the build searched)
	my $next; $next = sub {
		my $term = shift @terms;
		unless (defined $term) { undef $next; return $cb->(undef) }
		appAlbums($tag, $term, $pid, sub {
			my ($rows, $err) = @_;
			unless ($rows) { undef $next; return $cb->(undef, $err) }
			my $row = match_appFind($rows, $artist, $album);
			return $next->() unless $row;
			undef $next; $cb->({ service => $tag, row => $row });
		});
	};
	$next->();
}

# A pick by its id (the helper's own search: TIDAL's from its url), to [cb]: the id, or undef when it can't say.
sub byId {
	my ($pid, $p, $cb) = @_;
	return $cb->(undef) unless $p->{service} eq 'qobuz' || $p->{service} eq 'tidal';
	my $fromUrl = albumIdOf($p->{url});
	return $cb->($fromUrl) if defined $fromUrl && $p->{service} eq 'tidal';
	Plugins::MallardHelper::Ask::ask(_client($pid), ['mallard', 'search', "service:$p->{service}", "term:$p->{artist} $p->{album}", 'count:25'], sub {
		my $r = shift;
		return $cb->(undef) unless $r && defined $r->{count};
		my $hit = match_byId($r->{albums_loop} || [], $p->{artist}, $p->{album});
		$cb->($hit ? Plugins::MallardHelper::JS::str($hit->{id}) : undef);
	});
}

# Album [id] played ("play") or queued ("add") on [zone] by the helper, to [cb]: true, or false (the queue untouched).
sub helperPlay { my ($service, $id, $cmd, $zone, $cb) = @_; Plugins::MallardHelper::Ask::ask(_client($zone), ['mallard', 'play', "service:$service", "id:$id", "cmd:$cmd"], sub { my $r = shift; $cb->($r && defined $r->{count} ? 1 : 0) }) }
# Album [id] into [service]'s library by the helper, to [cb]: true, or false.
sub helperKeep { my ($service, $id, $pid, $cb) = @_; Plugins::MallardHelper::Ask::ask(_client($pid), ['mallard', 'library', "service:$service", "id:$id", 'set:1'], sub { my $r = shift; $cb->($r && defined $r->{in_library} ? 1 : 0) }) }

# Into [hit]'s service's library, to [cb]: () when done, or (status, error).
sub keep {
	my ($pid, $hit, $cb) = @_;
	if ($hit->{service} eq 'qobuz') {
		return $cb->(409, 'Qobuz offers no way to add that album') unless defined $hit->{row}{favItemId};
		return Plugins::MallardHelper::ApiQobuz::toggle(_client($pid), $hit->{row}{favItemId}, 1, sub { my ($on, $err) = @_; Plugins::MallardHelper::ApiQobuz::forget(); defined $on ? $cb->() : $cb->(undef, $err) });
	}
	my $id = albumIdOf($hit->{row}{url});
	return $cb->(409, nameOf($hit->{service}) . " albums can't be added from here yet") unless $hit->{service} eq 'tidal' && defined $id;
	Plugins::MallardHelper::Ask::ask(_client($pid), ['tidal_action', 'add', 'type:album', "id:$id"], sub { my ($r, $err) = @_; return $cb->(undef, $err) unless $r; Plugins::MallardHelper::OnlineRescan::changed(); $cb->() });
}

# The library album a pick names (title and artist as the Qobuz favourites key them), to [cb]: the record or undef.
sub record {
	my ($album, $artist, $cb) = @_;
	return $cb->(undef) unless _t($album);
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift or return $cb->(undef);
		my $want = Plugins::MallardHelper::QobuzMenu::favKey($album, $artist);
		my $rec = Plugins::MallardHelper::QobuzMenu::recordByFavKey($ix->{records} || [], $want);
		$cb->($rec);
	});
}

# Onto Listen Later (or its Wish List), to [cb]: () when saved, or (status, error).
sub later {
	my ($p, $list, $cb) = @_;
	Plugins::MallardHelper::ApiListenLater::installed(sub {
		return $cb->(503, "The Listen Later plugin isn't installed in LMS") unless shift;
		record($p->{album}, $p->{artist}, sub {
			my $rec = shift;
			my $artwork = Plugins::MallardHelper::MppLater::artworkOf($p);   # its cover on the plugin's rows (item 110)
			my $words = $rec ? Plugins::MallardHelper::MppLater::addWords($rec, $list, $artwork)
				: Plugins::MallardHelper::MppLater::serviceWords({ source => $LATER_SOURCE{ $p->{service} || 'qobuz' }, albumid => albumIdOf($p->{url}), artist => $p->{artist}, album => $p->{album}, artwork => $artwork }, $list);
			return $cb->(409, "Listen Later can't save this album") unless $words;
			Plugins::MallardHelper::Ask::ask(undef, $words, sub {
				my ($r, $err) = @_;
				return $cb->(undef, $err) unless $r;
				my $n = Plugins::MallardHelper::JS::num($r->{count});
				return $cb->(409, "Listen Later couldn't save this album") if exists $r->{count} && defined $n && $n == 0;
				$cb->();
			});
		});
	});
}

# An album by [name] on the first service that has one, for the build, to [cb]: { service, album, artist, image, image_key,
# url, favItemId } (favItemId, Qobuz's menu node, only on this call); undef for none; (undef, 1) when a service failed
# (not a miss: asked again next build).
sub resolve {
	my ($name, $pid, $cb) = @_;
	services($pid, sub {
		my @tags = @{ shift() };
		my $failed = 0;
		my $next; $next = sub {
			my $tag = shift @tags;
			unless (defined $tag) { undef $next; return $failed ? $cb->(undef, 1) : $cb->(undef) }
			if ($tag eq 'qobuz') {
				return Plugins::MallardHelper::ApiQobuz::searchAlbums(_client($pid), $name, 20, sub {
					my $row = match_qobuzResolve(shift, $name) or return $next->();
					my $artist = _rowArtist($row->{artist});
					undef $next; $cb->({ service => 'qobuz', album => $row->{title}, artist => (length $artist ? $artist : $name), image => (_t($row->{image}) ? $row->{image} : undef),
						image_key => undef, url => undef, favItemId => $row->{favItemId} });
				});
			}
			appAlbums($tag, $name, $pid, sub {
				my ($rows, $err) = @_;
				unless ($rows) { $failed = 1; return $next->() }
				my $row = match_appResolve($rows, $name) or return $next->();
				undef $next; $cb->({ service => $tag, %{ rowNames($row) }, image => undef, image_key => ($row->{image_key} || undef), url => ($row->{url} || undef), favItemId => undef });
			});
		};
		$next->();
	});
}

# The build's auto-add for a pick it just found: into its library, or onto Listen Later. Best-effort, to [cb] always.
sub autoAdd {
	my ($mode, $pid, $alb, $cb) = @_;
	if ($mode eq 'library') {
		return $cb->() if $alb->{service} eq 'qobuz' && !defined $alb->{favItemId};   # a cached find: added when it was found
		return keep($pid, { service => $alb->{service}, row => { favItemId => $alb->{favItemId}, url => $alb->{url} } }, sub { $cb->() });
	}
	return later({ artist => $alb->{artist}, album => $alb->{album}, service => $alb->{service}, url => $alb->{url}, image_key => $alb->{image_key} }, 'later', sub { $cb->() }) if $mode eq 'later';
	$cb->();
}

my %inLib;   # "tidal:<id>" → { at, on }: a TIDAL pick's "in its library", asked at most every 5 minutes
# Whatever changes a pick's "in its library" moves GEN on (ApiSmartPicks keeps its answer only for the same one).
our $GEN = 0;
sub forget { %inLib = (); $GEN++ }

# Whether each pick is in its service's library, to [cb]: [1|0|undef …] (undef: couldn't ask).
sub added {
	my ($picks, $pid, $cb) = @_;
	my $withKeys = sub {
		my $keys = shift;
		my @out;
		my @todo = (0 .. $#$picks);
		my $next; $next = sub {
			my $i = shift @todo;
			unless (defined $i) { undef $next; return $cb->(\@out) }
			my $p = $picks->[$i];
			my $svc = $p->{service} || 'qobuz';
			if ($svc eq 'qobuz') { my $k = Plugins::MallardHelper::QobuzMenu::favKey($p->{album} // '', $p->{artist} // ''); $out[$i] = $keys ? ((grep { $_ eq $k } @$keys) ? 1 : 0) : undef; return $next->() }
			my $id = albumIdOf($p->{url});
			return ($out[$i] = undef, $next->())[1] unless $svc eq 'tidal' && defined $id && length($pid // '');
			my $h = $inLib{"tidal:$id"};
			return ($out[$i] = $h->{on}, $next->())[1] if $h && time() - $h->{at} < 300;
			Plugins::MallardHelper::Ask::ask(_client($pid), ['tidal_info', 'items', 0, 10, 'type:album', "id:$id", 'menu:1'], sub {
				my $r = shift;
				my $on = $r ? match_tidalIn($r) : undef;
				$on = defined $on ? ($$on ? 1 : 0) : undef;
				$inLib{"tidal:$id"} = { at => time(), on => $on };
				$out[$i] = $on;
				$next->();
			});
		};
		$next->();
	};
	return $withKeys->(undef) unless grep { ($_->{service} || 'qobuz') eq 'qobuz' } @$picks;
	Plugins::MallardHelper::ApiQobuz::favourites(0, sub { my $f = shift; $withKeys->($f && $f->{read} ? $f->{keys} : undef) });
}

# For the parity test.
sub _match { my ($fn, @a) = @_; no strict 'refs'; my $r = &{"match_$fn"}(@a); defined $r ? $r : undef }

1;
