package Plugins::MallardHelper::QobuzWorks;

# A CLASSICAL QOBUZ IMPORT'S WORKS FROM QOBUZ ITSELF (owner, 3 Dec, bug-list item 145: Mozart: The Complete Wind Concertos
# grouped disc 3 into works but not disc 1, whose tracks are titled "I. Allegro"). Lyrion keeps a WORK only where the
# Qobuz plugin imported one, which it does only for a track with a composer; Qobuz's own app groups by each track's `work`.
# So the album page of a library album imported from Qobuz (extid qobuz:album:<id>, one Lyrion album, classical, with a
# track that has no work) reads the album from Qobuz (`mallard album`, ById.pm) and gives each such track Qobuz's work,
# matched by disc and track number, else by title. Works.pm then groups as it does for Lyrion's own tags.
#   need($rec, $tracks)   the Qobuz album id to read, or undef
#   fill($tracks, $loop)  [tracks] (Album.pm tracksFor) with works from [loop] (`mallard album`'s tracks_loop); how many
#   tracks($rec, $tracks, $cb)  [cb]->() once [tracks] are filled where Qobuz could say (kept 6 h; 4 s at most)

use strict;
use Time::HiRes ();
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Works;
use Plugins::MallardHelper::AlbumGenres;

use constant KEEP => 6 * 3600;
use constant MISS => 300;    # a failed read is asked again after this
use constant WAIT => 4;

my %kept;   # qobuz id => { at, loop | undef }

sub _blank { my $v = shift; return undef unless defined $v && !ref $v; my $s = Plugins::MallardHelper::JS::trim("$v"); length $s ? $s : undef }
sub _int { my $v = shift; defined $v && !ref $v && "$v" =~ /^\s*(\d+)/ ? 0 + $1 : undef }

sub need {
	my ($rec, $tracks) = @_;
	return undef unless ref $rec eq 'HASH' && ref $tracks eq 'ARRAY' && @$tracks;
	return undef if ref $rec->{partIds} eq 'ARRAY' && @{ $rec->{partIds} } > 1;   # a merge: several Lyrion albums
	my ($id) = ('' . ($rec->{extid} // '')) =~ /^qobuz:album:([A-Za-z0-9]+)$/i or return undef;
	return undef unless grep { !defined _blank($_->{work}) } @$tracks;
	my $classical = (grep { defined _blank($_->{work}) } @$tracks)
		|| (grep { defined $_ && "$_" =~ $Plugins::MallardHelper::Works::CLASSICAL } ($rec->{genre}, @{ Plugins::MallardHelper::AlbumGenres::genresOf($rec) || [] }));
	return $classical ? $id : undef;
}

sub fill {
	my ($tracks, $loop) = @_;
	return 0 unless ref $tracks eq 'ARRAY' && ref $loop eq 'ARRAY';
	my (%byPlace, %byTitle);
	for my $s (grep { ref $_ eq 'HASH' } @$loop) {
		my $w = _blank($s->{work}) // next;
		my ($d, $n) = (_int($s->{disc}) || 1, _int($s->{tracknum}));
		$byPlace{"$d.$n"} //= $s if defined $n;
		my $t = _blank($s->{title});
		$byTitle{ lc $t } //= $s if defined $t;
	}
	my $filled = 0;
	for my $t (grep { ref $_ eq 'HASH' && !defined _blank($_->{work}) } @$tracks) {
		my $n = _int($t->{trackNum} // $t->{tracknum});
		my $s = (defined $n ? $byPlace{ (_int($t->{disc}) || 1) . ".$n" } : undef);
		my $title = _blank($t->{title});
		# a place that names another track (the album was re-released with tracks moved) is not taken
		$s = undef if $s && defined $title && lc(_blank($s->{title}) // '') ne lc $title && $byTitle{ lc $title };
		$s //= $byTitle{ lc $title } if defined $title;
		next unless $s;
		$t->{work} = _blank($s->{work});
		$filled++;
	}
	return $filled;
}

sub tracks {
	my ($rec, $tracks, $cb) = @_;
	my $id = need($rec, $tracks);
	return $cb->() unless defined $id;
	my $k = $kept{$id};
	if ($k && Time::HiRes::time() - $k->{at} < ($k->{loop} ? KEEP : MISS)) { fill($tracks, $k->{loop}) if $k->{loop}; return $cb->() }
	my $client = Plugins::MallardHelper::ApiStreamingLib::player() or return $cb->();
	Plugins::MallardHelper::Ask::ask($client, ['mallard', 'album', 'service:qobuz', "id:$id"], sub {
		my $r = shift;
		my $loop = $r && ref $r->{tracks_loop} eq 'ARRAY' ? $r->{tracks_loop} : undef;
		$kept{$id} = { at => Time::HiRes::time(), loop => $loop };
		fill($tracks, $loop) if $loop;
		$cb->();
	}, WAIT);
}

1;
