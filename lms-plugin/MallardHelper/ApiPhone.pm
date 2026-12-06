package Plugins::MallardHelper::ApiPhone;

# THIS PHONE, SERVED BY LYRION (bug-list item 70, Step 78) — lib/phone-routes.js. Its player (Phones.pm, Relay.pm):
#   POST /mallard/api/phone/hello  {device_id, name, max_rate} → {player_id, name, mode, away}: its player, started
#   POST /mallard/api/phone/bye    {player_id}       → its player stopped (paused first if Lyrion has it playing)
#   GET  /mallard/api/phone/events?player_id=        → the player's commands for the phone (Server-Sent Events)
#   POST /mallard/api/phone/report {player_id, ev, seq, ms, playing, form, volume, muted} → what the phone plays (and its own level)
# [&q=opus[&kbps=128|96]]: the Opus form (256 kbps unless kbps says 128 or 96, item 177; Opus::kbpsOf).
#   GET  /mallard/api/phone/track?player_id=&seq=[&q=opus] → one track as Lyrion sent it (bit-perfect), or its Opus; sent
#        once it is all here (a minute at most), Range by Lyrion's own sender
#   GET  /mallard/api/phone/players                  → the phones' players
# and its cache ahead:
#   GET /mallard/api/phone/ahead?player_id=&count=[&q=opus]  { tracks: [{ id }] } — the next [count] tracks after the one
#        playing, in Lyrion's play order; and from then on the plugin KEEPS that many ready in that form (PhoneFiles.pm)
#   GET /mallard/api/phone/file?id=[&q=opus]   the track itself (a file Lyrion has, or a Qobuz/TIDAL stream fetched here),
#        bit-perfect, or its Opus (made here); Range by Lyrion's own sender. Not ready yet: held until it is (3 min at most).

use strict;
use Plugins::MallardHelper::Opus;
use Plugins::MallardHelper::PhoneFiles;
use Plugins::MallardHelper::Phones;

sub routes { ('phone/ahead' => \&_ahead, 'phone/file' => \&_file, 'phone/events' => \&_events, 'phone/track' => \&_track,
	'phone/players' => sub { $_[1]->(200, { players => Plugins::MallardHelper::Phones::list() }) }) }
sub posts { ('phone/hello' => \&_hello, 'phone/bye' => \&_bye, 'phone/report' => \&_report, 'phone/at' => \&_at) }

my $ID = qr/^[0-9a-f]{2}(?::[0-9a-f]{2}){5}$/i;
my $P = 'Plugins::MallardHelper::Phones';

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }
# The form a request asks for: 0 the file itself, else the Opus bitrate.
sub _opus { my $q = shift; Plugins::MallardHelper::Opus::kbpsOf(_q($q->{q}), _q($q->{kbps})) }

sub _ahead {
	my ($q, $done) = @_;
	my $id = _q($q->{player_id}) // '';
	my $client = length $id ? Slim::Player::Client::getClient($id) : undef;
	return $done->(400, { error => 'player_id required' }) unless length $id;
	return $done->(404, { error => 'No such player' }) unless $client;
	my $count = _q($q->{count}) // 0;
	Plugins::MallardHelper::PhoneFiles::ahead($client, ("$count" =~ /^\s*(\d+)/ ? $1 : 0), _opus($q),
		sub { $done->(200, { tracks => shift }) });
}

sub _file {
	my ($q, $done) = @_;
	my $id = _q($q->{id}) // '';
	my $opus = _opus($q);
	# Not made yet and read from its start: sent AS IT IS MADE (the phone plays every track from the plugin, at once); a
	# Range (a seek) waits for the whole file, whose length it needs.
	my $range = $Plugins::MallardHelper::Api::REQUEST ? $Plugins::MallardHelper::Api::REQUEST->header('Range') : undef;
	if (!$range && ($id =~ /^\d+$/ || Plugins::MallardHelper::PhoneFiles::known($id)) && !Plugins::MallardHelper::PhoneFiles::ready($id, $opus)) {
		return $done->(200, { __raw => sub { Plugins::MallardHelper::PhoneFiles::stream($id, $opus, @_) } });
	}
	Plugins::MallardHelper::PhoneFiles::serve($id, $opus, sub {
		my ($code, $path, $type, $why) = @_;
		$path ? $done->($code, { __file => $path, type => $type }, { 'X-Content-Type-Options' => 'nosniff' }) : $done->($code, { error => $why });
	});
}

sub _hello {
	my ($q, $done) = @_;
	my $dev = $q->{device_id} // ''; $dev =~ s/^\s+|\s+$//g;
	return $done->(400, { error => 'device_id required' }) unless Plugins::MallardHelper::Phones::okDevice($dev);
	my $via = $Plugins::MallardHelper::Api::VIA;   # over the tailnet (Listener.pm): away from home
	my $out = Plugins::MallardHelper::Phones::hello({ deviceId => $dev, name => $q->{name}, maxRate => $q->{max_rate}, ip => $via });
	$done->(200, { %$out, away => $via ? \1 : \0 });
}

sub _bye { my ($q, $done) = @_; $done->(200, { ok => Plugins::MallardHelper::Phones::bye('' . ($q->{player_id} // '')) ? \1 : \0 }) }

sub _events {
	my ($q, $done) = @_;
	my $id = _q($q->{player_id}) // '';
	return $done->(400, { error => 'player_id required' }) unless $id =~ $ID;
	return $done->(404, { error => "That phone isn't playing untouched" }) unless Plugins::MallardHelper::Phones::relayOf($id);
	$done->(200, { __raw => sub { Plugins::MallardHelper::Phones::events($id, @_) } });
}

sub _report {
	my ($q, $done) = @_;
	my ($id, $ev) = ('' . ($q->{player_id} // ''), '' . ($q->{ev} // ''));
	return $done->(400, { error => 'player_id and ev required' }) unless $id =~ $ID && $ev =~ /^(?:started|pos|drained|failed|note)$/;
	if ($ev eq 'note') {   # what the phone saw (its player's errors, the fallback): into Lyrion's log, where the owner reads it
		(my $t = '' . ($q->{text} // '')) =~ s/[\r\n]+/ /g;
		Slim::Utils::Log::logger('plugin.mallardhelper')->info("phone $id says: " . substr($t, 0, 400));
		return $done->(200, { ok => \1 });
	}
	my $seq = defined $q->{seq} && !ref $q->{seq} && "$q->{seq}" =~ /^-?\d+$/ ? 0 + $q->{seq} : undef;
	my $ms = defined $q->{ms} && !ref $q->{ms} && "$q->{ms}" =~ /^-?\d+(?:\.\d+)?$/ ? 0 + $q->{ms} : 0;
	my $ok = Plugins::MallardHelper::Phones::report($id, { ev => $ev, seq => $seq, ms => $ms, playing => $q->{playing} ? 1 : 0, form => $q->{form},
		(exists $q->{volume} ? (volume => $q->{volume}, muted => $q->{muted}) : ()) });   # its own volume (item 260)
	$done->(200, { ok => $ok ? \1 : \0 });
}

# The phone played on from its own cache while Lyrion couldn't be reached (owner, 2 Dec, item 107), and says where it is
# now { player_id, track_id, ms, playing }: Lyrion goes there — that track of its queue, that far in, playing or paused as
# the phone is — so the phone's place wins. 409 when Lyrion's queue hasn't the track (the phone leaves Lyrion as it is).
sub _at {
	my ($q, $done) = @_;
	my ($id, $tid) = ('' . ($q->{player_id} // ''), '' . ($q->{track_id} // ''));
	return $done->(400, { error => 'player_id and track_id required' }) unless $id =~ $ID && length $tid;
	my $client = Slim::Player::Client::getClient($id) or return $done->(404, { error => 'No such player' });
	my $ms = defined $q->{ms} && !ref $q->{ms} && "$q->{ms}" =~ /^\d+(?:\.\d+)?$/ ? 0 + $q->{ms} : 0;
	my $playing = $q->{playing} && $q->{playing} ne 'false' ? 1 : 0;
	Plugins::MallardHelper::Ask::ask($client, ['status', '-', 100, 'tags:u'], sub {
		my $r = shift or return $done->(503, { error => "Lyrion didn't answer" });
		my $rows = ref $r->{playlist_loop} eq 'ARRAY' ? $r->{playlist_loop} : [];
		my $n = Plugins::MallardHelper::PhoneFiles::queueIndexOf($rows, $tid);
		return $done->(409, { error => "That track isn't in Lyrion's queue" }) unless defined $n;
		my $cur = @$rows && defined $rows->[0]{'playlist index'} ? 0 + $rows->[0]{'playlist index'} : -1;
		my $at = $ms / 1000;
		my $end = sub { $done->(200, { ok => \1, index => 0 + $n }) };
		# paused on the phone: Lyrion paused once the track is under way again (a pause while it restarts the track is lost)
		my $state = sub {
			return (($r->{mode} // '') eq 'play' && $cur == $n ? $end->() : Plugins::MallardHelper::Ask::ask($client, ['play'], $end)) if $playing;
			Slim::Utils::Timers::setTimer($client, Time::HiRes::time() + 2, sub { Plugins::MallardHelper::Ask::ask($client, ['pause', 1], sub {}) });
			$end->();
		};
		my $seek = sub { $at < 2 ? $state->() : Plugins::MallardHelper::Ask::ask($client, ['time', sprintf('%.1f', $at)], $state) };
		return $state->() if $cur == $n && abs(($r->{time} // 0) - $at) < 5;   # in step already: only its playing
		return $seek->() if $cur == $n;
		Plugins::MallardHelper::Ask::ask($client, ['playlist', 'index', $n], $seek);
	});
}

sub _track {
	my ($q, $done) = @_;
	my $id = _q($q->{player_id}) // '';
	my $seq = _q($q->{seq}) // '';
	my $opus = _opus($q);
	my $relay = $id =~ $ID ? Plugins::MallardHelper::Phones::relayOf($id) : undef;
	return $done->(404, { error => 'No such track' }) unless $relay && $seq =~ /^\d+$/ && $relay->item($seq, $opus);
	$relay->whole($seq, $opus, 60, sub {
		my $it = $relay->item($seq, $opus);
		return $done->(503, { error => "The track isn't all here" }) unless shift && $it;
		$done->(200, { __file => $it->{file}, type => $it->{mime} }, { 'X-Content-Type-Options' => 'nosniff' });
	});
}

1;
