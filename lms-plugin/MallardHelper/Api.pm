package Plugins::MallardHelper::Api;

# THE MALLARD API, SERVED BY LYRION (bug-list item 70, Step 3): /mallard/api/… answered by the plugin, in the server's
# own shapes, so the apps can be pointed at Lyrion route by route. lib/plugin-api.e2e (the scratch harness) asks the
# server and the plugin the same questions against one real Lyrion and compares the answers.
#   GET /mallard/api/status            { app: "mallard", version, albums, ready } + the server's paired, core_id, core_name, zone_count, channel
#   GET /mallard/api/search?q=&limit=  as /api/search (labels come with the label work)
#   GET /mallard/api/library/albums    as /api/library/albums (lib/libraryview.js)
#   GET /mallard/api/library/facets    as /api/library/facets
#   GET /mallard/api/album?offset=     as /api/album (Album.pm)
#   POST /mallard/api/play, play-multi, play-track, play-tracks   as the server's: a player that isn't there is 404
#   and the library's browse routes: ApiBrowse.pm; stored playlists: ApiPlaylists.pm; the library's own changes: ApiWrites.pm;
#   the players: ApiZones.pm, their settings: ApiPlayers.pm; the heart: ApiFavourites.pm;
#   the app's settings: ApiSettings.pm; Dynamic Playlists: ApiLive.pm;
#   Random Album Radio and the play-something buttons: ApiRadio.pm; the Shelf's library: ApiShelf.pm;
#   playlist shares: ApiShare.pm; the streaming services and the online library: ApiServices.pm;
#   every plugin's menus: ApiApps.pm; Listen Later's own: ApiListenLater.pm; one search for every app: AppSearch.pm;
#   Home's ListenBrainz rows: ApiLbForYou.pm; Qobuz (its menus read and replayed): ApiQobuz.pm;
#   a streaming album in its service's library: ApiStreamingLib.pm; its page's facts: ApiStreamingAlbum.pm; an artist's albums on the services, an album's versions: ApiDiscography.pm;
#   covers (a redirect to Lyrion's own): ApiImages.pm; a Pitchfork review's album in the library: ApiReviews.pm;
#   an artist's photos, biography and band members: ApiArtistInfo.pm; an album page's About: ApiExtras.pm;
#   finding an album's cover (the editor's grid): ApiCovers.pm; record labels: ApiLabels.pm; the diagnostic log: ApiDiagnostics.pm;
#   Lyrion itself (its connection, prefs, settings page): ApiLyrion.pm; why the stretch pick did or didn't happen: SmartDebug.pm;
#   Lyrion's plugins (installed, updated, removed; its repositories; its restart): ApiLmsPlugins.pm; Mallard's own update: ApiUpdate.pm;
#   the Qobuz plugin's raw menus while diagnostics are on: QobuzDebug.pm;
#   this phone's tracks kept ahead (Opus or bit-perfect): ApiPhone.pm

use strict;
use JSON::XS ();
use JSON::XS::VersionOneAndTwo;
use Time::HiRes ();
use Slim::Web::HTTP;
use Slim::Web::Pages;
use Plugins::MallardHelper::Album;
use Plugins::MallardHelper::ApiBrowse;
use Plugins::MallardHelper::ApiCovers;
use Plugins::MallardHelper::ApiFavourites;
use Plugins::MallardHelper::ApiLabels;
use Plugins::MallardHelper::ApiPitchfork;
use Plugins::MallardHelper::ApiSmartPicks;
use Plugins::MallardHelper::ApiBackups;
use Plugins::MallardHelper::ApiDisplay;
use Plugins::MallardHelper::ApiDiagnostics;
use Plugins::MallardHelper::ApiLyrion;
use Plugins::MallardHelper::SmartDebug;
use Plugins::MallardHelper::ApiLmsPlugins;
use Plugins::MallardHelper::ApiUpdate;
use Plugins::MallardHelper::QobuzDebug;
use Plugins::MallardHelper::ApiPhone;
use Plugins::MallardHelper::ApiPhoneList;
use Plugins::MallardHelper::ApiSignal;
use Plugins::MallardHelper::ApiPhoneHand;
use Plugins::MallardHelper::QobuzWorks;
use Plugins::MallardHelper::ApiTailscale;
use Plugins::MallardHelper::Listener;
use Plugins::MallardHelper::Labels;
use Plugins::MallardHelper::ApiLive;
use Plugins::MallardHelper::ApiBookmarks;
use Plugins::MallardHelper::ApiTags;
use Plugins::MallardHelper::ApiPlayers;
use Plugins::MallardHelper::ApiPlaylists;
use Plugins::MallardHelper::ApiRadio;
use Plugins::MallardHelper::ApiApps;
use Plugins::MallardHelper::ApiArtistInfo;
use Plugins::MallardHelper::ApiListenLater;
use Plugins::MallardHelper::AppSearch;
use Plugins::MallardHelper::ApiLbForYou;
use Plugins::MallardHelper::ApiQobuz;
use Plugins::MallardHelper::ApiStreamingLib;
use Plugins::MallardHelper::ApiStreamingAlbum;
use Plugins::MallardHelper::ApiDiscography;
use Plugins::MallardHelper::ApiExtras;
use Plugins::MallardHelper::ApiImages;
use Plugins::MallardHelper::ApiReviews;
use Plugins::MallardHelper::ApiServices;
use Plugins::MallardHelper::ApiShare;
use Plugins::MallardHelper::ApiShelf;
use Plugins::MallardHelper::ApiSettings;
use Plugins::MallardHelper::ApiWrites;
use Plugins::MallardHelper::ApiZones;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::Views;
use Plugins::MallardHelper::Store;

my $log;
our $REQUEST;   # the request being answered (its headers), while its handler runs
our $VIA;       # the tailnet address it came from (Listener.pm), undef at home: the server's req.viaTailnet
my (%GET, %POST, %DELETE, @PATTERNS);

sub init {
	$log = shift;
	%GET = ('status' => \&_status, Plugins::MallardHelper::ApiTailscale::routes(), 'ping' => sub { $_[1]->(200, { ok => \1 }) }, 'music-mount' => sub { $_[1]->(200, { mounted => \0, path => undef }) }, 'search' => \&_search, 'library/albums' => \&_albums, 'library/facets' => \&_facets, 'album' => \&_album,
		Plugins::MallardHelper::ApiBrowse::routes(), Plugins::MallardHelper::ApiPlaylists::routes(), Plugins::MallardHelper::ApiZones::routes(), Plugins::MallardHelper::ApiSettings::routes(), Plugins::MallardHelper::ApiLive::routes(), Plugins::MallardHelper::ApiBookmarks::routes(), Plugins::MallardHelper::ApiTags::routes(), Plugins::MallardHelper::ApiRadio::routes(), Plugins::MallardHelper::ApiShelf::routes(), Plugins::MallardHelper::ApiServices::routes(), Plugins::MallardHelper::ApiApps::routes(), Plugins::MallardHelper::ApiListenLater::routes(), Plugins::MallardHelper::AppSearch::routes(), Plugins::MallardHelper::ApiLbForYou::routes(), Plugins::MallardHelper::ApiQobuz::routes(), Plugins::MallardHelper::ApiStreamingLib::routes(), Plugins::MallardHelper::ApiStreamingAlbum::routes(), Plugins::MallardHelper::ApiDiscography::routes(), Plugins::MallardHelper::ApiReviews::routes(), Plugins::MallardHelper::ApiArtistInfo::routes(), Plugins::MallardHelper::ApiExtras::routes(), Plugins::MallardHelper::ApiCovers::routes(), Plugins::MallardHelper::ApiLabels::routes(), Plugins::MallardHelper::ApiPitchfork::routes(), Plugins::MallardHelper::ApiSmartPicks::routes(), Plugins::MallardHelper::ApiBackups::routes(), Plugins::MallardHelper::ApiDisplay::routes(), Plugins::MallardHelper::ApiDiagnostics::routes(), Plugins::MallardHelper::ApiLyrion::routes(), Plugins::MallardHelper::SmartDebug::routes(), Plugins::MallardHelper::ApiLmsPlugins::routes(), Plugins::MallardHelper::ApiUpdate::routes(), Plugins::MallardHelper::QobuzDebug::routes(), Plugins::MallardHelper::ApiPhone::routes(), Plugins::MallardHelper::ApiPhoneHand::routes(), Plugins::MallardHelper::ApiImages::routes());
	%POST = ('play' => \&_play, Plugins::MallardHelper::ApiTailscale::posts(), Plugins::MallardHelper::ApiPhone::posts(), Plugins::MallardHelper::ApiPhoneList::posts(), Plugins::MallardHelper::ApiSignal::posts(), Plugins::MallardHelper::ApiPhoneHand::posts(), 'play-multi' => \&_playMulti, 'play-track' => \&_playTrack, 'play-tracks' => \&_playTracks, Plugins::MallardHelper::ApiPlaylists::posts(), Plugins::MallardHelper::ApiWrites::posts(), Plugins::MallardHelper::ApiZones::posts(), Plugins::MallardHelper::ApiFavourites::posts(), Plugins::MallardHelper::ApiPlayers::posts(), Plugins::MallardHelper::ApiServices::posts(), Plugins::MallardHelper::ApiSettings::posts(), Plugins::MallardHelper::ApiLive::posts(), Plugins::MallardHelper::ApiBookmarks::posts(), Plugins::MallardHelper::ApiTags::posts(), Plugins::MallardHelper::ApiRadio::posts(), Plugins::MallardHelper::ApiShare::posts(), Plugins::MallardHelper::ApiApps::posts(), Plugins::MallardHelper::ApiListenLater::posts(), Plugins::MallardHelper::ApiQobuz::posts(), Plugins::MallardHelper::ApiStreamingLib::posts(), Plugins::MallardHelper::ApiLabels::posts(), Plugins::MallardHelper::ApiSmartPicks::posts(), Plugins::MallardHelper::ApiBackups::posts(), Plugins::MallardHelper::ApiDisplay::posts(), Plugins::MallardHelper::ApiDiagnostics::posts(), Plugins::MallardHelper::ApiLyrion::posts(), Plugins::MallardHelper::ApiLmsPlugins::posts(), Plugins::MallardHelper::ApiUpdate::posts());
	%DELETE = (Plugins::MallardHelper::ApiWrites::deletes());
	@PATTERNS = (Plugins::MallardHelper::ApiWrites::patterns(), Plugins::MallardHelper::ApiPlayers::patterns(), Plugins::MallardHelper::ApiImages::patterns(), Plugins::MallardHelper::ApiLabels::patterns(), Plugins::MallardHelper::ApiBackups::patterns(), Plugins::MallardHelper::ApiLyrion::patterns());   # [method, path regex, handler(q, done, captures…)]
	Slim::Web::Pages->addRawFunction(qr{^/mallard/api/}, \&_handle);   # matched against the whole path, its "/" included (Tie::RegexpHash)
	Slim::Web::Pages->addRawFunction(qr{^/api/}, \&_handle);   # the page's own paths (Step 6): the same API at the server's /api/
}

# [data] as JSON, bytes when it is a reference to them (their Content-Type in [headers]), or no body when undef (a
# redirect: [headers] Location); [headers] replace the defaults.
sub _send {
	my ($client, $response, $code, $data, $headers) = @_;
	return unless $client->connected;
	return $data->{__raw}->($client, $response) if ref $data eq 'HASH' && $data->{__raw};   # held open by its route (a phone's event channel)
	if (ref $data eq 'HASH' && $data->{__file}) {   # a file from disk (a phone's track): Lyrion's own sender, Range included
		$response->code($code);
		$response->header('Cache-Control' => 'no-store, no-transform');
		$response->header($_ => $headers->{$_}) for sort keys %{ $headers || {} };
		return Slim::Web::HTTP::sendStreamingFile($client, $response, $data->{type} || 'application/octet-stream', $data->{__file}, undef, 1);
	}
	$response->code($code);
	$response->content_type('application/json; charset=utf-8') if defined $data && ref $data ne 'SCALAR';
	$response->header('Cache-Control' => 'no-store');
	$response->header('Connection' => 'close');
	$response->header($_ => $headers->{$_}) for sort keys %{ $headers || {} };
	my $body = ref $data eq 'SCALAR' ? $$data : defined $data ? encode_json($data) : '';
	reply($client, $response, \$body);
}

# An answer written as Lyrion writes its own pages: queued, and sent as the socket takes it (Connection: close then closes
# it). NEVER HTTP::Daemon's send_response: Lyrion's sockets are non-blocking, so one write meeting a full send buffer stops
# part-way and the rest was lost — over a slow link (a VPN) the web app's scripts and the Shelf's list came cut short.
sub reply {
	my ($client, $response, $bodyRef) = @_;
	utf8::downgrade($$bodyRef, 1) or utf8::encode($$bodyRef);   # bytes, as HTTP::Message made them (wide text: UTF-8)
	$response->header('Content-Length' => length $$bodyRef);
	$response->content('');
	Slim::Web::HTTP::addHTTPResponse($client, $response, $bodyRef, 1, 0);
}

# The query as the server's Express reads it: a repeated key is a list.
sub _query {
	my $uri = shift;
	my %q;
	my @pairs = $uri->query_form;
	while (my ($k, $v) = splice @pairs, 0, 2) {
		utf8::decode($v) unless utf8::is_utf8($v);
		if (exists $q{$k}) { $q{$k} = [ ref $q{$k} ? @{ $q{$k} } : $q{$k}, $v ] } else { $q{$k} = $v }
	}
	return \%q;
}

sub _handle {
	my ($client, $response) = @_;
	my $req = $response->request;
	my ($path) = $req->uri->path =~ m{^/?(?:mallard/)?api/(.*?)/?$};
	my $method = $req->method;
	my $table = $method eq 'GET' ? \%GET : $method eq 'POST' ? \%POST : $method eq 'DELETE' ? \%DELETE : {};
	my $fn = $table->{ $path // '' };
	unless ($fn) {   # a path with an id in it: its captures follow the query and done
		for my $p (@PATTERNS) {
			next unless $p->[0] eq $method && defined $path && (my @cap = $path =~ $p->[1]);
			my $h = $p->[2];
			$fn = sub { $h->(@_, map { my $c = $_; $c =~ s/%([0-9A-Fa-f]{2})/chr(hex($1))/ge; $c } @cap) };
			last;
		}
	}
	return _send($client, $response, 404, { error => 'No such route' }) unless $fn;
	my $q = _query($req->uri);
	if ($req->method eq 'POST') {   # the body, as Express's JSON parser gives it (an empty or broken one: {})
		my $b = length($req->content // '') ? eval { decode_json($req->content) } : undef;
		$q = ref $b eq 'HASH' ? $b : {};
	}
	local $REQUEST = $req;
	local $VIA = Plugins::MallardHelper::Listener::callerOf($client);
	my ($t0, $logged) = (Time::HiRes::time(), Plugins::MallardHelper::ApiDiagnostics::on());
	my $send = !$logged ? sub { _send($client, $response, @_) }
		: sub { Plugins::MallardHelper::ApiDiagnostics::request($method, $path, $_[0], (Time::HiRes::time() - $t0) * 1000); _send($client, $response, @_) };
	eval { $fn->($q, $send); 1 } or do {
		$log->error("mallard api $path: $@") if $log;
		_send($client, $response, 500, { error => 'The plugin failed: see Lyrion\'s log' });
	};
}

sub _plays { my ($p) = Plugins::MallardHelper::Store::view('plays'); ref $p eq 'ARRAY' ? $p : [] }
sub _shownIndex { my $ix = shift; return { %$ix, records => $ix->{shown} || $ix->{records} } }
sub _int { my ($v, $d) = @_; return defined $v && "$v" =~ /^\s*(-?\d+)/ ? $1 + 0 : $d }

sub _status {
	my ($q, $done) = @_;
	my $ix = Plugins::MallardHelper::Index::current();
	my $ss = Plugins::MallardHelper::ApiLyrion::serverStatus();   # the server's fields too (Step 6: the page reads paired)
	$done->(200, { app => 'mallard', version => Plugins::MallardHelper::Plugin::VERSION(), ready => $ix ? \1 : \0, albums => $ix ? 0 + @{ $ix->{records} } : 0,
		tailscale => Plugins::MallardHelper::Tailscale::address(), channel => 'release', paired => \1, core_id => $ss->{uuid}, core_name => 'Lyrion Music Server ' . ($ss->{version} // ''), zone_count => 0 + @{ $ss->{players} } });
}

sub _search {
	my ($q, $done) = @_;
	my $term = $q->{query} // $q->{q} // ''; $term = $term->[0] if ref $term; $term =~ s/^\s+|\s+$//g;
	my $limit = _int($q->{limit}, 40); $limit = 40 unless $limit; $limit = 1 if $limit < 1; $limit = 60 if $limit > 60;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		return $done->(200, { query => $term, results => [], albums => [], labels => [], artists => [], indexed => 0 + @{ $ix->{records} } }) unless length $term;
		my $results = Plugins::MallardHelper::Search::searchAlbums(_shownIndex($ix), $term, $limit);
		$done->(200, { query => $term, indexed => 0 + @{ $ix->{records} }, results => $results, albums => $results,
			labels => (Plugins::MallardHelper::ApiLabels::enabled() ? Plugins::MallardHelper::Labels::search(Plugins::MallardHelper::ApiLabels::labelIndex($ix), Plugins::MallardHelper::Search::normalize($term) // '') : []),
			artists => [ map { { name => $_ } } @{ Plugins::MallardHelper::Search::searchArtists($ix, $term, 8) } ] });
	});
}

# THE LIBRARY'S VIEWS ARE KEPT (the owner's sluggish screens, 1 Dec; the server's libraryViewCache): every page of the
# Library's endless scroll filtered and sorted the whole library again, on Lyrion's one thread. A view is kept by its query
# (not its page), the play log's revision, the labels' signature and the hour (the "added in the last" windows), for the
# index it was made from — the kept ones are dropped when the index is rebuilt. 20 at most, the newest first.
my ($memoIx, @memo);
my $CANON = JSON::XS->new->canonical;
sub _kept {
	my ($ix, $what, $q, $build) = @_;
	($memoIx, @memo) = ($ix) if !$memoIx || $memoIx != $ix;
	my %c = %{ $q || {} }; delete $c{offset}; delete $c{count};
	my (undef, $prev) = Plugins::MallardHelper::Store::view('plays');
	my $key = join "\x1f", $what, $CANON->encode(\%c), $prev // 0, Plugins::MallardHelper::ApiLabels::signature($ix), Plugins::MallardHelper::ReleaseDates::signature(), Plugins::MallardHelper::ApiTags::revision(), int(time() / 3600);
	my ($hit) = grep { $_->[0] eq $key } @memo;
	if ($hit) { @memo = ($hit, grep { $_ != $hit } @memo); return $hit->[1] }
	my $v = $build->();
	unshift @memo, [ $key, $v ];
	splice @memo, 20 if @memo > 20;
	return $v;
}

sub _albums {
	my ($q, $done) = @_;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $view = _kept($ix, 'view', $q, sub { Plugins::MallardHelper::Views::libraryView($ix, $q, _plays(), time() * 1000, \&Plugins::MallardHelper::ApiLabels::labelName, Plugins::MallardHelper::ApiTags::tagsFor()) });
		my $total = @$view;
		my $offset = _int($q->{offset}, 0); $offset = 0 if $offset < 0; $offset = $total if $offset > $total;
		my $count = _int($q->{count}, 60) || 60; $count = 1 if $count < 1; $count = 200 if $count > 200;
		my $end = $offset + $count - 1; $end = $total - 1 if $end > $total - 1;
		$done->(200, { albums => [ map { Plugins::MallardHelper::Views::albumOut($_) } @$view[$offset .. $end] ], offset => $offset, total => $total });
	});
}

sub _facets {
	my ($q, $done) = @_;
	Plugins::MallardHelper::Index::ready(sub { my $ix = shift; $done->(200, _kept($ix, 'facets', {}, sub { Plugins::MallardHelper::Views::facets($ix, _plays(), time() * 1000, \&Plugins::MallardHelper::ApiLabels::labelName, Plugins::MallardHelper::ApiTags::tagsFor()) })) });
}

# ---- an album's page and playing ---------------------------------------------------------------------------------------
sub _isNum { my $v = shift; defined $v && !ref $v && "$v" =~ /^-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i }
sub _isIndex { my $v = shift; defined $v && !ref $v && "$v" =~ /^\d+$/ }

sub _album {
	my ($q, $done) = @_;
	my $offset = _int($q->{offset}, -1);
	return $done->(400, { error => 'Valid offset query parameter required' }) if $offset < 0;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $rec = $ix->{byOffset}{$offset} or return $done->(404, { error => 'Unknown album offset' });
		my $tracks = Plugins::MallardHelper::Album::tracksFor($rec);
		# a classical Qobuz import: the works Lyrion lacks, from Qobuz (item 145)
		Plugins::MallardHelper::QobuzWorks::tracks($rec, $tracks, sub { $done->(200, Plugins::MallardHelper::Album::albumDetail($rec, $tracks, Plugins::MallardHelper::Album::versions($ix, $rec))) });
	});
}

# What every play route checks first, in the server's order; [needs] adds its own checks. Calls [go]($ix, $client, $mode).
sub _playing {
	my ($q, $done, $needs, $go) = @_;
	return if $needs->();
	my $id = $q->{zone_or_output_id};
	return $done->(400, { error => 'zone_or_output_id required' }) unless defined $id && !ref $id && length $id;
	my $mode = $Plugins::MallardHelper::Album::KIND_TO_MODE{ $q->{kind} // '' };
	return $done->(400, { error => $q->{track} // $q->{tracks} ? 'kind must be play_now, queue or play_next' : 'kind required' }) unless $mode;
	my $client = Slim::Player::Client::getClient($id) or return $done->(404, { error => 'No such player' });
	Plugins::MallardHelper::Index::ready(sub { $go->(shift, $client, $mode) });
}

sub _play {
	my ($q, $done) = @_;
	_playing($q, $done, sub { _isNum($q->{offset}) ? 0 : ($done->(400, { error => 'offset required' }), 1) }, sub {
		my ($ix, $client, $mode) = @_;
		my $rec = $ix->{byOffset}{ $q->{offset} } or return $done->(404, { error => 'Unknown album offset' });
		Plugins::MallardHelper::Album::playRecord($client, $rec, $mode);
		$done->(200, { ok => \1 });
	});
}

sub _playMulti {
	my ($q, $done) = @_;
	my $offs = $q->{offsets};
	# Shuffle (an artist's page): Lyrion's own song shuffle switched on BEFORE the load, so it starts anywhere among them —
	# then played as Play Now (Mallard's ArtistHero sent it, and it was refused as no kind at all).
	my $shuffle = ($q->{kind} // '') eq 'shuffle';
	$q = { %$q, kind => 'play_now' } if $shuffle;
	_playing($q, $done, sub { ref $offs eq 'ARRAY' && @$offs ? 0 : ($done->(400, { error => 'offsets required' }), 1) }, sub {
		my ($ix, $client, $mode) = @_;
		Slim::Control::Request::executeRequest($client, ['playlist', 'shuffle', 1]) if $shuffle;
		my ($first, $queued, $failed) = (1, 0, 0);
		for my $off (@$offs) {   # the first that RESOLVES plays as asked, the rest append; one that doesn't is counted
			my $rec = _isNum($off) && $ix->{byOffset}{$off} or do { $failed++; next };
			if (eval { Plugins::MallardHelper::Album::playRecord($client, $rec, $first ? $mode : 'queue'); 1 }) { $queued++; $first = 0 } else { $failed++ }
		}
		$done->(200, { ok => ($queued ? \1 : \0), queued => $queued, failed => $failed, total => 0 + @$offs });
	});
}

sub _playTrack {
	my ($q, $done) = @_;
	_playing($q, $done, sub {
		return ($done->(400, { error => 'offset required' }), 1) unless _isNum($q->{offset});
		return ($done->(400, { error => 'track index required' }), 1) unless _isIndex($q->{track});
		0;
	}, sub {
		my ($ix, $client, $mode) = @_;
		my $rec = $ix->{byOffset}{ $q->{offset} } or return $done->(404, { error => 'Unknown album offset' });
		my $t = Plugins::MallardHelper::Album::tracksFor($rec)->[ $q->{track} ] or return $done->(409, { error => 'Track index out of range (library changed?)' });
		Plugins::MallardHelper::Album::playTracks($client, [ $t->{id} ], $mode);
		$done->(200, { ok => \1, action => $q->{kind}, track => $t->{title} });
	});
}

sub _playTracks {
	my ($q, $done) = @_;
	my $idxs = $q->{tracks};
	_playing($q, $done, sub {
		return ($done->(400, { error => 'offset required' }), 1) unless _isNum($q->{offset});
		return ($done->(400, { error => 'tracks required' }), 1) unless ref $idxs eq 'ARRAY' && @$idxs;
		return ($done->(400, { error => 'track indices must be non-negative integers' }), 1) if grep { !_isIndex($_) } @$idxs;
		0;
	}, sub {
		my ($ix, $client, $mode) = @_;
		my $rec = $ix->{byOffset}{ $q->{offset} } or return $done->(404, { error => 'Unknown album offset' });
		my $tracks = Plugins::MallardHelper::Album::tracksFor($rec);
		my @ids = map { $_->{id} } grep { defined } map { $tracks->[$_] } @$idxs;   # in the order asked; gone ones skipped
		return $done->(409, { error => 'Those tracks are no longer in this album (library changed?)' }) unless @ids;
		Plugins::MallardHelper::Album::playTracks($client, \@ids, $mode);
		$done->(200, { ok => \1, action => $q->{kind}, played => 0 + @ids, missing => @$idxs - @ids });
	});
}

1;
