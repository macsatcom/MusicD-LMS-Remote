package Plugins::MallardHelper::ApiListenLater;

# LISTEN LATER (SimonArnold002's Lyrion plugin), SERVED BY LYRION (bug-list item 70, Step 3), in lib/listenlater.js's shapes:
#   GET  /mallard/api/listenlater                  { installed }: Lyrion's own `can listenlater add ?`, kept a minute
#   GET  /mallard/api/listenlater/albums?list=     Home's Listen Later / Wish List / Played rows: the list's saved albums in its
#                                                  order (the library's tiles, else the plugin's own rows: MppLater::homeTiles),
#                                                  what neither shows (`others`), and the plugin's own page (`page`)
#   POST /mallard/api/listenlater/add  { offset, list }   an album page's "Add to Listen Later / Wish List"
#   POST /mallard/api/listenlater/add-album  { artist, album, service?, url?, year?, list }   an album an app's row names
#                                                  (MppLater::albumWords: the library's when it has it, else its service's)
# The plugin's own verbs (`listenlater add`, no player) and menus are used as they are; nothing is written into it.

use strict;
use Plugins::MallardHelper::ApiApps;
use Plugins::MallardHelper::Ask;
use Plugins::MallardHelper::Browse;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::MppLater;
use Plugins::MallardHelper::Views;

my %LISTS = (later => 'Listen Later', wishlist => 'Wish List');
my %SECTION = (later => 0, wishlist => 1, played => 2);
my ($known, $top);   # { at, installed }; the top menu read for Home's rows { at, r }
my $log;

sub init { $log = shift }
sub routes { ('listenlater' => \&_installed, 'listenlater/albums' => \&_albums) }
sub posts { ('listenlater/add' => \&_add, 'listenlater/add-album' => \&_addAlbum) }

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }

# Whether the plugin is there, to [cb]: no answer is not "no" (what was known is kept).
sub installed {
	my $cb = shift;
	return $cb->($known->{installed}) if $known && time() - $known->{at} < 60;
	Plugins::MallardHelper::Ask::ask(undef, ['can', 'listenlater', 'add', '?'], sub {
		my $r = shift;
		return $cb->($known ? $known->{installed} : 0) unless $r;
		my $n = Plugins::MallardHelper::JS::num($r->{_can});
		$known = { at => time(), installed => (defined $n && $n == 1 ? 1 : 0) };
		$cb->($known->{installed});
	});
}

sub _installed { my $done = $_[1]; installed(sub { $done->(200, { installed => (shift() ? \1 : \0) }) }) }

# The plugin's own page for [list] (its folder in Apps) for a row's title, to [cb]: { title, go } or undef.
sub _folderPage {
	my ($pid, $list, $cb) = @_;
	Plugins::MallardHelper::ApiApps::list($pid, 0, sub {
		my ($app) = grep { $_->{tag} eq 'listenlater' } @{ shift->{apps} || [] };
		return $cb->(undef) unless $app;
		Plugins::MallardHelper::ApiApps::run($app->{go}, $pid, 0, 100, sub {
			my $v = shift;
			my ($row) = grep { ($_->{symbol} // '') eq $list && $_->{go} } @{ ($v && $v->{menu} && $v->{menu}{rows}) || [] };
			return $cb->(undef) unless $row;
			(my $title = Plugins::MallardHelper::JS::str($row->{title} // '')) =~ s/$Plugins::MallardHelper::JS::WS*\([0-9]+\)$Plugins::MallardHelper::JS::WS*\z//;
			$cb->({ title => $title, go => $row->{go} });
		});
	});
}

sub _albums {
	my ($q, $done) = @_;
	my $l = _q($q->{list}) // '';
	my $list = $l eq 'wishlist' || $l eq 'played' ? $l : 'later';
	installed(sub {
		return $done->(200, { installed => \0, list => $list, albums => [], others => 0 }) unless shift;
		my $pid = Plugins::MallardHelper::ApiApps::player(undef);
		return $done->(200, { installed => \1, list => $list, albums => [], others => 0 }) unless length $pid;   # its menus are a player's
		my $read = sub {
			my $then = shift;
			return $then->($top->{r}) if $top && time() - $top->{at} <= 5;
			Plugins::MallardHelper::Ask::ask(Slim::Player::Client::getClient($pid), ['listenlater', 'items', 0, Plugins::MallardHelper::MppLater::WHOLE, 'menu:1'], sub {
				my $r = shift;
				$top = $r ? { at => time(), r => $r } : undef;
				$then->($r);
			});
		};
		$read->(sub {
			my $r = shift or return $done->(502, { error => "LMS didn't answer" });
			Plugins::MallardHelper::Index::ready(sub {
				my $ix = shift;
				my $sec = Plugins::MallardHelper::MppLater::sectionsOf(Plugins::MallardHelper::MppLater::_loop($r))->{sections}[ $SECTION{$list} ];
				my $find = Plugins::MallardHelper::MppLater::llAlbumFinder(sub { $ix ? $ix->{records} : [] }, sub { $ix ? Plugins::MallardHelper::Browse::findAlbumByName($ix, @_) : undef });
				my $rows = $sec ? $sec->{rows} : [];
				my @tiles = map { my $rec = $find->('listenlater', $_); $rec ? Plugins::MallardHelper::Views::albumOut($rec) : undef } @$rows;
				_folderPage($pid, $list, sub {
					my $page = shift;
					my $answer = sub {
						my $h = Plugins::MallardHelper::MppLater::homeTiles($rows, \@tiles, shift || []);
						$done->(200, { installed => \1, list => $list, albums => $h->{albums}, others => $h->{others}, page => $page });
					};
					# the folder read only when a saved album isn't the library's: its rows carry the tokens that open the plugin's page
					my $need = grep { !$tiles[$_] && ref $rows->[$_] eq 'HASH' && ($rows->[$_]{type} // '') eq 'playlist' } 0 .. $#$rows;
					return $answer->([]) unless $page && $need;
					Plugins::MallardHelper::ApiApps::browse($page->{go}, $pid, 0, Plugins::MallardHelper::MppLater::WHOLE, sub { my $m = shift; $answer->($m && $m->{rows}) });
				});
			});
		});
	});
}

sub _add {
	my ($q, $done) = @_;
	my $list = defined $q->{list} && !ref $q->{list} && $q->{list} eq 'wishlist' ? 'wishlist' : 'later';
	my $offset = exists $q->{offset} ? Plugins::MallardHelper::JS::num($q->{offset}) : undef;   # absent is NaN (Number(undefined)); null is 0
	return $done->(400, { error => 'offset required' }) unless defined $offset && $offset == int($offset) && abs($offset) != 9**9**9;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $rec = $ix && $ix->{byOffset}{ int $offset } or return $done->(404, { error => "That album isn't in the library any more" });
		my $words = Plugins::MallardHelper::MppLater::addWords($rec, $list) or return $done->(409, { error => "Listen Later can't save this album" });
		installed(sub {
			return $done->(503, { error => "The Listen Later plugin isn't installed in LMS", unavailable => \1 }) unless shift;
			Plugins::MallardHelper::Ask::ask(undef, $words, sub {
				my $r = shift;
				unless ($r) { $known = undef; return $done->(502, { error => "LMS didn't take it" }) }   # the verb may have gone with the plugin
				my $n = Plugins::MallardHelper::JS::num($r->{count});
				return $done->(409, { error => "Listen Later couldn't save this album" }) if defined $r->{count} && defined $n && $n == 0;
				$log->info("listenlater: \x{201c}$rec->{title}\x{201d} to $LISTS{$list}") if $log;
				$top = undef;   # Home's rows read the lists afresh
				$done->(200, { ok => \1, list => $list, said => "Added to $LISTS{$list}" });
			});
		});
	});
}

sub _addAlbum {
	my ($q, $done) = @_;
	my $list = defined $q->{list} && !ref $q->{list} && $q->{list} eq 'wishlist' ? 'wishlist' : 'later';
	my $artist = Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::str(Plugins::MallardHelper::JS::truthy($q->{artist}) ? $q->{artist} : ''));
	my $album = Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::str(Plugins::MallardHelper::JS::truthy($q->{album}) ? $q->{album} : ''));
	return $done->(400, { error => 'artist and album required' }) unless length $artist && length $album;
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $rec = $ix ? Plugins::MallardHelper::Browse::findAlbumByName($ix, Plugins::MallardHelper::Albums::bareTitle($album), $artist) : undef;
		my $words = Plugins::MallardHelper::MppLater::albumWords($q, $list, $rec) or return $done->(409, { error => "Listen Later can't save this album" });
		installed(sub {
			return $done->(503, { error => "The Listen Later plugin isn't installed in LMS", unavailable => \1 }) unless shift;
			Plugins::MallardHelper::Ask::ask(undef, $words, sub {
				my $r = shift;
				unless ($r) { $known = undef; return $done->(502, { error => "LMS didn't take it" }) }
				my $n = Plugins::MallardHelper::JS::num($r->{count});
				return $done->(409, { error => "Listen Later couldn't save this album" }) if defined $r->{count} && defined $n && $n == 0;
				$log->info("listenlater: \x{201c}$album\x{201d} to $LISTS{$list}") if $log;
				$top = undef;
				$done->(200, { ok => \1, list => $list, said => "Added to $LISTS{$list}" });
			});
		});
	});
}

1;
