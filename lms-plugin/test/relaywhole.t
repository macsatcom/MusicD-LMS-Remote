#!/usr/bin/perl
# Waiting for a relayed track to be all here (item 229; Relay.pm whole, _stall):
#   - each caller's deadline is its own: one caller's time running out never takes another's deadline away;
#   - a stream that brings nothing (the stall) answers everyone waiting for it at once, as failed.
use strict;
use warnings;
use FindBin;

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my @timers;   # [obj, at, code, @args]
BEGIN {
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
	$INC{'Plugins/MallardHelper/Opus.pm'} = 1;
}
{ no warnings 'once';
	*Slim::Utils::Timers::setTimer = sub { push @timers, [@_] };
	*Slim::Utils::Timers::killTimers = sub { my ($obj, $code) = @_; @timers = grep { !($_->[0] == $obj && $_->[2] == $code) } @timers };
	*Plugins::MallardHelper::Opus::bitrate = sub { 256 };
}
require Plugins::MallardHelper::Relay;
my $R = 'Plugins::MallardHelper::Relay';
# the timers due by [t] seconds from now, fired in order
sub upTo { my $t = Time::HiRes::time() + shift; my @due = sort { $a->[1] <=> $b->[1] } grep { $_->[1] <= $t } @timers; for my $d (@due) { next unless grep { $_ == $d } @timers; @timers = grep { $_ != $d } @timers; $d->[2]->($d->[0], @$d[3 .. $#$d]) } }

my $it = { seq => 1, got => 0, done => 0, failed => 0, waiters => [], file => '/nonexistent' };
my $relay = bless { items => { 1 => $it }, name => 't', stalled => sub {} }, $R;

my ($a, $b);
$relay->whole(1, 0, 5, sub { $a = shift });
$relay->whole(1, 0, 60, sub { $b = shift });
upTo(6);
ok('the first caller\'s 5 s ran out: answered "not whole"', defined $a && $a == 0);
ok('…the second, asked for 60 s, still waits', !defined $b);
ok('…its own deadline still set', grep { $_->[0] != $it } @timers);
$it->{done} = 1; Plugins::MallardHelper::Relay::_wake($it);
ok('the track all here: the second answered "whole"', defined $b && $b == 1);
ok('…once (its deadline gone)', !@timers);

# a track that never comes: each caller still answered by its OWN deadline
my $it3 = { seq => 3, got => 1, done => 0, failed => 0, waiters => [], file => '/nonexistent' };
$relay->{items}{3} = $it3;
my ($s1, $s2);
$relay->whole(3, 0, 5, sub { $s1 = shift });
$relay->whole(3, 0, 60, sub { $s2 = shift });
upTo(61);
ok('a track that never comes: the 5 s caller answered at 5 s, the 60 s caller at 60 s', defined $s1 && $s1 == 0 && defined $s2 && $s2 == 0);

# the stall: Lyrion sent nothing; everyone waiting is answered at once
my $it2 = { seq => 2, got => 0, done => 0, failed => 0, waiters => [], file => '/nonexistent' };
$relay->{items}{2} = $it2;
my $c;
$relay->whole(2, 0, 60, sub { $c = shift });
my $told = 0; $relay->{stalled} = sub { $told++ };
Plugins::MallardHelper::Relay::_stall($it2, $relay);
ok('a stall: the recovery told', $told == 1);
ok('…and whoever waits answered "not whole" at once, not after 60 s', defined $c && $c == 0);
ok('…the track done and failed (the phone\'s fetch is told so)', $it2->{done} && $it2->{failed});

print "\n$pass/" . ($pass + $fail) . " relay whole tests passed.\n";
exit($fail ? 1 : 0);
