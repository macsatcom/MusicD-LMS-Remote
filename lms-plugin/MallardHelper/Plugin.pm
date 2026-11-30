package Plugins::MallardHelper::Plugin;

# Mallard's helper for Lyrion (MusicD LMS Remote, bug-list item 59): what the Mallard server needs from Lyrion that its
# JSON-RPC does not give, read through the streaming plugins' own code. The owner's rule: other plugins are NEVER
# changed. This only CALLS the Qobuz and TIDAL plugins' own functions, read-only, each guarded (the plugin enabled, the
# function there, any failure caught), and registers commands under its own word, "mallard", never another plugin's.
#
#   mallard version                      -> version
#   mallard favorites service:qobuz|tidal -> count, albums_loop [{ id, title, version, artist }]
#                                           or error (no count) when the service could not say: never "none"
#
# The server served this plugin itself (lib/lmshelper.js) and reads it where LMS has it (`can mallard favorites ?`).

use strict;
use base qw(Slim::Plugin::Base);

use Slim::Control::Request;
use Slim::Utils::Log;
use Slim::Utils::PluginManager;
use Slim::Utils::Timers;

use constant VERSION => '1.0.0';
use constant WAIT    => 20;   # seconds a service is given to answer

my $log = Slim::Utils::Log->addLogCategory({
	category     => 'plugin.mallardhelper',
	defaultLevel => 'WARN',
	description  => 'PLUGIN_MALLARDHELPER',
});

sub initPlugin {
	my $class = shift;
	$class->SUPER::initPlugin(@_);
	#                                                            needsClient isQuery hasTags function
	Slim::Control::Request::addDispatch(['mallard', 'version'],   [0, 1, 0, \&_version]);
	Slim::Control::Request::addDispatch(['mallard', 'favorites'], [0, 1, 1, \&_favorites]);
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
	my $ok = eval {
		$api->getFavorites(sub {
			my $items = shift;
			return $done->(undef, 'TIDAL did not answer') unless ref $items eq 'ARRAY';
			$done->(_albums($items));
		}, 'albums', 1);
		1;
	};
	unless ($ok) {
		$log->warn("TIDAL favourites: $@");
		$done->(undef, 'TIDAL failed');
	}
}

1;
