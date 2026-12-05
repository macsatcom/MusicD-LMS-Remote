package Plugins::MallardHelper::Radio;

# RANDOM ALBUM RADIO, IN THE PLUGIN (bug-list item 70, Step 3): a port of lib/radio.js — WHOLE albums queued as a player's
# queue runs down (while the LAST track plays, so the join is gapless; something started when it stops with nothing left;
# never a paused player), standing down while Lyrion's own Don't Stop The Music is on (its pref
# plugin.dontstopthemusic:provider). The players it is on for are the store's "radio-zones".
# THE ENGINE RUNS ONLY WHILE NO SERVER MIRRORS THE STORE (Store.pm mirrored): the server runs its own radio then, and two
# would each add an album. lib/plugin-parity.test.js holds radioDecision and dstmIsOn to the server's.

use strict;
use Plugins::MallardHelper::Nested;
# Lyrion's own modules (through Index, Store) are loaded as the engine starts: the decision is pure, for the parity test

use constant DSTM_PREF => 'plugin.dontstopthemusic:provider';
use constant TICK => 3;   # seconds between looks (the server looked on its 2.5 s poll)

my ($log, %busy, %waiting);   # %waiting: a player whose look waits for the library index (item 225)

sub _n { my $v = shift; defined $v && !ref $v && "$v" =~ /^\s*-?\d+(?:\.\d+)?\s*$/ ? 0 + $v : undef }

# What radio does for a player's status ([st]: Zones.pm statusState's): "queue", "play", or undef.
sub radioDecision {
	my ($st, $enabled, $dstmOn) = @_;
	return undef if !$st || !$enabled || $dstmOn;
	my ($total, $index) = (_n($st->{total}), _n($st->{index}));
	my $remaining = defined $total && defined $index ? $total - $index - 1 : undef;
	my $mode = $st->{mode} // '';
	if ($mode eq 'play') { return defined $remaining && $remaining <= 0 ? 'queue' : undef }
	if ($mode eq 'stop') {
		return 'play' if !defined $total || $total <= 0;
		return defined $remaining && $remaining <= 0 ? 'play' : undef;
	}
	return undef;   # paused: never interrupt
}

sub dstmIsOn { my $v = shift; return 0 unless defined $v; (my $s = "$v") =~ s/^\s+|\s+$//g; length $s && $s ne '0' ? 1 : 0 }

# The players radio is on for (the store's radio-zones: { zones: [...] } or a bare list).
sub zones {
	require Plugins::MallardHelper::Store;
	my ($d) = Plugins::MallardHelper::Store::doc('radio-zones');
	my $list = ref $d eq 'ARRAY' ? $d : ref $d eq 'HASH' && ref $d->{zones} eq 'ARRAY' ? $d->{zones} : [];
	my %seen;
	return [ grep { length && !$seen{$_}++ } map { '' . $_ } @$list ];
}

sub isOn { my $id = shift; 0 + grep { $_ eq $id } @{ zones() } }

# LYRION'S OWN DON'T STOP THE MUSIC IS ENABLED (owner, 1 Dec): it is the random-album picker then, so Mallard's own radio
# is neither shown (both apps hide its switch: /api/radio and zone-state say `dstm`) nor run — two pickers would interleave.
sub dstmPresent { (eval { Slim::Utils::PluginManager->isEnabled('Slim::Plugin::DontStopTheMusic::Plugin') }) ? 1 : 0 }

sub init {
	$log = shift;
	require Plugins::MallardHelper::Album; require Plugins::MallardHelper::Index; require Plugins::MallardHelper::Store;
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + TICK, \&_tick);
}

sub _tick {
	return if Plugins::MallardHelper::Nested::later(\&_tick);
	eval { runFor($_, 0) for @{ zones() } } unless Plugins::MallardHelper::Store::mirrored() || dstmPresent();
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + TICK, \&_tick);
}

# One look at [id] (lib/radio.js's runRadioFor): one album at a time, never two at once for the same player — nor a
# second look while the first waits for the index (item 225).
sub runFor {
	my ($id, $allowPlay) = @_;
	return if $busy{$id} && $busy{$id} > time();
	return if $waiting{$id};   # one look at a time: every 3 s tick while the index built used to wait again, each adding an album
	my $client = Slim::Player::Client::getClient($id) or return;
	my $st = Plugins::MallardHelper::ApiZones::statusOf($client) or return;
	my $dstm = dstmIsOn(Plugins::MallardHelper::ApiPlayers::pref($client, DSTM_PREF));
	my $want = radioDecision($st, 1, $dstm) or return;
	return if $want eq 'play' && !$allowPlay && $st->{mode} ne 'stop';
	$waiting{$id} = 1;
	Plugins::MallardHelper::Index::ready(sub {
		delete $waiting{$id};
		my $ix = shift;
		my $shown = $ix->{shown} || $ix->{records};
		return unless @$shown;
		$busy{$id} = time() + 4;   # held past the call, so the next look sees the new queue's length
		my $rec = $shown->[ int(rand(@$shown)) ];
		Plugins::MallardHelper::Album::playRecord($client, $rec, $want eq 'play' ? 'now' : 'queue');
		$log->info("mallard radio: $want \"$rec->{title}\" on $id") if $log;
	});
}

1;
