package Plugins::MallardHelper::ApiWrites;

# THE LIBRARY'S OWN CHANGES, SERVED BY LYRION (bug-list item 70, Step 3), in the server's shapes:
#   POST   /mallard/api/album/edit        { offset, title?, artist?, year? }: absent leaves a field, null or "" clears it;
#                                         a merged album's name goes to its merge, never an edit; art_url: a cover chosen
#                                         by hand, past the URL guard, downloaded and kept (ArtStore.pm), 25 s
#   DELETE /mallard/api/album/edit?offset= every override gone (a merge's name back to its primary disc's)
#   POST   /mallard/api/albums/merge      { items: [{ offset } …] } — items[0] the primary
#   DELETE /mallard/api/albums/merge/<id>
#   POST   /mallard/api/album/main        { offset }: that copy becomes its album's main version
# WHILE A SERVER MIRRORS THE STORE (Store.pm mirrored) EVERY ONE IS REFUSED (409, server: true): to the server a write
# here is "changed in Lyrion", and it would take Lyrion's copy and restart. Each write is over the revision it was read
# at, so two writers can't both win; the index is then rebuilt and the answer read from it.

use strict;
use Plugins::MallardHelper::DiscSets;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::Layers;
use Plugins::MallardHelper::Store;
use Plugins::MallardHelper::Writes;
use Plugins::MallardHelper::ArtStore;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::UrlGuard;
use Time::HiRes ();
my $n = 0;

sub posts { ('album/edit' => \&_edit, 'albums/merge' => \&_merge, 'album/main' => \&_main) }
sub deletes { ('album/edit' => \&_unedit) }
sub patterns { (['DELETE', qr{^albums/merge/([^/]+)$}, \&_unmerge]) }

sub _busy {
	my $done = shift;
	return 0 unless Plugins::MallardHelper::Store::mirrored();
	$done->(409, { error => 'The Mallard server keeps your library changes while it runs: make this one there', server => \1 });
	return 1;
}

# The album as the album editor shows it (index.js albumView), from the index rebuilt after a write.
sub albumView {
	my $rec = shift;
	return { offset => 0 + $rec->{offset}, title => $rec->{title}, subtitle => $rec->{subtitle}, year => $rec->{year}, image_key => $rec->{image_key},
		source => $rec->{source}, edited => ($rec->{edited} ? \1 : \0), quality => $rec->{quality} || undef, hires => ($rec->{hires} ? \1 : \0) };
}

# Written: the index is looked at again at once, and [then] answered from it.
sub _rebuilt { my $then = shift; Plugins::MallardHelper::Index::invalidate(); Plugins::MallardHelper::Index::ready($then) }
sub _conflict { $_[0]->(409, { error => 'Your library changed at the same moment: try again' }) }

sub _doc { my ($name, $empty) = @_; my ($d, $rev) = Plugins::MallardHelper::Store::doc($name); (ref $d eq 'HASH' ? $d : $empty, $rev) }
sub _mergeRows { my $d = shift; ref $d eq 'ARRAY' ? $d : ref $d eq 'HASH' && ref $d->{entries} eq 'ARRAY' ? $d->{entries} : [] }
# The merges document with [rows] as its entries, its `refused` (disc sets the owner unmerged, DiscSets.pm) kept.
sub _mergesDoc { my ($d, $rows, $refused) = @_; return +{ entries => $rows, refused => $refused || (ref $d eq 'HASH' && ref $d->{refused} eq 'ARRAY' ? $d->{refused} : []) } }
# A disc set joined by itself, from the index ([ix]), as an owner's merge (renamed: it is the owner's now).
sub _autoMerge {
	my ($ix, $id) = @_;
	my ($a) = grep { $_->{id} eq $id } @{ ($ix && $ix->{autoMerges}) || [] };
	return $a;
}

sub _edit {
	my ($q, $done) = @_;
	return if _busy($done);
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $rec = Plugins::MallardHelper::Writes::isNumber($q->{offset}) ? $ix->{byOffset}{ $q->{offset} } : undef;
		return $done->(404, { error => 'Unknown album offset' }) unless $rec;
		my $origTitle  = $rec->{origTitle}  || $rec->{title};
		my $origArtist = $rec->{origArtist} || $rec->{subtitle};
		# a cover chosen by hand: past the URL guard, downloaded and kept (ArtStore.pm), its key in the edit
		my $url = defined $q->{art_url} && !ref $q->{art_url} ? Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::str($q->{art_url})) : '';
		return _write($ix, $rec, $q, $done, undef) unless length $url;
		my ($answered, $key) = (0, 'mallard-art-' . ++$n);
		my $once = sub { return if $answered++; Slim::Utils::Timers::killTimers($key, \&_late); my ($art, $error) = @_;
			defined $art ? _write($ix, $rec, $q, $done, $art) : $done->(500, { error => $error }) };
		Slim::Utils::Timers::setTimer($key, Time::HiRes::time() + 25, \&_late, sub { $once->(undef, 'source deadline') });
		Plugins::MallardHelper::UrlGuard::check($url, sub {
			my $refused = shift;
			return $once->(undef, $refused) if defined $refused;
			Plugins::MallardHelper::ArtStore::save($origTitle, $origArtist, $url, 'Manual', $once);
		});
	});
}
sub _late { my (undef, $fail) = @_; $fail->() }

# The edit written ([art]: a kept cover's key, undef to leave the cover as it is), then answered from the rebuilt index.
sub _write {
	my ($ix, $rec, $q, $done, $art) = @_;
	{
		my $origTitle  = $rec->{origTitle}  || $rec->{title};
		my $origArtist = $rec->{origArtist} || $rec->{subtitle};
		my $norm = sub { my $v = shift; (!defined $v || "$v" =~ /^\s*$/) ? undef : $v };
		my %fields;
		if ($rec->{mergeId}) {   # a merged album's NAME lives on its merge
			my ($mdoc, $mrev) = Plugins::MallardHelper::Store::doc('album-merges');
			my $rows = _mergeRows($mdoc);
			my ($m) = grep { $_->{id} eq $rec->{mergeId} } @$rows;
			if (!$m && (my $a = _autoMerge($ix, $rec->{mergeId}))) {   # renaming a disc set joined by itself makes it the owner's merge
				$m = { %$a, id => 'm_' . _base36(int(time() * 1000)) . join('', map { (0 .. 9, 'a' .. 'z')[ int(rand(36)) ] } 1 .. 5), at => int(time() * 1000) };
				delete $m->{auto};
				push @$rows, $m;
			}
			if ($m) {
				Plugins::MallardHelper::Writes::renameRow($rows, $m->{id}, exists $q->{title} ? $norm->($q->{title}) : $m->{title}, exists $q->{artist} ? $norm->($q->{artist}) : $m->{artist});
				defined Plugins::MallardHelper::Store::put('album-merges', _mergesDoc($mdoc, $rows), $mrev) or return _conflict($done);
			}
			else { $fields{title} = $norm->($q->{title}) if exists $q->{title}; $fields{artist} = $norm->($q->{artist}) if exists $q->{artist} }
		}
		else { $fields{title} = $norm->($q->{title}) if exists $q->{title}; $fields{artist} = $norm->($q->{artist}) if exists $q->{artist} }
		if (exists $q->{year}) {   # null or "" clears; not a number leaves it
			my $y = $q->{year};
			if (!defined $y || "$y" eq '') { $fields{year} = undef }
			elsif ("$y" =~ /^\s*-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?\s*$/i) { $fields{year} = 0 + $y }
		}
		$fields{art} = $art if defined $art;
		my ($edoc, $erev) = _doc('album-edits', { entries => [] });
		my $r = Plugins::MallardHelper::Writes::setEdit(ref $edoc->{entries} eq 'ARRAY' ? $edoc->{entries} : [], $origTitle, $origArtist, \%fields, int(time() * 1000));
		defined Plugins::MallardHelper::Store::put('album-edits', { %$edoc, entries => $r->{entries} }, $erev) or return _conflict($done);
		my ($offset, $merged) = ($rec->{offset}, $rec->{mergeId});
		_rebuilt(sub {
			my $now = shift->{byOffset}{$offset} or return $done->(404, { error => 'Unknown album offset' });
			my $view = albumView($now);
			$view->{edited} = \1 if $merged;   # as the server answers: a renamed merge reads as edited
			$done->(200, { album => $view });
		});
	}
}

sub _unedit {
	my ($q, $done) = @_;
	return if _busy($done);
	my $o = ref $q->{offset} ? $q->{offset}[0] : $q->{offset};
	my ($offset) = ('' . ($o // '')) =~ /^\s*([-+]?\d+)/;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $rec = defined $offset ? $ix->{byOffset}{ 0 + $offset } : undef;
		return $done->(404, { error => 'Unknown album offset' }) unless $rec;
		my ($edoc, $erev) = _doc('album-edits', { entries => [] });
		my $entries = ref $edoc->{entries} eq 'ARRAY' ? $edoc->{entries} : [];
		my $left = Plugins::MallardHelper::Writes::removeEdit($entries, $rec->{origTitle} || $rec->{title}, $rec->{origArtist} || $rec->{subtitle});
		if (@$left != @$entries) { defined Plugins::MallardHelper::Store::put('album-edits', { %$edoc, entries => $left }, $erev) or return _conflict($done) }
		if ($rec->{mergeId}) {   # the merge's name back to its primary disc's
			my ($mdoc, $mrev) = Plugins::MallardHelper::Store::doc('album-merges');
			my $rows = _mergeRows($mdoc);
			if (${ Plugins::MallardHelper::Writes::renameRow($rows, $rec->{mergeId}, undef, undef)->{ok} }) {
				defined Plugins::MallardHelper::Store::put('album-merges', _mergesDoc($mdoc, $rows), $mrev) or return _conflict($done);
			}
		}
		my $at = $rec->{offset};
		_rebuilt(sub { my $now = shift->{byOffset}{$at}; $now ? $done->(200, { album => albumView($now) }) : $done->(404, { error => 'Unknown album offset' }) });
	});
}

sub _merge {
	my ($q, $done) = @_;
	my $items = $q->{items};
	return $done->(400, { error => 'Pick at least two albums to merge' }) unless ref $items eq 'ARRAY' && @$items >= 2;
	return if _busy($done);
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my ($mdoc, $mrev) = Plugins::MallardHelper::Store::doc('album-merges');
		my $rows = _mergeRows($mdoc);
		my $res = Plugins::MallardHelper::Writes::resolveItems($ix, [ @$rows, @{ $ix->{autoMerges} || [] } ], $items);   # a disc set picked brings its discs
		my $id = 'm_' . _base36(int(time() * 1000)) . join('', map { (0 .. 9, 'a' .. 'z')[ int(rand(36)) ] } 1 .. 5);
		my $r = Plugins::MallardHelper::Writes::mergeRows($rows, $res->{items}, { title => $res->{title}, artist => $res->{artist} }, int(time() * 1000), $id);
		return $done->(400, { ok => \0, error => $r->{error} }) unless ${ $r->{ok} };
		defined Plugins::MallardHelper::Store::put('album-merges', _mergesDoc($mdoc, $r->{rows}), $mrev) or return _conflict($done);
		_rebuilt(sub { $done->(200, { ok => \1, merge => $r->{merge} }) });
	});
}

sub _unmerge {
	my ($q, $done, $id) = @_;
	return if _busy($done);
	my ($mdoc, $mrev) = Plugins::MallardHelper::Store::doc('album-merges');
	my $rows = _mergeRows($mdoc);
	if ($id =~ /^auto:(.+)$/s) {   # a disc set joined by itself: refused for good (DiscSets.pm)
		my $set = $1;
		return $done->(404, { ok => \0, error => 'Unknown merge' }) unless _autoMerge(Plugins::MallardHelper::Index::current(), $id);
		my %had; my @refused = grep { !$had{$_}++ } (@{ _mergesDoc($mdoc, [])->{refused} }, $set);
		defined Plugins::MallardHelper::Store::put('album-merges', _mergesDoc($mdoc, $rows, \@refused), $mrev) or return _conflict($done);
		return _rebuilt(sub { $done->(200, { ok => \1 }) });
	}
	my @next = grep { ($_->{id} // '') ne $id } @$rows;
	return $done->(404, { ok => \0, error => 'Unknown merge' }) if @next == @$rows;
	# the disc sets that merge makes are refused too, or they would join again by themselves (albummerges.js setsOf)
	my ($gone) = grep { ($_->{id} // '') eq $id } @$rows;
	my @as = map { +{ title => $_->{origTitle} || $_->{title}, subtitle => $_->{origArtist} || $_->{artist}, id => $_->{id} } } @{ $gone->{parts} || [] };
	my %had; my @refused = grep { !$had{$_}++ } (@{ _mergesDoc($mdoc, [])->{refused} }, map { substr($_->{id}, 5) } @{ Plugins::MallardHelper::DiscSets::discSets(\@as, {}, []) });
	defined Plugins::MallardHelper::Store::put('album-merges', _mergesDoc($mdoc, \@next, \@refused), $mrev) or return _conflict($done);
	_rebuilt(sub { $done->(200, { ok => \1 }) });
}

sub _main {
	my ($q, $done) = @_;
	return if _busy($done);
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my ($o) = ('' . ($q->{offset} // '')) =~ /^\s*(-?\d+(?:\.\d+)?)\s*$/;
		my $rec = defined $o ? $ix->{byOffset}{ 0 + $o } : undef;
		return $done->(404, { error => "That album isn't in the library any more" }) unless $rec;
		return $done->(409, { error => 'That album has no other versions' }) if @{ Plugins::MallardHelper::Layers::copies($ix, $rec) } < 2;
		my ($vdoc, $vrev) = _doc('album-versions', {});
		my %mains = %{ ref $vdoc->{mains} eq 'HASH' ? $vdoc->{mains} : {} };
		$mains{ Plugins::MallardHelper::Layers::groupKey($rec) } = Plugins::MallardHelper::Layers::copyKey($rec);
		defined Plugins::MallardHelper::Store::put('album-versions', { %$vdoc, mains => \%mains }, $vrev) or return _conflict($done);
		my $at = 0 + $rec->{offset};
		_rebuilt(sub { $done->(200, { ok => \1, main => $at }) });
	});
}

sub _base36 { my $n = shift; my $s = ''; do { $s = (0 .. 9, 'a' .. 'z')[ $n % 36 ] . $s; $n = int($n / 36) } while $n; $s }

1;
