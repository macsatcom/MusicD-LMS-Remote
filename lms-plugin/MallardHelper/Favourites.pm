package Plugins::MallardHelper::Favourites;

# THE APP'S OWN FAVOURITES, IN THE PLUGIN (bug-list item 70, Step 3): a port of lib/favourites.js — keyFor (the FOURTH copy
# of it, after lib/favourites.js, public/app.js and Mallard's FavouriteKey.kt: change one, change all four; the parity test
# runs this one over the server's table) and the Favourites screen's list. The favourites themselves are the store's
# "favourites" document (favourites.json as the server keeps it).

use strict;
use utf8;
use Unicode::Normalize ();

# Case, accents and punctuation all collapse: "Björk" == "Bjork", "Vol. 1" == "Vol 1".
sub norm {
	my $s = Unicode::Normalize::NFKD(lc('' . (shift // '')));
	$s =~ s/[\x{0300}-\x{036f}]//g;
	$s =~ s/[^a-z0-9]+/ /g;
	$s =~ s/\s+/ /g;
	$s =~ s/^ | $//g;
	return $s;
}

# A fold that KEEPS punctuation and symbols, for titles that have nothing else ("<|°_°|>", "+", "!!!").
sub symFold {
	my $s = Unicode::Normalize::NFKD(lc('' . (shift // '')));
	$s =~ s/[\x{0300}-\x{036f}]//g;
	$s =~ s/\s+/ /g;
	$s =~ s/^\s+|\s+$//g;
	return $s;
}

# An album's favourite key: its folded title (symbols kept when that is all it has) and artist. undef: no title.
sub keyFor {
	my ($title, $artist) = @_;
	my $t = norm($title);
	$t = symFold($title) unless length $t;
	return undef unless length $t;
	return $t . '|' . norm($artist);
}

# The rows as stored ({ entries } or, older, a bare list), each with a key.
sub rowsOf {
	my $j = shift;
	my $rows = ref $j eq 'ARRAY' ? $j : ref $j eq 'HASH' && ref $j->{entries} eq 'ARRAY' ? $j->{entries} : [];
	return [ grep { ref $_ eq 'HASH' && $_->{key} } @$rows ];
}

# The Favourites screen: newest first, each with its current offset (undef: not in the library) and the live art.
sub listOut {
	my ($rows, $records) = @_;
	my %byKey;
	if ($records) {
		for my $rec (@$records) { my $k = keyFor($rec->{title}, $rec->{subtitle}); $byKey{$k} //= $rec if defined $k }
	}
	my @sorted = sort { ($b->{at} || 0) <=> ($a->{at} || 0) } @$rows;
	return { total => scalar @sorted, albums => [ map {
		my $r = $_;
		my $live = $records ? $byKey{ $r->{key} } : undef;
		+{ key => $r->{key}, (exists $r->{title} ? (title => $r->{title}) : ()), subtitle => $r->{artist} || '', image_key => ($live && $live->{image_key}) || $r->{image_key} || undef,
			source => $r->{source} || ($live && $live->{source}) || undef, qobuz_id => $r->{qobuz_id} || undef,
			offset => $live ? 0 + $live->{offset} : undef, (exists $r->{at} ? (at => $r->{at}) : ()) };
	} @sorted ] };
}

1;
