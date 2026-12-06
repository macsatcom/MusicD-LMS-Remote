package Plugins::MallardHelper::ById;

# Qobuz and TIDAL BY ALBUM ID (owner, bug-list item 65: Step 1 of moving work into the helper): the services' own code,
# called as their plugins call it, instead of the Mallard server walking their menus. Read from the plugins' sources
# (plugin-Qobuz 3.7, lms-plugin-tidal 1.10). As Plugin.pm: other plugins are never changed, every call is guarded (the
# plugin enabled, the function there, any failure caught), answered ONCE, and a service that can't say is an `error`
# with no `count` — never "none".
#
#   mallard search service:qobuz|tidal term:<words> [count:<n>]
#       -> count, albums_loop [{ id, title, version, artist, year, image, hires, bits, rate, explicit, url }]
#   mallard album service: id:
#       -> id, title, version, artist, year, image, url, released, genre, bits, rate, hires, lossless, duration (item 137),
#          count, tracks_loop [{ id, title, duration, tracknum, disc, url, work }] (work: Qobuz's, item 145)
#   mallard cover service: id:
#       -> image (the album's cover address; none: no account, no such album, or no answer) — item 124
#   mallard library service: id: [set:1|0]
#       -> in_library 0|1, changed 0|1, confirmed 0|1 (TIDAL's own read-back may lag its change)
#   <player> mallard play service: id: cmd:play|add|insert [start:<track>]
#       -> count, index — the album's tracks loaded as the plugin's own menus load them; NOTHING in the queue is touched
#          when the album can't be read (LMS's own `playlist play <album url>` clears the queue first and then finds none)

use strict;

use Slim::Control::Request;
use Slim::Utils::Log;
use Slim::Utils::PluginManager;
use Slim::Utils::Prefs;
use Slim::Utils::Timers;
use Plugins::MallardHelper::JS;

use constant WAIT => 20;   # seconds a service is given to answer

my $log;

# [log]: the helper's own (Plugin.pm), so this needs no category of its own.
sub init {
	$log = shift;
	#                                                          needsClient isQuery hasTags function
	Slim::Control::Request::addDispatch(['mallard', 'search'],  [0, 1, 1, \&_search]);
	Slim::Control::Request::addDispatch(['mallard', 'album'],   [0, 1, 1, \&_album]);
	Slim::Control::Request::addDispatch(['mallard', 'library'], [0, 1, 1, \&_library]);
	Slim::Control::Request::addDispatch(['mallard', 'cover'],   [0, 1, 1, \&_cover]);
	Slim::Control::Request::addDispatch(['mallard', 'play'],    [1, 0, 1, \&_play]);
}

# The request answered once: [done] takes a sub that fills the answer, or (undef, why). Asked of a service that never
# calls back, it is answered "did not answer in time" — and a late answer after that is ignored.
sub _once {
	my $request = shift;
	my $answered = 0;
	my $done = sub {
		my ($fill, $why) = @_;
		return if $answered++;
		if (ref $fill eq 'CODE') { $fill->($request) }
		else                     { $request->addResult('error', $why || 'no answer') }
		$request->setStatusDone();
	};
	$request->setStatusProcessing();
	Slim::Utils::Timers::setTimer(undef, time() + WAIT, sub { $done->(undef, 'the service did not answer in time') });
	return $done;
}

sub _enabled {
	my ($module, $function) = @_;
	return Slim::Utils::PluginManager->isEnabled($module) && $module->can($function);
}

sub _artistOf {
	my $a = shift;
	return $a->{artist}->{name} if ref $a->{artist} eq 'HASH' && defined $a->{artist}->{name};
	if (ref $a->{artists} eq 'ARRAY') {
		my ($main) = grep { ref $_ eq 'HASH' && ($_->{type} || 'MAIN') eq 'MAIN' } @{ $a->{artists} };
		return $main->{name} if $main && defined $main->{name};
	}
	return '';
}

# Each service: its API object for the player (its account), or a reason it has none.
sub _api {
	my ($service, $client) = @_;
	my $module = $service eq 'qobuz' ? 'Plugins::Qobuz::Plugin' : $service eq 'tidal' ? 'Plugins::TIDAL::Plugin' : undef;
	return (undef, 'unknown service') unless $module;
	my $name = $service eq 'qobuz' ? 'Qobuz' : 'TIDAL';
	return (undef, "$name is not enabled") unless _enabled($module, 'getAPIHandler');
	my $api = eval { no strict 'refs'; &{"${module}::getAPIHandler"}($client) };
	return (undef, "no $name account") unless $api;
	return ($api, undef);
}

# TIDAL answers a lost sign-in with an empty list (cached a month by its favourites), so its token is asked first.
sub _tidalSignedIn {
	my ($api, $then, $done) = @_;
	return $then->() unless $api->can('getToken');
	$api->getToken(sub { my $token = shift; return $done->(undef, 'TIDAL is not signed in') unless $token; $then->() });
}

# ---- search ----------------------------------------------------------------------------------------------------------
sub _search {
	my $request = shift;
	my ($service, $term) = ($request->getParam('service') || '', $request->getParam('term') // '');
	my $count = $request->getParam('count') || 50; $count = 200 if $count > 200;
	my $done = _once($request);
	return $done->(undef, 'no search term') unless length $term;
	searchAlbums($service, $term, $count, $request->client, sub {
		my ($albums, $why) = @_;
		return $done->(undef, $why) unless $albums;
		$done->(sub { _albumsOut($_[0], $albums) });
	});
}

# A service's albums for [term], as `mallard search` answers them: [cb]->(albums) once, or (undef, why). Also the
# built-in Listen Later's way to find the album a row saved by its names only (LaterCovers.pm, item 130).
sub searchAlbums {
	my ($service, $term, $count, $client, $cb) = @_;
	my $answered = 0;
	my $done = sub { return if $answered++; $cb->(@_) };
	Slim::Utils::Timers::setTimer(undef, time() + WAIT, sub { $done->(undef, "$service did not answer in time") });
	my ($api, $why) = _api($service, $client);
	return $done->(undef, $why) unless $api;
	my $ok = eval {
		if ($service eq 'qobuz') {
			return $done->(undef, 'Qobuz has no search') unless $api->can('search');
			# _dontPreCache: its raw albums; and a failure isn't cached as "no albums" for five minutes
			$api->search(sub {
				my $r = shift;
				return $done->(undef, 'Qobuz did not answer') unless ref $r eq 'HASH' && ref $r->{albums} eq 'HASH';
				$done->([ map { _qobuzAlbum($_) } grep { ref $_ eq 'HASH' && $_->{id} && ($_->{streamable} // 1) } @{ $r->{albums}->{items} || [] } ]);
			}, $term, 'albums', { limit => $count, _dontPreCache => 1 });
		}
		else {
			return $done->(undef, 'TIDAL has no search') unless $api->can('search');
			_tidalSignedIn($api, sub {
				$api->search(sub {
					my $items = shift;
					return $done->(undef, 'TIDAL did not answer') unless ref $items eq 'ARRAY';
					$done->([ map { _tidalAlbum($_) } grep { ref $_ eq 'HASH' && $_->{id} } @$items ]);
				}, { type => 'albums', search => $term, limit => $count });
			}, $done);
		}
		1;
	};
	if (!$ok && $@) { $log->warn("search: $@") if $log; $done->(undef, "$service failed") }
}

sub _qobuzAlbum {
	my $a = shift;
	my $image = ref $a->{image} eq 'HASH' && Plugins::Qobuz::API::Common->can('getImageFromImagesHash')
		? eval { Plugins::Qobuz::API::Common->getImageFromImagesHash($a->{image}) } : (!ref $a->{image} ? $a->{image} : undef);
	return { id => "$a->{id}", title => $a->{title} // '', version => $a->{version} // '', artist => _artistOf($a),
		year => substr($a->{release_date_stream} || $a->{release_date_original} || '', 0, 4), image => $image // '',
		hires => ($a->{hires_streamable} || $a->{hires}) ? 1 : 0, bits => $a->{maximum_bit_depth} // '', rate => $a->{maximum_sampling_rate} // '',
		explicit => $a->{parental_warning} ? 1 : 0, url => "qobuz:album:$a->{id}",
		released => $a->{release_date_original} || $a->{release_date_stream} || '',   # the day it came out: release dates' second source
		genre => (ref $a->{genre} eq 'HASH' ? $a->{genre}->{name} : undef) // '', duration => $a->{duration} // '', lossless => $a->{maximum_bit_depth} ? 1 : 0 };
}

sub _tidalAlbum {
	my $a = shift;
	my $tags = ref $a->{mediaMetadata} eq 'HASH' && ref $a->{mediaMetadata}->{tags} eq 'ARRAY' ? $a->{mediaMetadata}->{tags} : [];
	# getImageUrl rewrites the album's cover in place: a copy is given (the plugin's cache keeps its own)
	my $image = Plugins::TIDAL::API->can('getImageUrl') ? eval { Plugins::TIDAL::API->getImageUrl({ %$a }, 0, 'album') } : undef;
	return { id => "$a->{id}", title => $a->{title} // '', version => $a->{version} // '', artist => _artistOf($a),
		year => substr($a->{releaseDate} || '', 0, 4), image => $image // '', hires => (grep { /HIRES/ } @$tags) ? 1 : 0,
		bits => '', rate => '', explicit => $a->{explicit} ? 1 : 0, url => "tidal://album:$a->{id}", released => $a->{releaseDate} || '',
		genre => '', duration => $a->{duration} // '', lossless => ((grep { /LOSSLESS/ } @$tags) || ($a->{audioQuality} // '') =~ /LOSSLESS/) ? 1 : 0 };   # TIDAL names no genre
}

sub _albumsOut {
	my ($request, $albums) = @_;
	my $i = 0;
	for my $album (@$albums) {
		$request->addResultLoop('albums_loop', $i, $_, $album->{$_} // '') for qw(id title version artist year image hires bits rate explicit url released);
		$i++;
	}
	$request->addResult('count', $i);
}

# ---- an album and its tracks ---------------------------------------------------------------------------------------------
# [then] gets (album facts, tracks [{ id, title, duration, tracknum, disc, url }]); a failure is [done]'s.
sub _read {
	my ($service, $api, $client, $id, $then, $done) = @_;
	if ($service eq 'qobuz') {
		return $done->(undef, 'Qobuz cannot read albums') unless $api->can('getAlbum') && Plugins::Qobuz::API::Common->can('getUrl');
		$api->getAlbum(sub {
			my $al = shift;
			# undef: not found, or not streamable (the plugin drops those): never an empty album
			return $done->(undef, 'Qobuz has no such album to play') unless ref $al eq 'HASH';
			my $items = ref $al->{tracks} eq 'HASH' ? ($al->{tracks}->{items} || []) : [];
			my @tracks = map { { id => "$_->{id}", title => $_->{title} // '', duration => $_->{duration} // '', tracknum => $_->{track_number} // '',
				disc => $_->{media_number} // '', work => $_->{work} // '', url => Plugins::Qobuz::API::Common->getUrl($client, $_) } }
				grep { ref $_ eq 'HASH' && $_->{id} && ($_->{streamable} // 1) } @$items;
			$then->({ %{ _qobuzAlbum($al) }, title => $al->{title} // '' }, \@tracks);
		}, $id);
	}
	else {
		return $done->(undef, 'TIDAL cannot read albums') unless $api->can('album') && $api->can('albumTracks');
		_tidalSignedIn($api, sub {
			$api->album(sub {
				my $al = shift;
				return $done->(undef, 'TIDAL has no such album') unless ref $al eq 'HASH' && $al->{id};
				$api->albumTracks(sub {
					my $items = shift;
					my $format = Plugins::TIDAL::API->can('getFormat') ? (eval { Plugins::TIDAL::API::getFormat() } || 'flc') : 'flc';
					# no tracks is a failure too (the plugin answers [] for both)
					return $done->(undef, 'TIDAL gave no tracks') unless ref $items eq 'ARRAY' && @$items;
					my @tracks = map { { id => "$_->{id}", title => $_->{title} // '', duration => $_->{duration} // '', tracknum => $_->{tracknum} // '',
						disc => $_->{disc} // '', url => "tidal://$_->{id}.$format" } } grep { ref $_ eq 'HASH' && $_->{id} } @$items;
					$then->(_tidalAlbum($al), \@tracks);
				}, $id);
			}, $id);
		}, $done);
	}
}

sub _album {
	my $request = shift;
	my ($service, $id) = ($request->getParam('service') || '', $request->getParam('id') // '');
	my $done = _once($request);
	return $done->(undef, 'no album id') unless length $id;
	my ($api, $why) = _api($service, $request->client);
	return $done->(undef, $why) unless $api;
	my $ok = eval {
		_read($service, $api, $request->client, $id, sub {
			my ($al, $tracks) = @_;
			$done->(sub {
				my $r = shift;
				$r->addResult($_, $al->{$_} // '') for qw(id title version artist year image hires url released genre bits rate lossless duration);
				my $i = 0;
				for my $t (@$tracks) { $r->addResultLoop('tracks_loop', $i, $_, $t->{$_} // '') for qw(id title duration tracknum disc url work); $i++ }
				$r->addResult('count', $i);
			});
		}, $done);
		1;
	};
	if (!$ok && $@) { $log->warn("album: $@"); $done->(undef, "$service failed") }
}

# ---- an album's cover, for the plugin's own screens (Listen Later's albums saved with none, item 124; MppLater llCoversMore)
# [cb]->(address) once, or [cb]->(undef): no account, no such album, or no answer in time. The server asks `mallard album`.
sub cover {
	my ($service, $id, $client, $cb) = @_;
	my $answered = 0;
	my $done = sub { return if $answered++; $cb->(shift) };
	Slim::Utils::Timers::setTimer(undef, time() + WAIT, sub { $done->(undef) });
	my ($api) = _api($service, $client);
	return $done->(undef) unless $api && length($id // '');
	my $ok = eval {
		if ($service eq 'qobuz') {
			return $done->(undef) unless $api->can('getAlbum');
			$api->getAlbum(sub { my $al = shift; $done->(ref $al eq 'HASH' ? _qobuzAlbum($al)->{image} || undef : undef) }, $id);
		}
		else {
			return $done->(undef) unless $api->can('album');
			_tidalSignedIn($api, sub {
				$api->album(sub { my $al = shift; $done->(ref $al eq 'HASH' && $al->{id} ? _tidalAlbum($al)->{image} || undef : undef) }, $id);
			}, sub { $done->(undef) });
		}
		1;
	};
	if (!$ok && $@) { $log->warn("cover: $@") if $log; $done->(undef) }
}

# A Qobuz album's record label from the Qobuz plugin's own API (the album it holds), for the label scan (item 242): the
# name; '' when Qobuz answered with none; undef when Qobuz couldn't be asked (not enabled, no account, no answer) — then
# the scan asks Lyrion's album info instead. Never through Lyrion's album info menu, which runs every plugin's handler.
sub qobuzLabel {
	my ($id, $cb) = @_;
	my $answered = 0;
	my $done = sub { return if $answered++; $cb->(shift) };
	Slim::Utils::Timers::setTimer(undef, time() + WAIT, sub { $done->(undef) });
	my ($api) = _api('qobuz', undef);
	return $done->(undef) unless $api && length($id // '') && $api->can('getAlbum');
	my $ok = eval {
		$api->getAlbum(sub {
			my $al = shift;
			return $done->(undef) unless ref $al eq 'HASH' && defined $al->{id};
			my $l = ref $al->{label} eq 'HASH' ? $al->{label}{name} : undef;
			$done->(defined $l ? Plugins::MallardHelper::JS::trim('' . $l) : '');
		}, $id);
		1;
	};
	if (!$ok && $@) { $log->warn("qobuzLabel: $@") if $log; $done->(undef) }
}

sub _cover {
	my $request = shift;
	my $done = _once($request);
	cover($request->getParam('service') || '', $request->getParam('id') // '', $request->client, sub {
		my $url = shift;
		$done->(sub { $_[0]->addResult('image', $url // '') });
	});
}

# ---- in the service's library (Qobuz's favourite albums, TIDAL's collection) -----------------------------------------
sub _library {
	my $request = shift;
	my ($service, $id, $set) = ($request->getParam('service') || '', $request->getParam('id') // '', $request->getParam('set'));
	my $done = _once($request);
	return $done->(undef, 'no album id') unless length $id;
	my ($api, $why) = _api($service, $request->client);
	return $done->(undef, $why) unless $api;
	my $answer = sub { my ($in, $changed, $confirmed) = @_;
		$done->(sub { $_[0]->addResult('in_library', $in ? 1 : 0); $_[0]->addResult('changed', $changed ? 1 : 0); $_[0]->addResult('confirmed', $confirmed ? 1 : 0) }) };
	my $ok = eval {
		if ($service eq 'qobuz') { _qobuzLibrary($api, "$id", $set, $answer, $done) }
		else                     { _tidalLibrary($api, "$id", $set, $answer, $done) }
		1;
	};
	if (!$ok && $@) { $log->warn("library: $@"); $done->(undef, "$service failed") }
}

# Qobuz: its own status for the album, asked past its minute's cache; changed with its own create/deleteFavorite (which
# clear that cache only after calling back: the read after asks past it again).
sub _qobuzLibrary {
	my ($api, $id, $set, $answer, $done) = @_;
	return $done->(undef, 'Qobuz cannot say') unless $api->can('getUserFavoriteStatus');
	my $refresh = Plugins::Qobuz::API::Common->can('QOBUZ_REFRESH_CACHE') ? Plugins::Qobuz::API::Common::QOBUZ_REFRESH_CACHE() : 2;
	my $status = sub { my $then = shift;
		$api->getUserFavoriteStatus(sub { my $r = shift; return $done->(undef, 'Qobuz did not answer') unless ref $r eq 'HASH'; $then->($r->{status} ? 1 : 0) },
			{ type => 'album', item_id => $id, _cacheAction => $refresh }) };
	$status->(sub {
		my $in = shift;
		return $answer->($in, 0, 1) if !defined $set || $set eq '' || ($set ? 1 : 0) == $in;
		my $change = $set ? 'createFavorite' : 'deleteFavorite';
		return $done->(undef, 'Qobuz cannot change it') unless $api->can($change);
		$api->$change(sub {
			my $r = shift;
			return $done->(undef, 'Qobuz did not answer') unless defined $r;
			$status->(sub { my $now = shift; $answer->($now, $now != $in, $now == ($set ? 1 : 0)) });
		}, { album_ids => $id });
	});
}

# TIDAL: its collection, read again past its month's cache (refreshed when the collection changed); changed with its
# own updateFavorite, which says nothing back — so read again, and a read that lags says confirmed 0.
sub _tidalLibrary {
	my ($api, $id, $set, $answer, $done) = @_;
	return $done->(undef, 'TIDAL cannot say') unless $api->can('getFavorites');
	my $read = sub { my $then = shift;
		$api->getFavorites(sub { my $items = shift; return $done->(undef, 'TIDAL did not answer') unless ref $items eq 'ARRAY';
			$then->((grep { ref $_ eq 'HASH' && "$_->{id}" eq $id } @$items) ? 1 : 0) }, 'albums', 1) };
	_tidalSignedIn($api, sub {
		$read->(sub {
			my $in = shift;
			return $answer->($in, 0, 1) if !defined $set || $set eq '' || ($set ? 1 : 0) == $in;
			return $done->(undef, 'TIDAL cannot change it') unless $api->can('updateFavorite');
			$api->updateFavorite(sub {
				$read->(sub { my $now = shift; my $want = $set ? 1 : 0; $answer->($now == $want ? $now : $want, 1, $now == $want) });
			}, $set ? 'add' : 'remove', 'album', $id);
		});
	}, $done);
}

# ---- play or queue an album on the player ------------------------------------------------------------------------------
sub _play {
	my $request = shift;
	my $client = $request->client;
	my ($service, $id) = ($request->getParam('service') || '', $request->getParam('id') // '');
	my $cmd = $request->getParam('cmd') || 'play';
	my $verb = { play => 'loadtracks', add => 'addtracks', insert => 'inserttracks' }->{$cmd};
	my $done = _once($request);
	return $done->(undef, 'no album id') unless length $id;
	return $done->(undef, 'play, add or insert') unless $verb;
	return $done->(undef, 'no player') unless $client;
	my ($api, $why) = _api($service, $client);
	return $done->(undef, $why) unless $api;
	my $ok = eval {
		_read($service, $api, $client, $id, sub {
			my (undef, $tracks) = @_;
			my @urls = grep { $_ } map { $_->{url} } @$tracks;
			# nothing to play: the queue is left as it is (an error said), never cleared for nothing
			return $done->(undef, 'nothing in that album can be played') unless @urls;
			my $before = eval { Slim::Player::Playlist::count($client) } || 0;
			my $start = $request->getParam('start');
			my @words = ('playlist', $verb, 'listRef', \@urls);
			push @words, undef, $start if $verb eq 'loadtracks' && defined $start && $start =~ /^\d+$/;
			$client->execute(\@words);
			$done->(sub { $_[0]->addResult('count', 0 + @urls); $_[0]->addResult('index', $verb eq 'loadtracks' ? 0 : $before) });
		}, $done);
		1;
	};
	if (!$ok && $@) { $log->warn("play: $@"); $done->(undef, "$service failed") }
}

1;
