#!/usr/bin/perl
# Lyrion's online library kept up by the plugin (item 147; OnlineRescan.pm): `rescan onlinelibrary` a minute after a change
# made in Mallard (several changes, one rescan) and N times a day (3 unless chosen), never while Lyrion scans, only while
# its Online Music Library is on with Qobuz or TIDAL.
use strict;
use warnings;
use FindBin;

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my (%prefs, @asked, @timers, $scanning);
BEGIN {
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
package Prefs { sub get { $prefs{ $_[0]{ns} . ':' . $_[1] } } sub set { $prefs{ $_[0]{ns} . ':' . $_[1] } = $_[2] } }
package main;
{ no warnings 'once';
	*Slim::Utils::Prefs::preferences = sub { bless { ns => $_[0] }, 'Prefs' };
	*Slim::Music::Import::stillScanning = sub { $scanning };
	*Slim::Control::Request::executeRequest = sub { push @asked, join(' ', @{ $_[1] }) };
	*Slim::Utils::Timers::setTimer = sub { push @timers, { at => $_[1], code => $_[2], arg => $_[3] } };
	*Slim::Utils::Timers::killTimers = sub { my $code = $_[1]; @timers = grep { $_->{code} != $code } @timers };
	*Plugins::MallardHelper::Store::doc = sub { ({ onlineRescans => $prefs{settings} }) };
}
require Plugins::MallardHelper::OnlineRescan;
my $R = 'Plugins::MallardHelper::OnlineRescan';
sub fire { my @t = @timers; @timers = (); $_->{code}->(undef, $_->{arg}) for @t }

ok('3 a day unless chosen', $R->can('perDay')->({}) == 3 && $R->can('perDay')->(undef) == 3);
ok('a chosen 0, 1, 3 or 6 is kept', join(',', map { $R->can('perDay')->({ onlineRescans => $_ }) } 0, 1, 3, 6) eq '0,1,3,6');
ok('anything else is 3', $R->can('perDay')->({ onlineRescans => 5 }) == 3 && $R->can('perDay')->({ onlineRescans => 'x' }) == 3);
my $due = $R->can('due');
ok('3 a day: due 8 hours after the last', $due->(100 + 8 * 3600, 100, 3) && !$due->(99 + 8 * 3600, 100, 3));
ok('6 a day: 4 hours; once a day: 24', $due->(4 * 3600 + 1, 1, 6) && !$due->(23 * 3600, 1, 1));
ok('off: never due; no last run: not due', !$due->(1e9, 1, 0) && !$due->(1e9, undef, 3));

# Lyrion's Online Music Library off: nothing asked
%prefs = ('plugin.state:OnlineLibrary' => 'disabled', 'plugin.onlinelibrary:enable_PLUGIN_QOBUZ' => 1);
ok('the Online Music Library off: nothing asked', !$R->can('run')->('x') && !@asked);
$prefs{'plugin.state:OnlineLibrary'} = 'enabled'; $prefs{'plugin.onlinelibrary:enable_PLUGIN_QOBUZ'} = 0;
ok('on, but neither service switched on in it: nothing asked', !$R->can('run')->('x') && !@asked);
$prefs{'plugin.onlinelibrary:enable_PLUGIN_TIDAL'} = 1;
ok('on with TIDAL: Lyrion asked to rescan its online library', $R->can('run')->('x') && "@asked" eq 'rescan onlinelibrary');
ok('the time it was asked kept', ($prefs{'plugin.mallardhelper:onlineRescanAt'} // 0) > time() - 5);

# a change made in Mallard: a minute later, several changes one rescan
@asked = (); @timers = ();
$R->can('changed')->() for 1 .. 3;
# measured with the plugin's own clock: Perl's time() reads a coarse clock that can lag Time::HiRes past a second's edge
my $in = @timers ? $timers[0]{at} - Time::HiRes::time() : 0;
ok('three changes: one rescan waiting, a minute away', @timers == 1 && $in > 55 && $in <= 61 && !@asked);
fire();
ok('then Lyrion asked once', "@asked" eq 'rescan onlinelibrary');

# Lyrion scanning: not asked now, tried again later
@asked = (); $scanning = 1;
ok('while Lyrion scans: nothing asked', !$R->can('run')->('a change') && !@asked && @timers == 1 && $timers[0]{at} - time() > 250);
$scanning = 0; fire();
ok('the scan over: asked then', "@asked" eq 'rescan onlinelibrary');

# the schedule
@asked = (); @timers = (); delete $prefs{'plugin.mallardhelper:onlineRescanAt'};
$R->can('_look')->();
ok('the first look starts the clock, asks nothing, looks again later', !@asked && defined $prefs{'plugin.mallardhelper:onlineRescanAt'} && @timers == 1);
$prefs{'plugin.mallardhelper:onlineRescanAt'} = time() - 9 * 3600; @timers = ();
$R->can('_look')->();
ok('9 hours on at 3 a day: asked', "@asked" eq 'rescan onlinelibrary');
@asked = (); $prefs{settings} = 1; $prefs{'plugin.mallardhelper:onlineRescanAt'} = time() - 9 * 3600; @timers = ();
$R->can('_look')->();
ok('once a day chosen: 9 hours on, not yet', !@asked);
$prefs{settings} = 0; $prefs{'plugin.mallardhelper:onlineRescanAt'} = time() - 900 * 3600; @timers = ();
$R->can('_look')->();
ok('off: never on the schedule', !@asked && @timers == 1);

print "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
