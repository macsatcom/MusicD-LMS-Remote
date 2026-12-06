package Plugins::MallardHelper::AlbumRows;

# LYRION'S ALBUMS ROWS, READ FROM ITS DATABASE (item 241): what `albums <start> <count> tags:laySjeEMKgGwW sort:album`
# answers, made by the same SQL Lyrion's albumsQuery runs (Slim/Control/Queries.pm: albums joined to their contributor,
# ordered by titlesort in Lyrion's collation, then disc) and the same per-row rules (the disc in the title unless discs
# are grouped, favorites_url = extid or Lyrion's db: address, an http artwork is artwork_url, release type ALBUM when
# Lyrion ignores release types). Plain DBI, nothing of Lyrion's loaded: the index helper program (IndexHelper.pl) runs it
# off Lyrion's thread. Held to Lyrion's own answer row for row on a real Lyrion (the item's e2e).
#   count($dbh)                         how many rows there are (albums with a contributor, as Lyrion's join counts)
#   page($dbh, $start, $count, $opts)   [rows], each a hash as Lyrion's albums_loop has it
#     opts: collate ("COLLATE en_US " — Lyrion's own, sqlHelperClass->collate), groupdiscs, ignoreReleaseTypes,
#           disc and of (Lyrion's DISC and OF words)

use strict;

my $FROM = 'FROM albums JOIN contributors ON contributors.id = albums.contributor';

sub count {
	my $dbh = shift;
	my ($n) = $dbh->selectrow_array("SELECT COUNT(1) FROM (SELECT albums.id $FROM GROUP BY albums.id) AS t1");
	return 0 + ($n || 0);
}

sub page {
	my ($dbh, $start, $count, $opts) = @_;
	$opts ||= {};
	my $collate = $opts->{collate} // '';
	$collate = '' unless $collate =~ /^\s*(?:COLLATE\s+[A-Za-z0-9_]+\s*)?$/;   # only ever a collation's name
	my $sth = $dbh->prepare_cached(qq{
		SELECT albums.id, albums.title, albums.disc, albums.discc, albums.year, albums.artwork, albums.compilation,
			albums.release_type, albums.extid, albums.contributor, contributors.name
		$FROM GROUP BY albums.id ORDER BY albums.titlesort $collate, albums.disc LIMIT ?,?
	});
	$sth->execute(0 + $start, 0 + $count);
	my @rows;
	while (my $c = $sth->fetchrow_arrayref) {
		my ($id, $title, $disc, $discc, $year, $artwork, $comp, $type, $extid, $contributor, $name) = @$c;
		utf8::decode($title) if defined $title;
		utf8::decode($name) if defined $name;
		my %r = (id => $id);
		$r{favorites_url} = $extid ? $extid : sprintf('db:album.title=%s&contributor.name=%s', escape($title), escape($name));
		$r{favorites_title} = $title;
		$r{album} = $opts->{groupdiscs} ? $title : discTitle($title, $disc, $discc, $opts->{disc}, $opts->{of});
		$r{year} = $year if defined $year;
		$r{artwork_track_id} = $artwork if defined $artwork && ($artwork || '') !~ /^https?:/;
		$r{artwork_url} = $artwork if ($artwork || '') =~ /^https?:/;
		$r{compilation} = $comp if defined $comp;
		$r{release_type} = $opts->{ignoreReleaseTypes} ? 'ALBUM' : $type if $opts->{ignoreReleaseTypes} || defined $type;
		$r{extid} = $extid if defined $extid;
		$r{artist_id} = $contributor if defined $contributor;
		$r{artist} = $name if defined $name;
		push @rows, \%r;
	}
	return \@rows;
}

# Lyrion's bundled URI::Escape uri_escape_utf8: every byte of the UTF-8 outside [A-Za-z0-9-_.!~*'()] as %XX.
sub escape {
	my $s = shift;
	return '' unless defined $s;
	utf8::encode($s);
	$s =~ s/([^A-Za-z0-9\-_.!~*'()])/sprintf('%%%02X', ord $1)/ge;
	return $s;
}

# Slim::Music::Info::addDiscNumberToAlbumTitle: "Title (Disc 1 of 2)", unless one disc, or the title already names it.
sub discTitle {
	my ($title, $disc, $discc, $word, $of) = @_;
	$word = 'Disc' unless defined $word && length $word;
	$of = 'of' unless defined $of && length $of;
	return $title unless defined $disc and $disc > 0;
	if (defined $discc) {
		return $title if $discc == 1;
		undef $discc if $discc < 1;
	}
	return $title if $title =~ /\b((\Q$word\E)|(Disc))\s+\d+/i;
	if (defined $discc) {
		my $len = length($discc);
		return $title . sprintf(" (%s %${len}d %s %d)", $word, $disc, $of, $discc);
	}
	return $title . " ($word $disc)";
}

1;
