package Plugins::MallardHelper::Facts;

# WHAT LYRION'S ALBUMS QUERY HAS NO TAG FOR (Library.pm, item 70), read from its database: the earliest track's added date,
# the first track's format and genre, every genre of its tracks, the plays. Plain DBI over the handle it is given, nothing
# of Lyrion's loaded, so the index helper program (IndexHelper.pl, item 241) runs the very same queries off Lyrion's thread.
#   of($dbh, $ids, $pretty)   { album id => facts }
#   prettyLike($kbps)         a bitrate's words as Lyrion's Track::buildPrettyBitRate makes them ([kbps] its KBPS string)

use strict;
use Plugins::MallardHelper::AlbumGenres;

my $AUDIO = q{tracks.audio = 1 AND tracks.content_type NOT IN ('cpl', 'src', 'ssp', 'dir')};

# [dbh] Lyrion's database, albums [ids], [pretty] (bitrate, vbr scale, format) → the bitrate's words; → { id => { added, type, bitrate, samplerate, samplesize, tracknum, genre, genres, playcount, lastplayed } }.
sub of {
	my ($dbh, $ids, $pretty) = @_;
	return {} unless $ids && @$ids;
	$pretty ||= prettyLike('kbps');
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
		$a->{bitrate} = $pretty->($br, $vbr, $ct);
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

sub prettyLike {
	my $kbps = shift;
	return sub {
		my ($br, $vbr, $ct) = @_;
		return undef unless $br;
		# Slim::Music::Info::isLossy: only a lossy format says CBR or VBR
		my $mode = defined $ct && $ct !~ /flc|ogf|wav|pcm|alcx?|aif|dff|dsf|wvpx?/ ? (defined $vbr && $vbr == 1 ? ' VBR' : ' CBR') : '';
		return sprintf('%d', $br / 1000) . $kbps . $mode;
	};
}

1;
