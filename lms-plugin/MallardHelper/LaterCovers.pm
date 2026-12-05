package Plugins::MallardHelper::LaterCovers;

# THE BUILT-IN LISTEN LATER'S COVERS (owner, 3 Dec, item 130): Listen Later stores a cover only when the add brings one,
# so most saved albums had none — its menu then showed its own icon (Material too) and the apps a blank tile — and an
# album saved by its names only had no album id, so the apps couldn't take it for the album it is. This fills both, in
# Listen Later's own database, for album rows that lack them:
#   a library row      -> Lyrion's cover of its album (music/<coverid>/cover)
#   Qobuz/TIDAL by id  -> the service's cover for that id (ById cover)
#   Qobuz/TIDAL by name-> the service's album with that title and artist (and year, when both say one): its id goes on
#                         the row too (Listen Later then plays it by id, as it plays the rows saved with one)
# One row at a time, a while after start, a few seconds after every add, and every hour. A row that found nothing is
# asked again only after a day. Nothing else of a row is changed.

use strict;
use Plugins::MallardHelper::Nested;
use Slim::Control::Request;
use Slim::Utils::Timers;
use Plugins::MallardHelper::ById;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::Albums;

use constant FIRST => 90;       # seconds after start: Lyrion and the services up first
use constant AFTER_ADD => 15;   # an add may classify its row first (Listen Later's _classifyThenAdd)
use constant EVERY => 3600;
use constant RETRY => 86400;    # a row that found nothing waits a day

my ($log, $busy, %missed);

sub init {
	$log = shift;
	Slim::Control::Request::subscribe(sub { _soon(AFTER_ADD) }, [['listenlater'], [qw(add addctx)]]);
	_soon(FIRST);
}

sub _soon {
	my $in = shift;
	Slim::Utils::Timers::killTimers(undef, \&_pass);
	Slim::Utils::Timers::setTimer(undef, time() + $in, \&_pass);
}

sub _db { Plugins::MallardHelper::ListenLater::DB::dbh() }

# The album rows still wanting a cover (or, saved by names on Qobuz/TIDAL, an id), oldest first.
sub _wanting {
	my $rows = eval { _db()->selectall_arrayref("SELECT id FROM albums WHERE COALESCE(kind, 'album') = 'album'
		AND (artwork IS NULL OR artwork = '') ORDER BY id", { Slice => {} }) } || [];
	my $now = time();
	return [ grep { !$missed{$_} || $missed{$_} < $now } map { $_->{id} } @$rows ];
}

sub _pass {
	return if Plugins::MallardHelper::Nested::later(\&_pass);
	Slim::Utils::Timers::killTimers(undef, \&_pass);
	Slim::Utils::Timers::setTimer(undef, time() + EVERY, \&_pass);
	return if $busy;
	my @ids = @{ _wanting() };
	return unless @ids;
	$busy = 1;
	my $filled = 0;
	my $next; $next = sub {
		return if Plugins::MallardHelper::Nested::later($next);
		my $id = shift @ids;
		unless (defined $id) { $busy = 0; undef $next; $log->info("Listen Later: covers found for $filled album(s)") if $filled; return }
		my $rec = Plugins::MallardHelper::ListenLater::DB::get($id) or return $next->();
		fill($rec, sub {
			my $ok = shift;
			if ($ok) { $filled++ } else { $missed{$id} = time() + RETRY }
			Slim::Utils::Timers::setTimer(undef, time() + 1, sub { $next->() });   # one at a time, Lyrion's loop free between
		});
	};
	$next->();
}

# Fill one row; [cb]->(1) when it has a cover now.
sub fill {
	my ($rec, $cb) = @_;
	my $source = $rec->{source} || '';
	my $aid = Plugins::MallardHelper::ListenLater::DB::refAlbumId($rec);
	if ($source eq 'library') {
		my $art = length $aid ? eval { my $al = Slim::Schema->find('Album', $aid); $al && $al->artwork ? 'music/' . $al->artwork . '/cover' : undef } : undef;
		return $cb->(_setArt($rec, $art));
	}
	return $cb->(0) unless $source eq 'qobuz' || $source eq 'tidal';
	if (length $aid) {
		return Plugins::MallardHelper::ById::cover($source, $aid, undef, sub { $cb->(_setArt($rec, shift)) });
	}
	(my $bare = $rec->{album_title} // '') =~ s/(?:\s*[\(\[][^\(\)\[\]]*[\)\]])+\s*$//;   # searched without its version: pick still reads it
	my $term = join ' ', grep { length } ($rec->{artist} // '', length $bare ? $bare : $rec->{album_title} // '');
	return $cb->(0) unless length $term;
	Plugins::MallardHelper::ById::searchAlbums($source, $term, 25, undef, sub {
		my $hit = pick($rec, shift || []);
		return $cb->(0) unless $hit;
		eval { Plugins::MallardHelper::ListenLater::DB::setRefValue($rec->{id}, 'album_id', $hit->{id}); 1 }
			or $log->warn("Listen Later: album id for $rec->{id}: $@");
		$cb->(_setArt($rec, $hit->{image}));
	});
}

sub _setArt {
	my ($rec, $art) = @_;
	return 0 unless defined $art && length $art;
	my $n = eval { _db()->do("UPDATE albums SET artwork = ? WHERE id = ? AND (artwork IS NULL OR artwork = '')", undef, $art, $rec->{id}) };
	$log->warn("Listen Later: cover for $rec->{id}: $@") if $@;
	return $n && $n > 0 ? 1 : 0;
}

# Of a service's [albums] ({ id, title, version, artist, year, image, released }), the one the row names: the same title
# (the service's title, or it with its version in brackets as Listen Later's rows often carry it) and the same artist, the
# same year when both say one; of several, the one with a cover first. None: undef — never a guess.
# Titles are compared WITHOUT the plugins' own marks (Albums::bareTitle: " (Hi-Res)", " [E]", " [AI]", "* "): the row
# keeps the title as the Qobuz/TIDAL menu showed it, the service's API has none of them (owner, 3 Dec, item 135:
# "Clark (Hi-Res)", "Candyass [E]" stayed blank). A release has two years — Qobuz streams a remaster later than it first
# came out (ById's year is the streaming one, `released` the first) — and the row's may be either; another year is
# still another record.
sub pick {
	my ($rec, $albums) = @_;
	my $title = Plugins::MallardHelper::Search::normalize(Plugins::MallardHelper::Albums::bareTitle($rec->{album_title} // ''));
	my $artist = Plugins::MallardHelper::Search::artistKey($rec->{artist} // '');
	return undef unless length $title && length $artist;
	my $year = ($rec->{year} // '') =~ /^([0-9]{4})/ ? $1 : '';
	my @hits = grep {
		my $a = $_;
		my $bare = Plugins::MallardHelper::Albums::bareTitle($a->{title} // '');
		my @titles = ($bare);
		push @titles, "$bare ($a->{version})" if length($a->{version} // '');
		my @years = grep { /^[0-9]{4}$/ } ($a->{year} // '', substr($a->{released} // '', 0, 4));
		(grep { Plugins::MallardHelper::Search::normalize($_) eq $title } @titles)
			&& Plugins::MallardHelper::Search::artistKey($a->{artist} // '') eq $artist
			&& !(length $year && @years && !(grep { $_ eq $year } @years))
	} grep { ref $_ eq 'HASH' && length($_->{id} // '') } @$albums;
	my ($withArt) = grep { length($_->{image} // '') } @hits;
	return $withArt || $hits[0];
}

1;
