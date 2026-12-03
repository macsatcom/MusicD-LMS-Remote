package Plugins::MallardHelper::Album;

# AN ALBUM'S PAGE AND PLAYING IT, IN THE PLUGIN (bug-list item 70, Step 3): ports of lib/lms.js trackRecord, of
# lib/libraryview.js albumDetail and of index.js tracksForRecord / playRecord and the play routes. A track's identity is
# (album offset, its PLACE in tracksFor's list) — no Lyrion id leaves the plugin — so tracksFor is the ONLY place that
# order is decided: a merged album is each part's tracks, in the merge's disc order. lib/plugin-parity.test.js holds the
# pure half to the server's. Change one, change both.

use strict;
use Plugins::MallardHelper::AlbumGenres;
use Plugins::MallardHelper::Layers;
use Plugins::MallardHelper::Rows;
use Plugins::MallardHelper::Works;

use constant TRACK_TAGS => 'acdeiltyorTIMKu';   # lib/lms.js TRACK_TAGS
use constant ALBUM_TRACK_TAGS => 'A' . TRACK_TAGS . 'b';   # lib/lms.js ALBUM_TRACK_TAGS: + roles and the work (item 131); A first, a's artist wins
my %PLC = (now => 'load', next => 'insert', queue => 'add');
our %KIND_TO_MODE = (play_now => 'now', play_next => 'next', queue => 'queue');

sub _num { Plugins::MallardHelper::Rows::_num(@_) }

# A `titles` row as lib/lms.js trackRecord makes it.
sub trackRecord {
	my $row = shift;
	return {
		id => '' . $row->{id}, title => $row->{title} || '', trackNum => _num($row->{tracknum}), disc => _num($row->{disc}),
		duration => _num($row->{duration}), artist => $row->{artist} || $row->{trackartist} || $row->{albumartist} || '',
		album => $row->{album} || '', coverId => Plugins::MallardHelper::Rows::coverKey($row), url => $row->{url} || undef,
		type => $row->{type} || undef, bitrate => $row->{bitrate} || undef, samplerate => _num($row->{samplerate}),
		samplesize => _num($row->{samplesize}), mbid => $row->{musicbrainz_id} || undef,
	};
}

# The album page's answer, as lib/libraryview.js albumDetail.
sub albumDetail {
	my ($rec, $tracks, $versions) = @_;
	my $i = 0;
	return Plugins::MallardHelper::Works::dress({
		album => { offset => 0 + $rec->{offset}, title => $rec->{title}, subtitle => $rec->{subtitle}, image_key => $rec->{image_key}, year => $rec->{year},
			merge_id => $rec->{mergeId} || undef, part_count => $rec->{partCount} || undef, main => (defined $rec->{versionOf} ? \0 : \1), versions => 0 + $versions,
			quality => $rec->{quality} || undef, hires => ($rec->{hires} ? \1 : \0), edited => ($rec->{edited} ? \1 : \0), source => $rec->{source} || undef,
			genre => $rec->{genre} || undef, genres => Plugins::MallardHelper::AlbumGenres::genresOf($rec), released => $rec->{released} || undef },   # released: item 85
		tracks => [ map {
			my $t = $_;
			my $o = { track_id => $i++, title => $t->{title}, subtitle => $t->{artist} || '' };
			$o->{length} = 0 + $t->{duration} if defined $t->{duration} && $t->{duration} > 0;
			$o->{tracknum} = 0 + $t->{trackNum} if defined $t->{trackNum};
			my $disc = defined $t->{_disc} ? $t->{_disc} : $t->{disc};   # a merged set: its part's place (Discs tab, item 91)
			$o->{disc} = 0 + $disc if defined $disc;
			$o;
		} @$tracks ],
		actions => [ { kind => 'play_now', title => 'Play Now' }, { kind => 'queue', title => 'Queue' }, { kind => 'play_next', title => 'Next' } ],
	}, $tracks, $rec->{subtitle} // '', Plugins::MallardHelper::AlbumGenres::genresOf($rec));   # a classical album's works and head (item 131)
}

# The Lyrion album ids that make [rec]: a merge's parts in disc order, else its own.
sub _parts { my $rec = shift; ref $rec->{partIds} eq 'ARRAY' && @{ $rec->{partIds} } > 1 ? @{ $rec->{partIds} } : ($rec->{id}) }

# [rec]'s tracks, in THE order (see above).
sub tracksFor {
	my $rec = shift;
	my @out;
	my @parts = _parts($rec);
	my $n = 0;
	for my $id (@parts) {
		$n++;
		my $q = eval { Slim::Control::Request::executeRequest(undef, ['titles', 0, 1000, "album_id:$id", 'tags:' . ALBUM_TRACK_TAGS, 'sort:tracknum']) };
		push @out, map { my $t = { %{ trackRecord($_) }, %{ Plugins::MallardHelper::Works::rolesOf($_) } }; $t->{_disc} = $n if @parts > 1; $t } @{ ($q && $q->getResult('titles_loop')) || [] };
	}
	return \@out;
}

# [rec] played on [client] by [mode]: a merge's first part as asked, the rest appended (else each would replace the last).
sub playRecord {
	my ($client, $rec, $mode) = @_;
	my $first = 1;
	for my $id (_parts($rec)) {
		Slim::Control::Request::executeRequest($client, ['playlistcontrol', 'cmd:' . ($PLC{ $first ? $mode : 'queue' } || 'load'), "album_id:$id"]);
		$first = 0;
	}
}

# Tracks by their Lyrion ids, on [client], in the order given.
sub playTracks {
	my ($client, $ids, $mode) = @_;
	Slim::Control::Request::executeRequest($client, ['playlistcontrol', 'cmd:' . ($PLC{$mode} || 'load'), 'track_id:' . join(',', @$ids)]);
}

# The copies counted on the album page (item 64).
sub versions { my ($index, $rec) = @_; 0 + @{ Plugins::MallardHelper::Layers::copies($index, $rec) } }

1;
