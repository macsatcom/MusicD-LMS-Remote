package Plugins::MallardHelper::MusicBrainz;

# THE ONE MUSICBRAINZ RATE GATE, in the plugin (bug-list item 70, Step 5; lib/musicbrainz.js's): MusicBrainz asks for at
# most one request a second per application and blocks an address that ignores it, so every caller queues here and the
# requests leave 1.1 s apart, however many wait. A timer, never a sleep: Lyrion is one process feeding its players.

use strict;
use Time::HiRes ();
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Web;

use constant GAP => 1.1;
our $UA = $ENV{MB_USER_AGENT} || 'MusicD-LMS-Remote/1.0 (https://github.com/meltface-80/MusicD-LMS-Remote)';
our $ARTIST_BASE = $ENV{MDR_MB_BASE} || 'https://musicbrainz.org/ws/2/artist';   # a test's stand-in, as the server's
my (@queue, $busy, $last);

# Lucene escaping for a search term.
sub quote { (my $s = Plugins::MallardHelper::JS::str(shift)) =~ s/([+\-!(){}\[\]^"~*?:\\\/])/\\$1/g; $s }

# [cb] runs at the next free slot (a failing caller never stops the queue).
sub slot { push @queue, shift; _next() unless $busy }
sub _next {
	my $cb = shift @queue or do { $busy = 0; return };
	$busy = 1;
	my $go = sub { $last = Time::HiRes::time(); eval { $cb->() }; _next() };
	my $gap = Time::HiRes::time() - ($last || 0);
	return $go->() if $gap >= GAP;
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + GAP - $gap, $go);
}

# A JSON GET to MusicBrainz at the next free slot, to [cb]: ($data) or (undef, $error).
sub get { my ($url, $cb) = @_; slot(sub { Plugins::MallardHelper::Web::getJson($url, { 'User-Agent' => $UA }, 20, $cb) }) }

1;
