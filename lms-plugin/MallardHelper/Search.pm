package Plugins::MallardHelper::Search;

# THE LIBRARY'S SEARCH, IN THE PLUGIN (bug-list item 70, Step 3: the library core moves into Lyrion). A line-for-line port
# of the server's lib/search.js — the same folding (normalize / sortKey / artistKey), the same artist splitting, the same
# record fields and the same scorer — so the two answer ALIKE: lib/plugin-parity.test.js runs both over one table and
# fails on any difference. Change one, change both. Pure Perl, no Lyrion module: it is loaded and tested on its own.

use strict;
use utf8;
use Plugins::MallardHelper::Fold;

# Numeric Qobuz album id from an LMS extid ("qobuz:album:123…"), else undef.
sub qobuzIdFromExtid {
	my $e = shift // '';
	return $e =~ /^qobuz:album:(\d+)/i ? $1 : undef;
}

sub _fold {   # lower case, accents off (NFKD, the combining marks dropped)
	my $s = Plugins::MallardHelper::Fold::nfkd(lc(shift // ''));
	$s =~ s/[\x{0300}-\x{036F}]//g;
	return $s;
}

sub normalize {
	my $s = _fold(shift);
	$s =~ s/[^a-z0-9]+/ /g;
	$s =~ s/\s+/ /g;
	$s =~ s/^ //; $s =~ s/ $//;
	return $s;
}

# A-Z order as a record shelf reads: a leading English article dropped ("The Beatles" under B); "The" alone keeps itself.
sub sortKey {
	my $n = normalize(shift);
	(my $k = $n) =~ s/^(?:the|a|an)\s+//;
	$k =~ s/^\s+|\s+$//g;
	return length $k ? $k : $n;
}

# An artist's IDENTITY: stylised characters folded into the letters they stand for, then only letters and digits
# ("P!nk" pink, "Ke$ha" kesha, "Björk" bjork, "AC/DC" acdc). For comparing artists, never for display.
sub artistKey {
	my $s = _fold(shift);
	$s =~ s/(?<=[a-z0-9])!(?=[a-z0-9])/i/g;
	$s =~ s/\$/s/g;
	$s =~ s/[^a-z0-9]+//g;
	return $s;
}

my $FEAT_SPLIT = qr/ feat\.? | featuring | ft\.? /i;
my $MAIN_SPLIT = qr/ \/ |; |, | & | \+ /;
my $ANY_SPLIT  = qr/ \/ |; |, | & | \+ | feat\.? | featuring | ft\.? /i;

sub _names { [ map { { name => $_, n => normalize($_), k => artistKey($_) } } grep { length } map { (my $c = $_) =~ s/^\s+|\s+$//g; $c } @_ ] }

sub splitArtistNames { my $s = shift; return [] unless defined $s && length $s; _names(split $ANY_SPLIT, $s) }
sub mainArtistNames {
	my $s = shift;
	return [] unless defined $s && length $s;
	my ($head) = split $FEAT_SPLIT, $s, 2;
	return _names(split $MAIN_SPLIT, $head // '');
}

sub _derive {   # the fields a title or artist change makes stale (reindexRecord)
	my $r = shift;
	my ($nt, $na) = (normalize($r->{title}), normalize($r->{subtitle}));
	$r->{nTitle} = $nt; $r->{nArtist} = $na;
	$r->{tTitle}  = length $nt ? [ split / /, $nt ] : [];
	$r->{tArtist} = length $na ? [ split / /, $na ] : [];
	($r->{jTitle} = $nt) =~ s/ //g;
	($r->{jArtist} = $na) =~ s/ //g;
	$r->{sortTitle}  = sortKey($r->{title});
	$r->{sortArtist} = sortKey($r->{subtitle});
	$r->{artistNames} = splitArtistNames($r->{subtitle});
	$r->{mainArtists} = mainArtistNames($r->{subtitle});
	return $r;
}

# A search record from an album row ({ id, offset, title, subtitle, year, coverId, … }), as lib/search.js indexRecord.
sub indexRecord {
	my $a = shift;
	my $title = $a->{title} // '';
	my $subtitle = $a->{subtitle} // '';
	my $r = {
		id => $a->{id}, offset => $a->{offset}, title => $title, subtitle => $subtitle,
		origTitle  => (length($a->{origTitle} // '')  ? $a->{origTitle}  : $title),
		origArtist => (length($a->{origArtist} // '') ? $a->{origArtist} : $subtitle),
		edited => $a->{edited} ? 1 : 0,
		year => $a->{year},
		image_key => $a->{coverId} || undef,
		origYear => exists $a->{origYear} ? $a->{origYear} : $a->{year},
		origImageKey => exists $a->{origCoverId} ? $a->{origCoverId} : ($a->{coverId} || undef),
		source => $a->{source} || undef, extid => $a->{extid} || undef, mbid => $a->{mbid} || undef,
		genre => $a->{genre} || undef, favUrl => $a->{favUrl} || undef, kinds => $a->{kinds} || undef,
		addedAt => $a->{addedAt},
		mergeId => $a->{mergeId} || undef,
		partIds => ref $a->{partIds} eq 'ARRAY' ? [ @{ $a->{partIds} } ] : undef,
		partCount => $a->{partCount} || undef,
	};
	return _derive($r);
}

sub reindexRecord { my ($index, $r) = @_; return _derive($r) }

sub _prefix { my ($s, $p) = @_; return substr($s, 0, length $p) eq $p }

sub consecutivePrefixStart {
	my ($tokens, $q) = @_;
	my $last = @$tokens - @$q;
	I: for my $i (0 .. $last) {
		for my $k (0 .. $#$q) { next I unless _prefix($tokens->[$i + $k], $q->[$k]) }
		return $i;
	}
	return -1;
}

sub allTokensPrefixSomewhere {
	my ($tokens, $q) = @_;
	my @used;
	Q: for my $qt (@$q) {
		for my $i (0 .. $#$tokens) { if (!$used[$i] && _prefix($tokens->[$i], $qt)) { $used[$i] = 1; next Q } }
		return 0;
	}
	return 1;
}

sub isSubsequence {
	my ($q, $s) = @_;
	my $i = 0;
	for (my $j = 0; $j < length($s) && $i < length($q); $j++) { $i++ if substr($s, $j, 1) eq substr($q, $i, 1) }
	return $i == length $q;
}

sub _min { $_[0] < $_[1] ? $_[0] : $_[1] }
sub _max { $_[0] > $_[1] ? $_[0] : $_[1] }

# How well album [al] answers query [q] (normalised), as lib/search.js scoreAlbum: 0 for not at all.
sub scoreAlbum {
	my ($al, $q, $qt, $qj, $single) = @_;
	my $s = 0;
	return 1000 if $al->{nTitle} eq $q;
	$s = _max($s, 920 - _min(length($al->{nTitle}) - length($q), 60)) if _prefix($al->{nTitle}, $q);
	{
		my $start = consecutivePrefixStart($al->{tTitle}, $qt);
		if    ($start == 0)              { $s = _max($s, 900 - _min(0 + @{ $al->{tTitle} }, 40)) }
		elsif ($start > 0 && !$single)   { $s = _max($s, 820 - $start * 4) }
	}
	$s = _max($s, 870 - _min(length($al->{jTitle}) - length($qj), 60)) if _prefix($al->{jTitle}, $qj);
	if (!$single) {
		$s = _max($s, 760) if $s < 760 && @$qt > 1 && allTokensPrefixSomewhere($al->{tTitle}, $qt);
		$s = _max($s, 650 - _min(index($al->{nTitle}, $q), 40)) if $s < 650 && index($al->{nTitle}, $q) >= 0;
	}
	if (length $al->{nArtist}) {
		$s = _max($s, 770) if $al->{nArtist} eq $q;
		$s = _max($s, 740 - _min(length($al->{nArtist}) - length($q), 60)) if _prefix($al->{nArtist}, $q);
		{
			my $start = consecutivePrefixStart($al->{tArtist}, $qt);
			if    ($start == 0)            { $s = _max($s, 720 - _min(0 + @{ $al->{tArtist} }, 40)) }
			elsif ($start > 0 && !$single) { $s = _max($s, 660 - $start * 4) }
		}
		$s = _max($s, 700 - _min(length($al->{jArtist}) - length($qj), 60)) if _prefix($al->{jArtist}, $qj);
		if (!$single) {
			$s = _max($s, 600) if $s < 600 && @$qt > 1 && allTokensPrefixSomewhere($al->{tArtist}, $qt);
			$s = _max($s, 520 - _min(index($al->{nArtist}, $q), 40)) if $s < 520 && index($al->{nArtist}, $q) >= 0;
		}
	}
	if ($s == 0 && !$single && length($qj) >= 4) {
		if    (isSubsequence($qj, $al->{jTitle}))  { $s = 300 }
		elsif (isSubsequence($qj, $al->{jArtist})) { $s = 260 }
	}
	return $s;
}

# The index: records, and the maps by Lyrion album id (every part of a merge too) and by offset.
# A table over [records] (an index's list: every build makes a new one) built by [build] ONCE and kept while the list is
# the same — lookups that went through the whole library on every request (the owner's sluggish screens, 1 Dec) find an
# album at once. One per [name]; the list is held, so no later list can be taken for it.
my %tables;
sub tableOf {
	my ($name, $records, $build) = @_;
	my $t = $tables{$name};
	return $t->[1] if $t && $t->[0] == $records;
	my $v = $build->($records || []);
	$tables{$name} = [ $records, $v ];
	return $v;
}
# Records by their normalised title, each title's in the list's order.
sub byNTitle { my $records = shift; tableOf('nTitle', $records, sub { my %m; push @{ $m{ $_->{nTitle} // '' } }, $_ for @{ $_[0] }; \%m }) }

sub makeIndex { { records => [], builtAt => 0, byId => {}, byOffset => {} } }

sub loadRecords {
	my ($index, $rows) = @_;
	$index->{records} = [ map { indexRecord($_) } @$rows ];
	$index->{byId} = {}; $index->{byOffset} = {};
	for my $r (@{ $index->{records} }) {
		$index->{byId}{"$r->{id}"} = $r;
		$index->{byOffset}{$r->{offset}} = $r;
		if ($r->{partIds}) { $index->{byId}{"$_"} = $r for @{ $r->{partIds} } }
	}
	$index->{builtAt} = time() * 1000;
	return $index;
}

sub searchAlbums {
	my ($index, $query, $limit) = @_;
	$limit //= 40;
	my $q = normalize($query);
	return [] unless length $q;
	my $qt = [ grep { length } split / /, $q ];
	(my $qj = $q) =~ s/ //g;
	my $single = length($qj) <= 1;
	my @out;
	for my $al (@{ $index->{records} }) {
		my $score = scoreAlbum($al, $q, $qt, $qj, $single);
		push @out, [ $al, $score ] if $score > 0;
	}
	@out = sort { $b->[1] <=> $a->[1] || $a->[0]{nTitle} cmp $b->[0]{nTitle} || $a->[0]{nArtist} cmp $b->[0]{nArtist} } @out;
	splice @out, $limit if @out > $limit;
	return [ map { my ($al, $score) = @$_; my $o = {
		offset => 0 + $al->{offset}, title => $al->{title}, subtitle => $al->{subtitle}, image_key => $al->{image_key},
		source => $al->{source} || undef, qobuz_id => qobuzIdFromExtid($al->{extid}), score => 0 + $score,
	};
	$o->{year} = 0 + $al->{year} if $al->{year};   # "Under album tiles" (item 77), as albumOut
	if ($al->{quality}) { $o->{quality} = $al->{quality}; $o->{hires} = \1 if $al->{hires} }
	$o } @out ];
}

sub searchArtists {
	my ($index, $query, $limit) = @_;
	$limit //= 8;
	my $q = normalize($query);
	return [] unless length $q && @{ $index->{records} };
	my $qk = artistKey($query);
	my (%seen, @order);
	for my $al (@{ $index->{records} }) {
		for my $x (@{ $al->{artistNames} || [] }) {
			next unless index($x->{n}, $q) >= 0 || (length $qk && length $x->{k} && index($x->{k}, $qk) >= 0);
			my $id = length $x->{k} ? $x->{k} : $x->{n};
			if ($seen{$id}) { $seen{$id}{count}++ } else { $seen{$id} = { name => $x->{name}, n => $x->{n}, count => 1 }; push @order, $id }
		}
	}
	my @v = sort { (_prefix($a->{n}, $q) ? 0 : 1) <=> (_prefix($b->{n}, $q) ? 0 : 1) || $b->{count} <=> $a->{count} } map { $seen{$_} } @order;
	splice @v, $limit if @v > $limit;
	return [ map { $_->{name} } @v ];
}

# For the parity test (lib/plugin-parity.test.js): an index of [rows], then searched.
sub _searchRows       { my ($rows, $q, $n) = @_; searchAlbums(loadRecords(makeIndex(), $rows), $q, $n) }
sub _searchArtistRows { my ($rows, $q, $n) = @_; searchArtists(loadRecords(makeIndex(), $rows), $q, $n) }

1;
