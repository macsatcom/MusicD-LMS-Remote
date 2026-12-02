package Plugins::MallardHelper::StreamingLib;

# A STREAMING ALBUM IN ITS SERVICE'S LIBRARY, IN THE PLUGIN (bug-list item 70, Step 3): the pure half of lib/streaminglib.js
# — which album an album page names (by the library's offset, a tidal:// url, a Qobuz token, or Qobuz names) — and of
# lib/smartsources.js's Qobuz find (a search's row matched on the artist and the bare title). lib/plugin-parity-apps.test.js
# holds them to the server's. Change one, change both.

use strict;
use Plugins::MallardHelper::Albums;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Search;

our %NAMES = (qobuz => 'Qobuz', tidal => 'TIDAL');
my $WS = $Plugins::MallardHelper::JS::WS;

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _s { my $v = shift; Plugins::MallardHelper::JS::str(_t($v) ? $v : '') }   # String(v || "")

# The album [q] names: { service, id? , token?, title, artist }, or undef. [recordOf]: the library's record at an offset.
sub identify {
	my ($q, $recordOf) = @_;
	$q = {} unless ref $q eq 'HASH';
	my ($title, $artist) = (_s($q->{title}), _s($q->{artist}));
	if (defined $q->{offset} && !(!ref $q->{offset} && do { my $c = $q->{offset}; $c eq '' })) {
		my $n = Plugins::MallardHelper::JS::num($q->{offset});
		my $rec = defined $n && $n == $n ? $recordOf->($n) : undef;
		return undef unless $rec;
		my $ext = _s($rec->{extid});
		my %names = (title => _s(_t($rec->{origTitle}) ? $rec->{origTitle} : $rec->{title}),
			artist => _s(_t($rec->{origArtist}) ? $rec->{origArtist} : _t($rec->{artist}) ? $rec->{artist} : $rec->{subtitle}));
		return { service => 'tidal', id => $1, %names } if $ext =~ /^(?:tidal|wimp):album:([A-Za-z0-9_-]+)/i;
		return { service => 'qobuz', id => $1, %names } if $ext =~ /^qobuz:album:([A-Za-z0-9_]+)/i;
		return undef;
	}
	my $url = _s($q->{url});
	return { service => 'tidal', id => $1, title => $title, artist => $artist } if $url =~ m{^tidal://album:([A-Za-z0-9_-]+)}i;
	return { service => 'qobuz', token => Plugins::MallardHelper::JS::str($q->{token}), title => $title, artist => $artist } if _t($q->{token});
	return length $title && length $artist ? { service => 'qobuz', title => $title, artist => $artist } : undef if $url =~ m{^qobuz://}i || (defined $q->{service} && !ref $q->{service} && $q->{service} eq 'qobuz');
	return undef;
}

# A Qobuz row's artist without its trailing "(Year)".
sub rowArtist { (my $s = _s($_[0])) =~ s/$WS*\([0-9]{4}\)$WS*\z//; Plugins::MallardHelper::JS::trim($s) }

# The row of a Qobuz search that is [album] by [artist] (the artist by its key, the title bare), or undef.
sub qobuzMatch {
	my ($rows, $artist, $album) = @_;
	my $want = Plugins::MallardHelper::Search::artistKey($artist) // '';
	my $title = Plugins::MallardHelper::Search::normalize(Plugins::MallardHelper::Albums::bareTitle($album)) // '';
	my ($row) = grep { ref $_ eq 'HASH' && (Plugins::MallardHelper::Search::artistKey(rowArtist($_->{artist})) // '') eq $want
		&& (Plugins::MallardHelper::Search::normalize(Plugins::MallardHelper::Albums::bareTitle($_->{title})) // '') eq $title } @{ $rows || [] };
	return $row;
}

# For the parity test.
sub _identify { my ($q, $records) = @_; my %by = map { ($_->{offset} => $_) } @$records; identify($q, sub { $by{ $_[0] } }) }
sub _match { my $r = qobuzMatch(@_); $r ? $r->{title} : undef }


# --- a Qobuz search row's id (lib/streaminglib.js qobuzIdOf; owner, 2 Dec, item 102) ---

# A name as compared: lower case, anything not a letter or a digit one space.
sub _norm { my $s = lc _s(shift); $s =~ s/[^\p{L}\p{N}]+/ /g; Plugins::MallardHelper::JS::trim($s) }
# The plugin's title marks (" (Hi-Res)", " [E]", " [AI]") off: { title, hires }.
sub cleanTitle {
	my $s = Plugins::MallardHelper::JS::trim(_s(shift));
	my $hires = 0;
	while ($s =~ /$WS*(\(Hi-Res\)|\[E\]|\[AI\])$WS*\z/i) { my ($m, $at) = ($1, $-[0]); $hires = 1 if $m =~ /hi-res/i; $s = Plugins::MallardHelper::JS::trim(substr($s, 0, $at)) }   # $-[0] first: the next match moves it
	return { title => $s, hires => $hires };
}
# A row's artist line: its names, and its year.
sub _artistsOf {
	my $a = _s(shift);
	my $year = '';
	if ($a =~ /$WS*\(([0-9]{4})\)$WS*\z/) { $year = $1; $a = substr($a, 0, $-[0]) }
	return { names => [ grep { length } map { Plugins::MallardHelper::JS::trim($_) } split /$WS*(?:,|&|\/|;)$WS*/, $a ], year => $year };
}
sub qobuzIdOf {
	my ($albums, $title, $artist) = @_;
	my $t = cleanTitle($title);
	my $want = _norm($t->{title});
	return undef unless length $want;
	my $who = _artistsOf($artist);
	my %names = map { (_norm($_) => 1) } @{ $who->{names} }, _s($artist);
	my @found = grep { ref $_ eq 'HASH' && defined $_->{id} && _s($_->{id}) ne '' && $names{ _norm($_->{artist}) }
		&& (_norm($_->{title}) eq $want || _norm(_s($_->{title}) . ' ' . _s($_->{version})) eq $want) } @{ ref $albums eq 'ARRAY' ? $albums : [] };
	my $narrow = sub { my $f = shift; my @n = grep { $f->($_) } @found; @found = @n if @n };
	$narrow->(sub { _s($_[0]{year}) eq $who->{year} }) if length $who->{year};
	$narrow->(sub { ((Plugins::MallardHelper::JS::num($_[0]{hires}) // 0) == 1 ? 1 : 0) == $t->{hires} });
	return @found ? _s($found[0]{id}) : undef;
}
sub qobuzTerm { my ($title, $artist) = @_; Plugins::MallardHelper::JS::trim((_artistsOf($artist)->{names}[0] // '') . ' ' . cleanTitle($title)->{title}) }

1;
