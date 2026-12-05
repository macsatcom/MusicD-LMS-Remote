package Plugins::MallardHelper::ApiPhoneHand;

# THE LIST GOES WITH THE PHONE, HOME AND AWAY (owner, 3 Dec, bug-list item 144; PhoneLists.pm fromQueue/toQueue), AS THE
# OWNER SETS IT (item 219, Transfer.pm: the switches, the last zone that played). Leaving home, the phone takes the queue of
# the last zone that played and holds it NOT PLAYING; coming home, the default home zone is given the phone's list, not
# playing, and the phone stops. The phone asks:
#   POST /mallard/api/phone/take  {device_id, room} → {items, start, ms, repeat, gain, room} (ApiPhoneList's item shape;
#        room = the zone it came from: the last that played, else [room]), or {none:true, why} while Transfer Queue is off
#        (off:true), the zone's queue is empty or its current track can't be played on the phone (a radio, an app's
#        stream). Read only. Up to 100 tracks before the current one and 400 after, in Lyrion's play order.
#   POST /mallard/api/phone/taken {device_id, room} → {ok, stopped}: the phone holds the zone's list now: with Stop
#        Transfer Zone Playing on, the zone is stopped and its queue cleared; off, it is left as it is.
#   POST /mallard/api/phone/give  {device_id, room, ids, index, ms} → {ok, count, start, room}: the phone's list on the
#        default home zone (else the last that played, else [room]), at track [index], NOT PLAYING (item 166: nobody at
#        home is played to unasked; Lyrion can't hold a place in a track it isn't playing, so Play starts that track from
#        its top). {none, off} while Away from Home Transfer Queue is off. Each library track by its file, each
#        Qobuz/TIDAL one by its address; a track Lyrion can't name is left out, and the current one must be named (409
#        otherwise: nothing changes). A zone playing something now is left to it (409 {playing}): someone is listening.

use strict;
use Slim::Utils::Prefs;
use Plugins::MallardHelper::Album;
use Plugins::MallardHelper::ApiPhoneList;
use Plugins::MallardHelper::Ask;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::PhoneFiles;
use Plugins::MallardHelper::PhoneLists;
use Plugins::MallardHelper::Transfer;

use constant BEFORE => 100;
use constant AFTER  => 400;

sub routes { ('settings/transfer' => sub { $_[1]->(200, Plugins::MallardHelper::Transfer::answer()) }) }
sub posts { ('phone/take' => \&_take, 'phone/taken' => \&_taken, 'phone/give' => \&_give,
	'settings/transfer' => sub { Plugins::MallardHelper::Transfer::change(@_[0, 1], \&Plugins::MallardHelper::ApiSettings::_save) }) }

sub _s { Plugins::MallardHelper::ApiPhoneList::_s(@_) }
sub _room { my $id = _s(shift); length $id ? Slim::Player::Client::getClient($id) : undef }

sub _take {
	my ($q, $done) = @_;
	my $dev = Plugins::MallardHelper::ApiPhoneList::_device($q->{device_id}) or return $done->(400, { error => 'device_id required' });
	return $done->(200, { none => \1, off => \1, why => 'Transfer Queue is off' }) unless Plugins::MallardHelper::Transfer::settings()->{out};
	my $client = Plugins::MallardHelper::Transfer::fromZone($q->{room}, Plugins::MallardHelper::Phones::macFor($dev)) or return $done->(404, { error => 'No such room' });
	Plugins::MallardHelper::Ask::ask($client, ['status', '-', 1], sub {
		my $s = shift or return $done->(503, { error => "Lyrion didn't answer" });
		# playing or not (item 219): the last zone that played hands over whatever its queue holds
		return $done->(200, { none => \1, why => 'The zone’s queue is empty' }) unless ($s->{playlist_tracks} // 0) > 0;
		my $cur = defined $s->{playlist_cur_index} ? 0 + $s->{playlist_cur_index} : 0;
		my $from = $cur > BEFORE ? $cur - BEFORE : 0;
		Plugins::MallardHelper::Ask::ask($client, ['status', $from, BEFORE + AFTER + 1, 'tags:' . Plugins::MallardHelper::Album::TRACK_TAGS], sub {
			my $r = shift or return $done->(503, { error => "Lyrion didn't answer" });
			my $ix = Plugins::MallardHelper::Index::current();
			my $make = sub {
				my $row = shift;
				my $rec = $ix && defined $row->{album_id} ? $ix->{byId}{"$row->{album_id}"} : undef;
				Plugins::MallardHelper::ApiPhoneList::_items([ Plugins::MallardHelper::Album::trackRecord($row) ], $rec)->[0];
			};
			my ($items, $start) = Plugins::MallardHelper::PhoneLists::fromQueue($r->{playlist_loop}, $cur, $make);
			return $done->(200, { none => \1, why => 'The track playing can’t be played on the phone' }) unless $items;
			for my $it (@$items) { my $url = delete $it->{_url}; Plugins::MallardHelper::PhoneFiles::register($it->{id}, $url) if defined $url }
			my $ms = defined $s->{time} && "$s->{time}" =~ /^\d+(?:\.\d+)?$/ ? int($s->{time} * 1000) : 0;
			$done->(200, { items => $items, start => 0 + $start, ms => 0 + $ms, repeat => 0 + ($s->{'playlist repeat'} || 0),
				gain => Plugins::MallardHelper::ApiPhoneList::_gain($dev), room => '' . $client->id });
		}, 15);
	});
}

sub _taken {
	my ($q, $done) = @_;
	Plugins::MallardHelper::ApiPhoneList::_device($q->{device_id}) or return $done->(400, { error => 'device_id required' });
	my $client = _room($q->{room}) or return $done->(404, { error => 'No such room' });
	return $done->(200, { ok => \1, stopped => \0 }) unless Plugins::MallardHelper::Transfer::settings()->{stopHome};
	Plugins::MallardHelper::Ask::ask($client, ['stop'], sub {
		Plugins::MallardHelper::Ask::ask($client, ['playlist', 'clear'], sub { $done->(200, { ok => \1, stopped => \1 }) });
	});
}

# How the services' plugins name a track (PhoneLists::streamUrl): the format each is set to.
sub _ext {
	my $qobuz = eval { preferences('plugin.qobuz')->get('preferredFormat') } // 6;
	my $tidal = eval { preferences('plugin.tidal')->get('quality') } || 'LOSSLESS';
	return { qobuz => ("$qobuz" eq '5' ? 'mp3' : 'flac'), tidal => ($tidal =~ /^(?:LOW|HIGH)$/ ? 'm4a' : 'flc') };
}

sub _urlOf {
	my ($id, $ext) = @_;
	if ($id =~ /^\d+$/) {
		my $t = eval { Slim::Schema->find('Track', $id) } or return undef;
		my $url = eval { $t->url };
		return defined $url && $url =~ /^file:/i ? $url : undef;
	}
	return Plugins::MallardHelper::PhoneLists::streamUrl($id, Plugins::MallardHelper::PhoneFiles::knownUrl($id), $ext);
}

# Track [i] of the list as a place in Lyrion's play order: a room that shuffles has shuffled the list it was given
# (as loadtracks finds its play_index).
sub _played {
	my ($client, $i) = @_;
	return $i unless Slim::Player::Playlist::shuffle($client);
	my $order = Slim::Player::Playlist::shuffleList($client) || [];
	for my $p (0 .. $#$order) { return $p if $order->[$p] == $i }
	return $i;
}

sub _give {
	my ($q, $done) = @_;
	my $dev = Plugins::MallardHelper::ApiPhoneList::_device($q->{device_id}) or return $done->(400, { error => 'device_id required' });
	my $own = Plugins::MallardHelper::Phones::macFor($dev);
	# here: the phone's OWN player at home is given the trip's list (item 221: whether or not a zone took it, This phone's
	# queue at home is the one it came back with, never the one it left with), whatever the switches say
	my $here = Plugins::MallardHelper::JS::truthy($q->{here});
	return $done->(200, { none => \1, off => \1, why => 'Away from Home Transfer Queue is off' }) unless $here || Plugins::MallardHelper::Transfer::settings()->{in};
	my $client = ($here ? Plugins::MallardHelper::Transfer::_client($own) : Plugins::MallardHelper::Transfer::homeZone($q->{room}, $own))
		or return $done->(404, { error => 'No such room' });
	my $index = Plugins::MallardHelper::ApiPhoneList::_int($q->{index}) // 0;
	my $ext = _ext();
	my ($urls, $start) = Plugins::MallardHelper::PhoneLists::toQueue($q->{ids}, $index, sub { _urlOf(shift, $ext) });
	return $done->(409, { error => 'Lyrion can’t play the phone’s track' }) unless $urls;
	Plugins::MallardHelper::Ask::ask($client, ['status', '-', 1], sub {
		my $s = shift or return $done->(503, { error => "Lyrion didn't answer" });
		# someone at home is listening: left to it (owner, 5 Dec, item 221), the phone told which zone in words it can show
		return $done->(409, { error => (eval { $client->name } || 'The room') . ' is playing', playing => \1, room => '' . $client->id }) if ($s->{mode} // '') eq 'play';
		# loadtracks would play; this is Lyrion's load without it: on without resuming, cleared, added, jumped to (noplay)
		my $ok = eval {
			$client->execute(['power', 1, 1]) unless $client->power;
			$client->execute(['playlist', 'clear']);
			$client->execute(['playlist', 'addtracks', 'listRef', $urls]);
			$client->execute(['playlist', 'jump', _played($client, $start), undef, 1]);
			1;
		};
		return $done->(502, { error => 'Lyrion couldn’t take the list' }) unless $ok;
		$done->(200, { ok => \1, count => 0 + @$urls, start => 0 + $start, room => '' . $client->id });
	});
}

1;
