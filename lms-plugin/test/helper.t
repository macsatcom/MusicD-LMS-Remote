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
		Slim/Utils/Prefs.pm JSON/XS/VersionOneAndTwo.pm);
}
my $tidalQuality = 'LOSSLESS';
package JSON::XS::VersionOneAndTwo; use JSON::PP ();
sub import { no strict 'refs'; *{ caller() . '::decode_json' } = \&JSON::PP::decode_json }
package Slim::Utils::Prefs;
sub import { no strict 'refs'; *{ caller() . '::preferences' } = sub { bless {}, 'MockPrefs' } }
package MockPrefs; sub get { $_[1] eq 'quality' ? $tidalQuality : undef }
package Slim::Plugin::Base;          sub initPlugin { 1 }
package Slim::Control::Request;      sub addDispatch { my ($words, $spec) = @_; $dispatch{join ' ', @$words} = $spec }
package Slim::Utils::Log;            sub addLogCategory { bless {}, 'Slim::Utils::Log' } sub warn { } sub is_info { 0 }
package Slim::Utils::PluginManager;  sub isEnabled { $enabled{$_[1]} }
package Slim::Utils::Timers;         sub setTimer { my ($obj, $when, $sub) = @_; push @timers, $sub }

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
package MockTidalAPI;                    sub getFavorites { my ($s, $cb, $type, $refresh) = @_; push @tidalLater, [$cb, $type, $refresh] }
sub getTrackUrl { my ($s, $cb, $id, $p) = @_; push @tidalAsked, $p->{audioquality}; $cb->($tidalByQuality{$p->{audioquality}}) }

package main;
require "$FindBin::Bin/../MallardHelper/Plugin.pm";
Plugins::MallardHelper::Plugin->initPlugin;

ok('its commands are its own word, "mallard"', $dispatch{'mallard version'} && $dispatch{'mallard favorites'} && $dispatch{'mallard stream'} && !grep { !/^mallard / } keys %dispatch);
ok('a stream is asked for a player (needsClient), a favourites list for none', $dispatch{'mallard stream'}[0] == 1 && $dispatch{'mallard favorites'}[0] == 0);
my $run = sub { my $r = MockRequest->new(@_); $dispatch{'mallard favorites'}[3]->($r); $r };

{
	my $r = MockRequest->new; $dispatch{'mallard version'}[3]->($r);
	ok('version', $r->{results}{version} eq '1.1.0' && $r->{done} == 1);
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

print "\n$pass/" . ($pass + $fail) . " Mallard helper plugin tests passed.\n";
exit($fail ? 1 : 0);
