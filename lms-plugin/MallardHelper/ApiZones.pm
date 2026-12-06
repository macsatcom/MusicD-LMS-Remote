package Plugins::MallardHelper::ApiZones;

# THE PLAYERS, SERVED BY LYRION (bug-list item 70, Step 3), in the server's shapes:
#   GET  /mallard/api/shortcut/zones           every player, name and id (the iOS Shortcuts)
#   GET  /mallard/api/zones                    every player, by name
#   GET  /mallard/api/zone-state?zone=          its state, with Now playing's quality line (lib/quality-routes.js)
#   GET  /mallard/api/queue?zone=               from the playing track on
#   GET  /mallard/api/album/now-playing?zone=   the playing album's tracks (the library's, else the track's own album)
#   POST /mallard/api/control, seek, volume, play-from-here, queue/remove, transfer-zone, pause-all, mute-all
#   POST /mallard/api/queue/move, queue/clear   tracks moved by their grab pads, or everything after the playing one out
#   POST /mallard/api/queue/again             a played track's Play next / Add to queue, by its address (item 253)
#                                               (item 193; lib/queue-routes.js, the plan QueueMove.pm)
# Every transport mode is sent as a CONCRETE value; a player that isn't there is 404 (the server let Lyrion refuse it).
# The phones' own players (Phones.pm, lib/phone-routes.js): a phone player no phone uses is left out, and a Mallard that
# names itself (X-Mallard-Device) finds its own player among the rooms, last, by the phone's name ("This phone" before
# it has said one). Away from home (a request over the tailnet, Listener.pm) the list is that phone's player alone.

use strict;
use Plugins::MallardHelper::Album;
use Plugins::MallardHelper::Albums;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::Store;
use Plugins::MallardHelper::Zones;
use Plugins::MallardHelper::Phones;
use Plugins::MallardHelper::SignalPath;
use Plugins::MallardHelper::QueueMove;
use Plugins::MallardHelper::JS;

use constant STATUS_TAGS => 'aldjyKcorTIYXu';   # lib/lms.js playerStatus's own
my %CONTROL = (play => ['play'], pause => ['pause', '1'], playpause => ['pause'], stop => ['stop'], previous => ['playlist', 'index', '-1'], next => ['playlist', 'index', '+1']);

sub routes { ('shortcut/zones' => sub { $_[1]->(200, { zones => [ map { +{ name => $_->{name}, id => $_->{id} } } @{ players() } ] }) }, 'zones' => \&_zones, 'zone-state' => \&_zoneState, 'queue' => \&_queue, 'album/now-playing' => \&_nowPlaying) }
sub posts { ('control' => \&_control, 'seek' => \&_seek, 'volume' => \&_volume, 'play-from-here' => \&_fromHere, 'queue/remove' => \&_remove, 'queue/move' => \&_move, 'queue/clear' => \&_clear, 'queue/again' => \&_again,
	'transfer-zone' => \&_transfer, 'pause-all' => \&_pauseAll, 'mute-all' => \&_muteAll) }

sub _one { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }
sub _ask { my $r = eval { Slim::Control::Request::executeRequest(@_) }; $r }
sub _client { my $id = shift; defined $id && !ref $id && length $id ? Slim::Player::Client::getClient($id) : undef }

# Every player Lyrion knows, as lib/lms.js serverStatus lists them.
sub players {
	my $r = _ask(undef, ['serverstatus', 0, 99]);
	return [ map { Plugins::MallardHelper::Zones::playerRecord($_) } @{ ($r && $r->getResult('players_loop')) || [] } ];
}

# [client]'s status as the transport reads it.
sub statusOf {
	my $client = shift or return undef;
	my $r = _ask($client, ['status', '-', 1, 'tags:' . STATUS_TAGS]) or return undef;
	return Plugins::MallardHelper::Zones::statusState($r->getResults || {});
}

sub _pref { my ($client, $name) = @_; my $r = _ask($client, ['playerpref', $name, '?']); $r ? $r->getResult('_p2') : undef }

sub _radioOn {
	my $id = shift;
	my ($d) = Plugins::MallardHelper::Store::view('radio-zones');
	my $list = ref $d eq 'ARRAY' ? $d : ref $d eq 'HASH' && ref $d->{zones} eq 'ARRAY' ? $d->{zones} : [];
	return 0 + grep { "$_" eq $id } @$list;
}

# The asking Mallard's own player (X-Mallard-Device), or undef.
sub _ownHere {
	my $req = $Plugins::MallardHelper::Api::REQUEST or return undef;
	my $dev = $req->header('X-Mallard-Device') // ''; $dev =~ s/^\s+|\s+$//g;
	return Plugins::MallardHelper::Phones::okDevice($dev) ? Plugins::MallardHelper::Phones::macFor($dev) : undef;
}

sub _zones {
	my ($q, $done) = @_;
	my $zones = Plugins::MallardHelper::Zones::zonesOut(players(), sub { statusOf(_client($_[0])) });
	# away (over the tailnet): only this phone's player, by the phone's name (Mandarin's rule: away, only this phone plays)
	if (my $mine = Plugins::MallardHelper::Phones::playerFor($Plugins::MallardHelper::Api::VIA)) {
		my ($z) = grep { $_->{zone_id} eq $mine } @$zones;
		my $name = Plugins::MallardHelper::Phones::nameOf($mine) // 'This phone';
		return $done->(200, { zones => [ $z ? { %$z, display_name => $name } : { zone_id => $mine, display_name => $name, state => 'stopped', outputs => [ { output_id => $mine, display_name => $name } ] } ], away => \1 });
	}
	my $own = _ownHere();
	my %used = map { $_->{player_id} => 1 } @{ Plugins::MallardHelper::Phones::list() };
	my @out = grep { !Plugins::MallardHelper::Phones::isPhonePlayer($_->{zone_id}) || ($used{ $_->{zone_id} } && (!$own || $_->{zone_id} ne $own)) } @$zones;
	if ($own) {   # last, so it is never the room a screen falls back to
		my ($z) = grep { $_->{zone_id} eq $own } @$zones;
		my $name = Plugins::MallardHelper::Phones::nameOf($own) // 'This phone';
		push @out, $z ? { %$z, display_name => $name } : { zone_id => $own, display_name => $name, state => 'stopped', outputs => [ { output_id => $own, display_name => $name } ] };
	}
	$done->(200, { zones => \@out });
}

sub _zoneState {
	my ($q, $done) = @_;
	my $id = _one($q->{zone});
	my ($player) = grep { defined $id && $_->{id} eq $id } @{ players() };
	return $done->(200, { zone => undef }) unless $player;
	my $client = _client($id);
	my $st = statusOf($client);
	my $zone = Plugins::MallardHelper::Zones::zoneStateOut($player, $st, (($client && _pref($client, 'digitalVolumeControl')) // '') eq '0', _radioOn($id));
	if (my $np = $zone->{now_playing}) {   # the format into its line (lib/quality-routes.js): the player's levelling decides the gain
		my $fmt = delete $np->{fmt};
		# A phone's own player: what the phone really plays (its Opus away, or the file) and the gain Lyrion sent with it — the
		# server's quality-routes passed it, the port didn't, and an Opus track read "FLAC 16/44.1" (owner, 2 Dec).
		my $relay = Plugins::MallardHelper::Phones::relayOf($id);
		my $phone = $relay ? eval { $relay->nowPlaying } : undef;
		$np->{format} = Plugins::MallardHelper::Albums::qualityLine({ fmt => $fmt, mode => (0 + ((_pref($client, 'replayGainMode') // 0) || 0)), ($phone ? (phone => $phone) : ()) });
		# The path the phone confirmed for the track it plays (item 180): its lines and steps, for every screen.
		my $seen = $phone && defined $phone->{id} ? Plugins::MallardHelper::SignalPath::seen($id) : undef;
		$np->{signal} = $seen->{signal} if $seen && $seen->{id} eq $phone->{id};
	}
	if (my $lv = Plugins::MallardHelper::Phones::levelOf($id)) {   # a phone's own volume, for the other devices' sliders (item 260)
		my $o = $zone->{outputs}[0];
		$o->{volume} = Plugins::MallardHelper::PhoneLevel::output($lv);
		$o->{is_muted} = $lv->{muted} ? \1 : \0;
	}
	$zone->{dstm} = Plugins::MallardHelper::Radio::dstmPresent() ? \1 : \0;   # Mallard's radio button hidden while Lyrion's DSTM is on
	my $own = Plugins::MallardHelper::Phones::playerFor($Plugins::MallardHelper::Api::VIA) || _ownHere();   # its own player, to the phone it is: named after the phone there too
	$zone->{display_name} = Plugins::MallardHelper::Phones::nameOf($own) // 'This phone' if $own && $own eq $id;
	$done->(200, { zone => $zone });
}

sub _queue {
	my ($q, $done) = @_;
	my $id = _one($q->{zone});
	return $done->(400, { error => 'zone required' }) unless defined $id && length $id;
	my $client = _client($id) or return $done->(404, { error => 'No such player' });
	my $r = _ask($client, ['status', 0, 9999, 'tags:' . Plugins::MallardHelper::Album::TRACK_TAGS]);
	my $tracks = [ map { my $t = Plugins::MallardHelper::Album::trackRecord($_); $t->{index} = Plugins::MallardHelper::Rows::_num($_->{'playlist index'}); $t } @{ ($r && $r->getResult('playlist_loop')) || [] } ];
	$done->(200, Plugins::MallardHelper::Zones::queueOut($tracks, $r ? Plugins::MallardHelper::Rows::_num($r->getResult('playlist_cur_index')) : undef));
}

sub _nowPlaying {
	my ($q, $done) = @_;
	my $id = _one($q->{zone});
	return $done->(400, { error => 'zone required' }) unless defined $id && length $id;
	my $client = _client($id) or return $done->(404, { error => 'No such player' });
	my $st = statusOf($client);
	my $t = $st && $st->{track} or return $done->(200, { album => { title => '', subtitle => '', image_key => undef }, tracks => [] });
	Plugins::MallardHelper::Index::ready(sub {
		my $rec = Plugins::MallardHelper::Zones::nowPlayingRecord(shift->{records}, $t) or return $done->(200, Plugins::MallardHelper::Zones::nowPlayingFallback($t));
		my $r = _ask(undef, ['titles', 0, 1000, "album_id:$rec->{id}", 'tags:' . Plugins::MallardHelper::Album::TRACK_TAGS, 'sort:tracknum']);   # its own id, as the server reads it
		$done->(200, { album => { title => $rec->{title}, subtitle => $rec->{subtitle}, image_key => $rec->{image_key} },
			tracks => [ map { my $x = Plugins::MallardHelper::Album::trackRecord($_); +{ title => $x->{title}, subtitle => $x->{artist} || '' } } @{ ($r && $r->getResult('titles_loop')) || [] } ] });
	});
}

# The player a POST names, or a 400/404 answered.
sub _target {
	my ($q, $done, $field) = @_;
	my $id = $q->{ $field || 'zone_or_output_id' };
	return ($done->(400, { error => ($field || 'zone_or_output_id') . ' required' }), undef) unless defined $id && !ref $id && length $id;
	return _client($id) || ($done->(404, { error => 'No such player' }), undef);
}

sub _numPrefix { my $v = shift; return undef if !defined $v || ref $v; my ($n) = "$v" =~ /^\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/i; defined $n ? 0 + $n : undef }   # parseFloat
sub _round { my $x = shift; my $r = int($x); $r += 1 if $x - $r >= 0.5; $r -= 1 if $x - $r < -0.5; $r }   # Math.round

sub _control {
	my ($q, $done) = @_;
	my $client = _target($q, $done) or return;
	my $cmd = $CONTROL{ $q->{command} // '' } or return $done->(400, { error => 'invalid command, allowed: ' . join(', ', qw(play pause playpause stop previous next)) });
	_ask($client, [@$cmd]);
	$done->(200, { ok => \1 });
}

sub _seek {
	my ($q, $done) = @_;
	my $client = _target($q, $done) or return;
	my $s = !exists $q->{seconds} ? undef : !defined $q->{seconds} ? 0 : "$q->{seconds}" =~ /^\s*$/ ? 0 : "$q->{seconds}" =~ /^\s*[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?\s*$/i ? 0 + $q->{seconds} : undef;   # Number()
	return $done->(400, { error => 'seconds must be a non-negative number' }) unless defined $s && $s >= 0;
	_ask($client, ['time', '' . _round($s)]);
	$done->(200, { ok => \1 });
}

sub _volume {
	my ($q, $done) = @_;
	my $client = _target($q, $done) or return;
	if (Plugins::MallardHelper::Phones::isPhonePlayer($client->id)) {   # a phone's volume is the phone's own: sent to it (item 260)
		my $sent = Plugins::MallardHelper::Phones::setVolume($client->id, $q);
		return $done->(400, { error => 'value, relative, or mute required' }) if $sent < 0;
		return $done->(200, { ok => \1 }) if $sent;
	}
	if (exists $q->{mute}) { _ask($client, ['mixer', 'muting', ($q->{mute} && !(ref $q->{mute} && !${ $q->{mute} }) ? '1' : '0')]) }
	elsif (exists $q->{value}) {
		my $v = _numPrefix($q->{value}) // return $done->(400, { error => 'value must be a number' });
		my $r = _round($v); $r = 0 if $r < 0; $r = 100 if $r > 100;
		_ask($client, ['mixer', 'volume', '' . $r]);
	}
	elsif (exists $q->{relative}) {
		my $d = _numPrefix($q->{relative}) // return $done->(400, { error => 'relative must be a number' });
		my $r = _round($d);
		_ask($client, ['mixer', 'volume', ($r >= 0 ? '+' : '') . $r]);   # Lyrion applies the delta itself: rapid taps add up
	}
	else { return $done->(400, { error => 'value, relative, or mute required' }) }
	$done->(200, { ok => \1 });
}

# play-from-here and queue/remove name a queue_item_id: Lyrion's own playlist index.
sub _indexed {
	my ($q, $done, $cmd) = @_;
	unless (defined $q->{zone_or_output_id} && length $q->{zone_or_output_id} && defined $q->{queue_item_id}) {
		return $done->(400, { error => 'zone_or_output_id and queue_item_id required' });
	}
	my $client = _target($q, $done) or return;
	_ask($client, ['playlist', $cmd, '' . (0 + $q->{queue_item_id})]);
	$done->(200, { ok => \1 });
}
sub _fromHere { _indexed(@_, 'index') }
sub _remove { _indexed(@_, 'delete') }

# The queue's length and the playing track's place, as Lyrion has them now.
sub _queueNow {
	my $client = shift;
	my $r = _ask($client, ['status', 0, 0]);
	return (0 + (($r && $r->getResult('playlist_tracks')) || 0), $r && defined $r->getResult('playlist_cur_index') ? 0 + $r->getResult('playlist_cur_index') : -1);
}

sub _move {
	my ($q, $done) = @_;
	my $client = _target($q, $done) or return;
	my ($n, $cur) = _queueNow($client);
	my $plan = Plugins::MallardHelper::QueueMove::movePlan({ n => $n, cur => $cur, ids => $q->{queue_item_ids}, before => $q->{before}, place => $q->{place}, count => $q->{count} });
	return $done->($plan->{status}, { error => $plan->{error} }) unless $plan->{want};
	_ask($client, ['playlist', 'move', '' . $_->[0], '' . $_->[1]]) for @{ $plan->{moves} };   # in turn: each step's indices are the last one's result
	_ask($client, ['playlist', 'index', '' . $plan->{first}]) if Plugins::MallardHelper::JS::truthy($q->{play}) && $plan->{first} >= 0;
	$done->(200, { ok => \1, moved => 0 + @{ $plan->{moves} }, first => 0 + $plan->{first} });
}

# queue/again (item 253): tracks of the queue (a played one's) in again, by their addresses: Play next or Add to queue.
sub _again {
	my ($q, $done) = @_;
	my $client = _target($q, $done) or return;
	my $r = _ask($client, ['status', 0, 9999, 'tags:u']);
	my $rows = ($r && $r->getResult('playlist_loop')) || [];
	my @urls;
	for (@$rows) { my $i = Plugins::MallardHelper::QueueMove::idx($_->{'playlist index'}); $urls[$i] = $_->{url} if defined $i && $i >= 0 }
	my $n = $r && defined $r->getResult('playlist_tracks') ? 0 + $r->getResult('playlist_tracks') : 0 + @$rows;
	my $plan = Plugins::MallardHelper::QueueMove::againPlan({ n => $n, ids => $q->{queue_item_ids}, place => $q->{place}, count => $q->{count}, urls => \@urls });
	return $done->($plan->{status}, { error => $plan->{error} }) unless $plan->{cmds};
	_ask($client, $_) for @{ $plan->{cmds} };   # in turn: each insert lands after the playing one
	$done->(200, { ok => \1, added => 0 + $plan->{added} });
}

sub _clear {
	my ($q, $done) = @_;
	my $client = _target($q, $done) or return;
	my ($n, $cur) = _queueNow($client);
	_ask($client, ['playlist', 'delete', '' . $_]) for reverse $cur + 1 .. $n - 1;   # the highest first: none shifts
	my $removed = $n - 1 - $cur;
	$done->(200, { ok => \1, removed => 0 + ($removed > 0 ? $removed : 0) });
}

sub _transfer {
	my ($q, $done) = @_;
	my ($from, $to) = ($q->{from_zone}, $q->{to_zone});
	return $done->(400, { error => 'from_zone and to_zone required' }) unless $from && $to;
	return $done->(200, { ok => \1, noop => \1 }) if $from eq $to;
	my $toClient = _client($to) or return $done->(404, { error => 'No such player' });
	my $fromClient = _client($from) or return $done->(404, { error => 'No such player' });
	# As the Material skin's "Transfer queue" (move): Lyrion's sync is the ASKING player's group taking the other in
	# (Commands.pm syncCommand). Asked by the new room, the playing room was stopped and given the new room's empty list
	# (item 168). So the new room is switched on (one that is off joins but never plays), the playing room takes it in (it
	# joins at the same track and place) and leaves, its own queue cleared: the music has moved.
	my $playing = $fromClient->isPlaying ? 1 : 0;
	_ask($toClient, ['power', 1]) unless $toClient->power;
	_ask($fromClient, ['sync', $to]);
	_ask($fromClient, ['sync', '-']);
	_ask($fromClient, ['playlist', 'clear']);
	_ask($toClient, ['play']) if $playing;   # a no-op when it plays already
	$done->(200, { ok => \1 });
}

sub _pauseAll {
	my ($q, $done) = @_;
	my $n = 0;
	for my $p (@{ players() }) { my $c = _client($p->{id}) or next; _ask($c, ['pause', '1']) and $n++ }   # unconditionally: pausing a paused one is harmless
	$done->(200, { ok => \1, paused => $n });
}

sub _muteAll {
	my ($q, $done) = @_;
	my $mute = (defined $q->{how} ? "$q->{how}" : 'mute') ne 'unmute';
	my $n = 0;
	for my $p (@{ players() }) { my $c = _client($p->{id}) or next; _ask($c, ['mixer', 'muting', $mute ? '1' : '0']) and $n++ }
	$done->(200, { ok => \1, muted => ($mute ? \1 : \0), changed => $n });
}

1;
