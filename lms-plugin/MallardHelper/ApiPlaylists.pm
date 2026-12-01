package Plugins::MallardHelper::ApiPlaylists;

# STORED PLAYLISTS, SERVED BY LYRION (bug-list item 70, Step 3), in the server's shapes:
#   GET  /mallard/api/playlists?q=           the stored playlists, each with its tile's four covers and track count
#   GET  /mallard/api/playlist/tracks?playlist_id=
#   POST /mallard/api/playlist/play          { playlist_id, zone_or_output_id, kind }
#   POST /mallard/api/playlist/play-track    { playlist_id, zone_or_output_id, index }: loaded, then that track
#   POST /mallard/api/playlists/add          { playlist_id | name, offsets | offset + tracks }: appended one by one, by url
#   POST /mallard/api/playlists/delete       { playlist_id }
#   POST /mallard/api/playlists/create       { name }: { id, created } (false: the name was taken, Lyrion made nothing)
#   POST /mallard/api/playlists/rename       { playlist_id, name }
# Stored playlists (`playlists …`) are server-global: never a player there. `playlist_id` in playlistcontrol is a SOURCE
# (that playlist's tracks loaded onto the player); the saved list is never touched by playing it.

use strict;
use Plugins::MallardHelper::Album;
use Plugins::MallardHelper::Browse;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Playlists;
use Plugins::MallardHelper::Writes;

use constant ART_FOR => 10 * 60;   # index.js PLAYLIST_ART_TTL_MS
my %art;   # playlist id → { art, tracks, at }: never an empty playlist (the state between "created" and "filled")

sub routes { ('playlists' => \&_list, 'playlist/tracks' => \&_tracks) }
sub posts { ('playlist/play' => \&_play, 'playlist/play-track' => \&_playTrack, 'playlists/add' => \&_add, 'playlists/delete' => \&_delete,
	'playlists/create' => \&_create, 'playlists/rename' => \&_rename) }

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

use constant NO_PLAYLIST_FOLDER => "This server has no Playlists folder set, so it can't save playlists. Set one in LMS Settings \x{2192} Basic Settings \x{2192} Playlists folder.";
sub _ok { my $r = _ask(undef, [@_]); $r && !$r->isStatusError ? $r : undef }
sub _folderSet { my $r = _ask(undef, ['pref', 'playlistdir', '?']); my $d = $r ? $r->getResult('_p2') : undef; defined $d && length $d }

sub _delete {
	my ($q, $done) = @_;
	my $id = $q->{playlist_id};
	return $done->(400, { error => 'playlist_id required' }) unless $id;
	_ok('playlists', 'delete', "playlist_id:$id") or return $done->(500, { error => 'Lyrion could not delete that playlist (is it still there?)' });
	delete $art{$id};
	$done->(200, { ok => \1 });
}

sub _isNum { Plugins::MallardHelper::Writes::isNumber(@_) }

# A stored playlist named [name] made: (id, created 1/0), or (undef, undef, the words). A name that is taken: Lyrion
# makes nothing and names the one there (created 0).
sub create {
	my $name = shift;
	my $r = _ok('playlists', 'new', "name:$name") or return (undef, undef, _folderSet() ? 'Lyrion could not make that playlist' : NO_PLAYLIST_FOLDER);
	my $existing = $r->getResult('overwritten_playlist_id');
	my ($id, $created) = defined $existing ? ($existing, 0) : ($r->getResult('playlist_id'), 1);
	return defined $id ? ($id, $created) : (undef, undef, 'LMS did not return a playlist id');
}

# The name a request gives, as the server reads it: String(name || "").trim().
sub _name { my $v = shift; Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::truthy($v) ? Plugins::MallardHelper::JS::str($v) : '') }

# A new, empty playlist: { id, created } — created false when the name was taken (Lyrion made nothing).
sub _create {
	my ($q, $done) = @_;
	my $name = _name($q->{name});
	return $done->(400, { error => 'name required' }) unless length $name;
	my ($id, $created, $err) = create($name);
	return $done->(500, { error => $err }) if $err;
	forget($id);
	$done->(200, { id => "$id", created => ($created ? \1 : \0) });
}

sub _rename {
	my ($q, $done) = @_;
	my ($id, $name) = ($q->{playlist_id}, _name($q->{name}));
	return $done->(400, { error => 'playlist_id required' }) unless Plugins::MallardHelper::JS::truthy($id);
	return $done->(400, { error => 'name required' }) unless length $name;
	_ok('playlists', 'rename', "playlist_id:$id", "newname:$name") or return $done->(500, { error => 'Lyrion could not rename that playlist (is it still there?)' });
	forget($id);
	$done->(200, { ok => \1 });
}

# One track appended by its url (no bulk add; never `title:`, which renames the library's own track row): true if it went.
sub addUrl { my ($id, $url) = @_; _ok('playlists', 'edit', 'cmd:add', "playlist_id:$id", "url:$url") ? 1 : 0 }

# A playlist just written to: its tile is probed again.
sub forget { delete $art{ shift() } }

sub _add {
	my ($q, $done) = @_;
	my $name = $q->{name} // ''; $name = '' if ref $name; $name =~ s/^\s+|\s+$//g;
	return $done->(400, { error => 'playlist_id or name required' }) unless $q->{playlist_id} || length $name;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my @picked;   # through tracksFor, as the album page lists them: a merge's discs in order
		if (ref $q->{offsets} eq 'ARRAY' && @{ $q->{offsets} }) {
			for my $off (@{ $q->{offsets} }) { my $rec = defined $off && !ref $off ? $ix->{byOffset}{$off} : undef or next; push @picked, @{ Plugins::MallardHelper::Album::tracksFor($rec) } }
		}
		elsif (_isNum($q->{offset}) && ref $q->{tracks} eq 'ARRAY' && @{ $q->{tracks} }) {
			my $rec = $ix->{byOffset}{ $q->{offset} } or return $done->(404, { error => 'Unknown album offset' });
			my $ts = Plugins::MallardHelper::Album::tracksFor($rec);
			for my $i (@{ $q->{tracks} }) { push @picked, $ts->[$i] if defined $i && !ref $i && "$i" =~ /^-?\d+$/ && $i >= 0 && $ts->[$i] }
		}
		else { return $done->(400, { error => 'offsets, or offset + tracks, required' }) }
		return $done->(409, { error => 'Nothing to add (library changed?)' }) unless @picked;
		my ($id, $created) = ($q->{playlist_id}, 0);
		unless ($id) { (($id, $created, my $err) = create($name)); return $done->(500, { error => $err }) if $err }
		my ($added, $skipped) = (0, 0);
		for my $t (@picked) { unless ($t->{url}) { $skipped++; next } addUrl($id, $t->{url}) ? $added++ : $skipped++ }
		return $done->(500, { error => 'Could not add any of those tracks' }) unless $added;
		forget($id);
		$done->(200, { ok => \1, playlist_id => "$id", created => ($created ? \1 : \0), added => $added, skipped => $skipped });
	});
}

1;
