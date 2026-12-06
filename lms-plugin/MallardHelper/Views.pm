package Plugins::MallardHelper::Views;

# THE LIBRARY WALL, IN THE PLUGIN (bug-list item 70, Step 3): a port of lib/libraryview.js — the facet table, includes
# and "!" excludes, every sort (undated albums held out of year/added and appended), the seeded shuffle, the facet counts
# — and of index.js albumOut (the tile the apps draw), over the plugin's own index. lib/plugin-parity.test.js runs both
# over one library and must agree. Change one, change both. Pure Perl: the index, the play log (the store's "plays") and
# the time are handed in.

use strict;
use Plugins::MallardHelper::AlbumGenres;
use utf8;
use POSIX qw(floor);
use Plugins::MallardHelper::Fold;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::Albums;
use Plugins::MallardHelper::ReleaseDates;

# JavaScript's localeCompare (ICU's root order: punctuation and spaces count, then digits, then letters, case after).
sub localeCmp { Plugins::MallardHelper::Fold::cmpLocale($_[0] // '', $_[1] // '') }

my %SORTS = map { $_ => 1 } qw(album artist year released genre added plays lastplayed random);   # released: item 85
my @ADDED = ([7, 'Week'], [30, 'Month'], [90, '3 months'], [365, 'Year']);
my %SRC = (local => 'Local files', qobuz => 'Qobuz', tidal => 'TIDAL', spotify => 'Spotify', yousee => 'YouSee', telmore => 'Telmore');
use constant MONTH_MS => 30 * 24 * 60 * 60 * 1000;
use constant CHIP_MAX => 40;

# The deterministic shuffle: (h * 31 + code) kept to 32 bits, over UTF-16 code units as JavaScript's charCodeAt reads.
sub seededRank {
	my ($str, $seed) = @_;
	my $h = $seed % 4294967296;
	for my $c (_utf16($str)) { $h = ($h * 31 + $c) % 4294967296 }
	return $h;
}
sub _utf16 { map { my $o = ord; $o > 0xFFFF ? (0xD800 + (($o - 0x10000) >> 10), 0xDC00 + (($o - 0x10000) & 0x3FF)) : $o } split //, $_[0] // '' }

sub facetMatch {
	my ($selected, $values) = @_;
	return 1 unless $selected && @$selected;
	my %has = map { $_ => 1 } @$values;
	my ($wanted, $sawInclude) = (0, 0);
	for my $sel (@$selected) {
		if (substr($sel, 0, 1) eq '!') { return 0 if $has{ substr($sel, 1) } }
		else { $sawInclude = 1; $wanted = 1 if $has{$sel} }
	}
	return $sawInclude ? $wanted : 1;
}

sub _num { my $v = shift; return defined $v && $v ne '' ? $v + 0 : undef }

# The facet table: [id, label, values(r), sort, order, labels(v)].
sub facetDefs {
	my ($now, $labelName, $tagsOf) = @_;
	return [
		{ id => 'genre', label => 'Genre', values => \&Plugins::MallardHelper::AlbumGenres::genresOf, sort => 'count' },   # every genre
		{ id => 'tag', label => 'Tags', values => sub { $tagsOf ? [ map { "$_" } @{ $tagsOf->($_[0]) } ] : [] }, sort => 'count' },   # Mallard's own tags (item 83)
		{ id => 'source', label => 'Source', values => sub { [ '' . ($_[0]{source} || 'local') ] }, order => [qw(local qobuz tidal spotify yousee telmore)], labels => sub { $SRC{$_[0]} || $_[0] } },
		{ id => 'decade', label => 'Decade', values => sub { my $y = _num($_[0]{year}); defined $y && $y >= 1000 ? [ '' . floor($y / 10) * 10 ] : [] },
			sort => 'numeric-desc', labels => sub { "$_[0]s" } },
		{ id => 'year', label => 'Year', values => sub { my $y = _num($_[0]{year}); defined $y && $y >= 1000 ? [ '' . floor($y) ] : [] },
			sort => 'numeric-desc', all => 1 },   # every year (item 132)
		{ id => 'label', label => 'Record label', values => sub { my $n = $labelName ? $labelName->($_[0]) : undef; $n ? ["$n"] : [] }, sort => 'count' },
		{ id => 'type', label => 'Types', values => sub { ref $_[0]{kinds} eq 'ARRAY' ? [ map { "$_" } @{ $_[0]{kinds} } ] : [] },   # as the Shelf's Types (item 151)
			order => [ map { $_->{id} } @Plugins::MallardHelper::Albums::KINDS ],
			labels => sub { my ($k) = grep { $_->{id} eq $_[0] } @Plugins::MallardHelper::Albums::KINDS; $k ? $k->{many} : $_[0] } },
		{ id => 'format', label => 'Format', values => sub { $_[0]{fmtType} ? ["$_[0]{fmtType}"] : [] }, sort => 'count',
			labels => sub { my $l = Plugins::MallardHelper::Albums::albumQualityLabel({ type => $_[0] }); $l } },
		{ id => 'rate', label => 'Sample rate', values => sub { $_[0]{fmtRate} ? ['' . $_[0]{fmtRate}] : [] }, sort => 'numeric-desc',
			labels => sub { Plugins::MallardHelper::Albums::rateShort($_[0] + 0) . ' kHz' } },
		{ id => 'bits', label => 'Bit depth', values => sub { $_[0]{fmtBits} ? ['' . $_[0]{fmtBits}] : [] }, sort => 'numeric-desc', labels => sub { "$_[0]-bit" } },
		{ id => 'chan', label => 'Channels', values => sub { $_[0]{fmtChans} ? ['' . $_[0]{fmtChans}] : [] }, sort => 'numeric-desc',
			labels => sub { Plugins::MallardHelper::Albums::channelsLabel($_[0]) } },   # item 84
		{ id => 'letter', label => 'Starts with', values => sub {
			my $c = uc substr($_[0]{sortTitle} // '', 0, 1);
			length $c ? [ $c =~ /^[A-Z]$/ ? $c : '#' ] : [];
		}, sort => 'alpha' },
		{ id => 'added', label => 'Added in the last', values => sub {
			my $at = _num($_[0]{addedAt});
			return [] unless defined $at;
			my $ms = $at < 1e11 ? $at * 1000 : $at;   # Lyrion's added time is epoch SECONDS
			my $age = $now - $ms;
			return [ map { "$_->[0]" } grep { $age >= 0 && $age <= $_->[0] * 86400000 } @ADDED ];
		}, order => [ map { "$_->[0]" } @ADDED ], labels => sub { my ($w) = grep { "$_->[0]" eq $_[0] } @ADDED; $w ? $w->[1] : $_[0] } },
	];
}

sub _shown { my $i = shift; $i->{shown} || $i->{records} }

# The play log's titles played since [cutoff] (ms), and per title { count, lastTs } (lib/plays.js).
sub playedTitlesSince {
	my ($rows, $cutoff) = @_;
	my %set;
	for my $r (@{ $rows || [] }) { next unless $r && ($r->{ts} // 0) > $cutoff && $r->{album}; my $t = _lt($r->{album}); $set{$t} = 1 if length $t }
	return \%set;
}
sub playStats {
	my $rows = shift;
	my %s;
	for my $r (@{ $rows || [] }) {
		next unless $r && $r->{album};
		my $t = _lt($r->{album}); next unless length $t;
		if (my $c = $s{$t}) { $c->{count}++; $c->{lastTs} = $r->{ts} if ($r->{ts} // 0) > $c->{lastTs} }
		else { $s{$t} = { count => 1, lastTs => $r->{ts} || 0 } }
	}
	return \%s;
}
sub _lt { my $s = lc('' . (shift // '')); $s =~ s/^\s+|\s+$//g; $s }

# The wall for query [q] ({ sort, dir, seed, played, prefix, <facet id> => value or [values] }).
sub libraryView {
	my ($index, $q, $plays, $now, $labelName, $tagsOf) = @_;
	my $sort = $SORTS{ $q->{sort} // '' } ? $q->{sort} : 'album';
	my $desc = ($q->{dir} // 'asc') eq 'desc';
	my $seed = (($q->{seed} // '') =~ /^\s*(-?\d+)/ ? $1 + 0 : 0) || 1;
	my $asList = sub { my $v = shift; return [] unless defined $v; [ grep { length } map { "$_" } (ref $v eq 'ARRAY' ? @$v : ($v)) ] };
	my $defs = facetDefs($now, $labelName, $tagsOf);
	my @picked = grep { @{ $_->[1] } } map { [ $_, $asList->($q->{ $_->{id} }) ] } @$defs;
	my $played = defined $q->{played} ? "$q->{played}" : 'any';
	my $prefix = Plugins::MallardHelper::Search::sortKey(do { my $p = $q->{prefix} // ''; $p =~ s/^\s+|\s+$//g; $p });

	my @list = @{ _shown($index) };
	for my $p (@picked) { my ($d, $sel) = @$p; @list = grep { facetMatch($sel, $d->{values}->($_)) } @list }
	@list = grep { index($_->{sortTitle} // '', $prefix) == 0 || index($_->{sortArtist} // '', $prefix) == 0 } @list if length $prefix;
	if ($played ne 'any') {
		my $months = $played =~ /^\s*(-?\d+)/ ? $1 + 0 : undef;
		my $seen = $played eq 'never' ? playedTitlesSince($plays, 0)
			: playedTitlesSince($plays, $now - ((defined $months && $months > 0) ? $months : 6) * MONTH_MS);
		@list = grep { !$seen->{ _lt($_->{title}) } } @list;
	}
	my $stats = ($sort eq 'plays' || $sort eq 'lastplayed') ? playStats($plays) : undef;
	my $statOf = sub { $stats->{ _lt($_[0]{title}) } || {} };
	my $byTitle = sub { $_[0]{sortTitle} cmp $_[1]{sortTitle} };
	my %cmp = (
		album => sub { $byTitle->(@_) || $_[0]{sortArtist} cmp $_[1]{sortArtist} },
		artist => sub { $_[0]{sortArtist} cmp $_[1]{sortArtist} || $byTitle->(@_) },
		genre => sub { localeCmp(lc($_[0]{genre} // ''), lc($_[1]{genre} // '')) || $byTitle->(@_) },
		year => sub { ($_[0]{year} <=> $_[1]{year}) || $byTitle->(@_) },
		released => sub { (Plugins::MallardHelper::ReleaseDates::sortKey($_[0]) cmp Plugins::MallardHelper::ReleaseDates::sortKey($_[1])) || $byTitle->(@_) },
		added => sub { ($_[0]{addedAt} <=> $_[1]{addedAt}) || $byTitle->(@_) },
		plays => sub { (($statOf->($_[0])->{count} || 0) <=> ($statOf->($_[1])->{count} || 0)) || $byTitle->(@_) },
		lastplayed => sub { (($statOf->($_[0])->{lastTs} || 0) <=> ($statOf->($_[1])->{lastTs} || 0)) || $byTitle->(@_) },
		random => sub { seededRank($_[0]{nTitle} . $_[0]{nArtist}, $seed) <=> seededRank($_[1]{nTitle} . $_[1]{nArtist}, $seed) },
	);
	my $cmp = $cmp{$sort};
	# random and genre: their keys worked out ONCE per album (the rank's UTF-16 walk, the collation key), not inside every
	# comparison of the sort (seconds of Lyrion's one thread a page on a big library); the same order
	if ($sort eq 'random') { my %k = map { ($_ => seededRank($_->{nTitle} . $_->{nArtist}, $seed)) } @list; $cmp = sub { $k{ $_[0] } <=> $k{ $_[1] } } }
	if ($sort eq 'genre') { my %k = map { ($_ => Plugins::MallardHelper::Fold::localeKey(lc($_->{genre} // ''))) } @list; $cmp = sub { $k{ $_[0] } cmp $k{ $_[1] } || $byTitle->(@_) } }
	my @out;
	if ($sort eq 'year' || $sort eq 'added' || $sort eq 'released') {
		my $key = $sort eq 'year' ? 'year' : 'addedAt';
		my $has = $sort eq 'released' ? sub { defined Plugins::MallardHelper::ReleaseDates::sortKey($_[0]) } : sub { defined $_[0]{$key} };
		my @known = sort { $cmp->($a, $b) } grep { $has->($_) } @list;
		@known = reverse @known if $desc;
		@out = (@known, sort { $byTitle->($a, $b) } grep { !$has->($_) } @list);
	} else {
		@out = sort { $cmp->($a, $b) } @list;
		@out = reverse @out if $desc;
	}
	return \@out;
}

# The Focus sheet's lists: counts of the WHOLE library (lib/libraryview.js facets()).
sub facets {
	my ($index, $plays, $now, $labelName, $tagsOf) = @_;
	my $defs = facetDefs($now, $labelName, $tagsOf);
	my @counts = map { {} } @$defs;
	my @order  = map { [] } @$defs;   # first-seen order, as a JavaScript Map keeps it
	my @covered = (0) x @$defs;
	for my $r (@{ _shown($index) }) {
		for my $i (0 .. $#$defs) {
			my $vals = $defs->[$i]{values}->($r);
			$covered[$i]++ if @$vals;
			for my $v (@$vals) { push @{ $order[$i] }, $v unless exists $counts[$i]{$v}; $counts[$i]{$v}++ }
		}
	}
	my @list;
	for my $i (0 .. $#$defs) {
		my $d = $defs->[$i];
		my @rows = map { { value => $_, label => ($d->{labels} ? $d->{labels}->($_) : $_), count => $counts[$i]{$_} } } @{ $order[$i] };
		if ($d->{order}) {
			my %rank; @rank{ @{ $d->{order} } } = (0 .. $#{ $d->{order} });
			@rows = sort { ($rank{ $a->{value} } // 999) <=> ($rank{ $b->{value} } // 999) } @rows;
		}
		elsif (($d->{sort} // '') eq 'numeric-desc') { @rows = sort { $b->{value} <=> $a->{value} } @rows }
		elsif (($d->{sort} // '') eq 'alpha') { @rows = sort { localeCmp($a->{value}, $b->{value}) } @rows }
		else { @rows = sort { $b->{count} <=> $a->{count} || localeCmp($a->{value}, $b->{value}) } @rows }
		@rows = map { { %$_, value => '' . $_->{value} } } @rows;   # a value compared as a number is marked one: JSON would print it so
		my $total = @rows;
		splice @rows, CHIP_MAX if !$d->{all} && @rows > CHIP_MAX;
		push @list, { id => $d->{id}, label => $d->{label}, total_values => 0 + $total, values => \@rows, covered => 0 + $covered[$i] };
	}
	my ($by) = sub { my $id = shift; (grep { $_->{id} eq $id } @list)[0] };
	my $played = playedTitlesSince($plays, 0);
	return {
		total => 0 + @{ _shown($index) }, facets => \@list, hasPlays => (%$played ? \1 : \0),
		dated => $by->('decade')->{covered} || 0, genred => $by->('genre')->{covered} || 0,
		decades => [ map { { value => 0 + ('' . $_->{value}), label => $_->{label}, count => $_->{count} } } @{ $by->('decade')->{values} } ],
		sources => $by->('source')->{values}, genres => $by->('genre')->{values},
	};
}

# The tile the apps draw (index.js albumOut).
sub albumOut {
	my $r = shift;
	# numbers made numbers again: a scalar once used as a hash key or in a string is printed as text by Lyrion's JSON
	my $o = { offset => 0 + $r->{offset}, title => $r->{title} // '', subtitle => $r->{subtitle} // '', image_key => $r->{image_key} || undef,
		source => $r->{source} || undef, qobuz_id => Plugins::MallardHelper::Search::qobuzIdFromExtid($r->{extid}),
		merge_id => $r->{mergeId} || undef, part_count => $r->{partCount} ? 0 + $r->{partCount} : undef };
	$o->{year} = 0 + $r->{year} if $r->{year};   # "Under album tiles" (item 77)
	if ($r->{quality}) { $o->{quality} = $r->{quality}; $o->{hires} = \1 if $r->{hires} }
	$o->{versions} = 0 + $r->{versionCount} if ($r->{versionCount} // 0) > 1;
	return $o;
}

# For the parity test: a page of the wall, and the facets, over [records].
sub _wall {
	my ($records, $q, $plays, $now, $labels, $tags) = @_;
	my $index = { records => $records, shown => [ grep { !defined $_->{versionOf} } @$records ] };
	my $lab = $labels ? sub { $labels->{ $_[0]{offset} } } : undef;
	return [ map { albumOut($_) } @{ libraryView($index, $q, $plays, $now, $lab, _tagsBy($tags)) } ];
}
sub _facets {
	my ($records, $plays, $now, $labels, $tags) = @_;
	my $index = { records => $records, shown => [ grep { !defined $_->{versionOf} } @$records ] };
	return facets($index, $plays, $now, $labels ? sub { $labels->{ $_[0]{offset} } } : undef, _tagsBy($tags));
}
sub _tagsBy { my $t = shift; $t ? sub { $t->{ $_[0]{offset} } || [] } : undef }

1;
