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
	my ($index, $artist, $lmsIds, $sort) = @_;
	$sort = 'year' unless defined $sort && ($sort eq 'year_asc' || $sort eq 'title');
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
	my $yearOf = sub { my $y = $_[0]{year}; defined $y && $y =~ /^-?[0-9.]+$/ && $y > 0 ? 0 + $y : 0 };
	my $byTitle = sub { Plugins::MallardHelper::Views::localeCmp($_[0]{title} || '', $_[1]{title} || '') };
	my $order = sub {   # newest first (the default), oldest first, or A–Z; undated after the dated (browse.js)
		my ($x, $y) = @_;
		return $byTitle->($x, $y) if $sort eq 'title';
		my ($yx, $yy) = ($yearOf->($x), $yearOf->($y));
		return (($yx ? 0 : 1) - ($yy ? 0 : 1)) || ($sort eq 'year_asc' ? $yx <=> $yy : $yy <=> $yx) || $byTitle->($x, $y);
	};
	my $out = sub { my ($list, $has) = @_; [ map { Plugins::MallardHelper::Views::albumOut($_) } sort { $order->($a, $b) } map { $has->{$_} } @$list ] };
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

# A library record by album name (+ artist): an exact title+artist match, else the ONE album with that title.
sub findRecordByName {
	my ($index, $title, $artist) = @_;
	my $nT = Plugins::MallardHelper::Search::normalize('' . ($title // ''));
	return undef unless length $nT;
	my $nA = Plugins::MallardHelper::Search::normalize('' . ($artist // ''));
	my @hits = @{ Plugins::MallardHelper::Search::byNTitle($index->{records})->{$nT} || [] };
	return undef unless @hits;
	if (length $nA) { my ($exact) = grep { ($_->{nArtist} // '') eq $nA } @hits; return $exact if $exact }
	return @hits == 1 ? $hits[0] : undef;
}

# The library ALBUM a plugin's row or a streaming row names (lib/browse.js findAlbumByName): an artist the row names must
# BE the album's (normalize or artistKey, the scanned artist too), never the one album that merely shares the title.
sub findAlbumByName {
	my ($index, $title, $artist) = @_;
	my $nT = Plugins::MallardHelper::Search::normalize('' . ($title // ''));
	return undef unless length $nT;
	my @hits = @{ Plugins::MallardHelper::Search::byNTitle($index->{records})->{$nT} || [] };
	return undef unless @hits;
	my $art = '' . ($artist // ''); $art =~ s/^\s+|\s+$//g;
	my $nA = Plugins::MallardHelper::Search::normalize($art);
	my $kA = Plugins::MallardHelper::Search::artistKey($art);
	return (@hits == 1 ? $hits[0] : undef) unless length $nA || length $kA;
	my $key = sub { Plugins::MallardHelper::Search::artistKey('' . ($_[0] // '')) };
	my ($hit) = grep { (length $nA && ($_->{nArtist} // '') eq $nA)
		|| (length $kA && ($key->($_->{subtitle}) eq $kA || $key->($_->{origArtist}) eq $kA)) } @hits;
	return $hit;
}

sub _trim { my $s = shift; $s =~ s/^\s+|\s+$//g; $s }

# The play log's albums, newest first, each once, at most [limit], within [sinceMs] of [now] (lib/plays.js recentAlbums).
sub recentAlbums {
	my ($rows, $limit, $sinceMs, $now) = @_;
	my $cutoff = $sinceMs && $sinceMs > 0 ? $now - $sinceMs : 0;
	my $cap = $limit && $limit > 0 ? $limit : 30;
	my (%seen, @out);
	for my $r (sort { ($b->{ts} || 0) <=> ($a->{ts} || 0) } grep { ref $_ eq 'HASH' && defined $_->{album} && "$_->{album}" ne '' } @{ $rows || [] }) {
		last if @out >= $cap;
		next if $cutoff && !(defined $r->{ts} && $r->{ts} >= $cutoff);
		my $title = _trim('' . $r->{album});
		my $artist = _trim('' . ($r->{artist} // ''));
		next unless length $title;
		next if $seen{ lc($title) . '|' . lc($artist) }++;
		push @out, { title => $title, artist => $artist, ts => $r->{ts} || 0 };
	}
	return \@out;
}

# Home's "Recently played": the last 30 days' albums still in the library, each its main version and each once, at most [count].
sub history {
	my ($index, $rows, $count, $now) = @_;
	my @out;
	for my $r (@{ recentAlbums($rows, $count * 2, 30 * 24 * 60 * 60 * 1000, $now) }) {
		last if @out >= $count;
		my $hit = findRecordByName($index, $r->{title}, $r->{artist});
		my $rec = $hit && defined $hit->{versionOf} ? $index->{byOffset}{ $hit->{versionOf} } : $hit;
		push @out, $rec if $rec && !grep { $_ == $rec } @out;   # two copies played are one album (item 129)
	}
	return \@out;
}

# FNV-1a over UTF-16 code units, unsigned 32-bit (the Album of the Day's pick from the date).
sub fnv1aHash {
	my $h = 2166136261;
	for my $c (Plugins::MallardHelper::Views::_utf16(shift // '')) { $h = (($h ^ $c) * 16777619) & 0xFFFFFFFF }
	return $h;
}

# "More by": the other albums whose main artists include [artist]'s lead one, newest first, 24 at most.
sub albumMore {
	my ($records, $title, $artist) = @_;
	my $lead = Plugins::MallardHelper::Search::mainArtistNames($artist)->[0];
	return { artist => $artist, by => [] } unless $lead;
	my @by = grep { !(($_->{title} // '') eq $title && ($_->{subtitle} // '') eq $artist)
		&& grep { $_->{k} eq $lead->{k} } @{ $_->{mainArtists} || Plugins::MallardHelper::Search::mainArtistNames($_->{subtitle} || '') } } @$records;
	@by = sort { ($b->{year} || 0) <=> ($a->{year} || 0) || Plugins::MallardHelper::Views::localeCmp('' . ($a->{title} // ''), '' . ($b->{title} // '')) } @by;
	splice @by, 24 if @by > 24;
	return { artist => $lead->{name}, by => [ map { { offset => 0 + $_->{offset}, title => $_->{title}, subtitle => $_->{subtitle}, image_key => $_->{image_key} || undef,
		year => $_->{year} || undef } } @by ] };
}

# The merges screen: each merge, newest first, with its live album when it is in the library ([records] undef: unknown).
sub mergesList {
	my ($doc, $records) = @_;
	my $rows = ref $doc eq 'ARRAY' ? $doc : ref $doc eq 'HASH' && ref $doc->{entries} eq 'ARRAY' ? $doc->{entries} : [];
	my @rows = sort { ($b->{at} || 0) <=> ($a->{at} || 0) } grep { ref $_ eq 'HASH' && $_->{id} && ref $_->{parts} eq 'ARRAY' && @{ $_->{parts} } >= 2 } @$rows;
	my %byKey = $records ? map { ($_->{mergeId} => $_) } grep { $_->{mergeId} } @$records : ();
	my $some = sub { my ($from, @keys) = @_; map { exists $from->{$_} ? ($_ => $from->{$_}) : () } @keys };   # JavaScript leaves out what isn't there
	return { total => 0 + @rows, merges => [ map {
		my $m = $_;
		my $live = $records ? $byKey{ $m->{id} } : undef;
		+{ $some->($m, qw(id title artist at)), parts => [ map { +{ $some->($_, qw(title artist)) } } @{ $m->{parts} } ],
			part_count => 0 + @{ $m->{parts} }, offset => $live ? 0 + $live->{offset} : undef, image_key => $live ? $live->{image_key} : undef,
			present => $live ? ($live->{partCount} || 0) : 0 };
	} @rows ] };
}

# For the parity test: an index from bare records.
sub _index { my $recs = shift; { records => $recs, shown => [ grep { !defined $_->{versionOf} } @$recs ], byId => { map { ("$_->{id}" => $_) } @$recs }, byOffset => { map { ($_->{offset} => $_) } @$recs } } }
sub _artistAlbums { my ($recs, $artist, $ids, $sort) = @_; artistAlbums(_index($recs), $artist, $ids, $sort) }
sub _artistSpellings { my ($recs, $artist) = @_; artistSpellings(_index($recs), $artist) }
sub _decades { decades(_index(shift)) }
sub _byName { my ($recs, $t, $a) = @_; my $r = findRecordByName(_index($recs), $t, $a); $r ? $r->{offset} : undef }
sub _albumByName { my ($recs, $t, $a) = @_; my $r = findAlbumByName(_index($recs), $t, $a); $r ? $r->{offset} : undef }
sub _history { my ($recs, $rows, $count, $now) = @_; [ map { $_->{offset} } @{ history(_index($recs), $rows, $count, $now) } ] }
sub _unplayed { my ($recs, $titles) = @_; [ map { $_->{offset} } @{ unplayedPool(_index($recs), { map { ($_ => 1) } @$titles }) } ] }

1;
