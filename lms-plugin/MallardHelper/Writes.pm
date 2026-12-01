package Plugins::MallardHelper::Writes;

# THE LIBRARY'S OWN CHANGES, IN THE PLUGIN (bug-list item 70, Step 3): ports of lib/albumedits.js setEdit / removeEdit
# (an owner's edit, keyed on the ORIGINAL Lyrion title+artist) and lib/albummerges.js mergeRows / renameRow /
# resolveItems (a merge keys each part on its original name; a merged album's name lives on the merge). Pure: they take
# the stored document and answer the new one. lib/plugin-parity.test.js holds them to the server's. Change one, change both.

use strict;
use B ();
use Plugins::MallardHelper::Albums;
use Plugins::MallardHelper::Layers;

use constant MAX_MERGES => 2000;

# A JSON NUMBER (JavaScript's Number.isFinite on a parsed body): numeric, and never a string that looks like one.
sub isNumber {
	my $v = shift;
	return 0 if !defined $v || ref $v;
	my $f = B::svref_2object(\$v)->FLAGS;
	return 0 if $f & B::SVf_POK() && !($f & (B::SVf_IOK() | B::SVf_NOK()));
	return ($f & (B::SVf_IOK() | B::SVf_NOK())) && $v == $v && $v != 9**9**9 && $v != -9**9**9 ? 1 : 0;
}

# An edit set over the stored entries ([key, entry] pairs): a field ABSENT is left alone, undef or "" clears it; an entry
# that then overrides nothing is removed. { entries, entry } (entry undef: none).
sub setEdit {
	my ($entries, $origTitle, $origArtist, $fields, $now) = @_;
	my $key = Plugins::MallardHelper::Albums::editKey($origTitle, $origArtist);
	my ($i) = grep { $entries->[$_][0] eq $key } 0 .. $#$entries;
	my %next = defined $i ? %{ $entries->[$i][1] } : (origTitle => $origTitle, origArtist => $origArtist);
	for my $f (qw(title artist year art mbid)) {
		next unless exists $fields->{$f};
		my $c = $fields->{$f};   # a COPY is compared: `eq` on the value itself would make a number print as a string
		if (!defined $c || $c eq '') { delete $next{$f} } else { $next{$f} = $fields->{$f} }
	}
	$next{at} = $now;
	my @out = @$entries;
	unless (grep { exists $next{$_} } qw(title artist year art)) {
		splice @out, $i, 1 if defined $i;
		return { entries => \@out, entry => undef };
	}
	if (defined $i) { $out[$i] = [ $key, \%next ] } else { push @out, [ $key, \%next ] }
	return { entries => \@out, entry => \%next };
}

sub removeEdit {
	my ($entries, $origTitle, $origArtist) = @_;
	my $key = Plugins::MallardHelper::Albums::editKey($origTitle, $origArtist);
	return [ grep { $_->[0] ne $key } @$entries ];
}

sub _s { my $v = shift; my $s = defined $v ? "$v" : ''; $s =~ s/^\s+|\s+$//g; $s }   # String(v || "").trim()
sub _or { for (@_) { return $_ if defined $_ && "$_" ne '' } return undef }          # JavaScript's a || b

# A merge of [items] (items[0] the primary) over the stored [rows]: { ok, merge, rows } or { ok: 0, error }.
sub mergeRows {
	my ($rows, $items, $opts, $now, $id) = @_;
	$opts ||= {};
	return { ok => \0, error => 'Pick at least two albums to merge' } unless ref $items eq 'ARRAY' && @$items >= 2;
	my (@parts, %seen);
	for my $it (@$items) {
		next unless ref $it eq 'HASH';
		my $disp  = _s(_or($it->{title}));
		my $dispA = _s(_or($it->{artist}, $it->{subtitle}));
		my $origT = _s(_or($it->{origTitle}, $disp));
		my $origA = _s(_or($it->{origArtist}, $dispA));
		my $key = Plugins::MallardHelper::Layers::partKey($origT, $origA);
		next if !defined $key || $seen{$key}++;
		push @parts, { key => $key, title => $disp, artist => $dispA, origTitle => $origT, origArtist => $origA, id => (defined $it->{id} ? '' . $it->{id} : undef) };
	}
	return { ok => \0, error => 'Those albums look like the same record' } if @parts < 2;
	my %keys = map { $_->{key} => 1 } @parts;
	my @kept;
	for my $r (@$rows) {
		my @remaining = grep { !$keys{ $_->{key} } } @{ $r->{parts} };
		if (@remaining == @{ $r->{parts} }) { push @kept, $r; next }
		push @kept, { %$r, parts => \@remaining } if @remaining >= 2;
	}
	my $rec = { id => $id, parts => \@parts,
		title => _or(_s($opts->{title})) // Plugins::MallardHelper::Layers::stripDiscSuffix($parts[0]{title}),
		artist => _or(_s($opts->{artist})) // $parts[0]{artist}, at => $now };
	push @kept, $rec;
	shift @kept while @kept > MAX_MERGES;
	return { ok => \1, merge => $rec, rows => \@kept };
}

# Rename merge [id] in [rows], in place; undef or "" falls back to the primary part's name.
sub renameRow {
	my ($rows, $id, $title, $artist) = @_;
	my ($rec) = grep { $_->{id} eq $id } @$rows;
	return { ok => \0, error => 'Unknown merge' } unless $rec;
	$rec->{title}  = _or(defined $title ? _s($title) : undef) // Plugins::MallardHelper::Layers::stripDiscSuffix($rec->{parts}[0]{title});
	$rec->{artist} = _or(defined $artist ? _s($artist) : undef) // $rec->{parts}[0]{artist};
	return { ok => \1, merge => $rec };
}

# The picked albums as merge parts, through [index]: a picked merge brings all its parts and its name.
sub resolveItems {
	my ($index, $rows, $items) = @_;
	my (@out, $title, $artist, $named);
	for my $it (@{ $items || [] }) {
		my $rec = ref $it eq 'HASH' && isNumber($it->{offset}) ? $index->{byOffset}{ $it->{offset} } : undef;
		if ($rec && $rec->{mergeId}) {
			my ($m) = grep { $_->{id} eq $rec->{mergeId} } @$rows;
			if ($m && ref $m->{parts} eq 'ARRAY' && @{ $m->{parts} }) {
				($title, $artist, $named) = (_or($m->{title}), _or($m->{artist}), 1) unless $named;
				push @out, map { { title => $_->{title}, artist => $_->{artist}, id => _or($_->{id}), origTitle => _or($_->{origTitle}, $_->{title}),
					origArtist => _or($_->{origArtist}, $_->{artist}) } } @{ $m->{parts} };
				next;
			}
		}
		if ($rec) {
			push @out, { title => $rec->{title}, artist => $rec->{subtitle}, id => _or(ref $rec->{partIds} eq 'ARRAY' ? $rec->{partIds}[0] : undef, $rec->{id}),
				origTitle => _or($rec->{origTitle}, $rec->{title}), origArtist => _or($rec->{origArtist}, $rec->{subtitle}) };
			next;
		}
		push @out, { title => $it->{title}, artist => _or($it->{subtitle}, $it->{artist}) // '' } if ref $it eq 'HASH' && _or($it->{title});
	}
	return { items => \@out, title => $title, artist => $artist };
}

# For the parity test: an index from bare records.
sub _resolve { my ($records, $rows, $items) = @_; resolveItems({ byOffset => { map { ($_->{offset} => $_) } @$records } }, $rows, $items) }
sub _rename { my ($rows, $id, $t, $a) = @_; my $r = renameRow($rows, $id, $t, $a); { result => $r, rows => $rows } }

1;
