package Plugins::MallardHelper::Browse;

# WHAT THE LIBRARY'S BROWSE ANSWERS DECIDE, IN THE PLUGIN (bug-list item 70, Step 3): a port of lib/browse.js — an
# artist's albums (primary and featured), the decades, the "not played lately" pool. lib/plugin-parity.test.js holds it
# to the server's. Change one, change both.

use strict;
use POSIX ();
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::Views;

sub _shown { my $i = shift; $i->{shown} || $i->{records} }
sub _keyOf { my $a = shift; length($a->{k} // '') ? $a->{k} : $a->{n} }   # JavaScript's (a.k || a.n): "0" is a key there
sub _artistKey { my $artist = shift; my $k = Plugins::MallardHelper::Search::artistKey($artist); length($k // '') ? $k : Plugins::MallardHelper::Search::normalize($artist) }

# The spellings Lyrion's own literal artist search is run for: [artist] and its other spellings in the library, six at most.
sub artistSpellings {
	my ($index, $artist) = @_;
	my $key = _artistKey($artist);
	my @out = ($artist);
	my %have = ($artist => 1);
	for my $al (@{ $index->{records} }) {
		for my $a (@{ $al->{artistNames} || [] }) {
			push @out, $a->{name} if _keyOf($a) eq $key && !$have{ $a->{name} }++;
			last if @out >= 6;
		}
	}
	return \@out;
}

# An artist's albums: [lmsIds] the Lyrion album ids its contributors appear on, each adding its album's main version.
sub artistAlbums {
	my ($index, $artist, $lmsIds) = @_;
	my $key = _artistKey($artist);
	my $norm = Plugins::MallardHelper::Search::normalize($artist);
	my $isMain = sub { grep { _keyOf($_) eq $key } @{ $_[0]{mainArtists} || [] } };
	my $isCredited = sub { my $al = shift; (grep { _keyOf($_) eq $key } @{ $al->{artistNames} || [] })
		|| (length $norm && index(Plugins::MallardHelper::Search::normalize($al->{subtitle} // ''), $norm) >= 0) };
	my (@primary, %primary, @featured, %featured);   # offsets in the order first set, as a JavaScript Map
	my $set = sub { my ($list, $has, $rec) = @_; push @$list, $rec->{offset} unless exists $has->{ $rec->{offset} }; $has->{ $rec->{offset} } = $rec };
	for my $al (@{ _shown($index) }) {
		if ($isMain->($al)) { $set->(\@primary, \%primary, $al) }
		elsif ($isCredited->($al)) { $set->(\@featured, \%featured, $al) }
	}
	for my $id (@$lmsIds) {
		my $hit = $index->{byId}{"$id"};
		my $rec = $hit && defined $hit->{versionOf} ? $index->{byOffset}{ $hit->{versionOf} } : $hit;   # its album's main (item 64)
		next if !$rec || exists $primary{ $rec->{offset} };
		if ($isMain->($rec)) {
			if (exists $featured{ $rec->{offset} }) { delete $featured{ $rec->{offset} }; @featured = grep { $_ != $rec->{offset} } @featured }
			$set->(\@primary, \%primary, $rec);
		}
		else { $set->(\@featured, \%featured, $rec) }
	}
	my $out = sub { my ($list, $has) = @_; [ map { Plugins::MallardHelper::Views::albumOut($_) }
		sort { Plugins::MallardHelper::Views::localeCmp($a->{title} || '', $b->{title} || '') } map { $has->{$_} } @$list ] };
	return { artist => $artist, primary => $out->(\@primary, \%primary), featured => $out->(\@featured, \%featured) };
}

# Each decade with albums, newest first, as the filter sheet draws it.
sub decades {
	my $index = shift;
	my %counts;
	for my $rec (@{ _shown($index) }) {
		next if !$rec->{year} || $rec->{year} < 1000;
		$counts{ POSIX::floor($rec->{year} / 10) * 10 }++;
	}
	return [ map { { title => "${_}s", subtitle => $counts{$_} . ($counts{$_} == 1 ? ' album' : ' albums') } } sort { $b <=> $a } keys %counts ];
}

# The shown albums whose title isn't among [heard] (a hash of lower-cased titles played lately).
sub unplayedPool {
	my ($index, $heard) = @_;
	return [ grep { my $t = lc($_->{title} // ''); $t =~ s/^\s+|\s+$//g; !(length $t && $heard->{$t}) } @{ _shown($index) } ];
}

# [n] distinct places of [len], drawn at random.
sub draw {
	my ($len, $n) = @_;
	$n = $len if $n > $len;
	my (%picked, @out);
	while (@out < $n) { my $i = int(rand($len)); push @out, $i unless $picked{$i}++ }
	return \@out;
}

# For the parity test: an index from bare records.
sub _index { my $recs = shift; { records => $recs, shown => [ grep { !defined $_->{versionOf} } @$recs ], byId => { map { ("$_->{id}" => $_) } @$recs }, byOffset => { map { ($_->{offset} => $_) } @$recs } } }
sub _artistAlbums { my ($recs, $artist, $ids) = @_; artistAlbums(_index($recs), $artist, $ids) }
sub _artistSpellings { my ($recs, $artist) = @_; artistSpellings(_index($recs), $artist) }
sub _decades { decades(_index(shift)) }
sub _unplayed { my ($recs, $titles) = @_; [ map { $_->{offset} } @{ unplayedPool(_index($recs), { map { ($_ => 1) } @$titles }) } ] }

1;
