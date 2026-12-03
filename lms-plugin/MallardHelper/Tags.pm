package Plugins::MallardHelper::Tags;

# MALLARD'S OWN TAGS ON ALBUMS (owner, 2 Dec, bug-list item 83) = lib/tags.js's rules: an album known by the
# favourites' key (Favourites::keyFor(title, artist)), any number of named tags on it; a tag's spelling is the first one
# used, the same name in other letters is the same tag. The document is { albums => [{ key, title, artist, tags }] }.
# ARTISTS AND TRACKS TOO (item 156): { artists => [{ key, name, tags }], tracks => [{ key, title, artist, album,
# albumArtist, tags }] }, an artist keyed by Search::artistKey, a track by trackKeys; one spelling across the three.
# Pure; lib/plugin-parity.test.js holds the two.

use strict;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Search;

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

# A kind's rows ({ key, @fields, tags }), made sane on READ; rows with no tags dropped.
sub kindRows {
	my ($rows, $fields) = @_;
	my (@out, %seen);
	for my $r (ref $rows eq 'ARRAY' ? @$rows : ()) {
		next unless ref $r eq 'HASH' && defined $r->{key} && !ref $r->{key} && length $r->{key} && !$seen{ $r->{key} };
		my $tags = nameList($r->{tags});
		next unless @$tags;
		$seen{ $r->{key} } = 1;
		my $row = { key => '' . $r->{key}, tags => $tags };
		$row->{$_} = defined $r->{$_} ? '' . $r->{$_} : '' for @$fields;
		push @out, $row;
		last if @out >= ROWS_MAX;
	}
	return \@out;
}
my @ALBUM = qw(title artist); my @ARTIST = qw(name); my @TRACK = qw(title artist album albumArtist);

# The document's album rows.
sub rowsOf { my $j = shift; kindRows(ref $j eq 'ARRAY' ? $j : ref $j eq 'HASH' ? $j->{albums} : [], \@ALBUM) }

# The whole document made sane: { albums, artists, tracks }.
sub docOf {
	my $j = shift;
	my $o = ref $j eq 'HASH' ? $j : {};
	return { albums => rowsOf($j), artists => kindRows($o->{artists}, \@ARTIST), tracks => kindRows($o->{tracks}, \@TRACK) };
}

sub _spelled {
	my ($rows, $name) = @_;
	for my $r (@$rows) { for my $t (@{ $r->{tags} }) { return $t if _fold($t) eq _fold($name) } }
	return $name;
}
sub _has { my ($tags, $n) = @_; my $f = _fold($n); return (grep { _fold($_) eq $f } @$tags) ? 1 : 0 }
sub _copy { [ map { +{ %$_, tags => [ @{ $_->{tags} } ] } } @{ $_[0] } ] }

# Tags [add] put on and [remove] taken off each of [items] (key and the row's [fields]); a row left with none is
# dropped. A name is spelled as anywhere in [all] already spells it ([rows] by default).
sub setOn {
	my ($rows, $items, $add, $remove, $fields, $all) = @_;
	my $out = _copy($rows);
	my @adds = map { _spelled($all || $rows, $_) } @{ nameList($add) };
	my %offs = map { _fold($_) => 1 } @{ nameList($remove) };
	my %at;   # by key, the first of each: a whole wall of artists at once (item 163)
	for my $r (@$out) { $at{ $r->{key} } = $r unless exists $at{ $r->{key} } }
	for my $it (@{ $items || [] }) {
		next unless ref $it eq 'HASH' && defined $it->{key} && !ref $it->{key} && length $it->{key};
		my $r = $at{ $it->{key} };
		unless ($r) {
			$r = { key => '' . $it->{key}, tags => [] };
			$r->{$_} = '' . ($it->{$_} || '') for @$fields;
			push @$out, $r;
			$at{ $r->{key} } = $r;
		}
		$r->{tags} = [ grep { !$offs{ _fold($_) } } @{ $r->{tags} } ];
		for my $n (@adds) { push @{ $r->{tags} }, $n if !_has($r->{tags}, $n) && @{ $r->{tags} } < PER_ALBUM }
	}
	my @kept = grep { @{ $_->{tags} } } @$out;
	splice @kept, ROWS_MAX if @kept > ROWS_MAX;
	return \@kept;
}
sub setTags { my ($r, $i, $a, $d, $all) = @_; setOn($r, $i, $a, $d, \@ALBUM, $all) }
sub setArtists { my ($r, $i, $a, $d, $all) = @_; setOn($r, $i, $a, $d, \@ARTIST, $all) }
sub setTracks { my ($r, $i, $a, $d, $all) = @_; setOn($r, $i, $a, $d, \@TRACK, $all) }

# Tag [from] renamed [to] on every album (into [to]'s own spelling when that tag exists: two tags become one).
sub renameTag {
	my ($rows, $from, $to, $all) = @_;
	my ($f, $t) = (clean($from), clean($to));
	return $rows unless length $f && length $t;
	my $name = _fold($f) eq _fold($t) ? $t : _spelled([ grep { !_has($_->{tags}, $f) || _has($_->{tags}, $t) } @{ $all || $rows } ], $t);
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

sub _all { my $d = shift; [ @{ $d->{albums} }, @{ $d->{artists} }, @{ $d->{tracks} } ] }

# Tag [from] renamed [to] everywhere.
sub renameAll {
	my ($d, $from, $to) = @_;
	my $all = _all($d);
	return { map { ($_ => renameTag($d->{$_}, $from, $to, $all)) } qw(albums artists tracks) };
}

# Tag [name] taken off everything.
sub removeAll { my ($d, $name) = @_; return { map { ($_ => removeTag($d->{$_}, $name)) } qw(albums artists tracks) } }

# Every tag with how many albums (count), artists and tracks wear it, by name; spelled as first met.
sub listAll {
	my $d = shift;
	my (%m, @order);
	for my $what ([ albums => 'count' ], [ artists => 'artists' ], [ tracks => 'tracks' ]) {
		for my $r (@{ $d->{ $what->[0] } }) {
			for my $t (@{ $r->{tags} }) {
				my $f = _fold($t);
				unless ($m{$f}) { $m{$f} = { name => $t, count => 0, artists => 0, tracks => 0 }; push @order, $f }
				$m{$f}{ $what->[1] }++;
			}
		}
	}
	return [ map { +{ name => $_->{name}, count => 0 + $_->{count}, artists => 0 + $_->{artists}, tracks => 0 + $_->{tracks} } }
		sort { _fold($a->{name}) cmp _fold($b->{name}) || $a->{name} cmp $b->{name} } map { $m{$_} } @order ];
}

# An artist's key: Search's identity fold, else the name's own letters.
sub artistKeyOf {
	my $v = shift;
	my $n = defined $v && !ref $v ? "$v" : '';
	$n =~ s/$WS+/ /g; $n =~ s/^ +| +$//g;
	return '' unless length $n;
	my $k = Plugins::MallardHelper::Search::artistKey($n);
	return defined $k && length $k ? $k : lc $n;
}

# Each track's key on the album keyed [albumKey], from its [titles] in order (lib/tags.js trackKeys).
sub trackKeys {
	my ($albumKey, $titles) = @_;
	my %met;
	return [ map {
		my $n = defined $_ && !ref $_ ? "$_" : '';
		$n =~ s/$WS+/ /g; $n =~ s/^ +| +$//g; $n = lc $n;
		my $k = ++$met{$n};
		defined $albumKey && length $albumKey ? $albumKey . "\x01" . $n . ($k > 1 ? "\x01" . $k : '') : '';
	} @{ $titles || [] } ];
}

1;
