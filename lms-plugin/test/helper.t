#!/usr/bin/perl
# The Mallard helper plugin (lms-plugin/MallardHelper/Plugin.pm) run against stand-ins for LMS's own modules and for the
# Qobuz and TIDAL plugins: what it answers, that it answers ONCE, and that a service that can't say is never "none".
use strict;
use warnings;
use FindBin;

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

# ---- LMS stand-ins ---------------------------------------------------------------------------------------------------
my (%dispatch, @timers, %enabled);
BEGIN {
	$INC{$_} = 1 for qw(Slim/Plugin/Base.pm Slim/Control/Request.pm Slim/Utils/Log.pm Slim/Utils/PluginManager.pm Slim/Utils/Timers.pm
		Slim/Utils/Prefs.pm JSON/XS/VersionOneAndTwo.pm JSON/XS.pm Slim/Web/HTTP.pm Slim/Web/Pages.pm);
	# Digest::SHA1 is Lyrion's own (bootstrap.pm): where this Perl lacks it, the same digest from the core's Digest::SHA
	unless (eval { require Digest::SHA1; 1 }) { require Digest::SHA; $INC{'Digest/SHA1.pm'} = 1; no warnings 'once'; *Digest::SHA1::sha1_hex = \&Digest::SHA::sha1_hex }
	# the plugin's own modules by their package names, from its folder, as Lyrion finds them
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
my $tidalQuality = 'LOSSLESS';
package JSON::XS::VersionOneAndTwo; use JSON::PP ();
# as Lyrion's: all four are UTF-8 BYTE coders (JSON::XS's encode_json/decode_json)
sub import { no strict 'refs'; my $c = caller(); *{"${c}::$_->[0]"} = $_->[1] for [decode_json => \&JSON::PP::decode_json], [from_json => \&JSON::PP::decode_json],
	[encode_json => \&JSON::PP::encode_json], [to_json => \&JSON::PP::encode_json] }
package JSON::XS; our @ISA = ('JSON::PP');   # the object coder: the same interface
package Slim::Utils::Prefs;
sub import { no strict 'refs'; *{ caller() . '::preferences' } = sub { bless {}, 'MockPrefs' } }
our $DIR; sub dir { $DIR }
package MockPrefs; sub get { $_[1] eq 'quality' ? $tidalQuality : undef }
package Slim::Plugin::Base;          sub initPlugin { 1 }
package Slim::Control::Request;      sub addDispatch { my ($words, $spec) = @_; $dispatch{join ' ', @$words} = $spec }
our @subscribed; sub subscribe { push @subscribed, $_[1] }
package Slim::Web::Pages;            our %raw; sub addRawFunction { my ($c, $re, $fn) = @_; $raw{$re} = $fn }
package Slim::Utils::Log;            sub addLogCategory { bless {}, 'Slim::Utils::Log' } sub warn { } sub error { } sub info { } sub is_info { 0 }
package Slim::Utils::PluginManager;  sub isEnabled { $enabled{$_[1]} }
package Slim::Utils::Timers;         sub setTimer { my ($obj, $when, $sub) = @_; push @timers, $sub }
package Slim::Web::HTTP;              sub addCloseHandler { }
package Slim::Player::Client;        sub clients { () }

package MockRequest;
sub new { my ($c, %p) = @_; bless { params => {%p}, results => {}, loops => {}, done => 0, processing => 0 }, $c }
sub getParam { $_[0]{params}{$_[1]} }
sub client { $_[0]{params}{_client} }
sub addResult { $_[0]{results}{$_[1]} = $_[2] }
sub addResultLoop { my ($s, $loop, $i, $k, $v) = @_; $s->{loops}{$loop}[$i]{$k} = $v }
sub setStatusProcessing { $_[0]{processing}++ }
sub setStatusDone { $_[0]{done}++ }

# ---- the streaming plugins' stand-ins ---------------------------------------------------------------------------------
my ($qobuzAnswer, @tidalLater, $qobuzFile, @qobuzAsked, @tidalAsked, %tidalByQuality);
package Plugins::Qobuz::Plugin;          sub getAPIHandler { bless {}, 'MockQobuzAPI' }
package Plugins::Qobuz::ProtocolHandler; sub crackUrl { my ($c, $u) = @_; $u =~ m{^qobuz://(.+?)\.(mp3|flac)$} ? ($1, $2) : () }
package MockQobuzAPI;                    sub getUserFavorites { my ($s, $cb) = @_; $cb->($qobuzAnswer) }
sub getFileInfo { my ($s, $cb, $id, $fmt) = @_; push @qobuzAsked, "info $id $fmt"; $cb->($qobuzFile) }
sub getFileUrl  { my ($s, $cb, $id, $fmt, $client) = @_; push @qobuzAsked, "url $id $fmt $client"; $cb->("https://streaming.qobuz.example/$id?sig=x") }
package Plugins::TIDAL::Plugin;          sub getAPIHandler { bless {}, 'MockTidalAPI' }
$main::tidalToken = 'token';   # the stand-ins' answers live in main ($main::…)
package MockTidalAPI;                    sub getFavorites { my ($s, $cb, $type, $refresh) = @_; return $cb->($main::tidalFavs) if $main::tidalFavs; push @tidalLater, [$cb, $type, $refresh] }
sub getToken { my ($s, $cb) = @_; $cb->($main::tidalToken) }
sub getTrackUrl { my ($s, $cb, $id, $p) = @_; push @tidalAsked, $p->{audioquality}; $cb->($tidalByQuality{$p->{audioquality}}) }
sub search { my ($s, $cb, $args) = @_; $cb->($main::tidalSearch) }
sub album { my ($s, $cb, $id) = @_; $cb->($main::tidalAlbum) }
sub albumTracks { my ($s, $cb, $id) = @_; $cb->($main::tidalTracks) }
sub updateFavorite { my ($s, $cb, @what) = @_; push @main::tidalUpdates, "@what"; $cb->() }
package Plugins::TIDAL::API;             sub getImageUrl { my ($c, $a) = @_; $a->{cover} = 'mutated'; "https://resources.tidal.example/$a->{id}.jpg" } sub getFormat { 'flc' }
package Plugins::Qobuz::API::Common;     sub getUrl { my ($c, $client, $t) = @_; "qobuz://$t->{id}.flac" } sub getImageFromImagesHash { $_[1]->{large} } sub QOBUZ_REFRESH_CACHE { 2 }
package MockQobuzAPI;
our ($qSearch, $qAlbum, $qFav, @qAsked);
sub search { my ($s, $cb, $term, $type, $args) = @_; push @qAsked, "search $term $type $args->{limit} " . ($args->{_dontPreCache} ? 'raw' : 'cached'); $cb->($qSearch) }
sub getAlbum { my ($s, $cb, $id) = @_; $cb->($qAlbum) }
sub getUserFavoriteStatus { my ($s, $cb, $a) = @_; push @qAsked, "status $a->{item_id} $a->{_cacheAction}"; $cb->({ status => $qFav }) }
sub createFavorite { my ($s, $cb, $a) = @_; push @qAsked, "create $a->{album_ids}"; $qFav = 1; $cb->({ status => 'success' }) }
sub deleteFavorite { my ($s, $cb, $a) = @_; push @qAsked, "delete $a->{album_ids}"; $qFav = 0; $cb->({ status => 'success' }) }
package Slim::Player::Playlist;          sub count { 4 }
package MockClient;                      our @executed; sub new { bless {}, shift } sub execute { push @executed, $_[1] }

package main;
require "$FindBin::Bin/../MallardHelper/ById.pm"; $INC{'Plugins/MallardHelper/ById.pm'} = 1;   # LMS finds it in the plugin's folder
require "$FindBin::Bin/../MallardHelper/Library.pm"; $INC{'Plugins/MallardHelper/Library.pm'} = 1;
require "$FindBin::Bin/../MallardHelper/Store.pm"; $INC{'Plugins/MallardHelper/Store.pm'} = 1;
require "$FindBin::Bin/../MallardHelper/Plugin.pm";
Plugins::MallardHelper::Plugin->initPlugin;

ok('its commands are its own word, "mallard"', $dispatch{'mallard version'} && $dispatch{'mallard favorites'} && $dispatch{'mallard stream'} && !grep { !/^mallard / } keys %dispatch);
ok('a stream is asked for a player (needsClient), a favourites list for none', $dispatch{'mallard stream'}[0] == 1 && $dispatch{'mallard favorites'}[0] == 0);
my $run = sub { my $r = MockRequest->new(@_); $dispatch{'mallard favorites'}[3]->($r); $r };

{
	my $r = MockRequest->new; $dispatch{'mallard version'}[3]->($r);
	ok('version', $r->{results}{version} eq '1.6.57' && $r->{done} == 1);
}

$enabled{'Plugins::Qobuz::Plugin'} = 1;
$qobuzAnswer = { albums => { items => [
	{ id => '0060253780968', title => 'In Rainbows', version => undef, artist => { name => 'Radiohead' } },
	{ id => 'abc', title => 'Mezzanine', version => 'Deluxe', artist => { name => 'Massive Attack' } } ] } };
my $r = $run->(service => 'qobuz');
ok('Qobuz: its favourite albums, ids as strings, with title, version and artist',
	$r->{results}{count} == 2 && $r->{loops}{albums_loop}[0]{id} eq '0060253780968' && $r->{loops}{albums_loop}[1]{version} eq 'Deluxe'
	&& $r->{loops}{albums_loop}[0]{artist} eq 'Radiohead' && $r->{done} == 1 && $r->{processing} == 1);

$qobuzAnswer = { albums => { items => [] } };
$r = $run->(service => 'qobuz');
ok('Qobuz with none: count 0, an answer', defined $r->{results}{count} && $r->{results}{count} == 0 && !$r->{results}{error});

$qobuzAnswer = undef;
$r = $run->(service => 'qobuz');
ok('Qobuz not answering: an error and NO count (not "none")', !defined $r->{results}{count} && $r->{results}{error} && $r->{done} == 1);

$enabled{'Plugins::Qobuz::Plugin'} = 0;
$r = $run->(service => 'qobuz');
ok('Qobuz not enabled: said so', $r->{results}{error} =~ /not enabled/ && !defined $r->{results}{count});

$enabled{'Plugins::TIDAL::Plugin'} = 1; @timers = ();
$r = $run->(service => 'tidal');
ok('TIDAL: waits for its plugin (asked for albums, refreshed)', $r->{done} == 0 && $tidalLater[-1][1] eq 'albums' && $tidalLater[-1][2] == 1);
$tidalLater[-1][0]->([{ id => 77, title => 'Tungl', artists => [{ name => 'Eivør' }] }]);
ok('…then answers, the artist from its artists list', $r->{done} == 1 && $r->{loops}{albums_loop}[0]{id} eq '77' && $r->{loops}{albums_loop}[0]{artist} eq 'Eivør');
$_->() for @timers;
ok('…and the time-out after it changes nothing (answered once)', $r->{done} == 1 && !$r->{results}{error});

@timers = ();
$r = $run->(service => 'tidal');
$_->() for @timers;
ok('TIDAL never calling back: answered "no answer" when the time is up', $r->{done} == 1 && $r->{results}{error} && !defined $r->{results}{count});
$tidalLater[-1][0]->([]);
ok('…and a late answer after that is ignored', $r->{done} == 1 && !defined $r->{results}{count});

$r = $run->(service => 'spotty');
ok('another service: said so', $r->{results}{error} eq 'unknown service' && $r->{done} == 1);

# ---- mallard stream ----------------------------------------------------------------------------------------------------
my $stream = sub { my $r = MockRequest->new(@_); $dispatch{'mallard stream'}[3]->($r); $r };
$enabled{'Plugins::Qobuz::Plugin'} = 1;
$qobuzFile = { mime_type => 'audio/flac', sampling_rate => 96, bit_depth => 24 };
$r = $stream->(url => 'qobuz://12345.flac', _client => 'phone-player');
ok('Qobuz: the stream as its own player would get it (info, then url with the player)',
	$r->{results}{stream_url} eq 'https://streaming.qobuz.example/12345?sig=x' && $r->{results}{service} eq 'qobuz' && $r->{results}{track_id} eq '12345'
	&& $r->{results}{mime} eq 'audio/flac' && $r->{results}{samplerate} eq '96' && $r->{results}{samplesize} eq '24'
	&& "@qobuzAsked" eq 'info 12345 flac url 12345 flac phone-player' && $r->{done} == 1);
$qobuzFile = undef;
$r = $stream->(url => 'qobuz://12345.flac', _client => 'p');
ok('Qobuz not answering: an error, no stream', !$r->{results}{stream_url} && $r->{results}{error} && $r->{done} == 1);

use MIME::Base64 qw(encode_base64);
my $manifest = sub { encode_base64(JSON::PP::encode_json({ mimeType => 'audio/flac', urls => [$_[0]] }), '') };
%tidalByQuality = (
	HI_RES   => { manifestMimeType => 'application/dash+xml', manifest => '' },
	LOSSLESS => { manifestMimeType => 'application/vnd.tidal.bts', manifest => $manifest->('https://tidal.example/77.flac'), sampleRate => 44100, bitDepth => 16 },
);
$tidalQuality = 'HI_RES'; @tidalAsked = ();
$r = $stream->(url => 'tidal://77.flc', _client => 'p');
ok('TIDAL: HI_RES that isn\'t a plain stream asked again as LOSSLESS, its manifest\'s url',
	"@tidalAsked" eq 'HI_RES LOSSLESS' && $r->{results}{stream_url} eq 'https://tidal.example/77.flac' && $r->{results}{mime} eq 'audio/flac'
	&& $r->{results}{track_id} eq '77' && $r->{results}{samplerate} eq '44100');
$tidalQuality = 'LOSSLESS'; delete $tidalByQuality{LOSSLESS}{manifest}; $tidalByQuality{LOSSLESS}{manifest} = 'not base64 json';
$r = $stream->(url => 'wimp://77', _client => 'p');
ok('TIDAL with a manifest it can\'t read: an error, no stream', !$r->{results}{stream_url} && $r->{results}{error} && $r->{done} == 1);
$r = $stream->(url => 'file:///music/a.flac', _client => 'p');
ok('a library file: not ours to resolve', $r->{results}{error} eq 'not a Qobuz or TIDAL track');

# ---- by album id (ById.pm, item 65) ------------------------------------------------------------------------------------
my $ask = sub { my $cmd = shift; my $r = MockRequest->new(@_); $dispatch{"mallard $cmd"}[3]->($r); $r };
ok('by id: search, album and library for no player; play is a command on a player',
	$dispatch{'mallard play'}[0] == 1 && $dispatch{'mallard play'}[1] == 0 && $dispatch{'mallard search'}[0] == 0 && $dispatch{'mallard library'}[0] == 0);

$enabled{'Plugins::Qobuz::Plugin'} = 1;
$MockQobuzAPI::qSearch = { albums => { items => [
	{ id => 'q1', title => 'Mezzanine', version => 'Deluxe', artist => { name => 'Massive Attack' }, release_date_stream => '2018-04-20', release_date_original => '1998-04-20', hires_streamable => 1,
	  maximum_bit_depth => 24, maximum_sampling_rate => 96, image => { large => 'https://qobuz.example/q1.jpg' }, streamable => 1 },
	{ id => 'q2', title => 'Mezzanine', artist => { name => 'Massive Attack' }, streamable => 0 } ] } };
$r = $ask->('search', service => 'qobuz', term => 'Massive Attack Mezzanine', count => 20);
my $a1 = $r->{loops}{albums_loop}[0];
ok('Qobuz search: its own search, raw (never a cached "none"), each album by id with its url, year, hi-res and cover; not a stream it can\'t play',
	$r->{results}{count} == 1 && $a1->{id} eq 'q1' && $a1->{url} eq 'qobuz:album:q1' && $a1->{year} eq '2018' && $a1->{hires} == 1 && $a1->{bits} == 24
	&& $a1->{version} eq 'Deluxe' && $a1->{image} eq 'https://qobuz.example/q1.jpg' && $MockQobuzAPI::qAsked[-1] eq 'search Massive Attack Mezzanine albums 20 raw');
ok('…and the day it first came out (release dates\' second source), not the streaming one', $a1->{released} eq '1998-04-20');
$MockQobuzAPI::qSearch = undef;
$r = $ask->('search', service => 'qobuz', term => 'x');
ok('Qobuz search not answering: an error, no count', $r->{results}{error} && !defined $r->{results}{count} && $r->{done} == 1);

$enabled{'Plugins::TIDAL::Plugin'} = 1;
my $tidalRaw = { id => 77, title => 'Tungl', artists => [{ name => 'Eivør', type => 'MAIN' }], releaseDate => '2026-03-01', cover => 'abc', mediaMetadata => { tags => ['LOSSLESS', 'HIRES_LOSSLESS'] } };
$main::tidalSearch = [$tidalRaw];
$r = $ask->('search', service => 'tidal', term => 'Eivør Tungl');
ok('TIDAL search: by id, tidal://album:<id>, hi-res from its tags, and its cache\'s album left as it was',
	$r->{results}{count} == 1 && $r->{loops}{albums_loop}[0]{url} eq 'tidal://album:77' && $r->{loops}{albums_loop}[0]{hires} == 1 && $tidalRaw->{cover} eq 'abc');
$main::tidalToken = undef;
$r = $ask->('search', service => 'tidal', term => 'x');
ok('TIDAL signed out: said so, never an empty answer', $r->{results}{error} =~ /not signed in/ && !defined $r->{results}{count});
$main::tidalFavs = [];
$r = $run->(service => 'tidal');
ok('…and its favourites signed out are an error, not "none" (its plugin would keep the empty list a month)', $r->{results}{error} =~ /not signed in/ && !defined $r->{results}{count});
$main::tidalToken = 'token'; $main::tidalFavs = undef;

$MockQobuzAPI::qAlbum = { id => 'q1', title => 'Mezzanine (Deluxe)', artist => { name => 'Massive Attack' }, tracks => { items => [
	{ id => 101, title => 'Angel', duration => 380, track_number => 1, media_number => 1, streamable => 1 },
	{ id => 102, title => 'Risingson', duration => 298, track_number => 2, media_number => 1, streamable => 0 },
	{ id => 103, title => 'Teardrop', duration => 330, track_number => 3, media_number => 1 } ] } };
$r = $ask->('album', service => 'qobuz', id => 'q1');
ok('an album by id: its playable tracks with the plugin\'s own urls',
	$r->{results}{count} == 2 && $r->{loops}{tracks_loop}[0]{url} eq 'qobuz://101.flac' && $r->{loops}{tracks_loop}[1]{id} eq '103' && $r->{results}{title} eq 'Mezzanine (Deluxe)');
$main::tidalAlbum = { id => 77, title => 'Tungl' }; $main::tidalTracks = [];
$r = $ask->('album', service => 'tidal', id => '77');
ok('TIDAL\'s album with no tracks is an error (its plugin answers [] for a failure too)', $r->{results}{error} && !defined $r->{results}{count});

{   # item 124: an album's cover by its id, for Listen Later's albums saved with none (MppLater llCoversMore)
	my @got;
	my @was = ($MockQobuzAPI::qAlbum, $main::tidalAlbum);
	$MockQobuzAPI::qAlbum = { id => 'q1', title => 'Mezzanine', image => { large => 'https://static.qobuz.example/q1.jpg' } };
	Plugins::MallardHelper::ById::cover('qobuz', 'q1', undef, sub { push @got, shift });
	$main::tidalAlbum = { id => 77, title => 'Tungl', cover => 'abc' };
	Plugins::MallardHelper::ById::cover('tidal', '77', undef, sub { push @got, shift });
	$MockQobuzAPI::qAlbum = undef;
	Plugins::MallardHelper::ById::cover('qobuz', 'gone', undef, sub { push @got, shift // 'none' });
	Plugins::MallardHelper::ById::cover('deezer', '1', undef, sub { push @got, shift // 'none' });
	ok('a cover by album id: Qobuz\'s, TIDAL\'s, none for a missing album or another service, each answered once',
		"@got" eq 'https://static.qobuz.example/q1.jpg https://resources.tidal.example/77.jpg none none');
	$MockQobuzAPI::qAlbum = { id => 'q1', image => { large => 'https://static.qobuz.example/q1.jpg' } };
	my $r = $ask->('cover', service => 'qobuz', id => 'q1');
	ok('…and as `mallard cover`, its image, answered once', $r->{results}{image} eq 'https://static.qobuz.example/q1.jpg' && $r->{done} == 1);
	($MockQobuzAPI::qAlbum, $main::tidalAlbum) = @was;
}

$MockQobuzAPI::qFav = 0; @MockQobuzAPI::qAsked = ();
$r = $ask->('library', service => 'qobuz', id => 'q1', set => 1);
ok('Qobuz library: read past its cache, added, read again: in, changed, confirmed',
	$r->{results}{in_library} == 1 && $r->{results}{changed} == 1 && $r->{results}{confirmed} == 1 && "@MockQobuzAPI::qAsked" eq 'status q1 2 create q1 status q1 2');
$r = $ask->('library', service => 'qobuz', id => 'q1');
ok('…asked again: in, nothing changed', $r->{results}{in_library} == 1 && $r->{results}{changed} == 0);
$main::tidalFavs = [{ id => 5 }]; @main::tidalUpdates = ();
$r = $ask->('library', service => 'tidal', id => '77', set => 1);
ok('TIDAL library: its own updateFavorite; a read-back that lags says so (confirmed 0) rather than the old state',
	"@main::tidalUpdates" eq 'add album 77' && $r->{results}{in_library} == 1 && $r->{results}{changed} == 1 && $r->{results}{confirmed} == 0);
$main::tidalFavs = undef;

my $client = MockClient->new; @MockClient::executed = ();
$r = $ask->('play', service => 'qobuz', id => 'q1', cmd => 'play', _client => $client);
my $ex = $MockClient::executed[0];
ok('play by id: the album\'s tracks loaded on the player as its menus load them',
	$r->{results}{count} == 2 && $ex && $ex->[0] eq 'playlist' && $ex->[1] eq 'loadtracks' && $ex->[2] eq 'listRef' && "@{ $ex->[3] }" eq 'qobuz://101.flac qobuz://103.flac');
$r = $ask->('play', service => 'qobuz', id => 'q1', cmd => 'add', _client => $client);
ok('…queued: added after what is there', $MockClient::executed[1][1] eq 'addtracks' && $r->{results}{index} == 4);
$MockQobuzAPI::qAlbum = undef; @MockClient::executed = ();
$r = $ask->('play', service => 'qobuz', id => 'gone', cmd => 'play', _client => $client);
ok('an album that can\'t be read: an error, and the queue NOT touched', $r->{results}{error} && !@MockClient::executed && $r->{done} == 1);

# ---- the library from Lyrion's database (Library.pm, item 70): LMS's own albums rows, with the facts its albums query
# has no tag for, read by REAL SQL from a stand-in of LMS's schema (the columns its own queries use) in SQLite --------
{
	require DBI;
	my $dbh = DBI->connect('dbi:SQLite:dbname=:memory:', '', '', { RaiseError => 1, PrintError => 0 });
	$dbh->do($_) for (
		'CREATE TABLE tracks (id INTEGER PRIMARY KEY, album INT, urlmd5 TEXT, audio INT, content_type TEXT, bitrate INT, vbr_scale INT, samplerate INT, samplesize INT, tracknum INT, disc INT, added_time INT, channels INT)',
		'CREATE TABLE tracks_persistent (id INTEGER PRIMARY KEY, urlmd5 TEXT, playcount INT, lastplayed INT, added INT)',
		'CREATE TABLE genres (id INTEGER PRIMARY KEY, name TEXT)',
		'CREATE TABLE genre_track (genre INT, track INT)');
	my $t = $dbh->prepare('INSERT INTO tracks VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)');
	#            id album md5  audio ct     bitrate  vbr  rate   bits tn    disc added  channels
	$t->execute(@$_) for (
		[1, 10, 'a1', 1, 'flc', 1411000, undef, 44100, 16, 2, 1, 1700000500, 2],
		[2, 10, 'a2', 1, 'flc', 1411000, undef, 44100, 16, 1, 1, 1700000900, 2],   # track 1: the first, though not the first row
		[3, 10, 'a3', 1, 'cpl', 0, undef, 0, 0, undef, undef, 1600000000, undef],      # a playlist file in the folder: not a track
		[4, 20, 'b1', 1, 'mp3', 320000, undef, 44100, undef, undef, undef, 1710000000, 2],   # unnumbered: fills a gap only
		[5, 20, 'b2', 1, 'flc', 4608000, undef, 96000, 24, 1, 2, 1710000100, 2],   # numbered beats unnumbered
		[6, 20, 'b3', 1, 'flc', 4608000, undef, 96000, 24, 1, 1, 1710000200, 6],   # …and disc 1 before disc 2
		[7, 30, 'c1', 1, 'aac', 256000, 1, 44100, undef, 1, 1, 1720000000, undef]);
	# added (item 186): when Lyrion first saw the track, kept across a clear-and-rescan; tracks.added_time is that scan's time
	$dbh->do('INSERT INTO tracks_persistent (urlmd5, playcount, lastplayed, added) VALUES (?,?,?,?)', undef, @$_)
		for (['a1', 3, 1730000000, 1500000500], ['a2', 4, 1731000000, 1500000900], ['a3', undef, undef, 1400000000], ['b2', 1, 1725000000, undef], ['c1', undef, undef, 0]);
	$dbh->do('INSERT INTO genres VALUES (?,?)', undef, @$_) for ([1, 'Electronic'], [2, 'Ambient'], [3, 'Jazz'], [4, 'Rock'], [5, 'Spoken']);
	$dbh->do('INSERT INTO genre_track VALUES (?,?)', undef, @$_) for ([2, 2], [1, 2], [3, 6], [3, 7], [4, 1], [4, 2], [5, 3]);   # track 2 Ambient+Electronic: the lowest id

	no warnings 'once';
	*Slim::Schema::dbh = sub { $dbh };
	*Slim::Schema::Track::buildPrettyBitRate = sub { my ($c, $br, $vbr) = @_; int($br / 1000) . 'kbps' . ($vbr ? ' VBR' : ' CBR') };
	my @asked;
	*Slim::Control::Request::executeRequest = sub {
		my ($client, $cmd) = @_; push @asked, "@$cmd";
		my $q = MockRequest->new;
		$q->{results}{count} = 4;
		$q->{results}{albums_loop} = [ { id => 10, album => 'In Rainbows', artist => 'Radiohead' }, { id => 20, album => 'Kid A' },
			{ id => 30, album => 'Amnesiac' }, { id => 40, album => 'Empty' } ];
		$q;
	};
	*MockRequest::getResult = sub { $_[0]{results}{$_[1]} };
	*MockRequest::isStatusError = sub { 0 };

	ok('the library command is registered, a query with no player', $dispatch{'mallard albums'} && $dispatch{'mallard albums'}[0] == 0 && $dispatch{'mallard albums'}[1] == 1);
	my $r = MockRequest->new(_index => 0, _quantity => 50000);
	$dispatch{'mallard albums'}[3]->($r);
	ok('LMS\'s OWN albums query, sorted by album, the tags the server reads, at most 1000 a page (' . $asked[0] . ')', $asked[0] eq 'albums 0 1000 tags:laySjeEMKgGwW sort:album');
	my %by = map { $_->{id} => $_ } @{ $r->{loops}{albums_loop} || [] };
	ok('its rows as LMS gave them, and the count', $r->{results}{count} == 4 && $by{10}{album} eq 'In Rainbows' && $by{10}{artist} eq 'Radiohead' && $r->{results}{facts} == 1 && $r->{done} == 1);
	my $a = $by{10}{facts};
	ok('added: Lyrion\'s own date for the earliest TRACK, not the scan\'s (a playlist file in the folder is not one) (' . $a->{added} . ')', $a->{added} == 1500000500);
	ok('the first track\'s format: track 1, whatever order the rows come in', $a->{type} eq 'flc' && $a->{samplerate} == 44100 && $a->{samplesize} == 16 && $a->{tracknum} == 1 && $a->{bitrate} eq '1411kbps CBR' && $a->{channels} == 2);
	ok('its genre as Lyrion names a track\'s: the lowest genre id (Electronic, not Ambient)', $a->{genre} eq 'Electronic');
	ok('every genre of its tracks: the main one, then those on most tracks (Rock on two), never a playlist file\'s (' . join(',', @{ $a->{genres} || [] }) . ')',
		join(',', @{ $a->{genres} || [] }) eq 'Electronic,Rock,Ambient');
	ok('plays: its tracks\' summed, and the latest', $a->{playcount} == 7 && $a->{lastplayed} == 1731000000);
	my $b = $by{20}{facts};
	ok('a numbered track beats an unnumbered one, and disc 1 its disc 2 namesake', $b->{type} eq 'flc' && $b->{samplerate} == 96000 && $b->{samplesize} == 24 && $b->{channels} == 6 && $b->{genre} eq 'Jazz');   # track 6 (disc 1) is Jazz; track 5 (disc 2) has none
	ok('…an album played once; a track Lyrion keeps no date for: the scan\'s', $b->{playcount} == 1 && $b->{added} == 1710000000);
	my $c = $by{30}{facts};
	ok('a date of 0 is none: the scan\'s', $c->{added} == 1720000000);
	ok('never played: 0 plays, no last play; a VBR bitrate', $c->{playcount} == 0 && !defined $c->{lastplayed} && $c->{bitrate} eq '256kbps VBR' && $c->{genre} eq 'Jazz' && !exists $c->{channels});
	ok('an album with no tracks: facts, empty — never left without', ref $by{40}{facts} eq 'HASH' && !%{ $by{40}{facts} });

	$r = MockRequest->new(_index => 1000, _quantity => 5, tags => 'e;drop table');
	$dispatch{'mallard albums'}[3]->($r);
	ok('a page asked for, and tags kept to letters', $asked[1] eq 'albums 1000 5 tags:edroptable sort:album');
	{ no warnings 'redefine'; *Slim::Schema::dbh = sub { die "no database\n" }; }
	$r = MockRequest->new(_index => 0, _quantity => 5);
	$dispatch{'mallard albums'}[3]->($r);
	ok('the database unreadable: the rows still, facts 0 — never facts that say "none"', $r->{results}{facts} == 0 && !exists $r->{loops}{albums_loop}[0]{facts} && $r->{done} == 1);
}

# ---- the household's data in the plugin's own database (Store.pm, item 70 Step 2): a REAL SQLite file in Lyrion's prefs
{
	require File::Temp;
	$Slim::Utils::Prefs::DIR = File::Temp::tempdir(CLEANUP => 1);
	my $call = sub { my ($verb, %p) = @_; my $r = MockRequest->new(%p); $dispatch{"mallard store $verb"}[3]->($r); $r };
	ok('the store\'s commands: list and get are queries, set is not; none needs a player',
		$dispatch{'mallard store get'}[1] == 1 && $dispatch{'mallard store list'}[1] == 1 && $dispatch{'mallard store set'}[1] == 0 && !$dispatch{'mallard store set'}[0]);
	my $r = $call->('get', name => 'favourites');
	ok('a document it hasn\'t got: revision 0, no value — and the database made, in PREFS (not the cache)', $r->{results}{rev} == 0 && !exists $r->{results}{value} && -f "$Slim::Utils::Prefs::DIR/plugin/mallard.db");
	# CHARACTERS, as Lyrion's JSON-RPC hands a command its params (it decodes the request): a UTF-8 decoder refused them
	my $doc = Encode::decode('UTF-8', '{"albums":[{"title":"Homogenic","artist":"Björk","note":"é ♥ <|°_°|>"}]}');
	$r = $call->('set', name => 'favourites', rev => 0, value => $doc);
	ok('a new document: revision 1', $r->{results}{rev} == 1 && !$r->{results}{error});
	$r = $call->('get', name => 'favourites');
	ok('…read back exactly as it was written (symbols and all)', $r->{results}{rev} == 1 && $r->{results}{value} eq $doc && $r->{results}{at} > 0);
	$r = $call->('set', name => 'favourites', rev => 1, value => '{"albums":[]}');
	ok('written over the revision it was read at: revision 2', $r->{results}{rev} == 2 && !$r->{results}{error});
	$r = $call->('set', name => 'favourites', rev => 1, value => '{"albums":["stale"]}');
	ok('written over an OLDER revision: refused, conflict, and the current revision said', $r->{results}{conflict} == 1 && $r->{results}{rev} == 2);
	ok('…and the newer copy kept', $call->('get', name => 'favourites')->{results}{value} eq '{"albums":[]}');
	$r = $call->('set', name => 'favourites', rev => 0, value => '{}');
	ok('a "new" one over one that is there: refused too', $r->{results}{conflict} == 1 && $call->('get', name => 'favourites')->{results}{rev} == 2);
	ok('not JSON: refused, nothing written', $call->('set', name => 'edits', rev => 0, value => '{"a":')->{results}{error} =~ /JSON/ && $call->('get', name => 'edits')->{results}{rev} == 0);
	ok('a name that isn\'t one: refused', $call->('get', name => '../etc/passwd')->{results}{error} && $call->('set', name => 'A B', rev => 0, value => '{}')->{results}{error});
	ok('no revision: refused', $call->('set', name => 'x', value => '{}')->{results}{error} =~ /rev/);
	$call->('set', name => 'album-edits', rev => 0, value => '{"edits":{}}');
	my $put = Plugins::MallardHelper::Store::put('album-merges', { entries => [{ title => Encode::decode('UTF-8', 'Björk ♥') }] }, 0);
	my ($back, $brev) = Plugins::MallardHelper::Store::doc('album-merges');
	ok('the plugin\'s own put/doc: characters in, the same characters out', $put == 1 && $brev == 1 && $back->{entries}[0]{title} eq Encode::decode('UTF-8', 'Björk ♥'));
	ok('…and what put wrote reads back through get as that JSON text', $call->('get', name => 'album-merges')->{results}{value} eq Encode::decode('UTF-8', '{"entries":[{"title":"Björk ♥"}]}'));
	ok('cover sizes round up to a few (Lyrion\'s artwork cache answers the next ask of a near size)', defined &Plugins::MallardHelper::ApiImages::bucket
		&& join(',', map { Plugins::MallardHelper::ApiImages::bucket($_) } 64, 100, 101, 300, 301, 640, 1200, 5000) eq '100,100,150,300,400,800,1200,1200');
	ok('Lyrion\'s Don\'t Stop The Music enabled: Mallard\'s radio stands aside (its switch hidden, its engine idle); disabled: back', do {
		$enabled{'Slim::Plugin::DontStopTheMusic::Plugin'} = 1; my $on = Plugins::MallardHelper::Radio::dstmPresent();
		$enabled{'Slim::Plugin::DontStopTheMusic::Plugin'} = 0; my $off = Plugins::MallardHelper::Radio::dstmPresent();
		$on == 1 && $off == 0 });
	ok('a plugin\'s icon by the app\'s own route: only a picture under html/images, a resized name to its original', defined &Plugins::MallardHelper::ApiImages::iconFile
		&& Plugins::MallardHelper::ApiImages::iconFile('/plugins/Qobuz/html/images/icon.png') eq 'plugins/Qobuz/html/images/icon.png'
		&& Plugins::MallardHelper::ApiImages::iconFile('/html/images/radio_56x56_p.png') eq 'html/images/radio.png'
		&& !defined Plugins::MallardHelper::ApiImages::iconFile('/html/../prefs/server.prefs')
		&& !defined Plugins::MallardHelper::ApiImages::iconFile('/plugins/Qobuz/settings/basic.html')
		&& !defined Plugins::MallardHelper::ApiImages::iconFile('/plugins/Qobuz/html/images/%2e%2e/x.png')
		&& !defined Plugins::MallardHelper::ApiImages::iconFile('/settings/index.html'));
	ok('the diagnostic log rolls over as the owner set it: the live file becomes archive 1, each moves up one, the tenth goes', do {
		require File::Temp; my $d = File::Temp::tempdir(CLEANUP => 1); my $f = "$d/log";
		my $put = sub { open(my $h, '>', $_[0]) or die; print $h $_[1]; close $h };
		my $get = sub { open(my $h, '<', $_[0]) or return undef; local $/; my $t = <$h>; close $h; $t };
		$put->($f, 'live'); $put->("$f.$_", "old$_") for 1 .. 10;
		Plugins::MallardHelper::ApiDiagnostics::rotate($f);
		!-e $f && $get->("$f.1") eq 'live' && $get->("$f.2") eq 'old1' && $get->("$f.10") eq 'old9' && !-e "$f.11"
			&& do { $put->($f, 'next'); Plugins::MallardHelper::ApiDiagnostics::rotate($f); $get->("$f.1") eq 'next' && $get->("$f.2") eq 'live' && $get->("$f.10") eq 'old8' } });
	ok('the diagnostic log (item 111): each line written without what is the owner\'s alone; the download is the LIVE file and the newest of '
		. 'Lyrion\'s logs, cleaned a slice at a time with Lyrion\'s loop turning between; an archive alone by its number; the files listed', do {
		my $D = 'Plugins::MallardHelper::ApiDiagnostics';
		my $f = $D->can('file')->();
		mkdir "$Slim::Utils::Prefs::DIR/plugin";
		unlink $f, map { "$f.$_" } 1 .. 10;
		$D->can('line')->('info', 'test', 'written by me@example.com');
		my $written = do { open(my $h, '<', $f) or die; local $/; <$h> };
		open(my $h, '>>', $f) or die; print $h "old line $_ from me\@example.com\n" for 1 .. 4500; close $h;   # lines from before: cleaned on the way out
		open($h, '>', "$f.1") or die; print $h "archive one from me\@example.com\n"; close $h;
		my $ask = sub { my $q = shift; my @got; @timers = (); $D->can('_log')->($q, sub { @got = @_ }); my $early = @got ? 1 : 0; my $turns = 0;
			while (!@got && @timers) { $turns++; (shift @timers)->() } return ($early, $turns, @got) };
		my ($early, $turns, $code, $body, $hdr) = $ask->({});
		my ($e1, $t1, $c1, $b1, $h1) = $ask->({ file => '1' });
		my ($c5) = ($ask->({ file => '5' }))[2]; my ($cx) = ($ask->({ file => 'x' }))[2];
		my $list; $D->can('_files')->({}, sub { $list = $_[1] });
		$written =~ /written by \[email\]/ && $written !~ /example\.com/
			&& $code == 200 && !$early && $turns >= 2 && $$body =~ /===== Mallard helper: mallard-diagnostics\.log =====/ && $$body =~ /old line 4500 from \[email\]/
			&& $$body !~ /example\.com/ && $$body =~ /===== Lyrion: server\.log =====/ && $$body !~ /archive one/
			&& $hdr->{'Content-Disposition'} =~ /mallard-log-[0-9]{12}\.txt/
			&& $c1 == 200 && $$b1 =~ /archive one from \[email\]/ && $$b1 !~ /old line/ && $$b1 !~ /Lyrion: server/ && $h1->{'Content-Disposition'} =~ /mallard-log-[0-9]{12}-1\.txt/
			&& $c5 == 404 && $cx == 400
			&& join(',', map { "$_->{file}:$_->{name}" } @{ $list->{files} }) eq '0:mallard-diagnostics.log,1:mallard-diagnostics.log.1' && $list->{files}[0]{size} > 100_000 });
	ok('the test channel is named when Lyrion lists it, else the public repository', defined &Plugins::MallardHelper::ApiLmsPlugins::repoFor
		&& Plugins::MallardHelper::ApiLmsPlugins::repoFor(['https://x/repo.xml', 'https://github.com/meltface-80/MusicD-LMS-Remote/releases/download/mallard-helper-test/repo.xml']) =~ /mallard-helper-test/
		&& Plugins::MallardHelper::ApiLmsPlugins::repoFor(['https://x/repo.xml']) =~ m{github\.io/MusicD-LMS-Remote/helper/repo\.xml$}
		&& Plugins::MallardHelper::ApiLmsPlugins::repoFor(undef) !~ /test/);
	# view(): the readers' shared copy, decoded once — and never stale, whichever way a write comes
	my ($v1, $vr1) = Plugins::MallardHelper::Store::view('album-merges');
	my ($v2) = Plugins::MallardHelper::Store::view('album-merges');
	ok('view: the document, once decoded and then shared (the same copy, no second decode)', $vr1 == 1 && ref $v1 eq 'HASH' && $v1 == $v2);
	$call->('set', name => 'album-merges', rev => 1, value => '{}');
	my ($v3, $vr3) = Plugins::MallardHelper::Store::view('album-merges');
	ok('…a write through `mallard store set` (a server\'s mirror) is seen at once', $vr3 == 2 && ref $v3 eq 'HASH' && !exists $v3->{entries});
	Plugins::MallardHelper::Store::put('settings', { a => 1 }, 0);
	my ($s1) = Plugins::MallardHelper::Store::view('settings');
	my (undef, $srev) = Plugins::MallardHelper::Store::doc('settings');
	Plugins::MallardHelper::Store::put('settings', { a => 2 }, $srev);
	my ($s2) = Plugins::MallardHelper::Store::view('settings');
	ok('…and one through put', $s1->{a} == 1 && $s2->{a} == 2);
	ok('no server has asked for the list: nobody mirrors, the plugin may keep its own writes', !Plugins::MallardHelper::Store::mirrored());
	$r = $call->('list');
	ok('a server asked for the list (its 15 s mirror): it mirrors — the plugin holds its writes, or the server would restart', Plugins::MallardHelper::Store::mirrored());
	ok('list: each document, its revision and size', $r->{results}{count} == 4 && $r->{loops}{docs_loop}[0]{name} eq 'album-edits' && $r->{loops}{docs_loop}[2]{rev} == 2 && $r->{loops}{docs_loop}[2]{size} == 13);
}

print "\n$pass/" . ($pass + $fail) . " Mallard helper plugin tests passed.\n";
exit($fail ? 1 : 0);
