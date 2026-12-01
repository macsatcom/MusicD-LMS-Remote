package Plugins::MallardHelper::Favourites;

# THE APP'S OWN FAVOURITES, IN THE PLUGIN (bug-list item 70, Step 3): a port of lib/favourites.js — keyFor (the FOURTH copy
# of it, after lib/favourites.js, public/app.js and Mallard's FavouriteKey.kt: change one, change all four; the parity test
# runs this one over the server's table) and the Favourites screen's list. The favourites themselves are the store's
# "favourites" document (favourites.json as the server keeps it).

use strict;
use utf8;
use Encode ();
use Plugins::MallardHelper::Fold;
use Plugins::MallardHelper::Search;

use constant MAX_ENTRIES => 5000;

# Case, accents and punctuation all collapse: "Björk" == "Bjork", "Vol. 1" == "Vol 1".
sub norm {
	my $s = Plugins::MallardHelper::Fold::nfkd(lc('' . (shift // '')));
	$s =~ s/[\x{0300}-\x{036f}]//g;
	$s =~ s/[^a-z0-9]+/ /g;
	$s =~ s/\s+/ /g;
	$s =~ s/^ | $//g;
	return $s;
}

# A fold that KEEPS punctuation and symbols, for titles that have nothing else ("<|°_°|>", "+", "!!!").
sub symFold {
	my $s = Plugins::MallardHelper::Fold::nfkd(lc('' . (shift // '')));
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
	my $byKey = $records ? Plugins::MallardHelper::Search::tableOf('favKey', $records, sub {
		my %m; for my $rec (@{ $_[0] }) { my $k = keyFor($rec->{title}, $rec->{subtitle}); $m{$k} //= $rec if defined $k } \%m }) : {};
	my @sorted = sort { ($b->{at} || 0) <=> ($a->{at} || 0) } @$rows;
	return { total => 0 + @sorted, albums => [ map {
		my $r = $_;
		my $live = $records ? $byKey->{ $r->{key} } : undef;
		+{ key => $r->{key}, (exists $r->{title} ? (title => $r->{title}) : ()), subtitle => $r->{artist} || '', image_key => ($live && $live->{image_key}) || $r->{image_key} || undef,
			source => $r->{source} || ($live && $live->{source}) || undef, qobuz_id => $r->{qobuz_id} || undef,
			offset => $live ? 0 + $live->{offset} : undef, (exists $r->{at} ? (at => $r->{at}) : ()) };
	} @sorted ] };
}

sub _str { my $v = shift; my $s = defined $v ? "$v" : ''; $s =~ s/^\s+|\s+$//g; $s }   # String(v || "").trim()
sub _or { for (@_) { return $_ if defined $_ && "$_" ne '' } return undef }

# An album added over the stored [rows] (or refreshed in place, keeping when it was first favourited): { rows, rec }.
sub addRow {
	my ($rows, $album, $now) = @_;
	my $title = _str(ref $album ? $album->{title} : undef);
	my $artist = _str(ref $album ? _or($album->{artist}, $album->{subtitle}) : undef);
	my $k = keyFor($title, $artist);
	return { rows => $rows, rec => undef } unless defined $k;
	my @out = @$rows;
	my ($at) = grep { $out[$_]{key} eq $k } 0 .. $#out;
	my $rec = { key => $k, title => $title, artist => $artist, source => _or($album->{source}), image_key => _or($album->{image_key}),
		qobuz_id => _or($album->{qobuz_id}), extid => _or($album->{extid}), lms_url => _or($album->{lms_url}),
		at => (defined $at ? ($out[$at]{at} || $now) : $now) };
	if (!defined $at) {
		push @out, $rec;
		while (@out > MAX_ENTRIES) {   # the OLDEST goes
			my $oldest = 0;
			for my $i (1 .. $#out) { $oldest = $i if ($out[$i]{at} || 0) < ($out[$oldest]{at} || 0) }
			splice @out, $oldest, 1;
		}
	}
	else { $out[$at] = $rec }
	return { rows => \@out, rec => $rec };
}

sub removeRow {
	my ($rows, $title, $artist) = @_;
	my $k = keyFor($title, $artist);
	return { rows => $rows, had => \0 } unless defined $k;
	my @out = grep { $_->{key} ne $k } @$rows;
	return { rows => \@out, had => (@out != @$rows ? \1 : \0) };
}

# One album's state flipped ([want] forces a direction): { rows, on } on the resulting state.
sub toggleRows {
	my ($rows, $album, $want, $now) = @_;
	my $title = _str($album->{title});
	my $artist = _str(_or($album->{artist}, $album->{subtitle}));
	my $k = keyFor($title, $artist);
	return { rows => $rows, on => \0 } unless defined $k;
	my $on = (grep { $_->{key} eq $k } @$rows) ? 1 : 0;
	my $target = defined $want ? ($want ? 1 : 0) : !$on ? 1 : 0;
	return { rows => $rows, on => ($on ? \1 : \0) } if $target == $on;
	return { rows => ($target ? addRow($rows, $album, $now)->{rows} : removeRow($rows, $title, $artist)->{rows}), on => ($target ? \1 : \0) };
}

# JavaScript's encodeURIComponent: UTF-8, everything but A-Z a-z 0-9 - _ . ! ~ * ' ( ) escaped (Lyrion's own URI::Escape set).
sub encodeURIComponent {
	my $b = Encode::encode('UTF-8', '' . (shift // ''));
	$b =~ s/([^A-Za-z0-9\-_.!~*'()])/sprintf('%%%02X', ord($1))/ge;
	return $b;
}

# lib/lms.js decodeUrlLoose: decodeURIComponent, else the text as it is (a bad escape or bytes that aren't UTF-8).
sub decodeUrlLoose {
	my $s = '' . (shift // '');
	return $s if $s =~ /%(?![0-9A-Fa-f]{2})/;
	(my $b = $s) =~ s/%([0-9A-Fa-f]{2})/chr(hex($1))/ge;
	return $s if $b =~ /[^\x00-\xff]/;   # characters already: escapes of them can't be bytes of one string
	my $u = eval { Encode::decode('UTF-8', $b, Encode::FB_CROAK()) };
	return defined $u ? $u : $s;
}

# lib/lms.js favouriteUrl: the address Lyrion files an album's favourite under (Slim::Schema::Album::url).
sub favouriteUrl {
	my $o = shift;
	return $o->{favUrl} if _or($o->{favUrl});
	return $o->{extid} if _or($o->{extid});
	return undef unless _or($o->{title});
	return 'db:album.title=' . encodeURIComponent($o->{title}) . '&contributor.name=' . encodeURIComponent($o->{artist} // '');
}

# The address [album] is filed under: the library record's (by offset when sent, else by name), from its ORIGINAL name;
# else a catalogue album's extid. undef: nothing to point at yet. [find]: Browse.pm findRecordByName over [index].
sub lmsUrlFor {
	my ($index, $album, $find) = @_;
	my $rec;
	my $off = $album->{offset};
	$rec = $index->{byOffset}{ 0 + $off } if defined $off && !ref $off && "$off" =~ /^\s*-?\d+(?:\.\d+)?\s*$/;
	$rec = $find->($album->{title}, $album->{artist}) if !$rec && _or($album->{title});
	return favouriteUrl({ favUrl => $rec->{favUrl}, extid => $rec->{extid}, title => _or($rec->{origTitle}, $rec->{title}), artist => _or($rec->{origArtist}, $rec->{subtitle}) }) if $rec;
	return _or($album->{extid}) // (_or($album->{qobuz_id}) ? "qobuz:album:$album->{qobuz_id}" : undef);
}

# For the parity test.
sub _lmsUrl {
	my ($records, $album) = @_;
	require Plugins::MallardHelper::Browse;
	my $ix = { records => $records, byOffset => { map { ($_->{offset} => $_) } @$records } };
	return lmsUrlFor($ix, $album, sub { Plugins::MallardHelper::Browse::findRecordByName($ix, @_) });
}

1;
