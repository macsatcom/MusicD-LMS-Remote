package Plugins::MallardHelper::ApiBrowse;

# THE LIBRARY'S BROWSE ROUTES, SERVED BY LYRION (bug-list item 70, Step 3), in the server's shapes:
#   GET /mallard/api/artist-albums?artist=    an artist's albums, primary and featured (Browse.pm + Lyrion's contributors)
#   GET /mallard/api/library-stats            { albums, building }
#   GET /mallard/api/filters/genres           Lyrion's genres with their album counts, biggest first (kept 5 minutes)
#   GET /mallard/api/filters/decades          the decades, newest first
#   GET /mallard/api/filters/tags, /mallard/api/home/genre-groups   the server's empty answers
#   GET /mallard/api/home/unplayed            albums not played in [months]
#   GET /mallard/api/random-albums            lib/randomalbums.js: today's set (kept in the store's home-picks, as the
#                                             server keeps it), or a genre's or a decade's draw
# Each route is called with the request's query and a done(code, data).

use strict;
use Plugins::MallardHelper::Browse;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::Store;
use Plugins::MallardHelper::Views;

use constant SET_SIZE => 96;        # lib/randomalbums.js SET_SIZE
use constant GENRES_FOR => 5 * 60;  # index.js GENRES_CACHE_MAX_AGE_MS

my ($genres, $genresAt) = (undef, 0);
my %held;   # today's random set while a server mirrors the store (the plugin keeps nothing then): { key, value }

sub routes {
	return ('artist-albums' => \&_artistAlbums, 'library-stats' => \&_stats, 'filters/genres' => \&_genres, 'filters/decades' => \&_decades,
		'filters/tags' => sub { $_[1]->(200, { tags => [] }) }, 'home/genre-groups' => sub { $_[1]->(200, { groups => [] }) },
		'home/unplayed' => \&_unplayed, 'random-albums' => \&_random);
}

sub _one { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }
sub _int { my $v = _one(shift); defined $v && "$v" =~ /^\s*([-+]?\d+)/ ? $1 + 0 : undef }   # JavaScript's parseInt; undef: NaN
sub _out { [ map { Plugins::MallardHelper::Views::albumOut($_) } @_ ] }
sub _shown { my $i = shift; $i->{shown} || $i->{records} }
sub _main { my ($ix, $rec) = @_; $rec && defined $rec->{versionOf} ? $ix->{byOffset}{ $rec->{versionOf} } : $rec }
sub _plays { my ($p) = Plugins::MallardHelper::Store::doc('plays'); ref $p eq 'ARRAY' ? $p : [] }
sub _ask { my $r = eval { Slim::Control::Request::executeRequest(undef, [@_]) }; $r }

sub _artistAlbums {
	my ($q, $done) = @_;
	my $artist = _one($q->{artist}) // ''; $artist =~ s/^\s+|\s+$//g;
	return $done->(400, { error => 'artist required' }) unless length $artist;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		return $done->(200, { artist => $artist, primary => [], featured => [] }) unless @{ $ix->{records} };
		# Lyrion's contributors (its own search is literal: every spelling of the artist), each one's albums — additive
		my $key = Plugins::MallardHelper::Search::artistKey($artist); $key = Plugins::MallardHelper::Search::normalize($artist) unless length($key // '');
		my (@ids, %seen);
		for my $sp (@{ Plugins::MallardHelper::Browse::artistSpellings($ix, $artist) }) {
			my $found = _ask('artists', 0, 20, "search:$sp") or next;
			for my $c (@{ $found->getResult('artists_loop') || [] }) {
				next if Plugins::MallardHelper::Search::artistKey($c->{artist} // '') ne $key || $seen{ $c->{id} }++;
				my $albums = _ask('albums', 0, 500, 'sort:album', "artist_id:$c->{id}") or next;
				push @ids, map { "$_->{id}" } @{ $albums->getResult('albums_loop') || [] };
			}
		}
		$done->(200, Plugins::MallardHelper::Browse::artistAlbums($ix, $artist, \@ids));
	});
}

sub _stats {
	my ($q, $done) = @_;
	my $ix = Plugins::MallardHelper::Index::current();
	my $n = $ix ? scalar @{ _shown($ix) } : 0;
	$done->(200, { albums => $n, building => (!($ix && @{ $ix->{records} }) && Plugins::MallardHelper::Index::building() ? \1 : \0) });
}

# Lyrion's genres, { id, title, count }, biggest first (lib/lms.js genres; a tie keeps Lyrion's order).
sub genres {
	return $genres if $genres && time() - $genresAt < GENRES_FOR;
	my $r = _ask('genres', 0, 999999, 'tags:s') or return [];
	my @list = map {
		my $c = _ask('albums', 0, 1, "genre_id:$_->{id}");
		{ id => "$_->{id}", title => $_->{genre} // '', count => 0 + (($c && $c->getResult('count')) || 0) };
	} @{ $r->getResult('genres_loop') || [] };
	($genres, $genresAt) = ([ sort { $b->{count} <=> $a->{count} } @list ], time());
	return $genres;
}

sub _genres { $_[1]->(200, { genres => [ map { { title => $_->{title}, count => $_->{count} } } @{ genres() } ] }) }

sub _decades { my ($q, $done) = @_; Plugins::MallardHelper::Index::ready(sub { $done->(200, { decades => Plugins::MallardHelper::Browse::decades(shift) }) }) }

sub _unplayed {
	my ($q, $done) = @_;
	my $months = _int($q->{months}); $months = 6 if !defined $months || $months <= 0 || $months > 60;
	my $count = _int($q->{count}); $count = 12 if !defined $count || $count <= 0 || $count > 96;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $heard = Plugins::MallardHelper::Views::playedTitlesSince(_plays(), time() * 1000 - $months * 30 * 24 * 60 * 60 * 1000);
		my $pool = Plugins::MallardHelper::Browse::unplayedPool($ix, $heard);
		$done->(200, { albums => _out(map { $pool->[$_] } @{ Plugins::MallardHelper::Browse::draw(scalar @$pool, $count) }), total => scalar @$pool, months => $months });
	});
}

# The local date as lib/randomalbums.js dayKey makes it (Y-M-D, no padding).
sub dayKey { my @t = localtime(); return ($t[5] + 1900) . '-' . ($t[4] + 1) . '-' . $t[3] }

# Today's set of Lyrion album ids: kept under home-picks' "random" (lib/homepicks.js stable), drawn anew on [refresh] or
# a new day. While a server mirrors the store the plugin keeps nothing (Store.pm mirrored): its draw is held here.
sub todaysIds {
	my ($pool, $refresh) = @_;
	my $day = dayKey();
	my ($all, $rev) = Plugins::MallardHelper::Store::doc('home-picks');
	$all = {} unless ref $all eq 'HASH';
	my $mirrored = Plugins::MallardHelper::Store::mirrored();
	my $cur = $mirrored && $held{key} ? \%held : $all->{random};
	if ($refresh) { $cur = undef; %held = () }
	return $cur->{value} if $cur && ($cur->{key} // '') eq $day && ref $cur->{value} eq 'ARRAY' && @{ $cur->{value} };
	my $ids = [ map { '' . $pool->[$_]{id} } @{ Plugins::MallardHelper::Browse::draw(scalar @$pool, SET_SIZE) } ];
	my $pick = { key => $day, value => $ids, at => int(time() * 1000) };
	if ($mirrored) { %held = %$pick }
	else { $all->{random} = $pick; Plugins::MallardHelper::Store::put('home-picks', $all, $rev) }
	return $ids;
}

sub _random {
	my ($q, $done) = @_;
	my $count = _int($q->{count} // '24');
	$count = 1 if defined $count && $count < 1; $count = SET_SIZE if defined $count && $count > SET_SIZE;
	$count //= 0;   # NaN in the server: nothing drawn
	my ($type, $value) = (_one($q->{filter_type}) // '', _one($q->{filter_value}) // '');
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		if ($type eq 'genre' && length $value) {   # a genre isn't in the index: Lyrion's albums of it, sampled, each its record
			my $list = genres();
			my ($match) = grep { $_->{title} eq $value } @$list;
			($match) = grep { lc $_->{title} eq lc $value } @$list unless $match;
			return $done->(200, { albums => [], total => 0, filtered => \1 }) unless $match;
			my $c = _ask('albums', 0, 1, "genre_id:$match->{id}");
			my $total = 0 + (($c && $c->getResult('count')) || 0);
			return $done->(200, { albums => [], total => 0, filtered => \1 }) unless $total;
			my $r = _ask('albums', 0, ($total < 500 ? $total : 500), 'sort:album', "genre_id:$match->{id}");
			my $rows = ($r && $r->getResult('albums_loop')) || [];
			my $n = $count < $total ? $count : $total;
			my @recs = grep { $_ } map { _main($ix, $ix->{byId}{"$rows->[$_]{id}"}) } @{ Plugins::MallardHelper::Browse::draw(scalar @$rows, $n) };
			return $done->(200, { albums => _out(@recs), total => $total, filtered => \1 });
		}
		if ($type eq 'decade' && length $value) {
			my ($start) = "$value" =~ /^\s*([-+]?\d+)/;
			return $done->(200, { albums => [], total => 0, filtered => \1 }) unless defined $start;
			my $pool = [ grep { defined $_->{year} && $_->{year} >= $start && $_->{year} <= $start + 9 } @{ _shown($ix) } ];
			return $done->(200, { albums => _out(map { $pool->[$_] } @{ Plugins::MallardHelper::Browse::draw(scalar @$pool, $count) }), total => scalar @$pool, filtered => \1 });
		}
		my $pool = _shown($ix);
		return $done->(200, { albums => [], total => 0, filtered => \0 }) unless @$pool;
		if ((_one($q->{fresh}) // '') eq '1') {
			return $done->(200, { albums => _out(map { $pool->[$_] } @{ Plugins::MallardHelper::Browse::draw(scalar @$pool, $count) }), total => scalar @$pool, filtered => \0 });
		}
		my @recs = grep { $_ && !defined $_->{versionOf} } map { $ix->{byId}{$_} } @{ todaysIds($pool, (_one($q->{refresh}) // '') eq '1') };
		splice @recs, $count if @recs > $count;
		$done->(200, { albums => _out(@recs), total => scalar @$pool, filtered => \0 });
	});
}

1;
