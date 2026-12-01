package Plugins::MallardHelper::Labels;

# RECORD LABELS, IN THE PLUGIN (bug-list item 70, Step 5; owner: from Lyrion first, then MusicBrainz and iTunes — Music &
# Artist Information has none): lib/labels.js's rules — what isn't a label (a management or booking credit), a label's
# GROUP key (its company and country words off, letters and digits only: "Blue Note Records" and "Blue Note" are one),
# its display name — and its index: each album's label (the owner's override first, then the labels found, the store's
# labels-cache, which a server mirrors), grouped, a merged label redirected to its target. Plus lib/homepicks.js's
# isoWeekKey for the label of the week. lib/plugin-parity-apps.test.js holds the rules to the server's.

use strict;
use utf8;
use POSIX ();
use Time::Local ();
use Plugins::MallardHelper::Fold;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Search;

my $WS = $Plugins::MallardHelper::JS::WS;
my $W = $Plugins::MallardHelper::JS::W;
my $NON_LABEL = qr/(?<![$W])(?:management|agency|agencies|booking|touring|representation|ministry|foundation|fund)(?![$W])/i;
my $SUFFIX = qr/$WS+(?:Records?|Recordings?|Music|Label|Labels|Group|Entertainment|Productions?|Publishing|Inc\.?|Ltd\.?|LLC|GmbH|S\.A\.?|s\.r\.l\.?|Verlag|Editions?|Edition)\.?$WS*\z/i;
my $COUNTRY = qr/$WS+(?:United$WS+States|United$WS+Kingdom|New$WS+Zealand|South$WS+Africa|Latin$WS+America|North$WS+America|Group$WS+International|US|USA|UK|America|Canada|France|Germany|Belgium|Russia|Australia|Japan|Italy|Spain|Netherlands|Holland|Ireland|Sweden|Norway|Denmark|Finland|Poland|Brazil|Mexico|Argentina|Chile|China|Korea|India|Portugal|Switzerland|Austria|Romania|Greece|Hungary|Turkey|International|Classics?|Cooperative|Global|Worldwide|Latino|Nordic|Iberian|Benelux|Scandinavia|Asia|Europe|Africa|Pacific|APAC)(?![$W])$WS*\z/i;

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _trim { Plugins::MallardHelper::JS::trim(shift) }

sub isLikelyNotALabel { my $n = shift; !_t($n) || Plugins::MallardHelper::JS::str($n) =~ $NON_LABEL ? 1 : 0 }

# The strip sequence both forms share (lib/labels.js labelGroupKey / canonicalLabelName).
sub _strip {
	my $s = _trim(Plugins::MallardHelper::JS::str(shift));
	for my $re ($COUNTRY, $SUFFIX, $SUFFIX, $COUNTRY) {
		$s =~ s/[,;:]+\z//; $s = _trim($s);
		$s =~ s/$re//; $s = _trim($s);
	}
	return $s;
}
sub groupKey { my $n = shift; return '' unless _t($n); (my $s = lc _strip($n)) =~ s/[^a-z0-9]//g; $s }
sub canonicalName { my $n = shift; _t($n) ? _strip($n) : $n }

# ISO week, "2026-W5" (no zero): the LOCAL date of [time], the arithmetic in UTC.
sub isoWeekKey {
	my $time = @_ ? shift : time();
	my ($d, $m, $y) = (localtime $time)[3, 4, 5];
	my $t = Time::Local::timegm(0, 0, 0, $d, $m, $y + 1900);
	my $dow = (gmtime $t)[6] || 7;
	$t += (4 - $dow) * 86400;   # Thursday sets the week-year
	my $wy = (gmtime $t)[5] + 1900;
	my $start = Time::Local::timegm(0, 0, 0, 1, 0, $wy);
	return $wy . '-W' . POSIX::ceil((($t - $start) / 86400 + 1) / 7);
}

sub albumKey { my ($title, $subtitle) = @_; (Plugins::MallardHelper::Search::normalize($title // '') // '') . '||' . (Plugins::MallardHelper::Search::normalize($subtitle // '') // '') }

# The store's documents as the server reads its files: { names: key → label, overrides: key → label, merges: [[source, { targetKey, targetDisplay, sourceDisplay }]…] }.
sub sources {
	my ($names, $override, $merges) = @_;
	my (%n, %o, @m);
	for my $e (@{ ref $names eq 'HASH' && ref $names->{entries} eq 'ARRAY' ? $names->{entries} : [] }) {
		next unless ref $e eq 'HASH' && _t($e->{key}) && _t($e->{label}) && !isLikelyNotALabel($e->{label});
		$n{ $e->{key} } = $e->{label};
	}
	for my $e (@{ ref $override eq 'ARRAY' ? $override : ref $override eq 'HASH' && ref $override->{albums} eq 'ARRAY' ? $override->{albums} : [] }) {
		next unless ref $e eq 'HASH' && _t($e->{label});
		$o{ albumKey(_t($e->{title}) ? $e->{title} : '', _t($e->{artist}) ? $e->{artist} : '') } = $e->{label};
	}
	my %seen;
	for my $e (@{ ref $merges eq 'HASH' && ref $merges->{entries} eq 'ARRAY' ? $merges->{entries} : [] }) {
		next unless ref $e eq 'HASH' && _t($e->{sourceKey}) && _t($e->{targetKey});
		my $m = { targetKey => $e->{targetKey}, targetDisplay => _t($e->{targetDisplay}) ? $e->{targetDisplay} : $e->{targetKey}, sourceDisplay => _t($e->{sourceDisplay}) ? $e->{sourceDisplay} : $e->{sourceKey} };
		if (exists $seen{ $e->{sourceKey} }) { $m[ $seen{ $e->{sourceKey} } ][1] = $m } else { $seen{ $e->{sourceKey} } = @m; push @m, [ $e->{sourceKey}, $m ] }   # a Map: set again keeps its place
	}
	return { names => \%n, overrides => \%o, merges => \@m };
}

# The store's labels-merges after merging items [target, ...sources] (lib/labelmerges.js mergeInto over the server's Map):
# (doc) or (undef, error). The source keys already merged keep their place, as a Map's set does.
sub mergeDoc {
	my ($doc, $items) = @_;
	return (undef, 'Need at least 2 labels') unless ref $items eq 'ARRAY' && @$items >= 2;
	my ($target, @from) = @$items;
	return (undef, 'Invalid target') unless ref $target eq 'HASH' && _t($target->{key}) && _t($target->{display});
	my $m = sources(undef, undef, $doc)->{merges};
	my %at = map { ($m->[$_][0] => $_) } 0 .. $#$m;
	for my $f (@from) {
		next unless ref $f eq 'HASH' && _t($f->{key});
		my $k = Plugins::MallardHelper::JS::str($f->{key});
		next if $k eq Plugins::MallardHelper::JS::str($target->{key});
		my $e = { targetKey => $target->{key}, targetDisplay => $target->{display}, sourceDisplay => _t($f->{display}) ? $f->{display} : $f->{key} };
		if (exists $at{$k}) { $m->[ $at{$k} ][1] = $e } else { $at{$k} = 0 + @$m; push @$m, [ $k, $e ] }
	}
	return (_mergesDoc($m));
}

# The store's labels-merges without [key] (the server's unmerge).
sub unmergeDoc { my ($doc, $key) = @_; my $k = Plugins::MallardHelper::JS::str($key); _mergesDoc([ grep { $_->[0] ne $k } @{ sources(undef, undef, $doc)->{merges} } ]) }
sub _mergesDoc { { entries => [ map { +{ sourceKey => $_->[0], sourceDisplay => $_->[1]{sourceDisplay}, targetKey => $_->[1]{targetKey}, targetDisplay => $_->[1]{targetDisplay} } } @{ shift() } ] } }

# An album's label: the override, else the one found; undef.
sub forAlbum { my ($src, $title, $subtitle) = @_; my $k = albumKey($title, $subtitle); $src->{overrides}{$k} // $src->{names}{$k} }

# The label index over [albums] (the shown records, in order): { order: [groupKey…], map: groupKey → { display, image_key, albums } }.
sub build {
	my ($src, $albums) = @_;
	my %merge = map { ($_->[0] => $_->[1]) } @{ $src->{merges} };
	my (%map, @order);
	for my $al (@$albums) {
		my $k = albumKey($al->{title}, $al->{subtitle});
		my $name = $src->{overrides}{$k};
		unless (defined $name && length $name) { $name = $src->{names}{$k}; next if !_t($name) || isLikelyNotALabel($name) }
		my $gk = groupKey($name);
		next unless length $gk;
		my $display = canonicalName($name);
		if (my $m = $merge{$gk}) { $gk = $m->{targetKey}; $display = $m->{targetDisplay} }
		my $e = $map{$gk};
		unless ($e) { $e = $map{$gk} = { display => $display, image_key => $al->{image_key} || undef, albums => [], seen => {} }; push @order, $gk }
		$e->{image_key} = $al->{image_key} if !$e->{image_key} && $al->{image_key};
		next if $e->{seen}{ $al->{offset} }++;
		push @{ $e->{albums} }, { offset => 0 + $al->{offset}, title => $al->{title}, subtitle => $al->{subtitle}, image_key => $al->{image_key}, source => $al->{source} || undef };
	}
	return { order => \@order, map => \%map };
}

sub _plural { my $n = shift; "$n album" . ($n == 1 ? '' : 's') }

# The Labels screen's list (lib/labels.js listLabels): sorted by name, base letters (stable).
sub list {
	my ($ix, $src) = @_;
	my %from;
	push @{ $from{ $_->[1]{targetKey} } }, { key => $_->[0], display => $_->[1]{sourceDisplay} } for @{ $src->{merges} };
	my @out = map { my $e = $ix->{map}{$_}; my $n = 0 + @{ $e->{albums} };
		+{ key => $_, title => $e->{display}, subtitle => _plural($n), albumCount => $n, image_key => $e->{image_key} || undef, logo_url => undef, mergedFrom => $from{$_} || [] } } @{ $ix->{order} };
	return [ sort { Plugins::MallardHelper::Fold::cmpBase($a->{title}, $b->{title}) } @out ];
}

# One label's albums (lib/labels.js labelAlbums): by title (base letters), or shuffled.
sub albums {
	my ($ix, $name, $order, $src) = @_;
	my $ord = defined $order && !ref $order && $order eq 'random' ? 'random' : 'alpha';
	# the name it is LISTED under: its own key, a merged source's target, or a label shown under that name (a merge's)
	my $gk = groupKey($name);
	my $e = $ix->{map}{$gk};
	if (!$e && $src) { my ($m) = grep { $_->[0] eq $gk } @{ $src->{merges} }; if ($m) { $gk = $m->[1]{targetKey}; $e = $ix->{map}{$gk} } }
	if (!$e) { for my $k (@{ $ix->{order} }) { if (groupKey($ix->{map}{$k}{display}) eq $gk) { ($gk, $e) = ($k, $ix->{map}{$k}); last } } }
	return { albums => [], total => 0, label => $name, order => $ord, groupKey => $gk, logo_url => undef, scanning => \0 } unless $e;
	my @a = @{ $e->{albums} };
	if ($ord eq 'random') { for (my $i = $#a; $i > 0; $i--) { my $j = int rand($i + 1); @a[$i, $j] = @a[$j, $i] } }
	else { @a = sort { Plugins::MallardHelper::Fold::cmpBase($a->{title} // '', $b->{title} // '') } @a }
	return { albums => \@a, total => 0 + @a, label => $name, order => $ord, groupKey => $gk, logo_url => undef };
}

# Labels matching a search (lib/labels.js searchLabels): [nq] already normalised; those it starts first, then the fuller.
sub search {
	my ($ix, $nq) = @_;
	return [] unless length($nq // '') && @{ $ix->{order} };
	my @out;
	for my $gk (@{ $ix->{order} }) {
		my $e = $ix->{map}{$gk};
		next unless _t($e->{display});
		my $norm = Plugins::MallardHelper::Search::normalize($e->{display}) // '';
		next if index($norm, $nq) < 0;
		push @out, { display => $e->{display}, albumCount => 0 + @{ $e->{albums} }, logo_url => undef, _p => (index($norm, $nq) == 0 ? 0 : 1) };
	}
	@out = sort { $a->{_p} <=> $b->{_p} || $b->{albumCount} <=> $a->{albumCount} } @out;
	splice @out, 10 if @out > 10;
	delete $_->{_p} for @out;
	return \@out;
}

# The label of the week's candidates: those with [min]+ albums, keys sorted.
sub weekCandidates { my ($ix, $min) = @_; $min //= 6; [ sort grep { @{ $ix->{map}{$_}{albums} } >= $min } @{ $ix->{order} } ] }

# For the parity test.
sub _build { my ($names, $override, $merges, $albums) = @_; my $src = sources($names, $override, $merges); my $ix = build($src, $albums);
	{ list => list($ix, $src), alpha => [ map { albums($ix, $_, 'alpha', $src) } (map { $_->{title} } @{ list($ix, $src) }), (map { $_->[1]{sourceDisplay} } @{ $src->{merges} }) ], week => weekCandidates($ix, 2),
	  search => [ map { search($ix, Plugins::MallardHelper::Search::normalize($_) // '') } qw(blue warp a r) ], for => [ map { forAlbum($src, @$_) } map { [ $_->{title}, $_->{subtitle} ] } @$albums ] } }

sub _merge { my ($d, $e) = mergeDoc(@_); [$d, $e] }   # for the parity test: both answers

sub _none { my $r = albums({ order => [], map => {} }, shift, undef); $r->{scanning} = \0; $r }

1;
