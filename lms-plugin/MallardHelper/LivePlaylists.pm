package Plugins::MallardHelper::LivePlaylists;

# DYNAMIC PLAYLISTS, IN THE PLUGIN (bug-list item 70, Step 3): a port of lib/liveplaylists.js — a saved LIBRARY VIEW, never a
# track list (opening one re-runs the Library's view). Every record is sanitised ON READ, its facet values STRINGS with a
# leading "!" for exclude (a decade checked AFTER the prefix, never parsed whole); a limit, never unlimited; saving under a
# name that exists is a save-over; the cap counts only new ones. lib/plugin-parity.test.js holds it to the server's.

use strict;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Views;

use constant MAX => 50;
use constant LIMIT_DEFAULT => 100;
use constant LIMIT_MAX => 400;
my @ORDERS = qw(album random);
my @FACET_IDS = qw(genre tag source decade year label type format rate bits chan letter added);
my %SORTS = map { $_ => 1 } qw(album artist year released genre added plays lastplayed random);   # lib/libraryview.js LIB_SORTS
my %PLAYEDS = map { $_ => 1 } qw(any never 6 12);                                          # index.js's playeds

sub _str { my $v = shift; return '' unless defined $v; return ($v ? 'true' : 'false') if ref $v && ref $v ne 'ARRAY' && ref $v ne 'HASH'; return "$v" }   # String(v ?? "")
sub _int { my $v = shift; my ($n) = _str($v) =~ /^\s*([-+]?\d+)/; defined $n ? 0 + $n : undef }   # parseInt; undef: NaN
sub _list { my $v = shift; return [] unless ref $v eq 'ARRAY'; my %seen; [ grep { length && !$seen{$_}++ } map { _str($_) } @$v ] }

sub _facetList {
	my ($id, $raw) = @_;
	my (@out, %seen);
	for my $item (@{ _list($raw) }) {
		my ($not, $val) = substr($item, 0, 1) eq '!' ? (1, substr($item, 1)) : (0, $item);
		my $keep;
		if ($id eq 'decade') { my $d = _int($val); $keep = defined $d && $d % 10 == 0 && $d >= 1000 && $d <= 3000 ? "$d" : undef }
		elsif ($id eq 'year') { my $y = _int($val); $keep = defined $y && $y >= 1000 && $y <= 3000 ? "$y" : undef }   # item 132
		else { $keep = length $val ? $val : undef }
		next unless defined $keep;
		my $v = ($not ? '!' : '') . $keep;
		push @out, $v unless $seen{$v}++;
	}
	return \@out;
}

sub sanitizeView {
	my $v = shift;
	$v = {} unless ref $v eq 'HASH';
	my $seed = _int($v->{seed});
	my $out = { sort => ($SORTS{ _str($v->{sort}) } ? _str($v->{sort}) : 'album'), dir => (_str($v->{dir}) eq 'desc' ? 'desc' : 'asc'),
		seed => (defined $seed && $seed > 0 ? $seed : 1), played => ($PLAYEDS{ _str($v->{played}) } ? _str($v->{played}) : 'any') };
	$out->{$_} = _facetList($_, $v->{$_}) for @FACET_IDS;
	return $out;
}

sub _isNum { Plugins::MallardHelper::JS::isNum(@_) }

# [newId]/[now] make a missing id and time (injected, as the server's).
sub sanitizeRecord {
	my ($r, $newId, $now) = @_;
	return undef unless ref $r eq 'HASH';
	my $name = _str($r->{name}); $name =~ s/^\s+|\s+$//g; $name = substr($name, 0, 120);
	return undef unless length $name;
	my $lim = _int($r->{limit});
	my $order = _str($r->{order});
	return { id => (length(_str($r->{id})) ? _str($r->{id}) : $newId->()), name => $name, view => sanitizeView($r->{view}),
		limit => (defined $lim && $lim > 0 ? ($lim < LIMIT_MAX ? $lim : LIMIT_MAX) : LIMIT_DEFAULT),
		order => ((grep { $_ eq $order } @ORDERS) ? $order : 'album'), at => (_isNum($r->{at}) ? $r->{at} : $now) };
}

sub rowsOf {
	my ($j, $newId, $now) = @_;
	my $rows = ref $j eq 'ARRAY' ? $j : ref $j eq 'HASH' && ref $j->{playlists} eq 'ARRAY' ? $j->{playlists} : [];
	my @out = grep { $_ } map { sanitizeRecord($_, $newId, $now) } @$rows;
	splice @out, MAX if @out > MAX;
	return \@out;
}

# Create, or update in place by id; a NAME that exists is a save-over; the cap counts only new ones. { rows, rec }.
sub putRows {
	my ($rows, $in, $newId, $now) = @_;
	my @out = @$rows;
	my $id = $in->{id};
	my $rec = sanitizeRecord({ id => (_str($id) ne '' && $id ? $id : $newId->()), name => $in->{name}, view => $in->{view}, limit => $in->{limit}, order => $in->{order}, at => $now }, $newId, $now)
		or return { rows => $rows, rec => undef };
	my ($at) = $id ? grep { $out[$_]{id} eq $id } 0 .. $#out : ();
	if (defined $at) { $out[$at] = $rec }
	else {
		my ($byName) = grep { lc $out[$_]{name} eq lc $rec->{name} } 0 .. $#out;
		if (defined $byName) { $rec->{id} = $out[$byName]{id}; $out[$byName] = $rec }
		else {
			return { rows => $rows, rec => undef } if @out >= MAX;
			push @out, $rec;
		}
	}
	return { rows => \@out, rec => $rec };
}

# A playlist's albums in its own order: the Library view's, or SEEDED off the view's seed for "random".
sub ordered {
	my ($albums, $rec) = @_;
	return $albums if ($rec->{order} || 'album') ne 'random';
	my $seed = ($rec->{view} && $rec->{view}{seed}) || 1;
	my %rank = map { ($_ => Plugins::MallardHelper::Views::seededRank($_->{nTitle} . $_->{nArtist}, $seed)) } @$albums;
	return [ sort { $rank{$a} <=> $rank{$b} } @$albums ];
}

# A view as the apps are sent it: its seed a NUMBER (the ordering reads it as text, which JSON::XS would then print quoted).
sub viewOut { my $v = shift; ref $v eq 'HASH' ? { %$v, (defined $v->{seed} ? (seed => 0 + $v->{seed}) : ()) } : $v }

# A playlist's row: four DISTINCT covers in its own order, what it delivers (total) and what the rule found (matched).
sub summaryOf {
	my ($rec, $albums) = @_;
	my (@art, %have);
	for my $a (@$albums) {
		push @art, $a->{image_key} if $a->{image_key} && !$have{ $a->{image_key} }++;
		last if @art == 4;
	}
	return { (map { exists $rec->{$_} ? ($_ => ($_ eq 'view' ? viewOut($rec->{$_}) : $rec->{$_})) : () } qw(id name view limit order)),   # what isn't there is left out, as JavaScript does
		total => (@$albums < $rec->{limit} ? 0 + @$albums : 0 + $rec->{limit}), matched => 0 + @$albums, art => \@art };
}

# For the parity test: ids made by a counter, as the test's are.
sub _rows { my ($j, $now) = @_; my $n = 0; rowsOf($j, sub { 'new' . ++$n }, $now) }
sub _put { my ($rows, $in, $now) = @_; my $n = 0; putRows($rows, $in, sub { 'new' . ++$n }, $now) }
sub _ordered { my ($albums, $rec) = @_; [ map { $_->{offset} } @{ ordered($albums, $rec) } ] }

1;
