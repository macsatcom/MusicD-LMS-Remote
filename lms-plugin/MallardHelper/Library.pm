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
use Plugins::MallardHelper::AlbumGenres;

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

my $AUDIO = q{tracks.audio = 1 AND tracks.content_type NOT IN ('cpl', 'src', 'ssp', 'dir')};

# Albums [ids] → { id => { added, type, bitrate, samplerate, samplesize, tracknum, genre, genres, playcount, lastplayed } }.
sub facts {
	my $ids = shift;
	return {} unless $ids && @$ids;
	my $dbh = Slim::Schema->dbh;
	my $in = join(',', ('?') x @$ids);
	my %f;

	# added, and the plays (Lyrion's own, kept across rescans in tracks_persistent, joined as its own queries join it).
	# Added is Lyrion's persistent date, as its New Music orders by (item 186): tracks.added_time is only when this scan
	# made the row, so a clear-and-rescan made every album "added" that day; a track with no persistent date has the scan's.
	my $plays = eval { $dbh->selectall_arrayref(qq{
		SELECT tracks.album, MIN(COALESCE(NULLIF(tracks_persistent.added, 0), tracks.added_time)), SUM(tracks_persistent.playcount), MAX(tracks_persistent.lastplayed)
		FROM tracks LEFT JOIN tracks_persistent ON tracks_persistent.urlmd5 = tracks.urlmd5
		WHERE tracks.album IN ($in) AND $AUDIO GROUP BY tracks.album
	}, undef, @$ids) };
	$plays ||= $dbh->selectall_arrayref(qq{
		SELECT tracks.album, MIN(tracks.added_time), NULL, NULL FROM tracks WHERE tracks.album IN ($in) AND $AUDIO GROUP BY tracks.album
	}, undef, @$ids);   # no persistent table (statistics off): the dates without the plays
	for my $r (@$plays) {
		$f{$r->[0]} = { added => _num($r->[1]), playcount => _num($r->[2]) || 0, lastplayed => _num($r->[3]) };
	}

	# the first track: its format, and (below) its genre
	my $first = $dbh->selectall_arrayref(qq{
		SELECT tracks.album, tracks.id, tracks.content_type, tracks.bitrate, tracks.vbr_scale, tracks.samplerate, tracks.samplesize, tracks.tracknum, tracks.channels
		FROM tracks WHERE tracks.album IN ($in) AND $AUDIO
		ORDER BY tracks.album, tracks.tracknum IS NULL, tracks.tracknum, tracks.disc, tracks.id
	}, undef, @$ids);
	my (%seen, %trackOf);
	for my $r (@$first) {
		my ($album, $track, $ct, $br, $vbr, $rate, $bits, $tn, $ch) = @$r;
		next if $seen{$album}++;
		my $a = $f{$album} ||= {};
		$a->{type} = $ct;
		$a->{bitrate} = _pretty($br, $vbr, $ct);
		$a->{samplerate} = _num($rate);
		$a->{samplesize} = _num($bits);
		$a->{tracknum} = _num($tn);
		$a->{channels} = _num($ch) if defined $ch;   # the Channels facet (item 84)
		$trackOf{$track} = $album;
	}
	if (my @tracks = keys %trackOf) {
		my $tin = join(',', ('?') x @tracks);
		my $genres = $dbh->selectall_arrayref(qq{
			SELECT genre_track.track, genres.name FROM genre_track JOIN genres ON genres.id = genre_track.genre
			WHERE genre_track.track IN ($tin) ORDER BY genre_track.track, genre_track.genre
		}, undef, @tracks);
		my %had;
		for my $r (@$genres) {
			next if $had{$r->[0]}++;   # the lowest genre id, as Track::genrename (tag g) picks it
			$f{$trackOf{$r->[0]}}{genre} = $r->[1];
		}
	}
	# EVERY genre of its tracks (items 74/78): the main one first, then those on most tracks (AlbumGenres.pm)
	my $all = eval { $dbh->selectall_arrayref(qq{
		SELECT tracks.album, genres.name, COUNT(*) FROM tracks JOIN genre_track ON genre_track.track = tracks.id
		JOIN genres ON genres.id = genre_track.genre WHERE tracks.album IN ($in) AND $AUDIO
		GROUP BY tracks.album, genres.id ORDER BY tracks.album, genres.id
	}, undef, @$ids) } || [];
	my %counts;
	push @{ $counts{$_->[0]} }, [ $_->[1], 0 + $_->[2] ] for @$all;
	for my $album (keys %counts) {
		my $a = $f{$album} ||= {};
		$a->{genres} = Plugins::MallardHelper::AlbumGenres::orderGenres($a->{genre}, $counts{$album});
	}
	return \%f;
}

sub _num { my $v = shift; defined $v && $v ne '' ? 0 + $v : undef }

# The bitrate as LMS's `titles` tag r gives it ("1411kbps CBR"), from LMS's own formatter.
sub _pretty {
	my ($br, $vbr, $ct) = @_;
	return undef unless $br;
	return Slim::Schema::Track->can('buildPrettyBitRate') ? Slim::Schema::Track->buildPrettyBitRate($br, $vbr, $ct) : int($br / 1000) . 'kbps';
}

1;
