package Plugins::MallardHelper::ArtistInfo;

# AN ARTIST'S PAGE AND AN ALBUM'S ABOUT TEXT, THE PURE HALF (bug-list item 70, Step 5): lib/albuminfo.js's decodeEntities,
# stripHtml, unwrapLines, clampText, maiText, normalizePhotoUrl, maiPhotoUrls, memberHit and membersOf — the Music &
# Artist Information plugin's text made plain, its photo addresses, MusicBrainz's band members.
# lib/plugin-parity-apps.test.js holds them to the server's. Change one, change both. Lengths are JavaScript's: UTF-16
# code units (a character past U+FFFF counts two).

use strict;
use utf8;
use Plugins::MallardHelper::JS;

use constant MAX_TEXT => 6000;
my $WS = $Plugins::MallardHelper::JS::WS;
my %NAMED = (amp => '&', lt => '<', gt => '>', quot => '"', apos => "'", nbsp => ' ', hellip => '...', mdash => "\x{2014}",
	ndash => "\x{2013}", copy => "\x{a9}", reg => "\x{ae}", lsquo => "\x{2018}", rsquo => "\x{2019}", ldquo => "\x{201c}", rdquo => "\x{201d}",
	eacute => "\x{e9}");

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _cp { no warnings; my $n = shift; $n == $n && $n >= 0 && $n <= 0x10FFFF ? chr($n) : '' }   # String.fromCodePoint; past it: ""

sub decodeEntities {
	my $s = _t($_[0]) ? Plugins::MallardHelper::JS::str($_[0]) : '';
	{ no warnings; $s =~ s/&#x([0-9a-fA-F]+);?/_cp(hex $1)/ge; }
	$s =~ s/&#([0-9]+);?/_cp(0 + $1)/ge;
	$s =~ s/&([a-zA-Z][a-zA-Z0-9]*);?/exists $NAMED{ lc $1 } ? $NAMED{ lc $1 } : $&/ge;
	return $s;
}

sub stripHtml {
	my $s = _t($_[0]) ? Plugins::MallardHelper::JS::str($_[0]) : '';
	$s =~ s/<script[\s\S]*?<\/script>/ /gi;
	$s =~ s/<style[\s\S]*?<\/style>/ /gi;
	$s =~ s/<br$WS*\/?$WS*>/\n/gi;
	$s =~ s/<\/?(?:p|div|h[0-9]|li)[^>]*>/\n/gi;
	$s =~ s/<[^>]+>//g;
	$s = decodeEntities($s);
	$s =~ s/[ \t]+/ /g;
	$s =~ s/\n[ \t]+/\n/g;
	$s =~ s/\n{3,}/\n\n/g;
	return Plugins::MallardHelper::JS::trim($s);
}

# Text hard-wrapped at a fixed width joined back into its paragraphs (with blank lines: every single break inside one is
# a wrap; without: a break after a sentence's end is kept).
sub unwrapLines {
	my $s = shift;
	return $s unless _t($s);
	(my $t = Plugins::MallardHelper::JS::str($s)) =~ s/\r\n?/\n/g;
	my $blank = $t =~ /\n[ \t]*\n/ ? 1 : 0;
	return join "\n\n", map {
		(my $p = $_) =~ s{([^\n]*)\n(?=[^\n])}{ my $line = $1; (!$blank && $line =~ /[.!?:"\x{201d})]$WS*\z/) ? "$line\n" : do { $line =~ s/$WS+\z//; "$line " } }ge;
		$p;
	} split /\n[ \t]*\n/, $t, -1;
}

# JavaScript's length of [s]: UTF-16 code units.
sub u16len { my $s = shift; my $n = () = $s =~ /[^\x{0}-\x{FFFF}]/g; length($s) + $n }

sub clampText {
	my $s = shift;
	return $s unless _t($s);
	return $s if u16len($s) <= MAX_TEXT;
	my ($cut, $units) = ('', 0);   # s.slice(0, MAX_TEXT): whole characters while they fit
	for my $c (split //, $s) { my $w = ord($c) > 0xFFFF ? 2 : 1; last if $units + $w > MAX_TEXT; $cut .= $c; $units += $w }
	my $at = rindex($cut, '. ');
	my $stop = $at < 0 ? -1 : u16len(substr($cut, 0, $at));
	return ($stop > MAX_TEXT * 0.5 ? substr($cut, 0, $at + 1) : $cut) . " \x{2026}";
}

# The plugin's text for [field] as plain text, or undef for a one-liner.
sub maiText {
	my ($r, $field) = @_;
	return undef unless ref $r eq 'HASH';
	my $raw = _t($r->{$field}) ? $r->{$field} : _t($r->{text}) ? $r->{text} : undef;
	return undef unless defined $raw;
	my $text = clampText(unwrapLines(stripHtml($raw)));
	return _t($text) && u16len($text) >= 40 ? $text : undef;
}

sub normalizePhotoUrl {
	my $u = shift;
	return undef unless defined $u && !ref $u && !Plugins::MallardHelper::JS::isNum($u) && length $u;   # a string, not empty
	return $u if $u =~ m{^https?://}i;
	(my $rel = $u) =~ s{^/}{};
	return $rel =~ m{^(?:imageproxy|plugins|music|html)/}i ? "/$rel" : undef;
}

sub maiPhotoUrls {
	my $r = shift;
	my (@out, %seen);
	my $push = sub { my $n = normalizePhotoUrl(shift); push @out, $n if defined $n && !$seen{$n}++ };
	if (ref $r eq 'HASH') {
		$push->($r->{$_}) for qw(url artist_image photo);
		for my $it (@{ ref $r->{item_loop} eq 'ARRAY' ? $r->{item_loop} : [] }) { next unless ref $it eq 'HASH'; $push->($it->{url}); $push->($it->{image}) }
	}
	return \@out;
}

# MusicBrainz's artist search answer: the first artist it is sure of (score 90+), or undef.
sub memberHit {
	my $q = shift;
	my ($hit) = grep { ref $_ eq 'HASH' && do { my $n = Plugins::MallardHelper::JS::num($_->{score}); defined $n && $n >= 90 } }
		@{ ref $q eq 'HASH' && ref $q->{artists} eq 'ARRAY' ? $q->{artists} : [] };
	return $hit;
}

# An artist's "member of band" relations: its members (backward) and the bands it belongs to (forward), each name once.
sub membersOf {
	my $full = shift;
	my (@members, @memberOf, %seen);
	for my $rel (@{ ref $full eq 'HASH' && ref $full->{relations} eq 'ARRAY' ? $full->{relations} : [] }) {
		next unless ref $rel eq 'HASH' && ($rel->{type} // '') eq 'member of band' && ref $rel->{artist} eq 'HASH' && _t($rel->{artist}{name});
		my $nm = $rel->{artist}{name};
		next if $seen{$nm}++;
		push @{ ($rel->{direction} // '') eq 'backward' ? \@members : \@memberOf }, $nm;
	}
	return { members => \@members, memberOf => \@memberOf };
}

1;
