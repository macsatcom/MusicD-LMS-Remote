package Plugins::MallardHelper::Offsets;

# STABLE OFFSETS (bug-list item 233). An album's offset is how both apps name it to the plugin: an album page, a
# selection, a tag, an edit, a merge, a track (offset + place). It was the album's PLACE in Lyrion's albums query, so
# any album added or gone moved every offset after it: a page opened before a rebuild (a scan, an online import, an
# edit) then edited, merged, tagged or played THE ALBUM NEXT TO IT. Now an album keeps its offset across builds and
# restarts (an album gone and back gets its own again), and an album new to the library gets a number never used
# before, so an offset from an old page names the same album or none. The first build keeps today's offsets (their places), so nothing moves at the upgrade.
#   keyOf($row)              what an album is, build to build: its title, artist and Lyrion extid as Lyrion names them
#   assign($rows, $map)      pure: each row's offset from [map] ({ next, keys }); the new map, or undef with none given
#                            when the rows keep their places
#   stable($rows)            assign with the map kept in Lyrion's cache folder (mallard-offsets.json)

use strict;
use JSON::XS ();
use File::Spec::Functions qw(catfile);

my $JSON = JSON::XS->new->utf8->canonical;

sub keyOf { my $r = shift; join "\0", lc($r->{title} // ''), lc($r->{subtitle} // ''), $r->{extid} // '' }

sub assign {
	my ($rows, $map) = @_;
	my %old = ref $map eq 'HASH' && ref $map->{keys} eq 'HASH' ? %{ $map->{keys} } : ();
	my $first = !(ref $map eq 'HASH' && ref $map->{keys} eq 'HASH');
	my $next = $first ? 0 : 0 + ($map->{next} || 0);
	# every album ever seen keeps its number, here or not: one missing from a build (a scan part-way, Lyrion's library
	# cleared and scanned again) gets its own back when it returns
	my (%n, %taken, @fresh);
	my %keys = %old;
	for my $r (@$rows) {
		my $k = keyOf($r);
		my $i = ++$n{$k};
		$k .= "\0$i" if $i > 1;   # two albums Lyrion names alike: told apart by their order
		my $o = $first ? $r->{offset} : $old{$k};
		if (defined $o && !$taken{$o}++) { $r->{offset} = 0 + $o; $keys{$k} = 0 + $o; $next = $o + 1 if $o >= $next }
		else { push @fresh, [$r, $k] }
	}
	for my $f (@fresh) { $f->[0]{offset} = $next; $keys{ $f->[1] } = $next; $taken{$next} = 1; $next++ }
	return { next => 0 + $next, keys => \%keys };
}

sub _file {
	my $dir = eval { Slim::Utils::Prefs::preferences('server')->get('cachedir') };
	return $dir ? catfile($dir, 'mallard-offsets.json') : undef;
}

sub stable {
	my $rows = shift;
	my $file = _file() or return;
	my $map;
	if (open(my $fh, '<', $file)) { local $/; my $raw = <$fh>; close $fh; $map = eval { $JSON->decode($raw) } }
	my $new = assign($rows, $map);
	return if $map && $JSON->encode($map) eq $JSON->encode($new);
	if (open(my $fh, '>', "$file.tmp")) { print $fh $JSON->encode($new); close $fh; rename "$file.tmp", $file }
}

1;
