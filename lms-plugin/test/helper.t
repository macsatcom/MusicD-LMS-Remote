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
	$INC{$_} = 1 for qw(Slim/Plugin/Base.pm Slim/Control/Request.pm Slim/Utils/Log.pm Slim/Utils/PluginManager.pm Slim/Utils/Timers.pm);
}
package Slim::Plugin::Base;          sub initPlugin { 1 }
package Slim::Control::Request;      sub addDispatch { my ($words, $spec) = @_; $dispatch{join ' ', @$words} = $spec }
package Slim::Utils::Log;            sub addLogCategory { bless {}, 'Slim::Utils::Log' } sub warn { } sub is_info { 0 }
package Slim::Utils::PluginManager;  sub isEnabled { $enabled{$_[1]} }
package Slim::Utils::Timers;         sub setTimer { my ($obj, $when, $sub) = @_; push @timers, $sub }

package MockRequest;
sub new { my ($c, %p) = @_; bless { params => {%p}, results => {}, loops => {}, done => 0, processing => 0 }, $c }
sub getParam { $_[0]{params}{$_[1]} }
sub client { undef }
sub addResult { $_[0]{results}{$_[1]} = $_[2] }
sub addResultLoop { my ($s, $loop, $i, $k, $v) = @_; $s->{loops}{$loop}[$i]{$k} = $v }
sub setStatusProcessing { $_[0]{processing}++ }
sub setStatusDone { $_[0]{done}++ }

# ---- the streaming plugins' stand-ins ---------------------------------------------------------------------------------
my ($qobuzAnswer, @tidalLater);
package Plugins::Qobuz::Plugin;      sub getAPIHandler { bless {}, 'MockQobuzAPI' }
package MockQobuzAPI;                sub getUserFavorites { my ($s, $cb) = @_; $cb->($qobuzAnswer) }
package Plugins::TIDAL::Plugin;      sub getAPIHandler { bless {}, 'MockTidalAPI' }
package MockTidalAPI;                sub getFavorites { my ($s, $cb, $type, $refresh) = @_; push @tidalLater, [$cb, $type, $refresh] }

package main;
require "$FindBin::Bin/../MallardHelper/Plugin.pm";
Plugins::MallardHelper::Plugin->initPlugin;

ok('its commands are its own word, "mallard"', $dispatch{'mallard version'} && $dispatch{'mallard favorites'} && !grep { !/^mallard / } keys %dispatch);
my $run = sub { my $r = MockRequest->new(@_); $dispatch{'mallard favorites'}[3]->($r); $r };

{
	my $r = MockRequest->new; $dispatch{'mallard version'}[3]->($r);
	ok('version', $r->{results}{version} eq '1.0.0' && $r->{done} == 1);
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

print "\n$pass/" . ($pass + $fail) . " Mallard helper plugin tests passed.\n";
exit($fail ? 1 : 0);
