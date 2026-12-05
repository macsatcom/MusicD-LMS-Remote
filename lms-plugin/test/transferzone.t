#!/usr/bin/perl
# Move what plays to another room (item 168, issue #473; ApiZones.pm _transfer). Lyrion's sync is the ASKING player's
# group taking the other in, stopping it if its own group played and giving it the group's list (Commands.pm
# syncCommand, StreamingController.pm sync/unsync); a player that is off joins but doesn't play; a leaver keeps a copy of
# the list and stops. The stand-in below plays those rules, and the move must leave the new room playing the old room's
# list at its place, the old room stopped and cleared (as the Material skin's "Transfer queue", move).
use strict;
use warnings;
no warnings qw(redefine once);
use FindBin;

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

BEGIN {
	$INC{$_} = 1 for map { "Plugins/MallardHelper/$_.pm" } qw(Album Albums Index Store Zones Phones);
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
my (%P, @asked);
sub room { my ($id, %o) = @_; $P{$id} = bless { id => $id, list => [], index => 0, mode => 'stop', group => $id, power => 1, %o }, 'Room' }
sub members { my $g = shift; grep { $_->{group} eq $g } values %P }
package Plugins::MallardHelper::Album; use constant TRACK_TAGS => 'acdeu';
package Room; sub id { $_[0]{id} } sub power { $_[0]{power} } sub isPlaying { $_[0]{mode} eq 'play' }
package Slim::Player::Client; sub getClient { $P{ $_[0] } }
package Slim::Control::Request;
sub executeRequest {
	my ($c, $cmd) = @_;
	push @asked, "$c->{id} @$cmd";
	if ($cmd->[0] eq 'power') { $c->{power} = $cmd->[1]; $c->{mode} = 'stop' unless $cmd->[1]; return 1 }
	if ($cmd->[0] eq 'playlist' && $cmd->[1] eq 'clear') { @$c{qw(list index mode)} = ([], 0, 'stop'); return 1 }
	if ($cmd->[0] eq 'play') { $c->{mode} = 'play' if $c->{power} && @{ $c->{list} }; return 1 }
	return unless $cmd->[0] eq 'sync';
	if ($cmd->[1] eq '-') {   # leaves with a copy of the list, stopped; the rest play on
		my @rest = grep { $_ != $c } main::members($c->{group});
		$c->{group} = $c->{id}; $c->{mode} = 'stop';
		if (@rest && !grep { $_->{group} eq $_->{id} } @rest) { $_->{group} = $rest[0]{id} for @rest }
		return 1;
	}
	my $b = $P{ $cmd->[1] } or return;
	$b->{mode} = 'stop';   # stopped if it played; taken into the asker's group with the asker's list, place and mode
	$b->{group} = $c->{group};
	@$b{qw(list index mode)} = ([ @{ $c->{list} } ], $c->{index}, $b->{power} ? $c->{mode} : 'stop');   # off: joins, doesn't play
	1;
}
package main;

require Plugins::MallardHelper::ApiZones;
my $move = Plugins::MallardHelper::ApiZones->can('_transfer');
my @said; my $done = sub { @said = @_ };

room('aa', list => [qw(t1 t2 t3 t4)], index => 1, mode => 'play');
room('bb');
$move->({ from_zone => 'aa', to_zone => 'bb' }, $done);
ok('answered', $said[0] == 200 && $said[1]{ok});
ok('the new room plays the old room\'s list at its place', $P{bb}{mode} eq 'play' && "@{ $P{bb}{list} }" eq 't1 t2 t3 t4' && $P{bb}{index} == 1);
ok('the old room stopped, its queue cleared', $P{aa}{mode} eq 'stop' && !@{ $P{aa}{list} });
ok('neither room is left in a group', $P{aa}{group} eq 'aa' && $P{bb}{group} eq 'bb');
ok('the playing room asked: it takes the new one in, then leaves', "@asked" eq 'aa sync bb aa sync - aa playlist clear bb play');

# the new room switched off (on standby): switched on first, or it joins and never plays
room('aa', list => [qw(t1 t2)], index => 0, mode => 'play');
room('bb', power => 0);
@asked = ();
$move->({ from_zone => 'aa', to_zone => 'bb' }, $done);
ok('a room that was off: switched on, then plays the list', $P{bb}{power} && $P{bb}{mode} eq 'play' && "@{ $P{bb}{list} }" eq 't1 t2' && $asked[0] eq 'bb power 1');

# a paused room moved: nothing starts
room('aa', list => [qw(t1)], index => 0, mode => 'pause');
room('bb');
@asked = ();
$move->({ from_zone => 'aa', to_zone => 'bb' }, $done);
ok('a paused room: moved, nothing started', "@{ $P{bb}{list} }" eq 't1' && $P{bb}{mode} eq 'pause' && !grep { /play$/ } @asked);

@asked = ();
$move->({ from_zone => 'aa', to_zone => 'aa' }, $done);
ok('the same room: nothing asked', !@asked && $said[1]{noop});
$move->({ from_zone => 'aa', to_zone => 'zz' }, $done);
ok('a room that isn\'t there: 404, nothing asked', $said[0] == 404 && !@asked);
$move->({ from_zone => 'aa' }, $done);
ok('no new room: 400', $said[0] == 400);

# The Player pane's "sync with" (item 214, ApiPlayers.pm _sync): {with} names the group [id] JOINS — so with's player
# asks (it takes [id] in, and [id] plays with's list); null: [id] leaves.
$INC{'Plugins/MallardHelper/' . $_ . '.pm'} = 1 for qw(Rows ApiZones);
require Plugins::MallardHelper::ApiPlayers;
{ my $ask = \&Slim::Control::Request::executeRequest;   # ApiPlayers reads a request's status
  *Slim::Control::Request::executeRequest = sub { my $r = $ask->(@_) or return; bless {}, 'Asked' };
  *Asked::isStatusError = sub { 0 } }
my $sync = Plugins::MallardHelper::ApiPlayers->can('_sync');
room('aa', list => [qw(t1 t2)], index => 1, mode => 'play');
room('bb');
@asked = ();
$sync->({ with => 'aa' }, $done, 'bb');
ok('sync with: the named room takes this one in', "@asked" eq 'aa sync bb' && $P{bb}{group} eq 'aa' && "@{ $P{bb}{list} }" eq 't1 t2' && $P{aa}{mode} eq 'play');
@asked = ();
$sync->({}, $done, 'bb');
ok('sync with nothing: this one leaves', "@asked" eq 'bb sync -' && $P{bb}{group} eq 'bb' && $P{aa}{mode} eq 'play');
@asked = ();
$sync->({ with => 'zz' }, $done, 'bb');
ok('sync with a room that isn\'t there: 404, nothing asked', $said[0] == 404 && !@asked);

print "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
