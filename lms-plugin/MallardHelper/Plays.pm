package Plugins::MallardHelper::Plays;

# THE PLAY LOG, KEPT BY THE PLUGIN (bug-list item 70, Step 5): lib/scrobble.js and lib/plays.js — every 2.5 s each player's
# status is read, and a track counts ONCE per listen when it has played 30 s and either half its length or 4 minutes; the
# play is added to the store's "plays" document (the one the server mirrors and every "played" rule reads), the log held to
# 13 months and 5000 rows. Only while NO server mirrors the store: then the server records the plays (its own poll), and
# the plugin writes nothing it keeps. The two rules are pure (step, append): lib/plugin-parity-smart.test.js holds them to
# the server's. Change one, change both.

use strict;
use Plugins::MallardHelper::Nested;
use utf8;
use Time::HiRes ();
use Plugins::MallardHelper::JS;

use constant EVERY => 2.5;
use constant MAX_ROWS => 5000;
use constant MAX_AGE => 13 * 30 * 24 * 60 * 60 * 1000;
my %state;   # player id → { key, recorded, track, artist, album, duration }
my $log;

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _or { my ($v, $d) = @_; _t($v) ? $v : $d }   # v || d

# One status read for one player: (next state or undef, the play to record or undef).
sub step {
	my ($prev, $st) = @_;
	my $t = ref $st eq 'HASH' ? $st->{track} : undef;
	return (undef, undef) unless ref $st eq 'HASH' && _t($st->{playing}) && ref $t eq 'HASH' && _t($t->{title});
	my $key = join '|', map { Plugins::MallardHelper::JS::str(_or($_, '')) } map { $t->{$_} } qw(title artist album);
	my $cur = ref $prev eq 'HASH' && defined $prev->{key} && $prev->{key} eq $key ? $prev
		: { key => $key, recorded => 0, track => $t->{title}, artist => $t->{artist}, album => $t->{album}, duration => _or($st->{duration}, _or($t->{duration}, 0)) };
	return ($cur, undef) if _t($cur->{recorded});
	my $elapsed = _or($st->{time}, 0);
	my $duration = _or($st->{duration}, _or($cur->{duration}, 0));
	return ({ %$cur, recorded => 1 }, { album => $cur->{album}, artist => $cur->{artist}, track => $cur->{track}, duration => $duration })
		if $elapsed >= 30 && ($elapsed >= $duration * 0.5 || $elapsed >= 240);
	return ($cur, undef);
}

# [rows] with one play added and the log bounded: a new list.
sub append {
	my ($rows, $p, $now) = @_;
	my @all = (@{ ref $rows eq 'ARRAY' ? $rows : [] }, { ts => (defined $p->{ts} ? $p->{ts} : $now), album => _or($p->{album}, ''), artist => _or($p->{artist}, ''), track => _or($p->{track}, ''), duration => _or($p->{duration}, 0) });
	my @kept = grep { ref $_ eq 'HASH' && defined $_->{ts} && $_->{ts} >= $now - MAX_AGE } @all;
	splice @kept, 0, @kept - MAX_ROWS if @kept > MAX_ROWS;
	return \@kept;
}

# A play written to the store's log (three tries over a newer copy); never while a server mirrors it.
sub record {
	my $p = shift;
	return 0 if Plugins::MallardHelper::Store::mirrored();
	for (1 .. 3) {
		my ($rows, $rev) = Plugins::MallardHelper::Store::doc('plays');
		return 1 if defined Plugins::MallardHelper::Store::put('plays', append($rows, $p, int(Time::HiRes::time() * 1000)), $rev);
	}
	$log->warn('mallard: a play could not be written to the store') if $log;
	return 0;
}

sub init { $log = shift; Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + EVERY, \&_tick) }
sub _tick {
	return if Plugins::MallardHelper::Nested::later(\&_tick);
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + EVERY, \&_tick);
	my %seen;
	for my $client (grep { $_ } Slim::Player::Client::clients()) {
		my $id = $client->id;
		$seen{$id} = 1;
		my $st = eval { Plugins::MallardHelper::ApiZones::statusOf($client) };
		my ($next, $play) = step($state{$id}, $st);
		if ($next) { $state{$id} = $next } else { delete $state{$id} }
		record($play) if $play;
	}
	delete @state{ grep { !$seen{$_} } keys %state };   # a player gone
}

# For the parity test: [reads] ([player status…]) in turn; each step's (state, play).
sub _steps { my ($prev, @out) = (undef); for my $st (@{ shift() }) { my ($n, $p) = step($prev, $st); push @out, [ $n ? { %$n, recorded => ($n->{recorded} ? \1 : \0) } : undef, $p ]; $prev = $n } \@out }

1;
