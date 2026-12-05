#!/usr/bin/perl
# The Tailscale engine's status poll (item 230; Tailscale.pm _poll, _again): ONE chain. An engine started again (restart,
# or it exited and was started afresh) began a chain of its own while the old engine's chain, its /status answer still on
# the way, carried on against the new one: two polls every 5 s, a third after the next restart, and so on.
use strict;
use warnings;
use FindBin;
use File::Temp qw(tempdir);

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my $D = tempdir(CLEANUP => 1);
my (@timers, @calls, %prefs);
BEGIN {
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
	$INC{$_} = 1 for qw(Slim/Utils/Prefs.pm Plugins/MallardHelper/Engine.pm Plugins/MallardHelper/Store.pm Proc/Background.pm);
}
package Slim::Utils::Prefs; sub preferences { bless {}, 'Prefs' } sub dir { $D } sub import { no strict 'refs'; *{ caller() . '::preferences' } = \&preferences }
package Prefs; sub get { $prefs{ $_[1] } }
package Proc::Background; sub new { bless { alive => 1 }, shift } sub alive { $_[0]{alive} } sub die { $_[0]{alive} = 0 } sub exit_code { 0 }
package main;
{ no warnings 'once';
	*Slim::Utils::Timers::setTimer = sub { push @timers, [@_] };
	*Slim::Utils::Timers::killTimers = sub { my ($obj, $code) = @_; @timers = grep { !((($_->[0] // '') eq ($obj // '')) && $_->[2] == $code) } @timers };
	*Plugins::MallardHelper::Engine::init = sub {};
	*Plugins::MallardHelper::Engine::ensure = sub { $_[0]->('/bin/engine') };
	*Plugins::MallardHelper::Store::mirrored = sub { 0 };
}
require Plugins::MallardHelper::Tailscale;
my $T = 'Plugins::MallardHelper::Tailscale';
{ no warnings 'redefine'; *Plugins::MallardHelper::Tailscale::_call = sub { my ($m, $pq, undef, undef, $cb) = @_; push @calls, { m => $m, pq => $pq, cb => $cb } } }
$prefs{tsEnabled} = 1;

my $cf = "$D/plugin/mallard-tailscale/control";
sub fire { my @t = splice @timers; $_->[2]->($_->[0], @$_[3 .. $#$_]) for @t }
sub open_ { open(my $fh, '>', $cf) or die $!; print $fh "4567\n"; close $fh; fire() }   # the engine writes its port
sub answer { my $pq = shift; my ($c) = grep { $_->{pq} eq $pq } @calls or return 0; @calls = grep { $_ != $c } @calls; $c->{cb}->(@_); 1 }
sub polls { 0 + grep { $_->[2] == \&Plugins::MallardHelper::Tailscale::_poll } @timers }

$T->can('start')->();
open_();
ok('started: /start asked', answer('/start', {}));
ok('…then its status', grep { $_->{pq} eq '/status' } @calls);

# started again while that /status answer is on the way
$T->can('restart')->();
fire();               # start() again: a new engine
open_();
answer('/start', {});
my @status = grep { $_->{pq} eq '/status' } @calls;
ok('the new engine asked its status', @status == 2);
answer('/status', { state => 'Running', serving => 1 }) for 1 .. 2;   # the old answer comes, then the new one
ok('one poll waiting, never two', polls() == 1);
fire();
ok('…one status asked each round', (grep { $_->{pq} eq '/status' } @calls) == 1);
answer('/status', { state => 'Running', serving => 1 });
fire();
ok('…and the next round', (grep { $_->{pq} eq '/status' } @calls) == 1 && polls() == 0);

print "\n$pass/" . ($pass + $fail) . " tailscale poll tests passed.\n";
exit($fail ? 1 : 0);
