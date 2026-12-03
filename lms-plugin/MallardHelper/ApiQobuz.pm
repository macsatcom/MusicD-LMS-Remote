package Plugins::MallardHelper::ApiQobuz;

# QOBUZ, SERVED BY LYRION (bug-list item 70, Step 3), in the server's shapes (index.js's Qobuz routes):
#   GET  /mallard/api/qobuz/favorites[?refresh=1]     the account's favourite albums' keys (title|artist)
#   GET  /mallard/api/qobuz/browse?item_id=&start=    the native Qobuz browser: nodes and albums (each with a token)
#   GET  /mallard/api/qobuz/album?token=              an album's page: its tracks (each a token) and whether it is a favourite
#   POST /mallard/api/qobuz/play { token, zone_or_output_id, kind }   play / queue an album or track by its token
#   POST /mallard/api/qobuz/favorite { token, favorite } · favorite-id { title, artist, favorite }
# The Qobuz plugin has no verbs of its own for any of it: its menus are read and replayed (QobuzMenu.pm, as the server's
# lib/qobuzmenu.js). The client holds only tokens (thirty minutes). The Qobuz plugin itself is never touched.

use strict;
use Digest::MD5 ();
use Encode ();
use MIME::Base64 ();
use Time::HiRes ();
use Plugins::MallardHelper::Apps;
use Plugins::MallardHelper::Ask;
use Plugins::MallardHelper::Browse;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::QobuzMenu;

use constant TTL => 30 * 60;
use constant FAV_TTL => 600;   # every change made through Mallard calls forget(); one made in Qobuz's own app shows within 10 minutes
my (%tokens, $n);
my $favs = { at => 0, read => 0, keys => [], byKey => {}, ids => {} };   # keys: in the order read, as the server sends them

sub routes { ('qobuz/favorites' => \&_favorites, 'qobuz/browse' => \&_browse, 'qobuz/album' => \&_album) }
sub posts { ('qobuz/play' => \&_play, 'qobuz/favorite' => \&_favorite, 'qobuz/favorite-id' => \&_favoriteId) }

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }
sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _player { my ($c) = Slim::Player::Client::clients(); $c }

# --- tokens: a play/add action and the album's menu node, kept thirty minutes ---

sub put {
	my ($play, $add, $favItemId) = @_;
	(my $t = substr(Digest::MD5::md5_base64(join '|', ++$n, Time::HiRes::time(), rand(), $$), 0, 12)) =~ tr{+/}{-_};
	$tokens{$t} = { play => $play, add => $add, favItemId => $favItemId, at => time() };
	if (keys(%tokens) > 800) { my $cut = time() - TTL; delete $tokens{$_} for grep { $tokens{$_}{at} < $cut } keys %tokens }
	return $t;
}
sub entry { my $t = Plugins::MallardHelper::JS::str(_q(shift) // ''); my $e = $tokens{$t}; return $e if $e && time() - $e->{at} <= TTL; delete $tokens{$t}; undef }

# A cover as an image key: the plugin's /imageproxy/<encoded url>/image.jpg unwrapped to "url-<base64url>", or undef.
sub imageKey {
	my $s = Plugins::MallardHelper::JS::str(_t($_[0]) ? $_[0] : '');
	if ($s =~ m{^/imageproxy/([^/]+)/image}i) { my $u = Plugins::MallardHelper::Apps::_decodeURI($1); $s = $u if defined $u && $u =~ m{^https?://}i }
	return undef unless $s =~ m{^https?://}i;
	(my $k = MIME::Base64::encode_base64(Encode::encode('UTF-8', $s), '')) =~ tr{+/}{-_};
	$k =~ s/=+$//;
	return "url-$k";
}

# --- the Qobuz plugin's menus, asked ---

sub _items { my ($client, $start, $count, $id, $cb) = @_; Plugins::MallardHelper::Ask::ask($client, ['qobuz', 'items', $start, $count, (defined $id ? ("item_id:$id") : ()), 'menu:1'], $cb) }
sub run { my ($client, $act, $cb) = @_; Plugins::MallardHelper::Ask::ask($client, [ @{ $act->{cmd} }, @{ Plugins::MallardHelper::QobuzMenu::paramArgs($act->{params}) } ], $cb) }

my $searchNode;   # the root's Search node, once found (never a failure: a search made while Qobuz starts must not stick)

# A search's albums (lib/lms.js qobuzSearchAlbums): the Search node, its "New search" box run with [term], into the albums
# category when the answer is categories; to [cb]: the rows, or [] when there is no search.
sub searchAlbums {
	my ($client, $term, $count, $cb) = @_;
	$term = Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::str($term // ''));
	return $cb->([]) unless $client && length $term;
	my $node = sub {
		my $then = shift;
		return $then->($searchNode) if defined $searchNode;
		_items($client, 0, 50, undef, sub { my $r = shift; $searchNode = $r ? Plugins::MallardHelper::QobuzMenu::searchNodeId($r) : undef; $then->($searchNode) });
	};
	$node->(sub {
		my $id = shift;
		return $cb->([]) unless defined $id;
		_items($client, 0, $count, $id, sub {
			my $r = shift or return $cb->([]);
			my $after = sub {
				my $r = shift or return $cb->([]);
				my $cat = Plugins::MallardHelper::QobuzMenu::albumsCategoryId($r);
				return $cb->(Plugins::MallardHelper::QobuzMenu::searchAlbums($r)) unless defined $cat;
				_items($client, 0, $count, $cat, sub { my $r2 = shift; $cb->($r2 ? Plugins::MallardHelper::QobuzMenu::searchAlbums($r2) : []) });
			};
			my $run = Plugins::MallardHelper::QobuzMenu::searchRun($r, $term) or return $after->($r);
			Plugins::MallardHelper::Ask::ask($client, [ @{ $run->{cmd} }, 0, $count, @{ Plugins::MallardHelper::QobuzMenu::paramArgs($run->{params}) }, 'menu:1' ], $after);
		});
	});
}

# Turn an album's favourite on or off ([want]) through its menu's own row, to [cb]: (state) or (undef, error).
sub toggle {
	my ($client, $itemId, $want, $cb) = @_;
	_items($client, 0, 200, $itemId, sub {
		my ($r, $err) = @_;
		return $cb->(undef, $err) unless $r;
		my $fav = Plugins::MallardHelper::QobuzMenu::favouriteRow($r) or return $cb->(undef, 'no favourite action in album menu');
		return $cb->($want ? 1 : 0) if (${ $fav->{isFav} } ? 1 : 0) == ($want ? 1 : 0);   # already as wanted
		return $cb->(undef, 'favourite action not runnable') unless $fav->{act};
		run($client, $fav->{act}, sub { my ($ok, $e) = @_; Plugins::MallardHelper::OnlineRescan::changed() if $ok; $ok ? $cb->($want ? 1 : 0) : $cb->(undef, $e) });   # Lyrion imports it (item 147)
	});
}

# Every favourite album through the menus (one Albums level down when there is one), to [cb]: the list, or undef when they
# couldn't all be read — never "none" from a walk that failed or stopped part-way (item 58).
sub favouriteAlbums {
	my ($client, $cb) = @_;
	_items($client, 0, 50, undef, sub {
		my $root = shift or return $cb->(undef);
		my $favId = Plugins::MallardHelper::QobuzMenu::favouritesNodeId($root);
		return $cb->(undef) unless defined $favId;
		_items($client, 0, 500, $favId, sub {
			my $r = shift or return $cb->(undef);
			my $node = $favId;
			my $all = sub {
				my $r = shift;
				my @items = @{ Plugins::MallardHelper::QobuzMenu::_loop($r) };
				my $want = Plugins::MallardHelper::QobuzMenu::num($r->{count}) || 0; $want = 5000 if $want > 5000;
				my $more; $more = sub {
					my $page = shift;
					if (defined $node && @$page && @items < $want) {
						return _items($client, 0 + @items, 500, $node, sub { my $p = shift or do { undef $more; return $cb->(undef) }; my $l = Plugins::MallardHelper::QobuzMenu::_loop($p); push @items, @$l; $more->($l) });
					}
					undef $more;
					return $cb->(undef) if @items < $want;   # part-way: not the list
					$cb->(Plugins::MallardHelper::QobuzMenu::favouriteAlbums($r->{base}, \@items));
				};
				$more->(\@items);
			};
			my @first = @{ Plugins::MallardHelper::QobuzMenu::_loop($r) };
			if (@first && !grep { Plugins::MallardHelper::QobuzMenu::isAlbumRow($_) } @first) {   # Albums / Artists / Tracks: into Albums
				$node = Plugins::MallardHelper::QobuzMenu::albumsCategoryId($r);
				return _items($client, 0, 500, $node, sub { my $r2 = shift or return $cb->(undef); $all->($r2) }) if defined $node;
			}
			$all->($r);
		});
	});
}

# The favourites, kept a minute ([force]: read now), to [cb]: { read, keys, byKey, ids }. The helper's own list first (the
# Qobuz plugin's API, with ids), else the menus; a read that fails keeps what was known.
sub favourites {
	my ($force, $cb) = @_;
	return $cb->($favs) if !$force && $favs->{at} && time() - $favs->{at} < FAV_TTL;
	my $client = _player() or return $cb->($favs);
	Plugins::MallardHelper::Ask::ask($client, ['mallard', 'favorites', 'service:qobuz'], sub {
		my $r = shift;
		if ($r && defined $r->{count}) {
			my (%byKey, @keys, %ids);
			my $add = sub { my ($k, $a) = @_; push @keys, $k unless exists $byKey{$k}; $byKey{$k} = $a };
			for my $a (@{ $r->{albums_loop} || [] }) {
				$add->(Plugins::MallardHelper::QobuzMenu::favKey($a->{title}, $a->{artist}), $a);
				$add->(Plugins::MallardHelper::QobuzMenu::favKey("$a->{title} ($a->{version})", $a->{artist}), $a) if _t($a->{version});
				$ids{ Plugins::MallardHelper::JS::str($a->{id}) } = 1;
			}
			$favs = { at => time(), read => 1, keys => \@keys, byKey => \%byKey, ids => \%ids };
			return $cb->($favs);
		}
		favouriteAlbums($client, sub {
			my $list = shift;
			if ($list) {
				my (%byKey, @keys);
				for (@$list) { my $k = Plugins::MallardHelper::QobuzMenu::favKey($_->{title}, $_->{artist}); push @keys, $k unless exists $byKey{$k}; $byKey{$k} = $_ }
				$favs = { at => time(), read => 1, keys => \@keys, byKey => \%byKey, ids => {} };
			}
			$cb->($favs);
		});
	});
}
sub forget { $favs->{at} = 0; $Plugins::MallardHelper::SmartSources::GEN++ }   # Smart Picks' "in your library" with it

# --- the gate: Qobuz there and signed in (the services' probe) ---

sub _usable {
	my ($done, $then) = @_;
	Plugins::MallardHelper::ApiServices::services(0, sub {
		my ($s) = grep { $_->{tag} eq 'qobuz' } @{ shift() || [] };
		return $then->() if $s && _t($s->{usable});
		$done->(503, { error => $s ? "Qobuz isn\x{2019}t signed in on your server" : "Qobuz isn\x{2019}t installed on your server", unavailable => \1, service => 'qobuz' });
	});
}

# --- the routes ---

sub _favorites {
	my ($q, $done) = @_;
	Plugins::MallardHelper::ApiServices::services(0, sub {
		my ($s) = grep { $_->{tag} eq 'qobuz' } @{ shift() || [] };
		return $done->(200, { keys => [], unavailable => \1 }) unless $s && _t($s->{usable});   # not a hard gate: no hearts filled
		favourites((_q($q->{refresh}) // '') eq '1', sub { $done->(200, { keys => [ @{ shift->{keys} } ] }) });
	});
}

sub _browse {
	my ($q, $done) = @_;
	_usable($done, sub {
		my $client = _player() or return $done->(503, { error => 'No player available' });
		my $id = _q($q->{item_id});
		$id = undef if defined $id && $id eq '';
		my ($s) = Plugins::MallardHelper::JS::str(_q($q->{start}) // '0') =~ /^$Plugins::MallardHelper::JS::WS*([+-]?[0-9]+)/;
		my $start = defined $s && $s > 0 ? 0 + $s : 0;
		_items($client, $start, 50, $id, sub {
			my ($r, $err) = @_;
			return $done->(500, { error => $err }) unless $r;
			my $shape = Plugins::MallardHelper::QobuzMenu::browseShape($r, $start);
			Plugins::MallardHelper::Index::ready(sub {
				my $ix = shift;
				my $byName = sub { $ix ? Plugins::MallardHelper::Browse::findAlbumByName($ix, @_) : undef };
				my @items = map { $_->{kind} eq 'album'
					? +{ kind => 'album', token => put($_->{play}, $_->{add}, $_->{favItemId}), title => $_->{title}, subtitle => $_->{artist}, source => 'qobuz', image_key => imageKey($_->{image}),
						can_queue => ($_->{add} ? \1 : \0), can_favorite => (defined $_->{favItemId} ? \1 : \0), fav_key => (_t($_->{favItemId}) ? $_->{favItemId} : undef),
						%{ Plugins::MallardHelper::QobuzMenu::inLibrary($_->{title}, $_->{artist}, $byName) } }
					: +{ kind => 'node', item_id => $_->{item_id}, title => $_->{title} } } @{ $shape->{items} };
				$done->(200, { title => $shape->{title}, total => $shape->{total}, start => $start, items => \@items, notice => $shape->{notice} });
			});
		});
	});
}

sub _album {
	my ($q, $done) = @_;
	_usable($done, sub {
		my $client = _player();
		my $e = entry($q->{token});
		return $done->(503, { error => 'No player available' }) unless $client;
		return $done->(410, { error => "expired \x{2014} reopen" }) unless $e;
		return $done->(400, { error => 'album detail unavailable' }) unless defined $e->{favItemId};
		_items($client, 0, 300, $e->{favItemId}, sub {
			my ($r, $err) = @_;
			return $done->(500, { error => $err }) unless $r;
			my $a = Plugins::MallardHelper::QobuzMenu::albumTracks($r);
			$done->(200, { favorite => $a->{favorite}, can_favorite => \1, notice => $a->{notice},
				tracks => [ map { +{ title => $_->{title}, artist => $_->{artist}, duration => $_->{duration}, token => put($_->{play}, $_->{add}, undef), can_queue => ($_->{add} ? \1 : \0) } } @{ $a->{tracks} } ] });
		});
	});
}

sub _expired { $_[0]->(410, { error => "Search result expired \x{2014} search again" }) }

sub _play {
	my ($q, $done) = @_;
	_usable($done, sub {
		return $done->(400, { error => 'token required' }) unless _t($q->{token});
		return $done->(400, { error => 'zone_or_output_id required' }) unless _t($q->{zone_or_output_id});
		my $e = entry($q->{token}) or return _expired($done);
		my $act = ($q->{kind} // '') eq 'queue' ? ($e->{add} || $e->{play}) : $e->{play};
		return $done->(400, { error => 'action unavailable' }) unless $act;
		my $client = Slim::Player::Client::getClient(Plugins::MallardHelper::JS::str($q->{zone_or_output_id}));
		run($client, $act, sub { my ($ok, $err) = @_; $ok ? $done->(200, { ok => \1 }) : $done->(500, { error => $err }) });
	});
}

sub _favorite {
	my ($q, $done) = @_;
	_usable($done, sub {
		my $client = _player();
		return $done->(400, { error => 'token required' }) unless _t($q->{token});
		return $done->(503, { error => 'No player available' }) unless $client;
		my $e = entry($q->{token}) or return _expired($done);
		return $done->(400, { error => 'favourite unavailable for this result' }) unless defined $e->{favItemId};
		toggle($client, $e->{favItemId}, _t($q->{favorite}), sub { my ($now, $err) = @_; return $done->(500, { error => $err }) unless defined $now; forget(); $done->(200, { ok => \1, favorite => ($now ? \1 : \0) }) });
	});
}

sub _favoriteId {
	my ($q, $done) = @_;
	_usable($done, sub {
		my $client = _player();
		return $done->(400, { error => 'title required' }) unless _t($q->{title});
		return $done->(503, { error => 'No player available' }) unless $client;
		favourites(0, sub {
			my $e = shift->{byKey}{ Plugins::MallardHelper::QobuzMenu::favKey($q->{title}, $q->{artist}) };
			return $done->(404, { error => 'not found in your Qobuz favourites' }) unless $e && defined $e->{itemId};
			toggle($client, $e->{itemId}, _t($q->{favorite}), sub { my ($now, $err) = @_; return $done->(500, { error => $err }) unless defined $now; forget(); $done->(200, { ok => \1, favorite => ($now ? \1 : \0) }) });
		});
	});
}

1;
