package Plugins::MallardHelper::AppSearch;

# ONE SEARCH FOR EVERYTHING, IN THE PLUGIN (bug-list item 70, Step 3): a port of lib/appsearch.js and lib/search-routes.js —
# every app's OWN search, found through the engine (a search row on its top page, else one level down under a row named
# or pictured Search), kept twenty minutes per app and player; each app answered on its own, twelve seconds each; an
# answer that is folders peeked for its album folder BY ITS ROWS (never a translated name).
#   GET /mallard/api/search/apps?zone=            the apps that can be searched
#   GET /mallard/api/search/app?tag=&q=&zone=     one app's answer: { tag, name, menu, albums, artists } or { tag, none }
# lib/plugin-parity.test.js holds the pure part to the server's. REVIEW_TEXT_TAGS plugins are never searched.

use strict;
use utf8;
use Time::HiRes ();
# (ApiApps.pm, the engine, is called at run time: Api.pm loads it. Not `use`d, so the pure part loads without Lyrion.)
use Plugins::MallardHelper::AppAlbums;
use Plugins::MallardHelper::Apps;
use Plugins::MallardHelper::JS;

use constant KEEP => 20 * 60;
use constant DEADLINE => 12;
my $SEARCH_WORD = qr/search|suche|recherche|zoek|cerca|busca|sök|søk|haku/i;
my %found;   # "tag|player" → { at, token }
my $n = 0;

sub routes { ('search/apps' => \&_apps, 'search/app' => \&_app) }

sub _t { Plugins::MallardHelper::JS::truthy(@_) }
sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }
sub _int { my $v = shift; Plugins::MallardHelper::JS::isNum($v) && $v == int($v) ? 1 : 0 }   # Number.isInteger: a number, never text

# What opens a list (not an album page, not the library's album), what is an album, a list that is mostly albums.
sub opens { my $r = shift; ($r->{kind} eq 'node' || $r->{kind} eq 'playable') && _t($r->{go}) && !_t($r->{album_page}) && !_t($r->{album}) ? 1 : 0 }
sub isAlbum { my $r = shift; ref $r eq 'HASH' && !_t($r->{line}) && Plugins::MallardHelper::JS::str($r->{url} // '') !~ /playlist/i && (_t($r->{album_page}) || (ref $r->{album} eq 'HASH' && _int($r->{album}{offset}))) ? 1 : 0 }
sub mostlyAlbums { my $rows = shift; my $all = grep { !_t($_->{line}) } @$rows; my $a = grep { isAlbum($_) } @$rows; $a > 0 && $a >= $all * 0.6 ? 1 : 0 }
# A search's Artists folder by its picture; its Songs and Playlists folders never read (lib/appsearch.js ARTISTS_PIC, SKIP_PIC).
my $ARTISTS_PIC = qr/artists\.png/i;
my $SKIP_PIC = qr/playlists\.png|playall\.png/i;
# An artist's row: opens a page, one line, no favourites url, a picture of its own (lib/appsearch.js isArtist).
sub isArtist { my $r = shift; ref $r eq 'HASH' && opens($r) && !_t($r->{url}) && !_t($r->{subtitle}) && !_t($r->{symbol}) && _t($r->{image_key}) ? 1 : 0 }
# A folder's artists (at most 12), or undef: by its picture every one-line row without a url, else only when mostly artists.
sub artistsOf {
	my ($rows, $byPicture) = @_;
	my $n = grep { !_t($_->{line}) } @$rows;
	my @a = $byPicture ? grep { opens($_) && !_t($_->{url}) && !_t($_->{subtitle}) } @$rows : grep { isArtist($_) } @$rows;
	return undef unless @a && ($byPicture || @a >= $n * 0.6);
	splice @a, 12 if @a > 12;
	return \@a;
}
sub isSearchWord { my $s = shift; Plugins::MallardHelper::JS::str($s // '') =~ $SEARCH_WORD ? 1 : 0 }

sub _rows { my $v = shift; ($v && $v->{menu} && $v->{menu}{rows}) || [] }
sub _browse { my ($token, $pid, $count, $cb) = @_; my $act = Plugins::MallardHelper::ApiApps::_lookup($token) or return $cb->(undef, 410, 'That menu has expired'); Plugins::MallardHelper::ApiApps::run($act, $pid, 0, $count, $cb) }

# The token of [app]'s search row for [pid] (undef: it has none), to [cb]; an engine failure as [cb]->(undef, undef, status, error).
sub _searchRow {
	my ($app, $pid, $cb) = @_;
	my $k = "$app->{tag}|$pid";
	my $kept = $found{$k};
	return $cb->($kept->{token}, 1) if $kept && time() - $kept->{at} < KEEP;
	my $keep = sub { my $token = shift; $found{$k} = { at => time(), token => $token }; $cb->($token, 1) };
	Plugins::MallardHelper::ApiApps::run($app->{go}, $pid, 0, 50, sub {
		my ($v, @err) = @_;
		return $cb->(undef, undef, @err) unless $v;
		my $rows = _rows($v);
		my ($row) = grep { $_->{kind} eq 'search' && _t($_->{search}) } @$rows;
		return $keep->($row->{search}) if $row;
		my ($node) = grep { opens($_) && (isSearchWord($_->{title}) || Plugins::MallardHelper::JS::str($_->{image_path} // '') =~ /search/i) } @$rows;
		return $keep->(undef) unless $node;
		_browse($node->{go}, $pid, 50, sub {
			my ($w, @e) = @_;
			return $cb->(undef, undef, @e) unless $w;
			my ($r) = grep { $_->{kind} eq 'search' && _t($_->{search}) } @{ _rows($w) };
			$keep->($r ? $r->{search} : undef);
		});
	});
}

# What an answer that is folders found (lib/appsearch.js peek; item 99): up to six folders read AT ONCE (Songs and Playlists
# by their pictures never), then by their rows — { albums, artists }, each { title, go, rows } or undef — to [cb].
sub _peek {
	my ($menu, $pid, $cb) = @_;
	my $rows = ($menu && $menu->{rows}) || [];
	return $cb->({ albums => undef, artists => _folder(undef, artistsOf($rows, 0)) }) if mostlyAlbums($rows);   # the albums are the answer itself
	my @folders = grep { opens($_) && Plugins::MallardHelper::JS::str($_->{image_path} // '') !~ $SKIP_PIC } @$rows;
	splice @folders, 6 if @folders > 6;
	return $cb->({ albums => undef, artists => undef }) unless @folders;
	my @read;
	my $left = @folders;
	for my $i (0 .. $#folders) {
		_browse($folders[$i]{go}, $pid, 24, sub {
			$read[$i] = _rows(shift);
			return if --$left;
			my ($albums, $artists);
			for my $j (0 .. $#folders) {
				my ($f, $got) = ($folders[$j], $read[$j]);
				$albums = { title => $f->{title}, go => $f->{go}, rows => [ grep { isAlbum($_) } @$got ] } if !$albums && mostlyAlbums($got);
				$artists ||= _folder($f, artistsOf($got, Plugins::MallardHelper::JS::str($f->{image_path} // '') =~ $ARTISTS_PIC ? 1 : 0));
			}
			$cb->({ albums => $albums, artists => $artists });
		});
	}
}
sub _folder { my ($f, $rows) = @_; $rows ? { title => ($f ? $f->{title} : undef), go => ($f ? $f->{go} : undef), rows => $rows } : undef }

sub _skip { $Plugins::MallardHelper::Apps::REVIEW_TEXT_TAGS{ shift() } }

# The apps that can be searched, to [cb].
sub apps {
	my ($pid, $cb) = @_;
	Plugins::MallardHelper::ApiApps::list($pid, 0, sub {
		$cb->([ map { +{ tag => $_->{tag}, name => $_->{name}, image_key => $_->{image_key} || undef, image_path => $_->{image_path} || undef,
			glyph => (Plugins::MallardHelper::AppAlbums::glyphPath($_->{image_path}) ? \1 : \0) } } grep { !_skip($_->{tag}) } @{ shift->{apps} || [] } ]);
	});
}

# [term] in app [tag]'s own search, to [cb]: the answer, or [cb]->(undef, status, error).
sub search {
	my ($tag, $term, $pid, $cb) = @_;
	return $cb->({ tag => $tag, none => \1 }) if _skip($tag);
	Plugins::MallardHelper::ApiApps::list($pid, 0, sub {
		my ($app) = grep { $_->{tag} eq $tag } @{ shift->{apps} || [] };
		return $cb->({ tag => $tag, none => \1 }) unless $app;
		my $fail = sub { delete $found{"$tag|$pid"}; $cb->(undef, @_) };   # asked afresh next time
		_searchRow($app, $pid, sub {
			my ($token, $ok, @err) = @_;
			return $fail->(@err) unless $ok;
			return $cb->({ tag => $tag, name => $app->{name}, none => \1 }) unless $token;
			my $act = Plugins::MallardHelper::ApiApps::_lookup($token) or return $fail->(410, "That menu has expired \x{2014} open it again");
			return $fail->(400, "That row doesn't take a search") unless Plugins::MallardHelper::Apps::hasTaggedInput($act);
			Plugins::MallardHelper::ApiApps::run(Plugins::MallardHelper::Apps::withTerm($act, $term), $pid, 0, 50, sub {
				my ($v, @e) = @_;
				return $fail->(@e) unless $v;
				_peek($v->{menu}, $pid, sub { my $p = shift; $cb->({ tag => $tag, name => $app->{name}, menu => $v->{menu}, albums => $p->{albums}, artists => $p->{artists} }) });
			});
		});
	});
}

sub _apps {
	my ($q, $done) = @_;
	my $pid = Plugins::MallardHelper::ApiApps::player(_q($q->{zone}));
	return $done->(200, { apps => [] }) unless length $pid;   # every plugin's search is a player's
	apps($pid, sub { $done->(200, { apps => shift }) });
}

sub _app {
	my ($q, $done) = @_;
	my $tag = Plugins::MallardHelper::JS::str(_q($q->{tag}) // '');
	my $term = Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::str(_q($q->{q}) // ''));
	return $done->(400, { error => 'tag and q required' }) unless length $tag && length $term;
	my $pid = Plugins::MallardHelper::ApiApps::player(_q($q->{zone}));
	return $done->(200, { tag => $tag, none => \1 }) unless length $pid;
	my ($answered, $key) = (0, 'mallard-search-' . ++$n);
	my $once = sub { return if $answered++; Slim::Utils::Timers::killTimers($key, \&_late); $done->(@_) };
	Slim::Utils::Timers::setTimer($key, Time::HiRes::time() + DEADLINE, \&_late, sub { $once->(504, { tag => $tag, timed_out => \1, error => "It didn\x{2019}t answer in time" }) });
	search($tag, $term, $pid, sub {
		my ($v, $status, $error) = @_;
		return $once->(200, $v) if $v;
		$once->($status && $status < 500 ? $status : 503, { tag => $tag, error => $error || "It didn\x{2019}t answer" });
	});
}
sub _late { my (undef, $fail) = @_; $fail->() }

# For the parity test.
sub _pure { my $rows = shift; { opens => [ map { opens($_) } @$rows ], albums => [ map { isAlbum($_) } @$rows ], mostly => mostlyAlbums($rows) } }

1;
