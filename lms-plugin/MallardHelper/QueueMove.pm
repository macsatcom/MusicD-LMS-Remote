package Plugins::MallardHelper::QueueMove;

# Moving tracks in a player's queue by their grab pads (item 193) = lib/queuemove.js (lib/plugin-parity.test.js holds both):
# a group's place among the tracks not moved, and the `playlist move <from> <to>` steps (Lyrion moves one track at a time:
# out at <from>, back in at <to> of what is left) that make it, planned from the top and from the bottom, the shorter taken.

use strict;

sub _int { my $x = shift; defined $x && !ref $x && $x =~ /^-?[0-9]+\z/ ? 0 + $x : undef }

# The old index at each new place after [picked] move together to [to] (orderAfter).
sub orderAfter {
	my ($n, $picked, $to) = @_;
	$n = _int($n) || 0;
	my %set;
	for (@{ ref $picked eq 'ARRAY' ? $picked : [] }) { my $i = _int($_); $set{$i} = 1 if defined $i && $i >= 0 && $i < $n }
	my (@group, @rest);
	for my $i (0 .. $n - 1) { if ($set{$i}) { push @group, 0 + $i } else { push @rest, 0 + $i } }
	my $at = defined $to && !ref $to && $to =~ /^-?[0-9]+(?:\.[0-9]*)?\z/ ? int($to) - ($to < 0 && $to != int($to) ? 1 : 0) : 0 + @rest;
	$at = 0 if $at < 0;
	$at = 0 + @rest if $at > @rest;
	return [ @rest[0 .. $at - 1], @group, @rest[$at .. $#rest] ];
}

# The [from, to] steps that make [want] of the queue as it is (movesFor).
sub movesFor {
	my $want = shift;
	my $n = 0 + @$want;
	my $plan = sub {
		my $down = shift;
		my @cur = (0 .. $n - 1);
		my @moves;
		for my $k (0 .. $n - 1) {
			my $p = $down ? $n - 1 - $k : $k;
			next if $cur[$p] == $want->[$p];
			my ($q) = grep { $cur[$_] == $want->[$p] } 0 .. $n - 1;
			splice @cur, $p, 0, splice(@cur, $q, 1);
			push @moves, [ 0 + $q, 0 + $p ];
		}
		return \@moves;
	};
	my ($fromTop, $fromBottom) = ($plan->(0), $plan->(1));
	return @$fromBottom < @$fromTop ? $fromBottom : $fromTop;
}

sub planMoves { my ($n, $picked, $to) = @_; movesFor(orderAfter($n, $picked, $to)) }

# An index, or undef (lib/queue-routes.js idx: an integer, or a text that is one).
sub idx { my $v = shift; defined $v && !ref $v && $v =~ /^\s*(-?[0-9]+)(?:\.0*)?\s*\z/ ? 0 + $1 : undef }

# A move's plan (lib/queue-routes.js movePlan): { want, moves, first } or { status, error }. [q]: n, cur, ids, before,
# place, count — only tracks after the playing one move, none lands above it, and a length unlike [count] is a queue that
# changed under the screen (409).
sub movePlan {
	my $q = shift;
	my ($n, $cur) = (0 + $q->{n}, 0 + $q->{cur});
	return { status => 409, error => "The queue changed \x{2014} have another look" } if defined $q->{count} && !(defined idx($q->{count}) && idx($q->{count}) == $n);
	my @ids = map { idx($_) } @{ ref $q->{ids} eq 'ARRAY' ? $q->{ids} : [] };
	return { status => 400, error => 'Only tracks after the playing one move' } if !@ids || grep { !defined $_ || $_ <= $cur || $_ >= $n } @ids;
	my %picked = map { $_ => 1 } @ids;
	my @rest = grep { !$picked{$_} } 0 .. $n - 1;
	my $place = defined $q->{place} && !ref $q->{place} ? $q->{place} : '';
	my $before = $place eq 'end' ? undef : idx($q->{before});
	if ($place eq 'next') { ($before) = grep { $_ > $cur } @rest }
	elsif ($place ne 'end' && defined $q->{before} && (!defined $before || $before <= $cur || $before >= $n || $picked{$before})) {
		return { status => 400, error => "Tracks can't go there" };
	}
	my $at = 0 + @rest;
	if (defined $before) { ($at) = grep { $rest[$_] == $before } 0 .. $#rest }
	my $want = orderAfter($n, \@ids, $at);
	my ($low) = sort { $a <=> $b } @ids;
	my ($first) = grep { $want->[$_] == $low } 0 .. $#$want;
	return { want => $want, moves => movesFor($want), first => 0 + $first };
}

# The `playlist insert|add` commands that put tracks of the queue in again (item 253) = lib/queue-routes.js againPlan:
# { cmds, added } or { status, error }. [urls]: the queue's addresses by place; each track once, in the queue's order;
# Play next inserts them last first (each lands after the playing one).
sub againPlan {
	my $q = shift;
	my $n = 0 + $q->{n};
	return { status => 409, error => "The queue changed \x{2014} have another look" } if defined $q->{count} && !(defined idx($q->{count}) && idx($q->{count}) == $n);
	my $place = defined $q->{place} && !ref $q->{place} ? $q->{place} : '';
	return { status => 400, error => 'place must be next or end' } unless $place eq 'next' || $place eq 'end';
	my @ids = map { idx($_) } @{ ref $q->{ids} eq 'ARRAY' ? $q->{ids} : [] };
	return { status => 400, error => "Those tracks aren't in the queue" } if !@ids || grep { !defined $_ || $_ < 0 || $_ >= $n } @ids;
	my %seen;
	my @urls = grep { defined $_ && !ref $_ && length $_ } map { $q->{urls}[$_] } sort { $a <=> $b } grep { !$seen{$_}++ } @ids;
	return { status => 400, error => "Those tracks can't be added again" } unless @urls;
	my $next = $place eq 'next';
	return { cmds => [ map { [ 'playlist', ($next ? 'insert' : 'add'), $_ ] } ($next ? reverse @urls : @urls) ], added => 0 + @urls };
}

1;
