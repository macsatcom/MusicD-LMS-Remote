package Plugins::MallardHelper::Library;

# THE LIBRARY FROM LYRION'S OWN DATABASE (owner, bug-list item 70: Step 1 of moving the Mallard server into the plugin).
# LMS's `albums` query has no tag for when an album was added, its format, its genre or how often it was played — those
# live on its tracks — so the server swept the WHOLE track table for them (`titles` 500 at a time: ~120 requests for
# 60,000 tracks, every rebuild). Inside Lyrion they are three queries per page of albums.
#
#   mallard albums <start> <count> [tags:<LMS albums tags>]
#       -> count, albums_loop: LMS's OWN `albums` rows (sort:album, the tags asked; run through LMS's own query, so they
#          are exactly what JSON-RPC gives), each with `facts` { added, type, bitrate, samplerate, samplesize, tracknum,
#          genre, playcount, lastplayed } — the earliest track's added date (Lyrion's persistent one); the FIRST track's format and genre (lowest
#          track number, then disc, then id; its genre as LMS's own genrename picks one); its tracks' plays summed and the
#          latest play — and `facts` 1 on the answer when they could be read (0: rows without them, never "none").
#   At most MAX albums a call: Lyrion runs on one thread, so a page is a few milliseconds of it, never seconds.
# Only audio tracks count, as LMS's `titles` counts them (Queries.pm titlesQuery: audio = 1, no playlists or folders).

use strict;

use Slim::Control::Request;
use Slim::Utils::Log;
use Plugins::MallardHelper::Facts;

use constant MAX  => 1000;
use constant TAGS => 'laySjeEMKgGwW';

my $log;

sub init {
	$log = shift;
	#                                                         needsClient isQuery hasTags function
	Slim::Control::Request::addDispatch(['mallard', 'albums'], [0, 1, 1, \&_albums]);
}

sub _albums {
	my $request = shift;
	my $start = int($request->getParam('_index') || 0);
	my $count = int($request->getParam('_quantity') || 0);
	$start = 0 if $start < 0;
	$count = MAX if $count <= 0 || $count > MAX;
	my $tags = $request->getParam('tags');
	$tags = TAGS unless defined $tags;
	$tags =~ s/[^a-zA-Z]//g;

	my $q = Slim::Control::Request::executeRequest(undef, ['albums', $start, $count, "tags:$tags", 'sort:album']);
	if (!$q || $q->isStatusError) {
		$request->addResult('error', "Lyrion's albums query failed");
		$request->setStatusDone();
		return;
	}
	my $loop = $q->getResult('albums_loop') || [];
	my $facts = eval { facts([ map { $_->{id} } @$loop ]) };
	if ($@ || !$facts) { $log->warn("mallard albums: the facts couldn't be read: " . ($@ || 'no answer')) if $log; }

	$request->addResult('count', $q->getResult('count') || 0);
	$request->addResult('facts', $facts ? 1 : 0);
	my $i = 0;
	for my $row (@$loop) {
		$request->addResultLoop('albums_loop', $i, $_, $row->{$_}) for keys %$row;
		$request->addResultLoop('albums_loop', $i, 'facts', $facts->{$row->{id}} || {}) if $facts;
		$i++;
	}
	$request->setStatusDone();
}

# Albums [ids] → { id => { added, type, bitrate, samplerate, samplesize, tracknum, genre, genres, playcount, lastplayed } }
# (Facts.pm, which the index helper program runs too: item 241).
sub facts { Plugins::MallardHelper::Facts::of(Slim::Schema->dbh, shift, \&_pretty) }

# The bitrate as LMS's `titles` tag r gives it ("1411kbps CBR"), from LMS's own formatter.
sub _pretty {
	my ($br, $vbr, $ct) = @_;
	return undef unless $br;
	return Slim::Schema::Track->can('buildPrettyBitRate') ? Slim::Schema::Track->buildPrettyBitRate($br, $vbr, $ct) : int($br / 1000) . 'kbps';
}

1;
