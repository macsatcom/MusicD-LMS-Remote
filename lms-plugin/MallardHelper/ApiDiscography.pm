package Plugins::MallardHelper::ApiDiscography;

# AN ARTIST'S ALBUMS ON THE SERVICES AND AN ALBUM'S VERSIONS, SERVED BY LYRION (bug-list item 70, Step 3): a port of
# lib/discography.js's makeDiscography and routes —
#   GET /mallard/api/artist-discography?artist=&zone=   { artist, heading, albums } — the albums the library hasn't
#   GET /mallard/api/album/versions?offset=&zone=        { versions, complete } (+ looked with debug=1)
#   GET /mallard/api/album/versions?url=|service=&title=&artist=&year=&zone=   a Qobuz or TIDAL album page's (item 137)
# through the MPP's engine and each app's own search (AppSearch.pm), no per-service code: the services in their order
# (Qobuz when it is usable, then TIDAL, Deezer, Spotify as Lyrion lists them). An artist: its search's artist row (by
# name, on the answer or in one of its first three folders), that artist's page (its albums, or its first four folders
# judged by their rows), else the search's albums credited to them. Versions: "artist title" searched on every service
# at once, fifteen seconds each. Each kept fifteen minutes per artist and player; a service that fails isn't kept.
# The choosing is Discography.pm (held to the server's by the parity test).

use strict;
use Time::HiRes ();
use Plugins::MallardHelper::Albums;
use Plugins::MallardHelper::ApiStreamingAlbum;
use Plugins::MallardHelper::ApiStreamingLib;
use Plugins::MallardHelper::AppSearch;
use Plugins::MallardHelper::Discography;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::Layers;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::StreamingLib;
use Plugins::MallardHelper::Views;

use constant KEEP => 15 * 60;
use constant ASK => 15;
my %kept;   # key → { at, value }
my $n = 0;

sub routes { ('artist-discography' => \&_artist, 'album/versions' => \&_versions) }

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }
sub _ak { Plugins::MallardHelper::Search::artistKey(shift) // '' }
sub _rows { my $v = shift; ($v && $v->{menu} && $v->{menu}{rows}) || [] }
sub _opens { my $r = shift; ref $r eq 'HASH' && Plugins::MallardHelper::AppSearch::opens($r) }

# The services [pid] can look on, in their order, to [cb].
sub services {
	my ($pid, $cb) = @_;
	Plugins::MallardHelper::ApiServices::services(0, sub {
		my ($q) = grep { $_->{tag} eq 'qobuz' } @{ shift() || [] };
		my @out = $q && Plugins::MallardHelper::JS::truthy($q->{usable}) ? ('qobuz') : ();
		return $cb->(\@out) unless length $pid;
		Plugins::MallardHelper::AppSearch::apps($pid, sub {
			my %has = map { ($_->{tag} => 1) } @{ shift() || [] };
			$cb->([ @out, grep { $_ ne 'qobuz' && $has{$_} } @Plugins::MallardHelper::Discography::ORDER ]);
		});
	});
}

# Every album of [artist] on app [tag] (each marked with its service), to [cb]; undef when the app failed.
sub onService {
	my ($tag, $artist, $pid, $cb) = @_;
	my $want = _ak($artist);
	Plugins::MallardHelper::AppSearch::search($tag, $artist, $pid, sub {
		my $r = shift or return $cb->(undef);
		return $cb->([]) if Plugins::MallardHelper::JS::truthy($r->{none}) || !$r->{menu};
		my $top = $r->{menu}{rows} || [];
		my $isArtist = sub { my $x = shift; _opens($x) && _ak(Plugins::MallardHelper::JS::str($x->{title} // '')) eq $want };
		my $mark = sub { $cb->([ map { +{ %$_, service => $tag } } @{ shift() } ]) };
		my $page = sub {   # the artist's page: its albums, or its folders of them
			my $row = shift;
			Plugins::MallardHelper::AppSearch::_browse($row->{go}, $pid, 200, sub {
				my $v = shift or return $cb->(undef);
				my $rows = _rows($v);
				return $mark->([ grep { Plugins::MallardHelper::AppSearch::isAlbum($_) } @$rows ]) if Plugins::MallardHelper::AppSearch::mostlyAlbums($rows);
				my @folders = grep { _opens($_) } @$rows; splice @folders, 4 if @folders > 4;
				my @albums;
				my $next; $next = sub {
					my $f = shift @folders or do { undef $next; return $mark->(\@albums) };
					Plugins::MallardHelper::AppSearch::_browse($f->{go}, $pid, 200, sub {
						my $m = shift or do { undef $next; return $cb->(undef) };
						my $got = _rows($m);
						push @albums, grep { Plugins::MallardHelper::AppSearch::isAlbum($_) } @$got if Plugins::MallardHelper::AppSearch::mostlyAlbums($got);
						$next->();
					});
				};
				$next->();
			});
		};
		my ($row) = grep { $isArtist->($_) } @$top;
		return $page->($row) if $row;
		my @folders = grep { _opens($_) } @$top; splice @folders, 3 if @folders > 3;   # its Artists folder
		my $next; $next = sub {
			my $f = shift @folders or do {   # no artist row: the albums the search found credited to them
				undef $next;
				my $found = $r->{albums} ? $r->{albums}{rows} : [ grep { Plugins::MallardHelper::AppSearch::isAlbum($_) } @$top ];
				return $mark->([ grep { _ak(Plugins::MallardHelper::Discography::artistOf($_)) eq $want } @$found ]);
			};
			Plugins::MallardHelper::AppSearch::_browse($f->{go}, $pid, 50, sub {
				my $v = shift or do { undef $next; return $cb->(undef) };
				my ($a) = grep { $isArtist->($_) } @{ _rows($v) };
				return $next->() unless $a;
				undef $next; $page->($a);
			});
		};
		$next->();
	});
}

# Every service's albums of [artist] for [pid], the services in their order, to [cb] (kept fifteen minutes unless one failed).
sub all {
	my ($artist, $pid, $cb) = @_;
	my $k = _ak($artist) . "|$pid";
	return $cb->($kept{$k}{value}) if $kept{$k} && time() - $kept{$k}{at} < KEEP;
	services($pid, sub {
		my @tags = @{ shift() };
		my (@out, $failed);
		my $next; $next = sub {
			my $tag = shift @tags;
			unless (defined $tag) { undef $next; $kept{$k} = { at => time(), value => \@out } unless $failed; return $cb->(\@out) }
			onService($tag, $artist, $pid, sub { my $got = shift; if ($got) { push @out, @$got } else { $failed = 1 } $next->() });
		};
		$next->();
	});
}

# App [tag]'s editions of [artist]'s [base] (key [k]): its own search for "artist title", its albums folder read to 100.
sub editionsOn {
	my ($tag, $artist, $base, $k, $pid, $cb) = @_;
	Plugins::MallardHelper::AppSearch::search($tag, "$artist $base", $pid, sub {
		my $r = shift or return $cb->(undef);
		return $cb->([]) if Plugins::MallardHelper::JS::truthy($r->{none}) || !$r->{menu};
		my $done = sub { $cb->([ map { +{ %$_, service => $tag } } @{ Plugins::MallardHelper::Discography::editionRows(shift, $artist, $k) } ]) };
		return $done->($r->{menu}{rows} || []) unless $r->{albums};
		Plugins::MallardHelper::AppSearch::_browse($r->{albums}{go}, $pid, 100, sub { my $v = shift or return $cb->(undef); $done->(($v->{menu} && $v->{menu}{rows}) || $r->{albums}{rows} || []) });   # an empty page is an answer
	});
}

# Every service's editions of [artist]'s [title] for [pid], asked all at once, fifteen seconds each, to [cb].
sub editions {
	my ($artist, $title, $pid, $cb) = @_;
	my $k = Plugins::MallardHelper::Discography::keyOf($title);
	my $at = 'v|' . _ak($artist) . "|$k|$pid";
	return $cb->($kept{$at}{value}) if $kept{$at} && time() - $kept{$at}{at} < KEEP;
	my $base = Plugins::MallardHelper::Albums::baseOf($title)->{base};
	services($pid, sub {
		my @tags = @{ shift() };
		return $cb->([]) unless @tags;
		my (%got, $failed, $left);
		$left = @tags;
		for my $tag (@tags) {
			my ($answered, $key) = (0, 'mallard-versions-' . ++$n);
			my $once = sub {
				return if $answered++;
				Slim::Utils::Timers::killTimers($key, \&_late);
				my $v = shift; $failed = 1 unless $v; $got{$tag} = $v || [];
				return if --$left;
				my @all = map { @{ $got{$_} } } @tags;   # in the services' order
				$kept{$at} = { at => time(), value => \@all } unless $failed;
				$cb->(\@all);
			};
			Slim::Utils::Timers::setTimer($key, Time::HiRes::time() + ASK, \&_late, sub { $once->(undef) });
			editionsOn($tag, $artist, $base, $k, $pid, $once);
		}
	});
}
sub _late { my (undef, $fail) = @_; $fail->() }

sub forget { %kept = () }

# --- the routes ---

sub _byArtist { my ($ix, $artist) = @_; my $k = _ak($artist); [ grep { _ak($_->{subtitle} // '') eq $k } @{ $ix ? $ix->{records} : [] } ] }

sub _artist {
	my ($q, $done) = @_;
	my $artist = Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::str(_q($q->{artist}) // ''));
	return $done->(400, { error => 'artist required' }) unless length $artist;
	my $pid = Plugins::MallardHelper::ApiApps::player(_q($q->{zone}));
	return $done->(200, { artist => $artist, heading => '', albums => [] }) unless length $pid;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my %owned = map { (Plugins::MallardHelper::Discography::keyOf($_->{title}) => 1) } @{ _byArtist($ix, $artist) };
		all($artist, $pid, sub {
			my $albums = Plugins::MallardHelper::Discography::missing(shift, \%owned);
			$done->(200, { artist => $artist, heading => Plugins::MallardHelper::Discography::heading($albums), albums => $albums });
		});
	});
}

sub _versions {
	my ($q, $done) = @_;
	my $o = exists $q->{offset} ? Plugins::MallardHelper::JS::num(_q($q->{offset})) : undef;   # absent: Number(undefined), NaN
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $rec = $ix && defined $o && $o == $o ? $ix->{byOffset}{$o} : undef;
		# a Qobuz or TIDAL album's page names it instead (item 137): the library's copy of that record, else the record
		# itself; the version that page shows is the one Viewing
		my $page = !exists $q->{offset} && length(Plugins::MallardHelper::JS::str(_q($q->{title}) // '')) ? _page($q) : undef;
		if ($page) {
			$rec = Plugins::MallardHelper::ApiStreamingAlbum::libraryCopy($ix, $page->{title}, $page->{artist})
				|| { title => $page->{title}, subtitle => Plugins::MallardHelper::StreamingLib::rowArtist($page->{artist}), year => $page->{year} };
		}
		return $done->(404, { error => "That album isn't in the library any more" }) unless $rec;
		my $artist = Plugins::MallardHelper::JS::str($rec->{subtitle} // '');
		# the album's grouped copies (item 64), as the server's
		my $own = defined $rec->{offset} ? Plugins::MallardHelper::Layers::copies($ix, $rec) : [];
		my $pid = Plugins::MallardHelper::ApiApps::player(_q($q->{zone}));
		my $answer = sub {
			my $rows = shift;
			my $v = Plugins::MallardHelper::Discography::versionsOf($rec, $own, $rows, \&Plugins::MallardHelper::Views::albumOut, sub { $ix->{byOffset}{ $_[0] } });
			viewing($v->{versions}, $page) if $page;
			my $debug = _q($q->{debug});
			# each version's + / − as its service's library says now, not only once Lyrion imported it (item 140)
			Plugins::MallardHelper::ApiStreamingLib::mark($v->{versions}, sub {
				$done->(200, { versions => $v->{versions}, complete => \1,
					(Plugins::MallardHelper::JS::truthy($debug) ? (looked => { player => (length $pid ? $pid : undef), found => $v->{found}, left => $v->{left} }) : ()) });
			});
		};
		return $answer->([]) unless length $pid;
		editions($artist, $rec->{title}, $pid, $answer);
	});
}

# The album page's names: { service, id, title, artist, year }.
sub _page {
	my $q = shift;
	my $url = Plugins::MallardHelper::JS::str(_q($q->{url}) // '');
	my $service = $url =~ m{^(?:tidal|wimp)://}i ? 'tidal' : $url =~ m{^qobuz://}i || length(Plugins::MallardHelper::JS::str(_q($q->{token}) // '')) ? 'qobuz'
		: Plugins::MallardHelper::JS::str(_q($q->{service}) // '');   # a Qobuz screen's album is named by its token
	my $y = Plugins::MallardHelper::JS::num(_q($q->{year}));
	return { service => $service, id => Plugins::MallardHelper::Discography::albumIdOf($url), title => Plugins::MallardHelper::JS::str(_q($q->{title})),
		artist => Plugins::MallardHelper::JS::str(_q($q->{artist}) // ''), year => ($y ? 0 + $y : undef) };
}

# Mark in [versions] the one [page] shows as Viewing, and no other: the service's copy by its id, else by its whole title
# (and year); else the library's import of it from that service.
sub viewing {
	my ($versions, $page) = @_;
	my $t = Plugins::MallardHelper::Search::normalize(Plugins::MallardHelper::Albums::bareTitle($page->{title})) // '';
	my $same = sub {
		my ($src, $title, $year, $url) = @_;
		return 0 unless $src eq $page->{service};
		my $id = Plugins::MallardHelper::Discography::albumIdOf($url);
		return $id eq $page->{id} ? 1 : 0 if length $id && length $page->{id};
		my $y = Plugins::MallardHelper::JS::num($year);
		return ((Plugins::MallardHelper::Search::normalize(Plugins::MallardHelper::Albums::bareTitle($title)) // '') eq $t && (!$y || !$page->{year} || $y == $page->{year})) ? 1 : 0;
	};
	$_->{current} = \0 for @$versions;
	my ($hit) = grep { $_->{kind} eq 'service' && $same->(Plugins::MallardHelper::JS::str($_->{source}), $_->{row}{title}, $_->{row}{year}, $_->{row}{url}) } @$versions;
	($hit) = grep { $_->{kind} eq 'library' && $same->($_->{source}, $_->{album}{title}, $_->{album}{year}, ($_->{album}{qobuz_id} ? "qobuz:album:$_->{album}{qobuz_id}" : undef)) } @$versions unless $hit;
	$hit->{current} = \1 if $hit;
	# a copy no search found is still one of them: the page itself, Viewing (it opens nothing, being open)
	$hit ||= { kind => 'service', source => $page->{service}, current => \1, label => Plugins::MallardHelper::Discography::_label($page->{title}, $page->{year}),
		row => { title => $page->{title}, subtitle => $page->{artist}, year => $page->{year}, service => $page->{service}, kind => 'playable', album_page => \1 } } if length $page->{service};
	@$versions = (($hit ? $hit : ()), grep { !$hit || $_ != $hit } @$versions);   # the open one first, as the library's page
	return $versions;
}

1;
