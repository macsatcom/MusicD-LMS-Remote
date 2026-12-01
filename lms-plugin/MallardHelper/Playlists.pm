package Plugins::MallardHelper::Playlists;

# STORED PLAYLISTS, IN THE PLUGIN (bug-list item 70, Step 3): a port of lib/playlistsview.js — a `playlists` row as the
# app's playlist, a tile's cover mosaic from its first tracks, the playlist's track rows. lib/plugin-parity.test.js holds
# it to the server's. Change one, change both.

use strict;
use Plugins::MallardHelper::Rows;

# A `playlists … tags:uEx` row (url, extid and remote say whose it is).
sub playlistRow {
	my $row = shift;
	return { id => '' . $row->{id}, title => $row->{playlist} || $row->{title} || '', url => $row->{url} || undef, extid => $row->{extid} || undef,
		remote => ($row->{remote} ? 1 : 0) };
}

sub _trim { my $s = '' . (shift // ''); $s =~ s/^\s+|\s+$//g; $s }

# The mosaic probe: each distinct album (album+artist; no album: skipped) with its cover, stopping at [want] covers once
# there are [want]×3 albums.
sub artProbe {
	my ($loop, $want) = @_;
	$want ||= 4;
	my (%seen, @art, @albums);
	for my $row (@$loop) {
		my $album = _trim($row->{album});
		my $artist = _trim($row->{albumartist} || $row->{artist});
		my $cover = Plugins::MallardHelper::Rows::coverKey($row);
		next unless length $album;
		next if $seen{ lc($album) . "\0" . lc($artist) }++;
		push @albums, { album => $album, artist => $artist, cover => $cover || undef };
		push @art, $cover if $cover;
		last if @art >= $want && @albums >= $want * 3;
	}
	return { art => \@art, albums => \@albums };
}

# The tile's four covers: each album's own, else the library's ([find]: Browse.pm findRecordByName); Lyrion's when none.
sub mosaic {
	my ($probe, $find) = @_;
	my @covers = grep { $_ } map {
		my $a = $_;
		$a->{cover} || do { my $rec = length($a->{album} // '') ? $find->($a->{album}, $a->{artist}) : undef; $rec && $rec->{image_key} ? $rec->{image_key} : undef };
	} @{ $probe->{albums} };
	splice @covers, 4 if @covers > 4;
	return \@covers if @covers;
	my @art = @{ $probe->{art} };
	splice @art, 4 if @art > 4;
	return \@art;
}

# A playlist's track rows ([tracks]: Album.pm trackRecord's): each row's PLACE is its identity.
sub trackRows {
	my $tracks = shift;
	my $i = 0;
	return [ map { { index => $i++, title => $_->{title}, subtitle => $_->{artist} || '', album => $_->{album} || '', duration => $_->{duration},
		image_key => $_->{coverId} || undef } } @$tracks ];
}

# For the parity test: the mosaic with a library of records.
sub _mosaic {
	my ($probe, $records) = @_;
	require Plugins::MallardHelper::Browse;
	my $ix = { records => $records };
	return mosaic($probe, sub { Plugins::MallardHelper::Browse::findRecordByName($ix, @_) });
}

1;
