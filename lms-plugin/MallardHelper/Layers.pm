package Plugins::MallardHelper::Layers;

# THE OWNER'S LAYERS OVER LYRION'S ALBUMS, IN THE PLUGIN (bug-list item 70, Step 3): ports of the server's album merges
# (lib/albummerges.js apply: the discs LMS splits, one album, with every part's id in the owner's order, and the
# rescan repair that may only move an ARTIST, never a title, and never guesses) and album versions
# (lib/albumversions.js: Mandarin's grouping, the main copy, index.shown). Pure: the merges and the chosen mains come
# from the plugin's store; what a merge repair learns is RETURNED for the caller to write back. lib/plugin-parity.test.js
# runs both copies over one table. Change one, change both.

use strict;
use utf8;
use Plugins::MallardHelper::JS;
use Scalar::Util qw(refaddr);
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::Albums;
use Plugins::MallardHelper::Favourites;

sub norm { Plugins::MallardHelper::Search::normalize(@_) }

my $WS = $Plugins::MallardHelper::JS::WS;
my $DISC_SUFFIX = qr/[$Plugins::MallardHelper::JS::WSC\-–—]*[\(\[\{]?$WS*(?:disc|disk|cd|volume|vol\.?)$WS*\.?$WS*[0-9]+$WS*[\)\]\}]?$WS*$/i;
sub stripDiscSuffix {
	my $t = shift // '';
	$t =~ s/^\s+|\s+$//g;
	(my $out = $t) =~ s/$DISC_SUFFIX//;
	$out =~ s/[\s,;:\-–—]+$//; $out =~ s/^\s+|\s+$//g;
	return length $out ? $out : $t;
}

sub partKey { my ($t, $a) = @_; my $n = norm($t); return undef unless length $n; return $n . '|' . norm($a) }

sub rowKeys {
	my $row = shift;
	return { cur => partKey($row->{title}, $row->{subtitle}),
		orig => partKey($row->{origTitle} || $row->{title}, $row->{origArtist} || $row->{subtitle}) };
}

# [rows] collapsed by [merges] ({ entries: [...] } as the store keeps them, or the list); returns [out, repairs].
sub applyMerges {
	my ($rows, $merges) = @_;
	$merges = $merges->{entries} if ref $merges eq 'HASH';
	my @merges = grep { $_ && $_->{id} && ref $_->{parts} eq 'ARRAY' && @{ $_->{parts} } >= 2 } @{ $merges || [] };
	return [ $rows, [] ] unless @merges;

	my (%keyToMerge);
	for my $m (@merges) { $keyToMerge{$_->{key}} = $m for @{ $m->{parts} } }
	my $matchOf = sub {
		my $k = rowKeys(shift);
		return { key => $k->{orig}, merge => $keyToMerge{$k->{orig}} } if defined $k->{orig} && $keyToMerge{$k->{orig}};
		return { key => $k->{cur},  merge => $keyToMerge{$k->{cur}} }  if defined $k->{cur}  && $keyToMerge{$k->{cur}};
		return undef;
	};
	my %byId;
	for my $row (@$rows) { $byId{"$row->{id}"} = $row if defined $row->{id} }
	my %titleIndex;
	for my $row (@$rows) {
		my %seen;
		for my $t (norm($row->{title}), norm($row->{origTitle} || $row->{title})) {
			next if !length $t || $seen{$t}++;
			push @{ $titleIndex{$t} }, $row;
		}
	}
	my (%buckets, @bucketOrder, %rowMatch);
	my $claim = sub {
		my ($row, $hit) = @_;
		$rowMatch{refaddr $row} = $hit;
		my $b = $buckets{$hit->{merge}{id}};
		if (!$b) { $b = $buckets{$hit->{merge}{id}} = { merge => $hit->{merge}, byKey => {} }; push @bucketOrder, $hit->{merge}{id} }
		push @{ $b->{byKey}{$hit->{key}} }, $row;
	};
	for my $row (@$rows) { my $hit = $matchOf->($row); $claim->($row, $hit) if $hit }

	my @repairs;
	for my $m (@merges) {
		my $b = $buckets{$m->{id}};
		my @missing = grep { !($b && $b->{byKey}{$_->{key}}) } @{ $m->{parts} };
		next unless @missing;
		my $titleOf = sub { my $o = shift; norm(($o && ($o->{origTitle} || $o->{title})) || '') };
		my $anyStrong = grep { $b && $b->{byKey}{$_->{key}} } @{ $m->{parts} };
		my (%cand, $candCount);
		for my $p (@missing) {
			my $row = defined $p->{id} ? $byId{"$p->{id}"} : undef;
			$row = undef if $row && ($rowMatch{refaddr $row} || $titleOf->($row) ne $titleOf->($p));
			if (!$row) {
				my @hits = grep { !$rowMatch{refaddr $_} } @{ $titleIndex{ $titleOf->($p) } || [] };
				$row = $hits[0] if @hits == 1;
			}
			if ($row) { $cand{refaddr $p} = $row; $candCount++ }
		}
		my $wholeSet = ($candCount || 0) == @{ $m->{parts} };
		for my $p (@missing) {
			my $row = $cand{refaddr $p} or next;
			my $artistMoved = norm($row->{origArtist} || $row->{subtitle}) ne norm($p->{origArtist} || $p->{artist});
			next if $artistMoved && !$anyStrong && !$wholeSet;
			$claim->($row, { key => $p->{key}, merge => $m });
			my $nk = partKey($row->{origTitle} || $row->{title}, $row->{origArtist} || $row->{subtitle});
			push @repairs, { mergeId => $m->{id}, oldKey => $p->{key}, key => $nk // $p->{key},
				origTitle => $row->{origTitle} || $row->{title}, origArtist => $row->{origArtist} || $row->{subtitle},
				id => defined $row->{id} ? "$row->{id}" : undef };
		}
	}
	return [ $rows, \@repairs ] unless @bucketOrder;

	my %primary;
	for my $id (@bucketOrder) {
		my $b = $buckets{$id};
		for my $p (@{ $b->{merge}{parts} }) { my $l = $b->{byKey}{$p->{key}}; if ($l && @$l) { $primary{$id} = $l->[0]; last } }
	}
	my @out;
	for my $row (@$rows) {
		my $hit = $rowMatch{refaddr $row};
		if (!$hit) { push @out, $row; next }
		my $m = $hit->{merge};
		my $b = $buckets{$m->{id}};
		next if !$b || !$primary{$m->{id}} || refaddr($primary{$m->{id}}) != refaddr($row);
		my @ordered = map { @{ $b->{byKey}{$_->{key}} || [] } } @{ $m->{parts} };
		push @out, { %$row, title => $m->{title} || $row->{title}, subtitle => $m->{artist} || $row->{subtitle},
			origTitle => $row->{origTitle} || $row->{title}, origArtist => $row->{origArtist} || $row->{subtitle},
			mergeId => $m->{id}, partIds => [ map { "$_->{id}" } @ordered ], partCount => 0 + @ordered };
	}
	return [ \@out, \@repairs ];
}

# The repairs [applyMerges] returned, written into [merges] (the store's document): parts re-keyed to what the library
# says now, never two parts onto one key. Returns how many changed.
sub healParts {
	my ($merges, $repairs) = @_;
	my $rows = ref $merges eq 'HASH' ? $merges->{entries} : $merges;
	my $changed = 0;
	for my $r (@{ $repairs || [] }) {
		my ($rec) = grep { $_->{id} eq $r->{mergeId} } @{ $rows || [] } or next;
		my ($p) = grep { $_->{key} eq $r->{oldKey} } @{ $rec->{parts} } or next;
		next if $r->{key} ne $p->{key} && grep { refaddr($_) != refaddr($p) && $_->{key} eq $r->{key} } @{ $rec->{parts} };
		$p->{key} = $r->{key}; $p->{origTitle} = $r->{origTitle}; $p->{origArtist} = $r->{origArtist};
		$p->{id} = $r->{id} if $r->{id};
		$changed++;
	}
	return $changed;
}

# ---- versions (lib/albumversions.js) ---------------------------------------------------------------------------------
my $LOSSY = qr/^(?:mp3|aac|ogg|vorbis|opus|wma|m4a|mp4|mpc)$/i;
sub _titleOf  { my $r = shift; '' . ($r->{origTitle} || $r->{title} || '') }
sub _artistOf { my $r = shift; '' . ($r->{origArtist} || $r->{subtitle} || '') }
# A title with its edition words off, folded; one with no a-z/0-9 keeps its own (albumversions.js titleKey, item 112).
sub _titleKey { my $b = Plugins::MallardHelper::Albums::baseOf(_titleOf(shift))->{base}; my $n = norm($b); length $n ? $n : Plugins::MallardHelper::Favourites::symFold($b) }
sub groupKey  { my $r = shift; Plugins::MallardHelper::Search::artistKey(_artistOf($r)) . '|' . _titleKey($r) }
sub copyKey   { my $r = shift; $r->{extid} ? "$r->{extid}" : 'local|' . norm(_titleOf($r)) . '||' . norm(_artistOf($r)) . '|' . (($r->{origYear} || $r->{year} || 0) + 0 || '') }
sub _edition  { length Plugins::MallardHelper::Albums::baseOf(_titleOf(shift))->{edition} }
sub _compilation { my $r = shift; ref $r->{kinds} eq 'ARRAY' && grep { $_ eq 'compilation' } @{ $r->{kinds} } }
# A title one artist can give several records (albumversions.js ambiguous): their own name, or a generic one.
sub _ambiguous {
	my $r = shift;
	my $t = _titleKey($r);
	return $Plugins::MallardHelper::Albums::GENERIC{$t} || Plugins::MallardHelper::Search::artistKey($t) eq Plugins::MallardHelper::Search::artistKey(_artistOf($r));
}
# Its MusicBrainz release group, where known (ReleaseDates.pm: one group is one album, two are two; item 121, Mandarin's).
sub _group { my $r = shift; defined $r->{mbGroup} && length $r->{mbGroup} ? '' . $r->{mbGroup} : '' }
sub _joins {
	my ($a, $b) = @_;
	my ($ga, $gb) = (_group($a), _group($b));
	return $ga eq $gb ? 1 : 0 if length $ga && length $gb;
	my ($ya, $yb) = (($a->{year} || 0) + 0, ($b->{year} || 0) + 0);
	return (($ya == $yb || !$ya || !$yb) && !$Plugins::MallardHelper::Albums::GENERIC{ _titleKey($a) }) ? 1 : 0 if _compilation($a) || _compilation($b);   # a compilation's copies only
	return $ya == $yb || _edition($a) || _edition($b) || (($a->{source} || '') ne ($b->{source} || '') && $ya && $yb && abs($ya - $yb) <= 1) || !_ambiguous($a);
}
sub _lossless { my $r = shift; $r->{fmtType} ? ("$r->{fmtType}" !~ $LOSSY) : $r->{quality} ? ("$r->{quality}" !~ /kbps|mp3|aac|ogg|opus/i) : 0 }
sub _better {   # how good a copy is, best first
	my ($a, $b) = @_;
	return (_lossless($b) ? 1 : 0) - (_lossless($a) ? 1 : 0) || ($b->{fmtRate} || 0) - ($a->{fmtRate} || 0) || ($b->{fmtBits} || 0) - ($a->{fmtBits} || 0)
		|| ($b->{source} ? 0 : 1) - ($a->{source} ? 0 : 1) || ($b->{year} || 0) - ($a->{year} || 0) || ($b->{addedAt} || 0) - ($a->{addedAt} || 0) || $a->{offset} - $b->{offset};
}

# Group [index]'s records (versionOf on the copies, versionCount on the main) and set index.shown; [chosen] is the
# store's { mains: { groupKey => copyKey } }.
sub applyVersions {
	my ($index, $chosen) = @_;
	$chosen = ($chosen && $chosen->{mains}) || {};
	my (%byKey, @keys);
	for my $r (@{ $index->{records} }) {
		delete $r->{versionOf}; delete $r->{versionCount};
		next if _artistOf($r) !~ /\S/;
		my $k = groupKey($r);
		next unless length((split /\|/, $k, 2)[1] // '');
		push @keys, $k unless $byKey{$k};
		push @{ $byKey{$k} }, $r;
	}
	for my $k (@keys) {
		my $list = $byKey{$k};
		next if @$list < 2;
		my @parent = (0 .. $#$list);
		my $find; $find = sub { my $i = shift; while ($parent[$i] != $i) { $i = $parent[$i] = $parent[$parent[$i]] } $i };
		my @plain = grep { !_edition($list->[$_]) || _compilation($list->[$_]) } 0 .. $#$list;
		my @eds   = grep {  _edition($list->[$_]) && !_compilation($list->[$_]) } 0 .. $#$list;
		for my $i (0 .. $#$list) { for my $j ($i + 1 .. $#$list) { my $g = _group($list->[$i]); $parent[$find->($i)] = $find->($j) if length $g && $g eq _group($list->[$j]) } }   # one release group
		for my $i (@plain) { for my $j (@plain) { $parent[$find->($i)] = $find->($j) if $i < $j && _joins($list->[$i], $list->[$j]) } }
		my %albums = map { $find->($_) => 1 } @plain;
		my $clash = sub {   # whether [i] and the album [to] is in name different release groups
			my ($i, $to) = @_;
			my $g = _group($list->[$i]);
			return 0 unless length $g;
			for my $j (0 .. $#$list) { my $h = _group($list->[$j]); return 1 if $find->($j) == $find->($to) && length $h && $h ne $g }
			return 0;
		};
		if (keys(%albums) <= 1) { for my $i (@eds) { my $to = @plain ? $plain[0] : $eds[0]; $parent[$find->($i)] = $find->($to) unless $clash->($i, $to) } }
		my (%sets, @setOrder);
		for my $i (0 .. $#$list) { my $s = $find->($i); push @setOrder, $s unless $sets{$s}; push @{ $sets{$s} }, $list->[$i] }
		for my $s (@setOrder) {
			my $set = $sets{$s};
			next if @$set < 2;
			my ($main) = grep { ($chosen->{$k} // '') eq copyKey($_) } @$set;
			($main) = sort { _better($a, $b) } @$set unless $main;
			for my $r (@$set) { $r->{versionOf} = $main->{offset} unless refaddr($r) == refaddr($main) }
			$main->{versionCount} = 0 + @$set;
		}
	}
	$index->{shown} = [ grep { !defined $_->{versionOf} } @{ $index->{records} } ];
	return $index;
}

# The copies grouped with [rec] (itself included), the main first; [rec] alone when it has none.
sub copies {
	my ($index, $rec) = @_;
	my $main = defined $rec->{versionOf} ? $index->{byOffset}{$rec->{versionOf}} : $rec;
	return [ $rec ] unless $main && $main->{versionCount};
	return [ $main, grep { defined $_->{versionOf} && $_->{versionOf} == $main->{offset} } @{ $index->{records} } ];
}

# For the parity test: rows collapsed; records grouped (what each says of its versions, and the shown offsets).
sub _mergeRows { my ($rows, $merges) = @_; my $r = applyMerges($rows, $merges); return { out => $r->[0], repairs => $r->[1] } }
sub _mergeAndHeal { my ($rows, $merges) = @_; my $r = applyMerges($rows, $merges); healParts($merges, $r->[1]); return { out => $r->[0], merges => $merges } }
sub _versionsOf {
	my ($records, $chosen) = @_;
	my $index = { records => $records, byOffset => { map { $_->{offset} => $_ } @$records } };
	applyVersions($index, $chosen);
	return { shown => [ map { $_->{offset} } @{ $index->{shown} } ], marks => [ map { [ $_->{offset}, $_->{versionOf}, $_->{versionCount} ] } @$records ],
		copies => [ map { [ map { $_->{offset} } @{ copies($index, $_) } ] } @$records ] };
}

1;
