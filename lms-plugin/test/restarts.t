#!/usr/bin/perl
# Lyrion's restarts in the diagnostic log (item 191; Restarts.pm): the app's Restart says who plays now; Lyrion stopping
# keeps who was playing; the next start says why it stopped (asked from the app or not) and which players it stopped —
# and a run that never stopped cleanly is said as a crash. Run on stand-ins for Lyrion's players and the diagnostic log.
use strict;
use warnings;
use utf8;
use FindBin;
use File::Temp qw(tempdir);

binmode STDOUT, ":utf8";
my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my $dir = tempdir(CLEANUP => 1);
my (@lines, @clients, $on);
BEGIN {
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
package Song { sub title { $_[0]{title} } sub artistName { $_[0]{artist} } }
package Client { sub name { $_[0]{name} } sub id { $_[0]{id} } sub isPlaying { $_[0]{playing} } }
package main;
{ no warnings 'once';
	*Slim::Utils::Prefs::dir = sub { $dir };
	*Slim::Utils::Timers::setTimer = sub { $_[2]->() };   # the start's words said at once here
	*Slim::Player::Client::clients = sub { @clients };
	*Slim::Player::Playlist::song = sub { $_[0]{song} };
	*Plugins::MallardHelper::ApiDiagnostics::on = sub { $on };
	*Plugins::MallardHelper::ApiDiagnostics::line = sub { push @lines, "$_[0] [$_[1]] $_[2]" };
}
require Plugins::MallardHelper::Restarts;
my $R = 'Plugins::MallardHelper::Restarts';

$on = 1;
@clients = (
	bless({ name => 'DietPi-Squeezelite', id => 'd8:9e', playing => 1, song => bless({ title => 'Paradise City', artist => "Guns N' Roses" }, 'Song') }, 'Client'),
	bless({ name => 'FiiO R7', id => '02:6d', playing => 0 }, 'Client'),
	bless({ name => 'Kitchen', id => 'aa:bb', playing => 1 }, 'Client'),
);

$R->can('started')->();
ok('a first start with no record: only "started", no claim of a crash', "@lines" eq 'info [restart] Lyrion started');

@lines = ();
$R->can('asked')->('the app');
ok('the app\'s Restart: who plays now, the track named', $lines[0] =~ /^warn \[restart\] Lyrion restart asked from the app; playing now, and stopped by it: DietPi-Squeezelite \(Guns N' Roses – Paradise City\), Kitchen$/);
ok('a player not playing is left out', $lines[0] !~ /FiiO/);

@lines = ();
$R->can('stopping')->();
ok('stopping: said, with who was playing', $lines[0] =~ /^info \[restart\] Lyrion stopping \(a restart asked from the app\); playing: DietPi-Squeezelite/);
@clients = ();   # the restart: every player gone until it reconnects
@lines = ();
$R->can('started')->();
ok('the next start: asked from the app, the players it stopped named', $lines[0] =~ /^warn \[restart\] Lyrion started again, \d+ s after it stopped \(a restart asked from the app\); these players had been playing and are stopped now: DietPi-Squeezelite \(Guns N' Roses – Paradise City\), Kitchen$/);

@lines = ();
$R->can('stopping')->();
$R->can('started')->();
ok('a restart nobody asked Mallard for, nothing playing: said as such', $lines[1] =~ /\(not asked from Mallard: Lyrion's own page, an update or the system\); nothing was playing$/ && $lines[1] =~ /^info /);

@lines = ();
$R->can('started')->();   # the run before never reached stopping(): it was still marked running
ok('a run that never stopped cleanly: said as ending without shutting down', $lines[0] =~ /^warn \[restart\] Lyrion started after ending without shutting down/);

@lines = (); $on = 0;
@clients = (bless({ name => 'DietPi-Squeezelite', playing => 1 }, 'Client'));
$R->can('stopping')->();
ok('logging off: nothing written to the log', !@lines);
$on = 1;
$R->can('started')->();
ok('…but the record kept, so the next start still says whom it stopped', $lines[0] =~ /stopped now: DietPi-Squeezelite$/);

print "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
