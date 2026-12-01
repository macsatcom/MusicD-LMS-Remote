package Plugins::MallardHelper::ApiPlaylists;

# STORED PLAYLISTS, SERVED BY LYRION (bug-list item 70, Step 3), in the server's shapes:
#   GET  /mallard/api/playlists?q=           the stored playlists, each with its tile's four covers and track count
#   GET  /mallard/api/playlist/tracks?playlist_id=
#   POST /mallard/api/playlist/play          { playlist_id, zone_or_output_id, kind }
#   POST /mallard/api/playlist/play-track    { playlist_id, zone_or_output_id, index }: loaded, then that track
# Stored playlists (`playlists …`) are server-global: never a player there. `playlist_id` in playlistcontrol is a SOURCE
# (that playlist's tracks loaded onto the player); the saved list is never touched by playing it.

use strict;
use Plugins::MallardHelper::Album;
use Plugins::MallardHelper::Browse;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::Playlists;

use constant ART_FOR => 10 * 60;   # index.js PLAYLIST_ART_TTL_MS
my %art;   # playlist id → { art, tracks, at }: never an empty playlist (the state between "created" and "filled")

sub routes { ('playlists' => \&_list, 'playlist/tracks' => \&_tracks) }
sub posts { ('playlist/play' => \&_play, 'playlist/play-track' => \&_playTrack) }

sub _one { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }
sub _ask { my $r = eval { Slim::Control::Request::executeRequest(@_) }; $r }
sub _loop { my $r = shift; return [] unless $r; $r->getResult('playlisttracks_loop') || $r->getResult('playlist_tracks_loop') || $r->getResult('titles_loop') || [] }

# A playlist's tile: its first rows' albums' covers, filled from the library ([ix]); kept ART_FOR when it has tracks.
sub artFor {
	my ($id, $ix) = @_;
	my $hit = $art{$id};
	return $hit if $hit && time() - $hit->{at} < ART_FOR;
	my $r = _ask(undef, ['playlists', 'tracks', 0, 200, "playlist_id:$id", 'tags:clKJ']);
	my $total = 0 + (($r && $r->getResult('count')) || 0);
	my $probe = Plugins::MallardHelper::Playlists::artProbe(_loop($r), 4);
	my $rec = { art => Plugins::MallardHelper::Playlists::mosaic($probe, sub { $ix ? Plugins::MallardHelper::Browse::findRecordByName($ix, @_) : undef }), tracks => $total, at => time() };
	$art{$id} = $rec if $total > 0;
	return $rec;
}

sub _list {
	my ($q, $done) = @_;
	my $search = _one($q->{q});
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $r = _ask(undef, ['playlists', 0, 500, 'tags:uEx', (defined $search && length $search ? "search:$search" : ())]);
		my @rows = map { Plugins::MallardHelper::Playlists::playlistRow($_) } @{ ($r && $r->getResult('playlists_loop')) || [] };
		my @out = map {
			my $pl = $_;
			my $a = eval { artFor($pl->{id}, $ix) };   # the art is decoration, never fatal
			+{ %$pl, art => $a ? $a->{art} : [], tracks => $a ? $a->{tracks} : undef };
		} @rows;
		$done->(200, { total => 0 + (($r && $r->getResult('count')) || 0), playlists => \@out });
	});
}

sub _tracks {
	my ($q, $done) = @_;
	my $id = _one($q->{playlist_id});
	return $done->(400, { error => 'playlist_id required' }) unless defined $id && length $id;
	my $r = _ask(undef, ['playlists', 'tracks', 0, 1000, "playlist_id:$id", 'tags:' . Plugins::MallardHelper::Album::TRACK_TAGS]);
	my $tracks = [ map { Plugins::MallardHelper::Album::trackRecord($_) } @{ _loop($r) } ];
	$done->(200, { total => 0 + (($r && $r->getResult('count')) || 0), tracks => Plugins::MallardHelper::Playlists::trackRows($tracks) });
}

# The player named, or a 400/404 answered (the server's order: playlist, player, then the rest).
sub _player {
	my ($q, $done) = @_;
	return ($done->(400, { error => 'playlist_id required' }), undef) unless $q->{playlist_id};
	my $id = $q->{zone_or_output_id};
	return ($done->(400, { error => 'zone_or_output_id required' }), undef) unless defined $id && !ref $id && length $id;
	return Slim::Player::Client::getClient($id) || ($done->(404, { error => 'No such player' }), undef);
}

sub _play {
	my ($q, $done) = @_;
	my $client = _player($q, $done) or return;
	my $mode = $Plugins::MallardHelper::Album::KIND_TO_MODE{ $q->{kind} // '' } or return $done->(400, { error => 'kind must be play_now, queue or play_next' });
	my %plc = (now => 'load', next => 'insert', queue => 'add');
	Slim::Control::Request::executeRequest($client, ['playlistcontrol', "cmd:$plc{$mode}", "playlist_id:$q->{playlist_id}"]);
	$done->(200, { ok => \1 });
}

sub _playTrack {
	my ($q, $done) = @_;
	my $client = _player($q, $done) or return;
	my ($i) = ('' . ($q->{index} // '')) =~ /^\s*([-+]?\d+)/;
	return $done->(400, { error => 'index required' }) unless defined $i && $i >= 0;
	Slim::Control::Request::executeRequest($client, ['playlistcontrol', 'cmd:load', "playlist_id:$q->{playlist_id}"]);
	# re-read, never trusted: the playlist may have changed since the list was drawn; out of range plays from the top
	my $total = 0 + (Slim::Player::Playlist::count($client) || 0);
	my $target = $total && $i < $total ? 0 + $i : 0;
	Slim::Control::Request::executeRequest($client, ['playlist', 'index', $target]) if $target > 0;
	$done->(200, { ok => \1, index => $target, total => $total });
}

1;
