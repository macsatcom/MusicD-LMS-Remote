package Plugins::MallardHelper::ApiBrowse;

# THE LIBRARY'S BROWSE ROUTES, SERVED BY LYRION (bug-list item 70, Step 3), in the server's shapes:
#   GET /mallard/api/artist-albums?artist=    an artist's albums, primary and featured (Browse.pm + Lyrion's contributors)
#   GET /mallard/api/library-stats            { albums, building }
#   GET /mallard/api/artists                  every artist, a page at a time (Artists.pm, item 161)
#   GET /mallard/api/filters/genres           Lyrion's genres with their album counts, biggest first (kept 5 minutes)
#   GET /mallard/api/filters/decades          the decades, newest first
#   GET /mallard/api/filters/tags, /mallard/api/home/genre-groups   the server's empty answers
#   GET /mallard/api/home/unplayed            albums not played in [months]
#   GET /mallard/api/random-albums            lib/randomalbums.js: today's set (kept in the store's home-picks, as the
#                                             server keeps it), or a genre's or a decade's draw
#   GET /mallard/api/home/history             Home's "Recently played"
#   GET /mallard/api/home/album-of-the-day    the day's album (kept in home-picks), none once it has been played today
#   GET /mallard/api/album/more, /mallard/api/albums/merges, /mallard/api/search-status
#   GET /mallard/api/favourites, /mallard/api/favourites/keys   the app's own favourites (Favourites.pm)
# Each route is called with the request's query and a done(code, data).

use strict;
use POSIX ();
use Plugins::MallardHelper::Artists;
use Plugins::MallardHelper::Browse;
use Plugins::MallardHelper::Favourites;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::Store;
use Plugins::MallardHelper::Views;

use constant SET_SIZE => 96;        # lib/randomalbums.js SET_SIZE

my ($genres, $genresAt) = (undef, 0);
my %held;   # picks made while a server mirrors the store (the plugin keeps nothing then): kind → { key, value }

sub routes {
	return ('artist-albums' => \&_artistAlbums, 'library-stats' => \&_stats, 'filters/genres' => \&_genres, 'filters/decades' => \&_decades,
		'filters/tags' => sub { $_[1]->(200, { tags => [] }) }, 'home/genre-groups' => sub { $_[1]->(200, { groups => [] }) },
		'home/unplayed' => \&_unplayed, 'random-albums' => \&_random, 'home/history' => \&_history, 'home/album-of-the-day' => \&_aotd,
		'album/more' => \&_more, 'albums/merges' => \&_merges, 'search-status' => \&_searchStatus,
		'favourites' => \&_favourites, 'favourites/keys' => \&_favouriteKeys, 'artists' => \&_artists);
}

sub _one { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }
sub _int { my $v = _one(shift); defined $v && "$v" =~ /^\s*([-+]?\d+)/ ? $1 + 0 : undef }   # JavaScript's parseInt; undef: NaN
sub _out { [ map { Plugins::MallardHelper::Views::albumOut($_) } @_ ] }
sub _shown { my $i = shift; $i->{shown} || $i->{records} }
sub _main { my ($ix, $rec) = @_; $rec && defined $rec->{versionOf} ? $ix->{byOffset}{ $rec->{versionOf} } : $rec }
sub _plays { my ($p) = Plugins::MallardHelper::Store::view('plays'); ref $p eq 'ARRAY' ? $p : [] }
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
		$done->(200, Plugins::MallardHelper::Browse::artistAlbums($ix, $artist, \@ids, _one($q->{sort})));   # item 76: the owner's order
	});
}

sub _artists {
	my ($q, $done) = @_;
	my %ask = map { ($_ => _one($q->{$_})) } qw(sort offset limit seed q);
	Plugins::MallardHelper::Index::ready(sub { $done->(200, Plugins::MallardHelper::Artists::artistsPage(_shown(shift), \%ask)) });
}

sub _stats {
	my ($q, $done) = @_;
	my $ix = Plugins::MallardHelper::Index::current();
	my $n = $ix ? 0 + @{ _shown($ix) } : 0;
	$done->(200, { albums => $n, building => (!($ix && @{ $ix->{records} }) && Plugins::MallardHelper::Index::building() ? \1 : \0) });
}

# Lyrion's genres, { id, title, count }, biggest first (lib/lms.js genres; a tie keeps Lyrion's order).
# Kept until the library changes (the index is rebuilt: a scan, an import) — a count per genre was asked of Lyrion again
# every 5 minutes, one after another on its one thread — and an hour at most.
my $genresIx = 0;
sub genres {
	my $ix = Plugins::MallardHelper::Index::current();
	my $built = $ix ? $ix->{builtAt} || 0 : 0;
	return $genres if $genres && $genresIx == $built && time() - $genresAt < 3600;
	$genresIx = $built;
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
		$done->(200, { albums => _out(map { $pool->[$_] } @{ Plugins::MallardHelper::Browse::draw(0 + @$pool, $count) }), total => 0 + @$pool, months => $months });
	});
}

# The local date as lib/randomalbums.js dayKey makes it (Y-M-D, no padding).
sub dayKey { my @t = localtime(); return ($t[5] + 1900) . '-' . ($t[4] + 1) . '-' . $t[3] }

# The pick of [kind] for [period], as lib/homepicks.js stable: the kept one while [valid] says it still is, else [choose]'s
# (kept under home-picks; while a server mirrors the store, held here instead). undef when [choose] has none.
sub stable {
	my ($kind, $period, $valid, $choose) = @_;
	my ($all, $rev) = Plugins::MallardHelper::Store::doc('home-picks');
	$all = {} unless ref $all eq 'HASH';
	my $mirrored = Plugins::MallardHelper::Store::mirrored();
	my $cur = $mirrored && $held{$kind} ? $held{$kind} : $all->{$kind};
	return $cur->{value} if ref $cur eq 'HASH' && ($cur->{key} // '') eq $period && defined $cur->{value} && eval { $valid->($cur->{value}) };
	my $picked = eval { $choose->() };
	return undef unless defined $picked;
	my $pick = { key => $period, value => $picked, at => int(time() * 1000) };
	if ($mirrored) { $held{$kind} = $pick }
	else { $all->{$kind} = $pick; Plugins::MallardHelper::Store::put('home-picks', $all, $rev) }
	return $picked;
}

# Forget [kind]'s pick (lib/homepicks.js clear): the Random wall's Refresh.
sub clear {
	my $kind = shift;
	delete $held{$kind};
	return if Plugins::MallardHelper::Store::mirrored();
	my ($all, $rev) = Plugins::MallardHelper::Store::doc('home-picks');
	return unless ref $all eq 'HASH' && exists $all->{$kind};
	delete $all->{$kind};
	Plugins::MallardHelper::Store::put('home-picks', $all, $rev);
}

# Today's set of Lyrion album ids (lib/randomalbums.js todaysIds): drawn anew on [refresh] or a new day.
sub todaysIds {
	my ($pool, $refresh) = @_;
	clear('random') if $refresh;
	my $ids = stable('random', dayKey(), sub { ref $_[0] eq 'ARRAY' && @{ $_[0] } },
		sub { [ map { '' . $pool->[$_]{id} } @{ Plugins::MallardHelper::Browse::draw(0 + @$pool, SET_SIZE) } ] });
	return ref $ids eq 'ARRAY' ? $ids : [];
}

sub _history {
	my ($q, $done) = @_;
	my $count = _int($q->{count}); $count = 24 if !defined $count || $count <= 0 || $count > 60;
	Plugins::MallardHelper::Index::ready(sub {
		my $albums = _out(@{ Plugins::MallardHelper::Browse::history(shift, _plays(), $count, time() * 1000) });
		$done->(200, { albums => $albums, total => 0 + @$albums });
	});
}

sub _aotd {
	my ($q, $done) = @_;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $pool = _shown($ix);
		return $done->(200, { album => undef }) unless @$pool;
		my $day = dayKey();
		my $id = stable('aotd', $day, sub { my $r = $ix->{byId}{"$_[0]"}; $r && !defined $r->{versionOf} },
			sub { my $r = $pool->[ Plugins::MallardHelper::Browse::fnv1aHash($day) % @$pool ]; $r ? '' . $r->{id} : undef });
		my $rec = defined $id ? $ix->{byId}{"$id"} : undef;
		return $done->(200, { album => undef }) unless $rec;
		my @t = localtime();
		my $midnight = POSIX::mktime(0, 0, 0, $t[3], $t[4], $t[5]) * 1000;
		my $title = lc($rec->{title} // ''); $title =~ s/^\s+|\s+$//g;
		return $done->(200, { album => undef, played => \1 }) if Plugins::MallardHelper::Views::playedTitlesSince(_plays(), $midnight)->{$title};
		$done->(200, { album => { offset => 0 + $rec->{offset}, title => $rec->{title} || '', subtitle => $rec->{subtitle} || '', image_key => $rec->{image_key} || undef, source => $rec->{source} || undef } });   # its service's mark (item 208)
	});
}

sub _more {
	my ($q, $done) = @_;
	my ($title, $artist) = ('' . (_one($q->{title}) // ''), '' . (_one($q->{artist}) // ''));
	Plugins::MallardHelper::Index::ready(sub { $done->(200, Plugins::MallardHelper::Browse::albumMore(_shown(shift), $title, $artist)) });
}

sub _merges {
	my ($q, $done) = @_;
	my ($doc) = Plugins::MallardHelper::Store::view('album-merges');
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $rows = ref $doc eq 'ARRAY' ? $doc : ref $doc eq 'HASH' && ref $doc->{entries} eq 'ARRAY' ? $doc->{entries} : [];
		$done->(200, Plugins::MallardHelper::Browse::mergesList({ entries => [ @$rows, @{ ($ix && $ix->{autoMerges}) || [] } ] }, $ix ? $ix->{records} : undef));   # + the disc sets joined by themselves
	});
}

sub _searchStatus {
	my ($q, $done) = @_;
	my $ix = Plugins::MallardHelper::Index::current();
	my $n = $ix ? 0 + @{ $ix->{records} } : 0;
	$done->(200, { ready => ($n ? \1 : \0), building => (Plugins::MallardHelper::Index::building() ? \1 : \0), count => $n, progress => 0 + Plugins::MallardHelper::Index::progress() });
}

sub _favRows { my ($doc) = Plugins::MallardHelper::Store::view('favourites'); Plugins::MallardHelper::Favourites::rowsOf($doc) }

sub _favourites {
	my ($q, $done) = @_;
	my $rows = _favRows();
	Plugins::MallardHelper::Index::ready(sub { my $ix = shift; $done->(200, Plugins::MallardHelper::Favourites::listOut($rows, $ix ? $ix->{records} : undef)) });
}

sub _favouriteKeys { my %seen; $_[1]->(200, { keys => [ grep { !$seen{$_}++ } map { $_->{key} } @{ _favRows() } ] }) }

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
			my @recs = grep { $_ } map { _main($ix, $ix->{byId}{"$rows->[$_]{id}"}) } @{ Plugins::MallardHelper::Browse::draw(0 + @$rows, $n) };
			return $done->(200, { albums => _out(@recs), total => $total, filtered => \1 });
		}
		if ($type eq 'decade' && length $value) {
			my ($start) = "$value" =~ /^\s*([-+]?\d+)/;
			return $done->(200, { albums => [], total => 0, filtered => \1 }) unless defined $start;
			my $pool = [ grep { defined $_->{year} && $_->{year} >= $start && $_->{year} <= $start + 9 } @{ _shown($ix) } ];
			return $done->(200, { albums => _out(map { $pool->[$_] } @{ Plugins::MallardHelper::Browse::draw(0 + @$pool, $count) }), total => 0 + @$pool, filtered => \1 });
		}
		my $pool = _shown($ix);
		return $done->(200, { albums => [], total => 0, filtered => \0 }) unless @$pool;
		if ((_one($q->{fresh}) // '') eq '1') {
			return $done->(200, { albums => _out(map { $pool->[$_] } @{ Plugins::MallardHelper::Browse::draw(0 + @$pool, $count) }), total => 0 + @$pool, filtered => \0 });
		}
		my @recs = grep { $_ && !defined $_->{versionOf} } map { $ix->{byId}{$_} } @{ todaysIds($pool, (_one($q->{refresh}) // '') eq '1') };
		splice @recs, $count if @recs > $count;
		$done->(200, { albums => _out(@recs), total => 0 + @$pool, filtered => \0 });
	});
}

1;
