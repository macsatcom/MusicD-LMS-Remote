package Plugins::MallardHelper::Discography;

# AN ARTIST'S ALBUMS ON THE SERVICES AND AN ALBUM'S VERSIONS, THE PURE HALF (bug-list item 70, Step 3): lib/discography.js's
# missing, heading, credits, editionRows, joins, sourceOf and versionsOf — which of the services' albums the artist page
# adds, which of their editions are an album's versions (Mandarin's rule: the same title from another year with no
# edition words is another record), each once. lib/plugin-parity-apps.test.js holds them to the server's. Change one,
# change both. A number read here is read from a COPY: a row's year is sent back as it came (a number stays a number).

use strict;
use utf8;
use Plugins::MallardHelper::Albums;
use Plugins::MallardHelper::AppSearch;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Search;

our %NAMES = (qobuz => 'Qobuz', tidal => 'TIDAL', deezer => 'Deezer', spotty => 'Spotify');
our @ORDER = qw(qobuz tidal deezer spotty);
my $WS = $Plugins::MallardHelper::JS::WS;
my $W = $Plugins::MallardHelper::JS::W;
# What joins an artist's credits ("A & B", "A, B", "A feat. B"): each part is an artist of the album.
my $PARTS = qr/$WS*(?:,|&|\/|;|\+|(?<![$W])feat\.?|(?<![$W])featuring(?![$W])|(?<![$W])ft\.?|(?<![$W])with(?![$W]))$WS*/i;

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _s { my $v = shift; Plugins::MallardHelper::JS::str(_t($v) ? $v : '') }   # String(v || "")
sub _n { my $v = shift; my $n = Plugins::MallardHelper::JS::num($v); defined $n && $n == $n ? $n : undef }   # a copy: Number(v), NaN undef
sub _int { my $v = shift; Plugins::MallardHelper::JS::isNum($v) && $v == int($v) ? 1 : 0 }   # Number.isInteger
sub _ak { Plugins::MallardHelper::Search::artistKey(shift) // '' }
sub _base { Plugins::MallardHelper::Albums::baseOf(shift) }

# An album title's key as one record.
sub keyOf { Plugins::MallardHelper::Search::normalize(_base(shift)->{base}) // '' }
# A row's artist: the album page's second line, "(Year)" off.
sub artistOf { (my $s = _s($_[0]{subtitle})) =~ s/$WS*\([0-9]{4}\)$WS*\z//; Plugins::MallardHelper::JS::trim($s) }

# The albums the library hasn't ([owned]: its keys, a hash), one edition each, newest first.
sub missing {
	my ($rows, $owned) = @_;
	my (%one, @order);
	for my $r (@$rows) {
		next if _t($r->{album}) || _int($r->{album_offset});   # the MPP knows it as the library's
		my $k = keyOf($r->{title});
		next if !length $k || $owned->{$k};
		my $was = $one{$k};
		push @order, $k unless $was;
		# the first service's (Qobuz first), and of its editions the plain one
		$one{$k} = $r if !$was || (Plugins::MallardHelper::JS::str($was->{service}) eq Plugins::MallardHelper::JS::str($r->{service})
			&& length _base($was->{title})->{edition} && !length _base($r->{title})->{edition});
	}
	return [ sort { (_n($b->{year}) || 0) <=> (_n($a->{year}) || 0) } map { $one{$_} } @order ];
}

# "More on Qobuz", "More on Qobuz and TIDAL".
sub heading {
	my $rows = shift;
	my %at; @at{@ORDER} = (1 .. @ORDER);
	my (%seen, @names);
	for (@$rows) { my $t = exists $_->{service} ? Plugins::MallardHelper::JS::str($_->{service}) : 'undefined'; push @names, $t unless $seen{$t}++ }   # String(undefined)
	@names = map { $NAMES{$_} // $_ } sort { ($at{$a} || 99) <=> ($at{$b} || 99) } @names;
	return '' unless @names;
	return 'More on ' . (@names == 1 ? $names[0] : join(', ', @names[0 .. $#names - 1]) . ' and ' . $names[-1]);
}

# Whether [sub] (a row's artist line) credits [artist], or one of its parts does (either way round).
sub credits {
	my ($sub, $artist) = @_;
	my %mine = map { ($_ => 1) } grep { length } map { _ak($_) } split $PARTS, $artist;
	return 1 if _ak($sub) eq _ak($artist);
	return (grep { length && $mine{$_} } map { _ak($_) } split $PARTS, $sub) ? 1 : 0;
}

# A search answer's editions of [artist]'s record [k].
sub editionRows { my ($rows, $artist, $k) = @_; [ grep { Plugins::MallardHelper::AppSearch::isAlbum($_) && keyOf($_->{title}) eq $k && credits(artistOf($_), $artist) } @$rows ] }

# A service album's id in a url or an extid ("tidal://album:123", "wimp:album:123"), or ''.
sub albumIdOf { my $s = Plugins::MallardHelper::JS::str($_[0] // ''); $s =~ /album[:\/]+([A-Za-z0-9]+)/i ? $1 : '' }

# Where a library copy is from.
sub sourceOf {
	my $x = _s($_[0]{extid});
	return 'library' unless length $x;
	return 'tidal' if $x =~ /^(?:tidal|wimp):/i;
	return 'qobuz' if $x =~ /^qobuz:/i;
	return 'spotify' if $x =~ /^spotify:/i;
	return $x =~ /^music247e:(yousee|telmore):/i ? lc $1 : 'library';
}

# Mandarin's rule: [a] is a version of [rec] with an edition word on either, a year unknown, or a year apart at most.
sub joins {
	my ($a, $rec) = @_;
	return 1 if ref $a && ref $rec && $a == $rec;
	return 1 if length _base($a->{title})->{edition} || length _base($rec->{title})->{edition} || !_t($a->{year}) || !_t($rec->{year});
	my ($x, $y) = (_n($a->{year}), _n($rec->{year}));
	return 1 if defined $x && defined $y && abs($x - $y) <= 1;
	# any year joins unless the title is one an artist gives several records (owner, 2 Dec; discography.js joins)
	my $t = keyOf($rec->{title});
	my $ambiguous = $Plugins::MallardHelper::Albums::GENERIC{$t} || _ak($t) eq _ak(_s($rec->{subtitle}) || _s($rec->{artist}));
	return $ambiguous ? 0 : 1;
}

sub _label { my ($title, $year) = @_; my $e = _base($title)->{edition}; length $e ? $e : _t($year) ? Plugins::MallardHelper::JS::str($year) . ' release' : 'Original' }

# An album's versions: its library copies [own] (each sent through [out]), and the services' editions [rows] that aren't
# the library's own import nor another record, each once — the open one first, then by year. [record]: by offset.
sub versionsOf {
	my ($rec, $own, $rows, $out, $record) = @_;
	my @versions = map { my $r = $_; +{ kind => 'library', album => { %{ $out->($r) }, year => (_n($r->{year}) || undef) }, label => _label($r->{title}, $r->{year}),
		source => sourceOf($r), current => (_same($r->{offset}, $rec->{offset}) ? \1 : \0), main => (@$own > 1 && !defined $r->{versionOf} ? \1 : \0) } } @$own;
	my $bareKey = sub { _ak(Plugins::MallardHelper::Albums::bareTitle(shift)) };
	# by the album's id when both say one (item 80), else by its names
	my $imported = sub {
		my ($src, $t, $y, $id) = @_;
		(grep { sourceOf($_) eq $src && (length $id && length albumIdOf($_->{extid}) ? albumIdOf($_->{extid}) eq $id
			: $bareKey->($_->{title}) eq $bareKey->($t) && (!_t($_->{year}) || !_t($y) || (defined _n($_->{year}) && defined _n($y) && _n($_->{year}) == _n($y)))) } @$own) ? 1 : 0;
	};
	my (%seen, @left);
	for my $r (@$rows) {
		my $markedAt = _int($r->{album_offset}) ? $r->{album_offset} : ref $r->{album} eq 'HASH' && _int($r->{album}{offset}) ? $r->{album}{offset} : undef;
		my $marked = defined $markedAt ? $record->(0 + $markedAt) : undef;
		my $service = Plugins::MallardHelper::JS::str($r->{service});
		my $id = albumIdOf($r->{url});
		my $why = $marked && sourceOf($marked) eq $service && !(length $id && length albumIdOf($marked->{extid}) && albumIdOf($marked->{extid}) ne $id) ? "the library's own import"
			: !joins($r, $rec) ? 'another year, no edition words' : $imported->($service, $r->{title}, $r->{year}, $id) ? "the library's own import" : undef;
		my $year = _n($r->{year});
		my $once = join '|', $service, _ak(_s($r->{title})), ($year ? $year : ''), _s($r->{image_key});
		if ($why || $seen{$once}) { push @left, { service => $r->{service}, title => $r->{title}, year => (_t($r->{year}) ? $r->{year} : undef), why => $why || 'the same copy twice' }; next }
		$seen{$once} = 1;
		my %row = map { ($_ => $r->{$_}) } grep { $_ ne 'album' && $_ ne 'album_offset' } keys %$r;   # a service's copy opens as its service's page
		push @versions, { kind => 'service', row => \%row, label => _label($r->{title}, $r->{year}), source => $r->{service} };
	}
	my $yearOf = sub { my $v = shift; _n(($v->{kind} eq 'service' ? $v->{row} : $v->{album})->{year}) || 9999 };
	@versions = sort { (${ $b->{current} || \0 } ? 1 : 0) <=> (${ $a->{current} || \0 } ? 1 : 0) || $yearOf->($a) <=> $yearOf->($b) } @versions;
	return { versions => \@versions, found => 0 + @$rows, left => \@left };
}
sub _same { my ($x, $y) = @_; defined $x && defined $y ? (_n($x) // 'x') eq (_n($y) // 'y') : !defined $x && !defined $y }

# For the parity test.
sub _missing { my ($rows, $owned) = @_; missing($rows, { map { ($_ => 1) } @$owned }) }
sub _credits { [ map { credits(@$_) } @{ $_[0] } ] }
sub _editionRows { my ($rows, $artist, $title) = @_; [ map { $_->{title} } @{ editionRows($rows, $artist, keyOf($title)) } ] }
sub _versionsOf {
	my ($rec, $own, $rows, $records) = @_;
	my %by = map { ($_->{offset} => $_) } @$records;
	my ($me) = grep { _same($_->{offset}, $rec->{offset}) } @$own;   # the album is one of its copies, as the server's is
	versionsOf($me || $rec, $own, $rows, sub { +{ title => $_[0]{title}, offset => $_[0]{offset} } }, sub { $by{ $_[0] } });
}

1;
