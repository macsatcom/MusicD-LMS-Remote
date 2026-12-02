package Plugins::MallardHelper::Tags;

# MALLARD'S OWN TAGS ON ALBUMS (owner, 2 Dec, bug-list item 83) = lib/tags.js's rules: an album known by the
# favourites' key (Favourites::keyFor(title, artist)), any number of named tags on it; a tag's spelling is the first one
# used, the same name in other letters is the same tag. The document is { albums => [{ key, title, artist, tags }] }.
# Pure; lib/plugin-parity.test.js holds the two.

use strict;
use Plugins::MallardHelper::JS;

use constant NAME_MAX => 40;
use constant PER_ALBUM => 20;
use constant ROWS_MAX => 5000;

my $WS = $Plugins::MallardHelper::JS::WS;

# A tag's name as kept: its spaces tidied, at most 40 characters; '' when it has none.
sub clean {
	my $v = shift;
	my $s = defined $v && !ref $v ? "$v" : '';
	$s =~ s/$WS+/ /g; $s =~ s/^ +| +$//g;
	$s = substr($s, 0, NAME_MAX); $s =~ s/ +$//;
	return $s;
}
sub _fold { lc shift }

# A name list made sane: cleaned, each once (in any letters), at most PER_ALBUM.
sub nameList {
	my $v = shift;
	my (@out, %seen);
	for my $x (ref $v eq 'ARRAY' ? @$v : ()) {
		my $n = clean($x);
		next if !length $n || $seen{ _fold($n) }++;
		push @out, $n;
		last if @out >= PER_ALBUM;
	}
	return \@out;
}

# The document's rows, made sane on READ; rows with no tags dropped.
sub rowsOf {
	my $j = shift;
	my $rows = ref $j eq 'ARRAY' ? $j : ref $j eq 'HASH' && ref $j->{albums} eq 'ARRAY' ? $j->{albums} : [];
	my (@out, %seen);
	for my $r (@$rows) {
		next unless ref $r eq 'HASH' && defined $r->{key} && !ref $r->{key} && length $r->{key} && !$seen{ $r->{key} };
		my $tags = nameList($r->{tags});
		next unless @$tags;
		$seen{ $r->{key} } = 1;
		push @out, { key => '' . $r->{key}, title => (defined $r->{title} ? '' . $r->{title} : ''), artist => (defined $r->{artist} ? '' . $r->{artist} : ''), tags => $tags };
		last if @out >= ROWS_MAX;
	}
	return \@out;
}

sub _spelled {
	my ($rows, $name) = @_;
	for my $r (@$rows) { for my $t (@{ $r->{tags} }) { return $t if _fold($t) eq _fold($name) } }
	return $name;
}
sub _has { my ($tags, $n) = @_; my $f = _fold($n); return (grep { _fold($_) eq $f } @$tags) ? 1 : 0 }
sub _copy { [ map { +{ %$_, tags => [ @{ $_->{tags} } ] } } @{ $_[0] } ] }

# Tags [add] put on and [remove] taken off each of [items] ({ key, title, artist }); an album left with none is dropped.
sub setTags {
	my ($rows, $items, $add, $remove) = @_;
	my $out = _copy($rows);
	my @adds = map { _spelled($rows, $_) } @{ nameList($add) };
	my %offs = map { _fold($_) => 1 } @{ nameList($remove) };
	for my $it (@{ $items || [] }) {
		next unless ref $it eq 'HASH' && defined $it->{key} && !ref $it->{key} && length $it->{key};
		my ($r) = grep { $_->{key} eq $it->{key} } @$out;
		unless ($r) { $r = { key => '' . $it->{key}, title => '' . ($it->{title} || ''), artist => '' . ($it->{artist} || ''), tags => [] }; push @$out, $r }
		$r->{tags} = [ grep { !$offs{ _fold($_) } } @{ $r->{tags} } ];
		for my $n (@adds) { push @{ $r->{tags} }, $n if !_has($r->{tags}, $n) && @{ $r->{tags} } < PER_ALBUM }
	}
	my @kept = grep { @{ $_->{tags} } } @$out;
	splice @kept, ROWS_MAX if @kept > ROWS_MAX;
	return \@kept;
}

# Tag [from] renamed [to] on every album (into [to]'s own spelling when that tag exists: two tags become one).
sub renameTag {
	my ($rows, $from, $to) = @_;
	my ($f, $t) = (clean($from), clean($to));
	return $rows unless length $f && length $t;
	my $name = _fold($f) eq _fold($t) ? $t : _spelled([ grep { !_has($_->{tags}, $f) || _has($_->{tags}, $t) } @$rows ], $t);
	return [ map {
		my $r = $_;
		if (!_has($r->{tags}, $f)) { $r }
		else {
			my @tags;
			for my $x (@{ $r->{tags} }) { my $n = _fold($x) eq _fold($f) ? $name : $x; push @tags, $n unless _has(\@tags, $n) }
			+{ %$r, tags => \@tags };
		}
	} @$rows ];
}

# Tag [name] taken off every album.
sub removeTag {
	my ($rows, $name) = @_;
	my $n = _fold(clean($name));
	return [ grep { @{ $_->{tags} } } map { +{ %$_, tags => [ grep { _fold($_) ne $n } @{ $_->{tags} } ] } } @$rows ];
}

# Every tag with how many albums wear it, by name.
sub listTags {
	my $rows = shift;
	my (%m, @order);
	for my $r (@$rows) {
		for my $t (@{ $r->{tags} }) {
			my $f = _fold($t);
			unless ($m{$f}) { $m{$f} = { name => $t, count => 0 }; push @order, $f }
			$m{$f}{count}++;
		}
	}
	return [ map { +{ name => $_->{name}, count => 0 + $_->{count} } } sort { _fold($a->{name}) cmp _fold($b->{name}) || $a->{name} cmp $b->{name} } map { $m{$_} } @order ];
}

# The tags of the album keyed [key].
sub tagsOf {
	my ($rows, $key) = @_;
	return [] unless defined $key && length $key;
	my ($r) = grep { $_->{key} eq $key } @$rows;
	return $r ? [ @{ $r->{tags} } ] : [];
}

1;
