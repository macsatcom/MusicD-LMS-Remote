package Plugins::MallardHelper::Nested;

# INSIDE LYRION'S OWN WORK (bug-list item 223). While Lyrion runs a long statement — a library view's rebuild, a scan's
# step, an albums query's fetch loop — it calls main::idleStreams(), which runs ONE PASS OF ITS EVENT LOOP: every timer
# that is due fires there, ours included, but its web, JSON-RPC and plugin sockets are not served (only those marked
# idle). A plugin timer that fires there runs INSIDE the outer statement, on the same database connection: a query of
# its own can fail ("database table is locked"), a rebuild of its own takes the outer one's progress handler away, and
# anything long it does stalls Lyrion further, with nothing served. So a timer that does real work asks nested() first
# and, when it says so, comes back a little later (later(): a fresh timer, never one at 0 s, which would fire in the
# same pass).
#   nested()                       1 when called from inside main::idleStreams
#   later($code, $secs)            [code] again in [secs] (0.5 by default) when nested(): 1 if it was put off

use strict;

sub nested {
	for (my $i = 1; my @c = caller($i); $i++) { return 1 if ($c[3] // '') eq 'main::idleStreams' }
	return 0;
}

sub later {
	my ($code, $secs) = @_;
	return 0 unless nested();
	Slim::Utils::Timers::killTimers(undef, $code);
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + ($secs || 0.5), $code);
	return 1;
}

1;
