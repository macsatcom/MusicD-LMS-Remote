package Plugins::MallardHelper::Plugin;

# Mallard's helper for Lyrion (MusicD LMS Remote, bug-list item 59): what the Mallard server needs from Lyrion that its
# JSON-RPC does not give, read through the streaming plugins' own code. The owner's rule: other plugins are NEVER
# changed. This only CALLS the Qobuz and TIDAL plugins' own functions, read-only, each guarded (the plugin enabled, the
# function there, any failure caught), and registers commands under its own word, "mallard", never another plugin's.
#
#   mallard version                      -> version
#   mallard favorites service:qobuz|tidal -> count, albums_loop [{ id, title, version, artist }]
#                                           or error (no count) when the service could not say: never "none"
#   mallard search | album | library, <player> mallard play — Qobuz and TIDAL by album id: ById.pm (1.2.0, item 65)
#   listenlater … — Listen Later (SimonArnold002's, MIT) built in when its own plugin isn't there: Later.pm (1.6.3, item 130)
#   mallard albums <start> <count> — the library's albums with their facts, from Lyrion's database: Library.pm (1.3.0, item 70)
#   mallard store list | get | set — the household's own data, kept in the plugin's database: Store.pm (1.4.0, item 70)
#   /mallard/api/… — the Mallard API served by Lyrion, over the plugin's own index: Api.pm, Index.pm (1.4.3, item 70)
#   and an album's page and playing it: Album.pm (1.4.4); the library's browse routes: ApiBrowse.pm, Browse.pm (1.4.5)
#   <player> mallard stream url:<qobuz://…|tidal://…>
#                                        -> service, track_id, stream_url, mime, samplerate, samplesize, or error:
#                                           the track's stream as the plugin itself would play it on that player (its
#                                           account, its quality, its sample-rate limit), for the Mallard SERVER to
#                                           fetch ahead and hand to the phone (owner, item 59). Never the phone's.
#
# The server served this plugin itself (lib/lmshelper.js) and reads it where LMS has it (`can mallard favorites ?`).

use strict;
use base qw(Slim::Plugin::Base);

use JSON::XS::VersionOneAndTwo;
use MIME::Base64 qw(decode_base64);

use Slim::Control::Request;
use Slim::Utils::Log;
use Slim::Utils::PluginManager;
use Slim::Utils::Prefs;
use Slim::Utils::Timers;
use Plugins::MallardHelper::ById;
use Plugins::MallardHelper::Library;
use Plugins::MallardHelper::Store;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::Api;
use Plugins::MallardHelper::WebApp;
use Plugins::MallardHelper::PhoneFiles;
use Plugins::MallardHelper::ResumeInPlace;
use Plugins::MallardHelper::Phones;
use Plugins::MallardHelper::Transfer;
use Plugins::MallardHelper::Listener;
use Plugins::MallardHelper::Tailscale;
use Plugins::MallardHelper::ArtStore;
use Plugins::MallardHelper::LabelScan;
use Plugins::MallardHelper::ReleaseDates;
use Plugins::MallardHelper::SmartBuild;
use Plugins::MallardHelper::Plays;
use Plugins::MallardHelper::Radio;
use Plugins::MallardHelper::LyrionPlays;
use Plugins::MallardHelper::LyrionViews;
use Plugins::MallardHelper::FileTags;
use Plugins::MallardHelper::OnlineRescan;
use Plugins::MallardHelper::Later;
use Plugins::MallardHelper::Restarts;

use constant VERSION => '1.6.67';
use constant WAIT    => 20;   # seconds a service is given to answer

my $log = Slim::Utils::Log->addLogCategory({
	category     => 'plugin.mallardhelper',
	defaultLevel => 'WARN',
	description  => 'PLUGIN_MALLARDHELPER',
});

# Lyrion stopping or restarting (PluginManager shutdownPlugins): the Tailscale engine stopped NOW — not 30 s later by its
# lease, when a quick restart may already have started another on the same node (item 70's audit) — and the phones'
# players let go (their spools away; never resumed by the next start: powerOnResume PauseOff-NoneOn, Phones.pm).
sub shutdownPlugin {
	eval { Plugins::MallardHelper::Restarts::stopping() };   # who was playing, first: the next start says what this stopped (item 191)
	eval { Plugins::MallardHelper::Tailscale::stop() };
	eval { Plugins::MallardHelper::Phones::stopAll() };
	eval { Plugins::MallardHelper::Later::shutdown() };
}

# After every plugin has started (Lyrion's second pass): the built-in Listen Later's Material shelf and actions (item 130).
sub postinitPlugin { Plugins::MallardHelper::Later::postinit() }

sub initPlugin {
	my $class = shift;
	$class->SUPER::initPlugin(@_);
	#                                                            needsClient isQuery hasTags function
	Slim::Control::Request::addDispatch(['mallard', 'version'],   [0, 1, 0, \&_version]);
	Slim::Control::Request::addDispatch(['mallard', 'favorites'], [0, 1, 1, \&_favorites]);
	Slim::Control::Request::addDispatch(['mallard', 'stream'],    [1, 1, 1, \&_stream]);
	Plugins::MallardHelper::ById::init($log);
	Plugins::MallardHelper::Library::init($log);
	Plugins::MallardHelper::Store::init($log);
	Plugins::MallardHelper::Fold::init($log);   # says in the log if this Perl lacks the Unicode modules
	Plugins::MallardHelper::Index::init($log);
	Plugins::MallardHelper::Api::init($log);
	Plugins::MallardHelper::ApiDiagnostics::init();
	eval { Plugins::MallardHelper::Restarts::started() };   # what stopped Lyrion last, and whom it stopped (item 191)
	Plugins::MallardHelper::PhoneFiles::init($log);   # the phones' tracks kept ahead (Step 78)
	Plugins::MallardHelper::Phones::init($log);   # the phones as Lyrion's players (Step 78c)
	Plugins::MallardHelper::ResumeInPlace::init($log);   # a paused phone goes on where it stopped (item 259)
	Plugins::MallardHelper::Transfer::init();   # the last zone that played, for the queue's handover (item 219)
	Plugins::MallardHelper::Listener::init();   # the tailnet's one way in (Step 79)
	Plugins::MallardHelper::Tailscale::init($log, \&Plugins::MallardHelper::Listener::port, \@Plugins::MallardHelper::Listener::PREFIXES);   # away from home, once switched on
	Plugins::MallardHelper::WebApp::init();   # after the API: its paths stay the API's
	Plugins::MallardHelper::Radio::init($log);
	Plugins::MallardHelper::OnlineRescan::init($log);   # Lyrion's online library kept up (item 147)
	Plugins::MallardHelper::Leftovers::init($log);      # a removed service's albums cleared on asking (item 159)
	Plugins::MallardHelper::LyrionPlays::init($log);    # the phone's plays in Lyrion's play counts (item 149)
	Plugins::MallardHelper::LyrionViews::init($log);    # tags and bookmarks as Lyrion's library views (item 154)
	Plugins::MallardHelper::FileTags::init($log);       # tags read from the music files (item 157)
	Plugins::MallardHelper::ApiApps::init($log);
	Plugins::MallardHelper::Later::init($log);   # Listen Later built in, unless the original plugin is there (item 130)
	Plugins::MallardHelper::ApiListenLater::init($log);
	Plugins::MallardHelper::ArtStore::init($log);
	Plugins::MallardHelper::LabelScan::init($log);
	Plugins::MallardHelper::ReleaseDates::init($log);
	Plugins::MallardHelper::SmartBuild::init($log);
	Plugins::MallardHelper::Plays::init($log);
	Plugins::MallardHelper::Backup::init($log);
}

sub _version {
	my $request = shift;
	$request->addResult('version', VERSION);
	$request->setStatusDone();
}

# The service's favourite albums, answered once: [done] takes (albums) or (undef, why).
sub _favorites {
	my $request = shift;
	my $service = $request->getParam('service') || '';
	my $client  = $request->client;
	my $answered = 0;

	my $done = sub {
		my ($albums, $why) = @_;
		return if $answered++;
		if (ref $albums eq 'ARRAY') {
			my $i = 0;
			for my $album (@$albums) {
				$request->addResultLoop('albums_loop', $i, 'id', "$album->{id}");
				$request->addResultLoop('albums_loop', $i, 'title', $album->{title} // '');
				$request->addResultLoop('albums_loop', $i, 'version', $album->{version} // '');
				$request->addResultLoop('albums_loop', $i, 'artist', $album->{artist} // '');
				$i++;
			}
			$request->addResult('count', $i);
		}
		else {
			$request->addResult('error', $why || 'no answer');
		}
		$request->setStatusDone();
	};

	$request->setStatusProcessing();
	# A service that never calls back is answered "no answer", not left hanging (the answer is given once).
	Slim::Utils::Timers::setTimer(undef, time() + WAIT, sub { $done->(undef, 'the service did not answer in time') });

	if    ($service eq 'qobuz') { _qobuz($client, $done) }
	elsif ($service eq 'tidal') { _tidal($client, $done) }
	else                        { $done->(undef, 'unknown service') }
}

sub _enabled {
	my ($module, $function) = @_;
	return Slim::Utils::PluginManager->isEnabled($module) && $module->can($function);
}

sub _artistOf {
	my $album = shift;
	return $album->{artist}->{name} if ref $album->{artist} eq 'HASH' && defined $album->{artist}->{name};
	return $album->{artists}->[0]->{name} if ref $album->{artists} eq 'ARRAY' && ref $album->{artists}->[0] eq 'HASH';
	return '';
}

sub _albums {
	my $items = shift;
	return [ map { { id => $_->{id}, title => $_->{title}, version => $_->{version}, artist => _artistOf($_) } }
		grep { ref $_ eq 'HASH' && defined $_->{id} } @$items ];
}

# Qobuz: its own getUserFavorites (Plugins::Qobuz::API), which it keeps a minute per account.
sub _qobuz {
	my ($client, $done) = @_;
	return $done->(undef, 'Qobuz is not enabled') unless _enabled('Plugins::Qobuz::Plugin', 'getAPIHandler');
	my $api = eval { Plugins::Qobuz::Plugin::getAPIHandler($client) };
	return $done->(undef, 'no Qobuz account') unless $api && $api->can('getUserFavorites');
	my $ok = eval {
		$api->getUserFavorites(sub {
			my $favorites = shift;
			return $done->(undef, 'Qobuz did not answer') unless ref $favorites eq 'HASH';
			my $albums = ref $favorites->{albums} eq 'HASH' ? ($favorites->{albums}->{items} || []) : [];
			$done->(_albums($albums));
		});
		1;
	};
	unless ($ok) {
		$log->warn("Qobuz favourites: $@");
		$done->(undef, 'Qobuz failed');
	}
}

# TIDAL: its own getFavorites (Plugins::TIDAL::API::Async), refreshed only when the collection changed.
sub _tidal {
	my ($client, $done) = @_;
	return $done->(undef, 'TIDAL is not enabled') unless _enabled('Plugins::TIDAL::Plugin', 'getAPIHandler');
	my $api = eval { Plugins::TIDAL::Plugin::getAPIHandler($client) };
	return $done->(undef, 'no TIDAL account') unless $api && $api->can('getFavorites');
	# signed in first: a lost sign-in reads as an empty collection, which its plugin keeps a month — never "none"
	my $ok = eval {
		Plugins::MallardHelper::ById::_tidalSignedIn($api, sub {
			$api->getFavorites(sub {
				my $items = shift;
				return $done->(undef, 'TIDAL did not answer') unless ref $items eq 'ARRAY';
				$done->(_albums($items));
			}, 'albums', 1);
		}, $done);
		1;
	};
	unless ($ok) {
		$log->warn("TIDAL favourites: $@");
		$done->(undef, 'TIDAL failed');
	}
}

# A streaming track's stream, answered once: [done] takes ({ stream_url, … }) or (undef, why).
sub _stream {
	my $request = shift;
	my $url     = $request->getParam('url') || '';
	my $client  = $request->client;
	my $answered = 0;

	my $done = sub {
		my ($info, $why) = @_;
		return if $answered++;
		if (ref $info eq 'HASH' && $info->{stream_url}) {
			for my $k (qw(service track_id stream_url mime samplerate samplesize)) {
				$request->addResult($k, "$info->{$k}") if defined $info->{$k};
			}
		}
		else {
			$request->addResult('error', $why || 'no answer');
		}
		$request->setStatusDone();
	};

	$request->setStatusProcessing();
	Slim::Utils::Timers::setTimer(undef, time() + WAIT, sub { $done->(undef, 'the service did not answer in time') });

	if    ($url =~ m{^qobuz://})              { _qobuzStream($client, $url, $done) }
	elsif ($url =~ m{^(?:tidal|wimp)://(\d+)}) { _tidalStream($client, $1, $done) }
	else                                      { $done->(undef, 'not a Qobuz or TIDAL track') }
}

# Qobuz: as its ProtocolHandler's getNextTrack — crackUrl, getFileInfo (what the stream is), getFileUrl (where).
sub _qobuzStream {
	my ($client, $url, $done) = @_;
	return $done->(undef, 'Qobuz is not enabled') unless _enabled('Plugins::Qobuz::Plugin', 'getAPIHandler')
		&& Plugins::Qobuz::ProtocolHandler->can('crackUrl');
	my ($id, $format) = eval { Plugins::Qobuz::ProtocolHandler->crackUrl($url) };
	return $done->(undef, 'not a Qobuz track') unless $id;
	my $api = eval { Plugins::Qobuz::Plugin::getAPIHandler($client) };
	return $done->(undef, 'no Qobuz account') unless $api && $api->can('getFileInfo') && $api->can('getFileUrl');
	my $ok = eval {
		$api->getFileInfo(sub {
			my $info = shift;
			return $done->(undef, 'Qobuz did not answer') unless ref $info eq 'HASH';
			$api->getFileUrl(sub {
				my $stream = shift;
				return $done->(undef, 'Qobuz gave no stream') unless $stream && !ref $stream;
				$done->({ service => 'qobuz', track_id => $id, stream_url => $stream, mime => $info->{mime_type},
					samplerate => $info->{sampling_rate}, samplesize => $info->{bit_depth} });
			}, $id, $format, $client);
		}, $id, $format);
		1;
	};
	unless ($ok) {
		$log->warn("Qobuz stream: $@");
		$done->(undef, 'Qobuz failed');
	}
}

# TIDAL: as its ProtocolHandler's getNextTrack — getTrackUrl at the plugin's own quality (HI_RES that isn't a plain
# stream asked again as LOSSLESS), its manifest's first url. Only plain streams, as the plugin plays.
sub _tidalStream {
	my ($client, $id, $done) = @_;
	return $done->(undef, 'TIDAL is not enabled') unless _enabled('Plugins::TIDAL::Plugin', 'getAPIHandler');
	my $api = eval { Plugins::TIDAL::Plugin::getAPIHandler($client) };
	return $done->(undef, 'no TIDAL account') unless $api && $api->can('getTrackUrl');
	my $quality = eval { preferences('plugin.tidal')->get('quality') } || 'LOSSLESS';
	my $ok = eval { _tidalAsk($api, $id, $quality, $quality eq 'HI_RES', $done); 1 };
	unless ($ok) {
		$log->warn("TIDAL stream: $@");
		$done->(undef, 'TIDAL failed');
	}
}

sub _tidalAsk {
	my ($api, $id, $quality, $fallback, $done) = @_;
	$api->getTrackUrl(sub {
		my $r = shift;
		my $plain = ref $r eq 'HASH' && ($r->{manifestMimeType} || '') =~ m{application/vnd\.tidal\.bt};
		return _tidalAsk($api, $id, 'LOSSLESS', 0, $done) if ref $r eq 'HASH' && !$plain && $fallback;
		return $done->(undef, 'TIDAL did not answer') unless $plain;
		my $m = eval { decode_json(decode_base64($r->{manifest})) };
		return $done->(undef, 'TIDAL gave no stream') unless ref $m eq 'HASH' && ref $m->{urls} eq 'ARRAY' && $m->{urls}->[0];
		$done->({ service => 'tidal', track_id => $id, stream_url => $m->{urls}->[0], mime => $m->{mimeType},
			samplerate => $r->{sampleRate}, samplesize => $r->{bitDepth} });
	}, $id, { audioquality => $quality, playbackmode => 'STREAM', assetpresentation => 'FULL' });
}

1;
