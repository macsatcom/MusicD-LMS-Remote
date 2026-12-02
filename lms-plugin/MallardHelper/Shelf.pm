package Plugins::MallardHelper::Shelf;

# THE SHELF'S ALBUMS, IN THE PLUGIN (bug-list item 70, Step 3): ports of lib/shelf.js (buildShelf: the whole library in
# one answer, short keys, genres and labels commonest first; shelfBucket), of lib/shelf-routes.js factsOf (an album's
# format as Roon's file codes, which the Formats tab reads) and of public/shelf-format.js (each album's Formats tile and
# the tiles in their order). lib/plugin-parity.test.js holds them to the server's. Change one, change both.

use strict;
use Plugins::MallardHelper::AlbumGenres;
use Plugins::MallardHelper::Fold;
use Plugins::MallardHelper::Albums;
use Plugins::MallardHelper::Views;


our @KINDS = (map { { id => $_->[0], one => $_->[1], many => $_->[2] } } (['album', 'Album', 'Albums'], ['ep', 'EP', 'EPs'], ['single', 'Single', 'Singles'],
	['compilation', 'Compilation', 'Compilations'], ['live', 'Live', 'Live'], ['soundtrack', 'Soundtrack', 'Soundtracks'], ['remix', 'Remix', 'Remixes'], ['other', 'Other', 'Other']));

my %FILE_CODES = (flc => 1, flac => 1, aac => 2, mp4 => 2, m4a => 2, alc => 3, mp3 => 4, wav => 5, ogg => 6, ogf => 6, ops => 6, aif => 7, aiff => 7, wma => 8, wmal => 8, dsf => 13, dff => 14);
my %FILES = (1 => 'FLAC', 2 => 'AAC', 3 => 'ALAC', 4 => 'MP3', 5 => 'WAV', 6 => 'OGG', 7 => 'AIFF', 8 => 'WMA', 12 => 'TIDAL', 15 => 'Qobuz', 17 => 'KKBox');
my %LOSSY = map { $_ => 1 } (2, 4, 6, 8);
my %DSD_FILES = map { $_ => 1 } (13, 14);
use constant { DSD_BASE => 44100, DSD_BASE_48 => 48000 };
use constant DSD_MIN => 64 * 44100;

sub shelfBucket {
	my $c = uc substr('' . (shift // ''), 0, 1);   # compared as JavaScript compares strings ("ß" is "SS", which is between A and Z)
	return $c if ($c ge 'A' && $c le 'Z') || ($c ge '1' && $c le '9');
	return '#';
}

# An album's format facts: [file code, rate, bits, channels, MQA, lossy rate, streaming 1/0, mixed 1/0], or undef.
sub factsOf {
	my $al = shift;
	my $file = $al->{fmtType} ? ($FILE_CODES{ lc $al->{fmtType} } || undef) : undef;
	my $streaming = ($al->{source} // '') =~ /^(?:qobuz|tidal)$/ ? 1 : 0;
	if (!$file && !$al->{fmtRate} && !$al->{fmtBits}) { return $streaming ? [($al->{source} eq 'qobuz' ? 15 : 12), undef, undef, undef, undef, undef, 1, 0] : undef }
	my $n = sub { my $v = shift; my $x = defined $v ? 0 + $v : 0; $x || undef };
	return [$file, $n->($al->{fmtRate}), $n->($al->{fmtBits}), $n->($al->{fmtChans}), undef, undef, $streaming, 0];   # channels: item 84
}

sub _jsround { my $x = shift; my $r = int($x); $r += 1 if $x - $r >= 0.5; $r }
sub _short { my $hz = shift; my $k = $hz / 1000; $k == int($k) ? '' . int($k) : '' . (_jsround($k * 10) / 10) }
sub _dsdTimes { my $rate = shift; return 0 if !$rate || $rate < DSD_MIN; _jsround($rate / (($rate % DSD_BASE) && !($rate % DSD_BASE_48) ? DSD_BASE_48 : DSD_BASE)) }

sub tileOf {
	my $fx = shift or return undef;
	my ($file, $rate, $bits, $channels) = @$fx;
	my $multi = $channels && $channels > 2 ? 1 : 0;
	if ((defined $file && $DSD_FILES{$file}) || ($rate && $rate >= DSD_MIN)) {
		my $times = _dsdTimes($rate);
		return { name => ($times ? "DSD$times" : 'DSD') . ($multi ? ' Multichannel' : $channels ? ' 2CH' : ''), family => 1, bits => 0, rate => $times, multi => $multi };
	}
	my $lossy = defined $file && $LOSSY{$file};
	if (!$lossy && ($bits || $rate)) {
		my $q = !$bits ? _short($rate) . ' kHz' : $rate ? "$bits/" . _short($rate) : "$bits-bit";
		return { name => $q . ($multi ? ' Multichannel' : ''), family => 0, bits => ($bits || 99), rate => ($rate || 0), multi => $multi };
	}
	my $name = defined $file ? $FILES{$file} : undef;
	return $name ? { name => $name . ($multi ? ' Multichannel' : ''), family => 2, bits => 0, rate => 0, multi => $multi } : undef;
}

sub keyOf { my $t = tileOf(shift); $t ? $t->{name} : undef }

# The Formats tiles in their order: family, then bits, rate, channels, then the name.
sub ordered {
	my $facts = shift;
	my (%by, @order);
	for my $fx (@$facts) { my $t = tileOf($fx) or next; next if $by{ $t->{name} }; $by{ $t->{name} } = $t; push @order, $t }
	return [ map { $_->{name} } sort { $a->{family} <=> $b->{family} || $a->{bits} <=> $b->{bits} || $a->{rate} <=> $b->{rate} || $a->{multi} <=> $b->{multi}
		|| Plugins::MallardHelper::Fold::cmpBase($a->{name}, $b->{name}) } @order ];
}

sub _ranked {
	my ($counts, $order) = @_;
	return [ map { { name => $_, count => $counts->{$_} } } sort { $counts->{$b} <=> $counts->{$a} || Plugins::MallardHelper::Views::localeCmp($a, $b) } @$order ];
}

sub _kinds { my $v = shift; my @l = ref $v eq 'ARRAY' ? grep { $_ } @$v : $v ? ($v) : (); @l ? \@l : undef }

# The whole library in one answer ([albums] in display order; [fns] as lib/shelf.js buildShelf's).
sub buildShelf {
	my ($albums, $fns) = @_;
	my (%counts, @gOrder, %labelCounts, @lOrder, @perAlbum, @perLabel);
	for my $al (@$albums) {
		my %seen;
		my @names = grep { $_ && !$seen{$_}++ } @{ $fns->{genresOf}->($al) || [] };
		push @perAlbum, \@names;
		for (@names) { push @gOrder, $_ unless $counts{$_}++ }
		my $label = ($fns->{labelOf} && $fns->{labelOf}->($al)) || undef;
		push @perLabel, $label;
		if (defined $label) { push @lOrder, $label unless $labelCounts{$label}++ }
	}
	my $genres = _ranked(\%counts, \@gOrder);
	my $labels = _ranked(\%labelCounts, \@lOrder);
	my %gi = map { ($genres->[$_]{name} => $_) } 0 .. $#$genres;
	my %li = map { ($labels->[$_]{name} => $_) } 0 .. $#$labels;
	my $i = -1;
	my @out = map {
		my $al = $_; $i++;
		my $v = Plugins::MallardHelper::Albums::splitVersion($al->{title});
		+{ o => 0 + $al->{offset}, t => $al->{title} || '', a => $al->{subtitle} || '', k => $al->{image_key} || undef,
			g => [ sort { $a <=> $b } map { $gi{$_} } @{ $perAlbum[$i] } ], b => shelfBucket($fns->{firstOf}->($al)),
			y => (($fns->{yearOf} && $fns->{yearOf}->($al)) || undef), l => (defined $perLabel[$i] ? $li{ $perLabel[$i] } : undef),
			c => undef, ty => _kinds($fns->{typeOf} && $fns->{typeOf}->($al)), fm => (($fns->{formatOf} && $fns->{formatOf}->($al)) || undef),
			fx => (($fns->{factsOf} && $fns->{factsOf}->($al)) || undef), fv => ($fns->{favOf} && $fns->{favOf}->($al) ? 1 : 0),
			v => ($v ? [ $v->{base}, $v->{version} ] : undef) };
	} @$albums;
	return { genres => $genres, labels => $labels, albums => \@out };
}

# The functions the Shelf is built with, over [index] (lib/shelf-routes.js's; [labelOf]: an album's label, while Labels is on).
sub fns {
	my ($favKeys, $labelOf) = @_;
	require Plugins::MallardHelper::Favourites;
	my $fav = sub { my ($t, $a) = @_; my $k = Plugins::MallardHelper::Favourites::keyFor($t, $a); defined $k && $favKeys->{$k} };
	return { genresOf => \&Plugins::MallardHelper::AlbumGenres::genresOf, firstOf => sub { $_[0]{sortArtist} || $_[0]{subtitle} || '' },
		yearOf => sub { my $y = $_[0]{year}; defined $y && $y =~ /^-?\d+(?:\.\d+)?$/ && $y > 0 ? 0 + $y : undef }, labelOf => $labelOf || sub { undef },
		formatOf => sub { $_[0]{quality} || undef }, factsOf => \&factsOf, typeOf => sub { $_[0]{kinds} || undef },
		favOf => sub { my $al = shift; $fav->($al->{title}, $al->{subtitle}) || $fav->($al->{origTitle} || $al->{title}, $al->{origArtist} || $al->{subtitle}) } };
}

# The whole answer (lib/shelf-routes.js): each album's Formats tile (q), the tiles in order, and what the tabs' messages rest on.
sub answer {
	my ($albums, $favKeys, $labelOf) = @_;
	my $shelf = buildShelf($albums, fns($favKeys, $labelOf));
	$_->{q} = keyOf($_->{fx}) for @{ $shelf->{albums} };
	$shelf->{formats} = ordered([ map { $_->{fx} } @{ $shelf->{albums} } ]);
	my ($withFormat, $withGenres, $favourites) = (0, 0, 0);
	for (@{ $shelf->{albums} }) { $withFormat++ if $_->{fx}; $withGenres++ if @{ $_->{g} }; $favourites++ if $_->{fv} }
	$shelf->{facts} = { native => \1, albums => 0 + @{ $shelf->{albums} }, withFormat => $withFormat, withGenres => $withGenres, favourites => $favourites };
	return $shelf;
}

# For the parity test: favourites as a list of keys.
sub _kindsList { \@KINDS }
sub _answer { my ($albums, $keys) = @_; answer($albums, { map { ($_ => 1) } @$keys }) }

1;
