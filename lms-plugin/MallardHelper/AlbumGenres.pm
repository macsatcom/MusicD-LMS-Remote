package Plugins::MallardHelper::AlbumGenres;

# EVERY GENRE OF AN ALBUM (bug-list items 74/78): lib/albumgenres.js's copy — its main genre first (the first track's
# first), then every other genre of its tracks, those on most tracks first, then by name. lib/plugin-parity.test.js holds
# the two alike.

use strict;

# [main] first, then [counts] (each [name, tracks]) by most tracks, then name.
sub orderGenres {
	my ($main, $counts) = @_;
	my @rest = sort { (($b->[1] || 0) <=> ($a->[1] || 0)) || ("$a->[0]" cmp "$b->[0]") }
		grep { ref $_ eq 'ARRAY' && defined $_->[0] && length $_->[0] } @{ $counts || [] };
	return unionGenres([ (defined $main && length $main) ? [$main] : [], [ map { '' . $_->[0] } @rest ] ]);
}

# The lists joined in order, each name once.
sub unionGenres {
	my ($lists) = @_;
	my (@out, %had);
	for my $l (@{ $lists || [] }) {
		next unless ref $l eq 'ARRAY';
		for my $g (@$l) {
			my $s = defined $g ? '' . $g : '';
			push @out, $s if length $s && !$had{$s}++;
		}
	}
	return \@out;
}

# A record's genres: `genres` when it has them, else its one `genre`.
sub genresOf {
	my ($rec) = @_;
	return [ map { '' . $_ } @{ $rec->{genres} } ] if $rec && ref $rec->{genres} eq 'ARRAY' && @{ $rec->{genres} };
	return $rec && $rec->{genre} ? [ '' . $rec->{genre} ] : [];
}

# Stamps [rec] with its genres from [factsOf] (a Lyrion album id → its facts): its own genre, its primary part's, then
# every other part's; `genre` filled when it had none.
sub stamp {
	my ($rec, $factsOf) = @_;
	my @ids = ref $rec->{partIds} eq 'ARRAY' && @{ $rec->{partIds} } ? map { '' . $_ } @{ $rec->{partIds} } : ('' . $rec->{id});
	my @lists = map {
		my $f = $factsOf->($_);
		!$f ? [] : ref $f->{genres} eq 'ARRAY' && @{ $f->{genres} } ? $f->{genres} : $f->{genre} ? [ $f->{genre} ] : [];
	} @ids;
	my $all = unionGenres([ $rec->{genre} ? [ $rec->{genre} ] : [], @lists ]);
	return unless @$all;
	$rec->{genre} = $all->[0] unless $rec->{genre};
	$rec->{genres} = $all;
}

# For the parity test: the record after stamp, given [facts] keyed by id.
sub _stamp { my ($rec, $facts) = @_; stamp($rec, sub { $facts->{ $_[0] } }); +{ map { defined $rec->{$_} ? ($_ => $rec->{$_}) : () } qw(genre genres) } }

1;
