package Plugins::MallardHelper::Artists;

# EVERY ARTIST (owner, bug-list item 161) = lib/artists.js artistsPage (lib/artists.test.js runs both): every act the
# library's albums are credited to, one per identity (Search::artistKey), how many albums, the first album's cover;
# A to Z (Search::sortKey), most albums, or at random (Views::seededRank); found by part of a name; a page of it.
# GET /mallard/api/artists?sort=az|albums|random&offset&limit[&seed][&q] (ApiBrowse.pm).

use strict;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::Views;

my %SORT = map { ($_ => 1) } qw(az za albums fewest random);
use constant PAGE => 120;
use constant MOST => 500;

sub _int { my $v = shift; defined $v && !ref $v && "$v" =~ /^\s*([-+]?\d+)/ ? $1 + 0 : 0 }   # parseInt, NaN as 0

sub artistsPage {
	my ($records, $ask) = @_;
	$ask ||= {};
	my (%acts, @order);
	for my $r (@{ $records || [] }) {
		my %seen;
		for my $a (@{ $r->{artistNames} || [] }) {
			my $id = (defined $a->{k} && length $a->{k}) ? $a->{k} : ($a->{n} // '');
			next if !length $id || $seen{$id}++;
			if (my $had = $acts{$id}) { $had->{count}++; $had->{image_key} = $r->{image_key} if !$had->{image_key} && $r->{image_key} }
			else { push @order, $id; $acts{$id} = { name => $a->{name}, id => $id, n => $a->{n} // '', k => $a->{k} // '', count => 1, image_key => ($r->{image_key} || undef) } }
		}
	}
	my @list = map { $acts{$_} } @order;
	my $raw = defined $ask->{q} && !ref $ask->{q} ? '' . $ask->{q} : '';
	my $q = Plugins::MallardHelper::Search::normalize($raw);
	if (length $q) {
		my $qk = Plugins::MallardHelper::Search::artistKey($raw);
		@list = grep { index($_->{n}, $q) >= 0 || (length($qk) && length($_->{k}) && index($_->{k}, $qk) >= 0) } @list;
	}
	my $sort = defined $ask->{sort} && $SORT{ '' . $ask->{sort} } ? '' . $ask->{sort} : 'az';
	$_->{sk} = Plugins::MallardHelper::Search::sortKey($_->{name}) for @list;
	if ($sort eq 'albums') { @list = sort { $b->{count} <=> $a->{count} || $a->{sk} cmp $b->{sk} || $a->{id} cmp $b->{id} } @list }
	elsif ($sort eq 'fewest') { @list = sort { $a->{count} <=> $b->{count} || $a->{sk} cmp $b->{sk} || $a->{id} cmp $b->{id} } @list }
	elsif ($sort eq 'za') { @list = sort { $b->{sk} cmp $a->{sk} || $b->{id} cmp $a->{id} } @list }
	elsif ($sort eq 'random') {
		my $seed = _int($ask->{seed}) || 1;
		$_->{rank} = Plugins::MallardHelper::Views::seededRank($_->{id}, $seed) for @list;
		@list = sort { $a->{rank} <=> $b->{rank} || $a->{id} cmp $b->{id} } @list;
	}
	else { @list = sort { $a->{sk} cmp $b->{sk} || $a->{id} cmp $b->{id} } @list }
	my $total = 0 + @list;
	my $offset = _int($ask->{offset}); $offset = 0 if $offset < 0; $offset = $total if $offset > $total;
	my $limit = _int($ask->{limit}) || PAGE; $limit = 1 if $limit < 1; $limit = MOST if $limit > MOST;
	my $end = $offset + $limit; $end = $total if $end > $total;
	return { artists => [ map { +{ name => $_->{name}, albumCount => 0 + $_->{count}, image_key => $_->{image_key} } } @list[$offset .. $end - 1] ],
		offset => 0 + $offset, total => 0 + $total };
}

1;
