package Plugins::MallardHelper::Works;

# A CLASSICAL ALBUM'S TRACKS AS WORKS AND MOVEMENTS (owner, 3 Dec, item 131): lib/works.js's copy, Mandarin's rules on
# what Lyrion gives — Lyrion 9's work (tag b) where it keeps one, else the titles ("Work: I. Movement" on neighbouring
# tracks of a disc, numbered or by a composer); the head's composers, conductor and performers from the roles (tag A).
# lib/works.test.js runs both over one table: change one, change both.

use strict;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Search;

my $WS = $Plugins::MallardHelper::JS::WS;
my $WSC = $Plugins::MallardHelper::JS::WSC;
our $CLASSICAL = qr/classical|opera|operetta|baroque|renaissance|medieval|romantic|chamber|orchestral|symphon|concerto|choral|oratorio|lieder|early music|contemporary classical|minimalis/i;
my $SPLIT = qr/^(.{2,}?)(?::$WS+|$WS+[-\x{2013}\x{2014}]$WS+)(.+)$/;
my $SEPARATOR = qr/^$WS*(?::|[-\x{2013}\x{2014}])$WS*/;
my $NUMBERED = qr/^(?:(?:[IVXLCivxlc]+|[0-9]{1,2})$WS*[.):]$WS*[^$WSC]|(?:No|Nr)\.?$WS*[0-9])/;

sub _trim { Plugins::MallardHelper::JS::trim(@_) }
sub _blank { my $v = shift; return undef unless defined $v && !ref $v; my $s = _trim("$v"); length $s ? $s : undef }
sub _key { Plugins::MallardHelper::Search::artistKey(@_) }
sub _distinct { my (%seen, @out); for (@_) { my $n = _trim('' . $_); my $k = _key($n); push @out, $n if length $n && !$seen{$k}++ } \@out }
sub _names { my $b = _blank(shift); defined $b ? ($b) : () }   # whole, as Lyrion joins them: "Beethoven, Ludwig van" is one
sub _isnum { my $v = shift; defined $v && !ref $v && Plugins::MallardHelper::JS::isNum($v) }
sub _disc { my $t = shift; _isnum($t->{_disc}) ? $t->{_disc} : _isnum($t->{disc}) ? $t->{disc} : undef }
sub _same { my ($a, $b) = @_; (!defined $a && !defined $b) || (defined $a && defined $b && $a == $b) }

# The roles a Lyrion `titles` row (tags b and A) carries for grouping.
sub rolesOf {
	my $row = shift;
	return { work => _blank($row->{work}), composer => _blank($row->{composer}), conductor => _blank($row->{conductor}), band => _blank($row->{band}) };
}

# The title with the work's name and its separator taken off the front, or undef where it doesn't start so.
sub afterPrefix {
	my ($title, $work) = @_;
	return undef unless lc(substr($title, 0, length $work)) eq lc $work;
	(my $rest = substr($title, length $work)) =~ s/$SEPARATOR//;
	$rest = _trim($rest);
	return length $rest && length $rest < length $title ? $rest : undef;
}

sub _fromTitle {
	my ($tracks, $i) = @_;
	my $t = $tracks->[$i];
	my $title = defined $t->{title} ? '' . $t->{title} : '';
	return (undef, $title) unless $title =~ $SPLIT;
	my ($work, $rest) = (_trim($1), _trim($2));
	my $shares = sub {
		my $j = shift;
		return 0 if $j < 0 || $j > $#$tracks || !_same(_disc($tracks->[$j]), _disc($t));
		my $o = defined $tracks->[$j]{title} ? '' . $tracks->[$j]{title} : '';
		return $o =~ $SPLIT && lc(_trim($1)) eq lc $work ? 1 : 0;
	};
	return (undef, $title) unless $shares->($i - 1) || $shares->($i + 1);
	return (undef, $title) unless $rest =~ $NUMBERED || defined _blank($t->{composer});
	return ($work, $rest);
}

sub _performersOf {
	my ($t, $albumArtist) = @_;
	my @list = _names($t->{band});
	my $artist = _trim(defined $t->{artist} ? '' . $t->{artist} : '');
	my $key = _key($artist);
	push @list, $artist if !@list && length $artist && $key ne _key($albumArtist // '')
		&& (!defined _blank($t->{composer}) || $key ne _key($t->{composer}));
	return _distinct(@list);
}

# The tracks grouped, as lib/works.js group.
sub group {
	my ($tracks, $albumArtist) = @_;
	my $tagged = grep { defined _blank($_->{work}) } @$tracks;
	my (@groups, $last, $lastDisc);
	for my $i (0 .. $#$tracks) {
		my $t = $tracks->[$i];
		my $title = defined $t->{title} ? '' . $t->{title} : '';
		my ($work, $movement);
		if ($tagged) {
			$work = _blank($t->{work});
			$movement = defined $work ? (afterPrefix($title, $work) // $title) : $title;
		} else {
			($work, $movement) = _fromTitle($tracks, $i);
		}
		my $disc = _disc($t);
		my $len = _isnum($t->{duration}) && $t->{duration} > 0 ? $t->{duration} : 0;
		if (defined $work && @groups && defined $last && $last eq $work && _same($lastDisc, $disc)) {
			my $g = $groups[-1];
			push @{ $g->{movements} }, { track => 0 + $i, title => $movement };
			$g->{length} += $len;
			$g->{performers} = _distinct(@{ $g->{performers} }, @{ _performersOf($t, $albumArtist) });
			$g->{composer} //= _blank($t->{composer});
			$g->{conductor} //= _blank($t->{conductor});
		} else {
			push @groups, { title => $work, composer => _blank($t->{composer}), conductor => _blank($t->{conductor}),
				performers => _performersOf($t, $albumArtist), disc => (defined $disc ? 0 + $disc : undef), length => 0 + $len,
				movements => [ { track => 0 + $i, title => (defined $work ? $movement : $title) } ] };
		}
		($last, $lastDisc) = ($work, $disc);
	}
	my $composers = _distinct(map { _names($_->{composer}) } @$tracks);
	my $conductors = _distinct(map { _names($_->{conductor}) } @$tracks);
	my $performers = @$composers ? _distinct(map { @{ $_->{performers} } } @groups) : [];
	my $any = (grep { defined $_->{title} } @groups) ? 1 : 0;
	return { groups => \@groups, composers => $composers, conductors => $conductors, performers => $performers, anyWork => ($any ? \1 : \0) };
}

# albumDetail's answer [o] with the classical half added, as lib/works.js dress.
sub dress {
	my ($o, $tracks, $albumArtist, $genres) = @_;
	my $r = group($tracks, $albumArtist);
	my $any = ${ $r->{anyWork} };
	my $classical = $any || (grep { defined $_ && "$_" =~ $CLASSICAL } @{ $genres || [] }) ? 1 : 0;
	$o->{album}{composers} = $r->{composers} if $classical && @{ $r->{composers} };
	$o->{album}{conductor} = join(', ', @{ $r->{conductors} }) if $classical && @{ $r->{conductors} };
	$o->{album}{performers} = $r->{performers} if $classical && @{ $r->{performers} };
	$o->{works} = [ map { +{ %$_, length => 0 + int($_->{length} + 0.5) } } @{ $r->{groups} } ] if $any;
	return $o;
}

1;
