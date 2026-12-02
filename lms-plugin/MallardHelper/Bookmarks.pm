package Plugins::MallardHelper::Bookmarks;

# THE LIBRARY'S BOOKMARKS (owner, 2 Dec, bug-list item 82) = lib/bookmarks.js's rules: a NAMED Library view (Focus +
# sort), the view made sane by the Dynamic Playlists' own rule (LivePlaylists::sanitizeView), no limit or order. Pure:
# [newId] and [now] are given. lib/plugin-parity.test.js holds the two.

use strict;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::LivePlaylists;

use constant MAX => 50;

sub _str { my $v = shift; return '' unless defined $v; return "$v" }

# A stored bookmark made sane on READ, or undef (unnamed).
sub sanitize {
	my ($r, $newId, $now) = @_;
	return undef unless ref $r eq 'HASH';
	my $name = _str($r->{name}); $name =~ s/^\s+|\s+$//g; $name = substr($name, 0, 120);
	return undef unless length $name;
	return { id => (length(_str($r->{id})) ? _str($r->{id}) : $newId->()), name => $name,
		view => Plugins::MallardHelper::LivePlaylists::sanitizeView($r->{view}),
		at => (Plugins::MallardHelper::JS::isNum($r->{at}) ? $r->{at} : $now) };
}

sub rowsOf {
	my ($j, $newId, $now) = @_;
	my $rows = ref $j eq 'ARRAY' ? $j : ref $j eq 'HASH' && ref $j->{bookmarks} eq 'ARRAY' ? $j->{bookmarks} : [];
	my @out = grep { $_ } map { sanitize($_, $newId, $now) } @$rows;
	splice @out, MAX if @out > MAX;
	return \@out;
}

# Made, or changed in place by [id] (keeping its place and time); a NAME that exists is saved over. { rows, rec }.
sub putRows {
	my ($rows, $in, $newId, $now) = @_;
	my @out = @$rows;
	my $id = ref $in eq 'HASH' && $in->{id} ? _str($in->{id}) : '';
	my ($at) = length $id ? grep { $out[$_]{id} eq $id } 0 .. $#out : ();
	my $rec = sanitize({ id => (length $id ? $id : $newId->()), name => (ref $in eq 'HASH' ? $in->{name} : undef), view => (ref $in eq 'HASH' ? $in->{view} : undef),
		at => (defined $at ? $out[$at]{at} : $now) }, $newId, $now) or return { rows => $rows, rec => undef };
	if (defined $at) { $out[$at] = $rec; return { rows => \@out, rec => $rec } }
	my ($byName) = grep { lc $out[$_]{name} eq lc $rec->{name} } 0 .. $#out;
	if (defined $byName) { $rec->{id} = $out[$byName]{id}; $rec->{at} = $out[$byName]{at}; $out[$byName] = $rec; return { rows => \@out, rec => $rec } }
	return { rows => $rows, rec => undef } if @out >= MAX;
	push @out, $rec;
	return { rows => \@out, rec => $rec };
}

# The rows without bookmark [id], or undef when there is none.
sub removeRows {
	my ($rows, $id) = @_;
	my @kept = grep { $_->{id} ne _str($id) } @$rows;
	return @kept == @$rows ? undef : \@kept;
}

# For the parity test: ids and times made as the JavaScript test makes them.
sub _rows { my ($j, $now) = @_; my $n = 0; rowsOf($j, sub { 'new' . ++$n }, $now) }
sub _put { my ($rows, $in, $now) = @_; my $n = 0; putRows($rows, $in, sub { 'new' . ++$n }, $now) }

1;
