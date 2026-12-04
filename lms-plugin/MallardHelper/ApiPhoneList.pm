package Plugins::MallardHelper::ApiPhoneList;

# THE PHONE AS ITS OWN PLAYER, AWAY: ITS MUSIC SERVER (owner, 3 Dec, bug-list item 142; PhoneLists.pm says why):
#   POST /mallard/api/phone/list  {device_id, path, body} → {items, start, shuffle, gain}: what a play request MEANS — the
#        one the phone's screen would have sent Lyrion ([path] and its [body]: /api/play, play-track, play-tracks,
#        play-multi, play-unheard, shortcut/play-random, playlist/play, playlist/play-track, smart-picks/play, and
#        streaming/play {service, id | url | title+artist} for a Qobuz or TIDAL album page) — as the tracks to play,
#        Lyrion's queue untouched. Each streaming track is made fetchable by its id (/phone/file). Any other: 422
#        {unsupported}. [gain] is the levelling the phone's player is set to (gainMode).
#   POST /mallard/api/phone/keep  {device_id, ids, opus, kbps} → {ok}: the next tracks of the phone's OWN list (at most 50,
#        in its play order), kept made in that form (Opus at [kbps]: 256 unless 128 or 96), one at a time; a newer ask from
#        the phone replaces it.
#   POST /mallard/api/phone/plays {device_id, plays: [{ts, track, artist, album, duration}]} → {ok, recorded}: what the
#        phone played (live, or with no signal and sent later) into the play log, each once.

use strict;
use Time::HiRes ();
use Plugins::MallardHelper::Album;
use Plugins::MallardHelper::ApiTags;
use Plugins::MallardHelper::ApiStreamingLib;
use Plugins::MallardHelper::Ask;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Opus;
use Plugins::MallardHelper::LyrionPlays;
use Plugins::MallardHelper::PhoneFiles;
use Plugins::MallardHelper::PhoneLists;
use Plugins::MallardHelper::Phones;
use Plugins::MallardHelper::SmartSources;
use Plugins::MallardHelper::Store;
use Plugins::MallardHelper::StreamingLib;

use constant KEEP_MAX => 50;
my %keep;   # device id → { gen, opus }: the newest ask (PhoneFiles::_keep stops an older one)

sub posts { ('phone/list' => \&_list, 'phone/keep' => \&_keep, 'phone/plays' => \&_plays) }

sub _s { my $v = shift; ref $v eq 'ARRAY' ? _s($v->[0]) : Plugins::MallardHelper::JS::truthy($v) ? Plugins::MallardHelper::JS::str($v) : '' }
sub _int { my $v = shift; defined $v && !ref $v && "$v" =~ /^\s*(\d+)\s*$/ ? 0 + $1 : undef }
sub _device { my $d = _s(shift); $d =~ s/^\s+|\s+$//g; Plugins::MallardHelper::Phones::okDevice($d) ? $d : undef }

# The levelling the phone's player is set to, from Lyrion's saved player prefs (no player need be connected).
sub _gain {
	my $dev = shift;
	my $mac = Plugins::MallardHelper::Phones::macFor($dev);
	my $p = eval { Slim::Utils::Prefs::preferences('server')->{prefs}{"_client:$mac"} };
	return Plugins::MallardHelper::PhoneLists::gainMode($p);
}

# A library track's ReplayGain facts, as Lyrion's database holds them.
sub _gainOf {
	my $id = shift;
	return {} unless defined $id && $id =~ /^\d+$/;
	my $t = eval { Slim::Schema->find('Track', $id) } or return {};
	my %g;
	my $n = sub { my $v = shift; defined $v && "$v" =~ /^-?[0-9.]+$/ ? 0 + $v : undef };
	$g{track} = $n->(eval { $t->replay_gain }); $g{track_peak} = $n->(eval { $t->replay_peak });
	my $al = eval { $t->album };
	if ($al) { $g{album} = $n->(eval { $al->replay_gain }); $g{album_peak} = $n->(eval { $al->replay_peak }) }
	delete @g{ grep { !defined $g{$_} } keys %g };
	return \%g;
}

# [tracks] (trackRecord's) as items, each streaming one made fetchable; [rec] the album they're from, when one is.
sub _items {
	my ($tracks, $rec) = @_;
	my @out;
	for my $t (@$tracks) {
		my $it = Plugins::MallardHelper::PhoneLists::item($t, { offset => ($rec ? $rec->{offset} : undef), image_key => ($rec ? $rec->{image_key} : undef),
			gain => ($t->{id} =~ /^\d+$/ && ($t->{url} // '') =~ /^file:/i ? _gainOf($t->{id}) : { remote => 1 }) }) or next;
		push @out, $it;
	}
	return \@out;
}

# The items to the phone: each stream's Lyrion address remembered here (so it can be fetched), never sent.
sub _send {
	my ($done, $items, %more) = @_;
	return $done->(404, { error => 'Nothing there to play' }) unless @$items;
	for my $it (@$items) { my $url = delete $it->{_url}; Plugins::MallardHelper::PhoneFiles::register($it->{id}, $url) if defined $url }
	$done->(200, { items => $items, start => 0 + ($more{start} || 0), shuffle => ($more{shuffle} ? \1 : \0), gain => $more{gain} });
}

# A Qobuz or TIDAL album ({ service, id | title+artist }) as items, to [cb] (items or undef, why).
sub _serviceAlbum {
	my ($a, $cb) = @_;
	my $client = Plugins::MallardHelper::ApiStreamingLib::player() or return $cb->(undef, 'No player connected to Lyrion');
	Plugins::MallardHelper::ApiStreamingLib::findId($a, $client, sub {
		return $cb->(undef, "That album wasn\x{2019}t found on " . ($a->{service} eq 'tidal' ? 'TIDAL' : 'Qobuz')) unless defined $a->{id};
		Plugins::MallardHelper::Ask::ask($client, ['mallard', 'album', "service:$a->{service}", "id:$a->{id}"], sub {
			my $r = shift;
			return $cb->(undef, $r && $r->{error} ? $r->{error} : "The service didn\x{2019}t answer") unless $r && defined $r->{count};
			my $loop = ref $r->{tracks_loop} eq 'ARRAY' ? $r->{tracks_loop} : [];
			my $key = Plugins::MallardHelper::ApiQobuz::imageKey($r->{image});
			$cb->(Plugins::MallardHelper::PhoneLists::serviceItems($r, $loop, $key));
		}, 25);
	}, 1);
}

sub _list {
	my ($q, $done) = @_;
	my $dev = _device($q->{device_id}) or return $done->(400, { error => 'device_id required' });
	my $path = _s($q->{path}); $path =~ s{^/mallard}{}; $path =~ s{\?.*}{}s;
	my $b = ref $q->{body} eq 'HASH' ? $q->{body} : {};
	my $gain = _gain($dev);
	my $send = sub { my ($items, %more) = @_; _send($done, $items, %more, gain => $gain) };
	my $fail = sub { my ($code, $why) = @_; $done->($code, { error => $why }) };
	if ($path eq '/api/playlist/play' || $path eq '/api/playlist/play-track') {
		my $id = _s($b->{playlist_id});
		return $fail->(400, 'playlist_id required') unless length $id;
		my $r = eval { Slim::Control::Request::executeRequest(undef, ['playlists', 'tracks', 0, 1000, "playlist_id:$id", 'tags:' . Plugins::MallardHelper::Album::TRACK_TAGS]) };
		my $loop = $r ? ($r->getResult('playlisttracks_loop') || $r->getResult('playlist_tracks_loop') || []) : [];
		my $items = _items([ map { Plugins::MallardHelper::Album::trackRecord($_) } @$loop ]);
		my $i = $path =~ /track$/ ? (_int($b->{index}) // 0) : 0;
		return $send->($items, start => ($i < @$items ? $i : 0));
	}
	if ($path eq '/api/smart-picks/play') {
		my $p = Plugins::MallardHelper::SmartSources::pickOf($b);
		return $fail->(400, 'artist and album required') unless length $p->{artist} && length $p->{album};
		return $fail->(422, 'Only a Qobuz or TIDAL pick plays away from home') unless $p->{service} eq 'qobuz' || $p->{service} eq 'tidal';
		my $client = Plugins::MallardHelper::ApiStreamingLib::player() or return $fail->(503, 'No player connected to Lyrion');
		return Plugins::MallardHelper::SmartSources::byId($client->id, $p, sub {
			my $id = shift;
			return $fail->(404, "That album wasn\x{2019}t found") unless defined $id;
			_serviceAlbum({ service => $p->{service}, id => $id }, sub { my ($items, $why) = @_; $items ? $send->($items) : $fail->(502, $why) });
		});
	}
	if ($path eq '/api/streaming/play') {
		my $a = Plugins::MallardHelper::StreamingLib::identify({ map { ($_ => $b->{$_}) } grep { exists $b->{$_} } qw(url title artist service) }, sub { undef });
		$a = { service => _s($b->{service}), id => _s($b->{id}) } if !$a && _s($b->{service}) =~ /^(?:qobuz|tidal)\z/ && length _s($b->{id});
		return $fail->(422, 'Not a Qobuz or TIDAL album') unless $a;
		return _serviceAlbum($a, sub { my ($items, $why) = @_; $items ? $send->($items) : $fail->(502, $why) });
	}
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift or return $fail->(503, 'The library is not ready');
		my $rec = sub { my $o = shift; defined $o && !ref $o && "$o" =~ /^\d+$/ ? $ix->{byOffset}{$o} : undef };
		if ($path eq '/api/play' || $path eq '/api/play-track' || $path eq '/api/play-tracks') {
			my $r = $rec->($b->{offset}) or return $fail->(404, 'Unknown album offset');
			my $tracks = Plugins::MallardHelper::Album::tracksFor($r);
			return $send->(_items($tracks, $r)) if $path eq '/api/play';
			my @want = $path eq '/api/play-track' ? (_int($b->{track})) : map { _int($_) } @{ ref $b->{tracks} eq 'ARRAY' ? $b->{tracks} : [] };
			my @picked = grep { defined } map { defined $_ ? $tracks->[$_] : undef } @want;
			return $fail->(409, 'Those tracks are no longer in this album (library changed?)') unless @picked;
			return $send->(_items(\@picked, $r));
		}
		if ($path eq '/api/tags/play') {   # a tag's tracks (item 156), album after album
			my $pick = Plugins::MallardHelper::ApiTags::picked($ix, $b);
			return $fail->(409, 'None of those tracks is in the library now') unless @$pick;
			return $send->([ map { @{ _items([ $_->{_t} ], $_->{_rec}) } } @$pick ]);
		}
		if ($path eq '/api/play-multi') {
			my @items = map { my $r = $rec->($_); $r ? @{ _items(Plugins::MallardHelper::Album::tracksFor($r), $r) } : () } @{ ref $b->{offsets} eq 'ARRAY' ? $b->{offsets} : [] };
			return $send->(\@items, shuffle => (_s($b->{kind}) eq 'shuffle'));
		}
		if ($path eq '/api/play-unheard' || $path eq '/api/shortcut/play-random') {
			return $fail->(503, 'No albums available') unless @{ $ix->{records} || [] };
			my $pool = $ix->{shown} || $ix->{records};
			my $r = $path eq '/api/play-unheard' ? Plugins::MallardHelper::ApiRadio::_unheardPick($ix) : $pool->[ int(rand(@$pool)) ];
			return $send->(_items(Plugins::MallardHelper::Album::tracksFor($r), $r));
		}
		$done->(422, { error => "That can\x{2019}t be played on this phone away from home yet", unsupported => \1 });
	});
}

sub _keep {
	my ($q, $done) = @_;
	my $dev = _device($q->{device_id}) or return $done->(400, { error => 'device_id required' });
	my @ids = grep { /^\d+$/ || Plugins::MallardHelper::PhoneFiles::known($_) } map { _s($_) } @{ ref $q->{ids} eq 'ARRAY' ? $q->{ids} : [] };
	splice @ids, KEEP_MAX if @ids > KEEP_MAX;
	my $w = $keep{$dev} = { gen => (($keep{$dev} || {})->{gen} || 0) + 1, opus => (Plugins::MallardHelper::JS::truthy($q->{opus}) ? Plugins::MallardHelper::Opus::bitrate(_s($q->{kbps})) : 0) };
	Plugins::MallardHelper::PhoneFiles::_keep($w, \@ids);
	$done->(200, { ok => \1, keeping => 0 + @ids });
}

sub _plays {
	my ($q, $done) = @_;
	_device($q->{device_id}) or return $done->(400, { error => 'device_id required' });
	my $plays = ref $q->{plays} eq 'ARRAY' ? $q->{plays} : [];
	return $done->(200, { ok => \1, recorded => 0 }) unless @$plays;
	# a server mirroring the store keeps the log then (Plays.pm): the phone's plays are answered, not written twice
	return $done->(200, { ok => \1, recorded => 0, server => \1 }) if Plugins::MallardHelper::Store::mirrored();
	for (1 .. 3) {
		my ($rows, $rev) = Plugins::MallardHelper::Store::doc('plays');
		my ($all, $added, $new) = Plugins::MallardHelper::PhoneLists::addPlays($rows, $plays, int(Time::HiRes::time() * 1000));
		return $done->(200, { ok => \1, recorded => 0 + $added }) unless $added;
		next unless defined Plugins::MallardHelper::Store::put('plays', $all, $rev);
		Plugins::MallardHelper::LyrionPlays::count($new);   # item 149: once each, as Lyrion counts its own players' plays
		return $done->(200, { ok => \1, recorded => 0 + $added });
	}
	$done->(503, { error => 'The play log could not be written' });
}

1;
