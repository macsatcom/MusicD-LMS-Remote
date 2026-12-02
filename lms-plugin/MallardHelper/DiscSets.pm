package Plugins::MallardHelper::DiscSets;

# DISC SETS MERGED BY THEMSELVES (bug-list item 79): lib/discsets.js's copy — albums by one artist whose titles differ
# only by a disc marker ("(Disc 2)", "[CD 2]", " - Disc 2", "(Disc 1) (YMXA-10718)", or "(2)" in a set with its 1 and 2),
# each disc once, joined in disc order as merges "auto:<set>"; a set the owner unmerged (`refused`) never again.
# lib/plugin-parity.test.js holds the two alike.

use strict;
use utf8;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::Layers;

my $WSC = $Plugins::MallardHelper::JS::WSC;
my $DISC      = qr/^(.*?)[${WSC}\-–—:,]*[(\[{][$WSC]*(?:discs?|disks?|cd)[$WSC]*\.?[$WSC]*([0-9]{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|[a-h])(?:[$WSC]*(?:of|\/)[$WSC]*[0-9]{1,3})?[$WSC]*[)\]}]([$WSC]*[(\[{][^()\[\]{}]*[)\]}])?[$WSC]*$/si;
my $BARE_DISC = qr/^(.*?)[${WSC}\-–—:,]+(?:discs?|disks?|cd)[$WSC]*\.?[$WSC]*([0-9]{1,3}|one|two|three|four|five|six|seven|eight|nine|ten)(?:[$WSC]*(?:of|\/)[$WSC]*[0-9]{1,3})?$/si;
# A disc's number as its marker says it: 2, "Two", "B" (discsets.js discNumber, item 112).
my @WORDS = qw(one two three four five six seven eight nine ten);
sub _discNumber { my $w = lc shift; return 0 + $w if $w =~ /^[0-9]+$/; for my $i (0 .. $#WORDS) { return $i + 1 if $WORDS[$i] eq $w } return ord($w) - 96 }
my $NUMBER    = qr/^(.*?)[$WSC]*\(([0-9]{1,3})\)[$WSC]*$/s;
# "Title 2" with no brackets (item 121): a set only with its 1 and 2, one year, never after "Vol"/"Part" or on the artist's name.
my $TRAILING  = qr/^(.*?[^$WSC])[$WSC]+([0-9]{1,3})$/s;
my $SERIES    = qr/(?:^|[$WSC])(?:vol|vols|volume|volumes|part|pt|no|nr|number|chapter|chap|book|act|episode|ep|series|season|op|opus|#)\.?$/i;
my $MAX_DISC  = 240;

sub _trim { Plugins::MallardHelper::JS::trim(defined $_[0] ? $_[0] : '') }

# A title's disc marker: { base, n, style } or undef.
sub discOf {
	my $t = _trim(shift);
	if ($t =~ $DISC)      { my ($b, $n, $c) = ($1, $2, $3); return { base => _trim($b), n => _discNumber($n), style => defined $c ? 'disc+cat' : 'disc' } if length _trim($b) }
	if ($t =~ $BARE_DISC) { my ($b, $n) = ($1, $2); return { base => _trim($b), n => _discNumber($n), style => 'disc' } if length _trim($b) }
	if ($t =~ $NUMBER)    { my ($b, $n) = ($1, $2); return { base => _trim($b), n => 0 + $n, style => 'number' } if length _trim($b) }
	if ($t =~ $TRAILING)  { my ($b, $n) = ($1, $2); return { base => _trim($b), n => 0 + $n, style => 'bare' } if length _trim($b) && _trim($b) !~ $SERIES && $b =~ /[^0-9$WSC.,]/ }
	return undef;
}

# A disc's marker only when its number is a disc's: 1 to 240.
sub _discMark { my $d = discOf(shift); return $d && $d->{n} >= 1 && $d->{n} <= $MAX_DISC ? $d : undef }

# The library's disc sets as merges ([taken]: { partKey => 1 } the owner's merges hold; [refused]: the sets unmerged).
sub discSets {
	my ($rows, $taken, $refused) = @_;
	my %no = map { ($_ => 1) } @{ $refused || [] };
	my (%sets, @order);
	for my $row (@{ $rows || [] }) {
		my $title  = '' . ($row->{origTitle} || $row->{title} || '');
		my $artist = '' . ($row->{origArtist} || $row->{subtitle} || '');
		my $d = _discMark($title) or next;
		next unless $artist =~ /[^$WSC]/;
		next if $d->{style} eq 'bare' && Plugins::MallardHelper::Search::artistKey($d->{base}) eq Plugins::MallardHelper::Search::artistKey($artist);
		my $key = Plugins::MallardHelper::Layers::partKey($title, $artist);
		next if !defined $key || $taken->{$key};
		my $set = $d->{style} . '|' . Plugins::MallardHelper::Search::artistKey($artist) . '|' . Plugins::MallardHelper::Search::normalize($d->{base});
		next if $no{$set};
		push @order, $set unless $sets{$set};
		my $s = $sets{$set} ||= { base => $d->{base}, artist => $artist, parts => [] };
		push @{ $s->{parts} }, { n => $d->{n}, row => $row };
	}
	my @out;
	for my $set (@order) {
		my $s = $sets{$set};
		my @ns = map { $_->{n} } @{ $s->{parts} };
		my %seen; my $dup = grep { $seen{$_}++ } @ns;
		next if @ns < 2 || $dup;
		next if $set =~ /^(?:number|bare)\|/ && !($seen{1} && $seen{2});
		my %years = map { ($_ => 1) } grep { $_ } map { my $y = $_->{row}{year}; defined $y && $y =~ /^[0-9]+$/ ? 0 + $y : 0 } @{ $s->{parts} };
		next if $set =~ /^bare\|/ && keys(%years) > 1;   # "Now 1" and "Now 2", years apart: two records
		my @parts = map {
			my $row = $_->{row};
			my ($ot, $oa) = ('' . ($row->{origTitle} || $row->{title} || ''), '' . ($row->{origArtist} || $row->{subtitle} || ''));
			{ key => Plugins::MallardHelper::Layers::partKey($ot, $oa), title => '' . ($row->{title} // ''), artist => '' . ($row->{subtitle} // ''),
				origTitle => $ot, origArtist => $oa, id => (defined $row->{id} ? '' . $row->{id} : undef) }
		} sort { $a->{n} <=> $b->{n} } @{ $s->{parts} };
		push @out, { id => "auto:$set", auto => 1, title => $s->{base}, artist => $s->{artist}, at => 0, parts => \@parts };
	}
	return \@out;
}

# For the parity test: the sets, given [taken] as a list of keys.
sub _sets { my ($rows, $taken, $refused) = @_; discSets($rows, { map { ($_ => 1) } @{ $taken || [] } }, $refused) }

1;
