package Plugins::MallardHelper::Phones;

# A PHONE AS ONE OF LYRION'S PLAYERS, FROM THE PLUGIN (bug-list item 70, Step 78c; = lib/phoneplayers.js, the hello/bye
# half of lib/phone-routes.js, and lib/relayrecover.js). Each phone that says hello gets its own player (Relay.pm) under a
# MAC made from its id, so Lyrion keeps its settings and queue; Lyrion streams it each track's own bytes and the phone
# plays them one item per track — the file itself (bit-perfect) or Opus, as it asks per track. Its volume is the phone's
# own (the player is fixed at 100% here). The player's commands reach the phone over its event channel (SSE, events()).
#   macFor($deviceId), isPhonePlayer($id)          pure (lib/plugin-parity-relay.test.js)
#   hello({deviceId, name, ip, maxRate}), bye($id, $now), events($id, $httpClient, $response), report($id, $ev),
#   relayOf($id), playerFor($ip), list(), nameOf($id), say($id, $text), resumesInPlace($id), levelOf($id), setVolume($id, $q)

use strict;
use Plugins::MallardHelper::Nested;
use Time::HiRes ();
use Digest::SHA1 ();
use JSON::XS ();
use Plugins::MallardHelper::Relay;
use Plugins::MallardHelper::PhoneLevel;
# PhoneFiles.pm: loaded by Plugin.pm (it needs Lyrion; this file is also read by plain Perl for its pure half)

use constant IDLE_S => 15 * 60;    # a phone with no channel open and not heard from for this long: its player stopped
use constant QUIET_S => 2;         # how long a leaving phone's player waits for Lyrion to pause it (item 60)
use constant TRIES => 2;
use constant EPISODE_S => 120;
use constant SAY_NO_AUDIO => "Lyrion sent no audio for this track \x{2014} restart Lyrion if it keeps happening";

my $log;
my %phones;   # id → { id, name, ip, seen, maxRate, relay, events: { httpClient → response }, leaving }
my %names;    # id → name, kept after its player stops
my %recover;  # id → { busy, tries, at }
my $JSON = JSON::XS->new->utf8->canonical;

sub init {
	$log = shift;
	Slim::Web::HTTP::addCloseHandler(\&_gone);   # global, no remove: one, dispatching by connection
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 60, \&_sweep);
}

# ---- pure ---------------------------------------------------------------------------------------------------------------
# A stable, locally administered MAC for a phone ("02:6d:…": 02 local, 6d "m" for Mallard).
sub macFor { join(':', '02', '6d', map { sprintf '%02x', $_ } unpack('C4', Digest::SHA1::sha1('mallard-phone:' . (shift // '')))) }
# Whether a player id is one of these phones'.
sub isPhonePlayer { (shift // '') =~ /^02:6d:/i ? 1 : 0 }
# A device id as the apps send it.
sub okDevice { (shift // '') =~ /^[A-Za-z0-9_.-]{4,80}$/ ? 1 : 0 }

# ---- the players --------------------------------------------------------------------------------------------------------
sub _dir { my $id = shift; $id =~ s/://g; return (Slim::Utils::Prefs::preferences('server')->get('cachedir') || '/tmp') . "/mallard-relay/$id" }

sub _start {
	my $p = shift;
	return if $p->{relay};
	my $id = $p->{id};
	$p->{relay} = Plugins::MallardHelper::Relay->new({ mac => $id, name => $p->{name}, maxRate => $p->{maxRate}, dir => _dir($id), log => $log,
		send => sub { _tell($p, shift) },
		identify => sub { my ($fresh, $cb) = @_; my $c = Slim::Player::Client::getClient($id); $c ? Plugins::MallardHelper::PhoneFiles::identify($c, $fresh, $cb) : $cb->(undef) },
		stalled => sub { _stalled($id) } })->start;
	$log->info("phone player \"$p->{name}\" ($id) started") if $log;
	_up($id, 10);
}

# Once Lyrion knows it: FIXED AT 100% (its volume is the phone's own), no direct streaming (every track through Lyrion and
# so through the player), and never resumed by Lyrion on its own when it says hello again (item 60).
sub _up {
	my ($id, $left) = @_;
	my $c = Slim::Player::Client::getClient($id);
	if (!$c) { Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 1, sub { _up($id, $left - 1) if $phones{$id} && $left > 1 }); return }
	my $cp = Slim::Utils::Prefs::preferences('server')->client($c);
	$cp->set('digitalVolumeControl', 0);
	$cp->set('mp3StreamingMethod', 1);
	$cp->set('powerOnResume', 'PauseOff-NoneOn');
	Slim::Control::Request::executeRequest($c, ['mixer', 'volume', 100]);
	$log->info("phone player $id: fixed at 100%, no direct streaming") if $log;
}

sub _halt { my $p = shift; if (my $r = delete $p->{relay}) { $r->stop } }

# A phone said hello (at home or away): its player, started if it isn't. [maxRate] is the highest rate it takes (its USB
# DAC's); a change of it says hello to Lyrion again with the new one. [ip]: the tailnet address it came in on (away).
sub hello {
	my $h = shift;
	my $id = macFor($h->{deviceId});
	my $name = $h->{name} // ''; $name =~ s/^\s+|\s+$//g; $name = substr($name, 0, 60); $name = 'Mallard phone' unless length $name;
	my $rate = int($h->{maxRate} || 0) || 192000; $rate = 44100 if $rate < 44100; $rate = 768000 if $rate > 768000;
	my $p = $phones{$id} ||= { id => $id, name => $name, ip => undef, seen => 0, maxRate => $rate, events => {} };
	$p->{leaving} = 0;   # back before its bye finished (the network flapping at the door): kept, as it was
	$p->{seen} = time(); $p->{ip} = $h->{ip}; $p->{name} = $names{$id} = $name;
	if ($p->{maxRate} != $rate) { _halt($p); $p->{maxRate} = $rate }
	_start($p);
	return { player_id => $id, name => $name, mode => 'exact' };
}

# An event for the phone's channel (every connection it has open).
sub _tell {
	my ($p, $ev) = @_;
	my $line = 'data: ' . $JSON->encode($ev) . "\n\n";
	for my $c (values %{ $p->{events} }) { Slim::Web::HTTP::addHTTPResponse($c->[0], $c->[1], \$line, 0, 1) if $c->[0]->connected }
}

# The phone gone home to a room (or gone): its player stopped. A player that leaves Lyrion while Lyrion thinks it PLAYS is
# remembered as playing and RESUMED on its next hello (item 60), so it is paused first, while still connected.
sub bye {
	my ($id, $now) = @_;
	my $p = $phones{$id} or return 0;
	return 1 if $p->{leaving} && !$now;
	$p->{leaving} = 1;
	my $go = sub {
		return unless $p->{leaving} && $phones{$id} && $phones{$id} == $p;   # said hello again meanwhile: kept
		_halt($p);
		for my $c (values %{ $p->{events} }) { my $e = ''; Slim::Web::HTTP::addHTTPResponse($c->[0], $c->[1], \$e, 0, 0) if $c->[0]->connected }
		$p->{events} = {};
		delete $phones{$id};
		$log->info("phone player \"$p->{name}\" stopped") if $log;
	};
	my $c = Slim::Player::Client::getClient($id);
	if ($now || !$p->{relay} || !$c || !$c->isPlaying) { $go->(); return 1 }
	Slim::Control::Request::executeRequest($c, ['pause', 1]);
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 0.5, $go);   # the pause reaches the player before it leaves
	return 1;
}

# The player's channel to the phone (Server-Sent Events, held open): every command for it, as it happens. 0 when there is
# no such phone. no-transform: a compressing proxy would hold the channel's few bytes back.
sub events {
	my ($id, $httpClient, $response) = @_;
	my $p = $phones{$id};
	return 0 unless $p && $p->{relay};
	$p->{seen} = time();
	$response->code(200);
	$response->content_type('text/event-stream');
	$response->header('Cache-Control' => 'no-store, no-transform');
	$response->header('X-Accel-Buffering' => 'no');
	$response->header('Connection' => 'close');
	my $hello = "retry: 2000\n\n";
	Slim::Web::HTTP::addHTTPResponse($httpClient, $response, \$hello, 1, 1);
	$p->{events}{$httpClient} = [$httpClient, $response];
	_ping($httpClient, $id);
	return 1;
}

# A comment every 15 s keeps the channel open (Lyrion closes a connection 75 s after its last write).
sub _ping {
	my ($httpClient, $id) = @_;
	my $p = $phones{$id};
	return unless $p && $p->{events}{$httpClient} && $httpClient->connected;
	Slim::Utils::Timers::setTimer($httpClient, Time::HiRes::time() + 15, sub {
		my $c = $p->{events}{$httpClient} or return;
		my $ping = ": ping\n\n";
		Slim::Web::HTTP::addHTTPResponse($c->[0], $c->[1], \$ping, 0, 1) if $httpClient->connected;
		_ping($httpClient, $id);
	});
}

sub _gone {
	my $httpClient = shift;
	for my $p (values %phones) { if (delete $p->{events}{$httpClient}) { $p->{seen} = time() } }   # its ping stops by itself
}

# What the phone says of its playing (Relay phoneEvent). 0 when there is no such phone.
sub report {
	my ($id, $ev) = @_;
	my $p = $phones{$id};
	return 0 unless $p && $p->{relay};
	$p->{seen} = time();
	if (my $v = Plugins::MallardHelper::PhoneLevel::reported($ev)) { $p->{level} = $v }   # its own volume (item 260)
	$p->{relay}->phoneEvent($ev);
	return 1;
}

# Phone [id]'s own volume as it last said it ({ level, muted }; level undef when fixed), undef when not known (item 260).
sub levelOf { my $p = $phones{ shift // '' }; $p && $p->{relay} ? $p->{level} : undef }

# Another device's volume for phone [id]'s player (an /api/volume body): sent to the phone, which sets its own (item 260).
# 1 when sent; 0 when there is no such phone listening (Lyrion's own volume is used then); -1 for a bad body.
sub setVolume {
	my ($id, $q) = @_;
	my $p = $phones{ $id // '' };
	return 0 unless $p && $p->{relay} && %{ $p->{events} };
	my ($ev, $to) = Plugins::MallardHelper::PhoneLevel::command($q, $p->{level});
	return -1 unless $ev;
	_tell($p, $ev);
	if ($p->{level}) {   # the screens show the new level at once; the phone's next report confirms it
		$p->{level}{level} = $to if defined $to && defined $p->{level}{level};
		$p->{level}{muted} = ${ $ev->{mute} } ? 1 : 0 if exists $ev->{mute};
	}
	return 1;
}

# Whether phone [id]'s paused track can simply go on (item 259, ResumeInPlace.pm): its relay holds the track the phone was
# playing, connected to Lyrion, and the phone listens on its channel to be told "resume".
sub resumesInPlace { my $p = $phones{ shift // '' }; return $p && $p->{relay} && %{ $p->{events} } && $p->{relay}->holdsCurrent ? 1 : 0 }

sub relayOf { my $p = $phones{ shift // '' }; $p && $p->{relay} ? $p->{relay} : undef }

# The phone player whose hello came from [ip] (the tailnet address a request came in on), or undef.
sub playerFor { my $ip = shift or return undef; for my $p (values %phones) { return $p->{id} if ($p->{ip} // '') eq $ip } return undef }

sub list { [ map { +{ player_id => $_->{id}, name => $_->{name}, running => $_->{relay} ? \1 : \0, listeners => 0 + keys %{ $_->{events} } } } sort { $a->{id} cmp $b->{id} } values %phones ] }

sub nameOf { $names{ shift // '' } }
# Whether the phone whose player is [id] is away: it said hello over the tailnet (Transfer.pm, item 220).
sub away { my $p = $phones{ shift // '' }; return $p && $p->{ip} ? 1 : 0 }

# Words for phone [id] to show (the recovery's).
sub say { my ($id, $text) = @_; my $p = $phones{$id} or return; _tell($p, { cmd => 'say', text => $text }) }

# Every minute: a phone with no channel open and not heard from in a while is let go.
sub _sweep {
	return if Plugins::MallardHelper::Nested::later(\&_sweep);
	my $t = time();
	for my $p (values %phones) { bye($p->{id}) if !keys %{ $p->{events} } && $t - $p->{seen} > IDLE_S }
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 60, \&_sweep);
}

sub stopAll { bye($_, 1) for keys %phones }

# ---- no audio from Lyrion (lib/relayrecover.js) ----------------------------------------------------------------------------
# The player's track came with no audio. Lyrion takes connections (this runs in it), so: the track it is on asked afresh
# (`playlist index N`: stop, then a fresh strm s) — only for a player still meant to play (item 60), at most TRIES times in
# EPISODE_S — then the phone is told. Nothing here runs through the queue (no STMn: Lyrion would skip).
sub _stalled {
	my $id = shift;
	my $s = $recover{$id} ||= { busy => 0, tries => 0, at => 0 };
	return if $s->{busy};
	$s->{tries} = 0 if time() - $s->{at} > EPISODE_S;
	@$s{qw(busy at)} = (1, time());
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 2, sub {
		$s->{busy} = 0;
		my $c = Slim::Player::Client::getClient($id) or return;
		if ($s->{tries} >= TRIES) { $log->warn("relay $id: Lyrion still sends no audio after " . TRIES . ' new starts; stopped trying') if $log; return say($id, SAY_NO_AUDIO) }
		unless ($c->isPlaying) { $log->info("relay $id: no longer playing; not started again") if $log; return }
		$s->{tries}++;
		my $n = Slim::Player::Source::playingSongIndex($c);
		return say($id, SAY_NO_AUDIO) unless defined $n && $n >= 0;
		$log->info("relay $id: asking Lyrion to play track $n afresh (try $s->{tries} of " . TRIES . ')') if $log;
		Slim::Control::Request::executeRequest($c, ['playlist', 'index', $n]);
	});
}

1;
