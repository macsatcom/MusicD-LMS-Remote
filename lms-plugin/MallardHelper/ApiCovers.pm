package Plugins::MallardHelper::ApiCovers;

# FINDING AN ALBUM'S COVER, SERVED BY LYRION (bug-list item 70, Step 5): a port of the server's album-editor routes —
#   GET /mallard/api/albumart/candidates?offset=|title=&artist=   { candidates: [{ url, source }] }, at most twelve
#   GET /mallard/api/albumart/thumb?url=                          the picture, for the editor's grid
# The sources in the server's order: Music & Artist Information's albumcovers (while Lyrion has it), Cover Art Archive by
# the album's MusicBrainz id, a MusicBrainz release-group search (through the one rate gate) then Cover Art Archive by
# it, iTunes. Thirty seconds in all. A picture is fetched only past the URL guard (UrlGuard.pm: Lyrion itself, or a
# public address), image/* and at most 15 MB, fifteen seconds. Nothing is stored here: saving a cover is the next step.

use strict;
use utf8;
use Time::HiRes ();
use Plugins::MallardHelper::Ask;
use Plugins::MallardHelper::Covers;
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::MusicBrainz;
use Plugins::MallardHelper::UrlGuard;
use Plugins::MallardHelper::Web;

use constant CAN => 10 * 60;
use constant MAX_IMAGE => 15 * 1024 * 1024;
our $ITUNES_BASE = $ENV{MDR_ITUNES_BASE} || 'https://itunes.apple.com';
my ($canAt, $canVal) = (0, 0);
my $n = 0;

sub routes { ('albumart/candidates' => \&_candidates, 'albumart/thumb' => \&_thumb) }

sub _q { my $v = shift; ref $v eq 'ARRAY' ? $v->[0] : $v }
sub _rgBase { (my $b = $Plugins::MallardHelper::MusicBrainz::ARTIST_BASE) =~ s{/artist\z}{/release-group}; $b }
# Lyrion's own address for its relative covers: this machine, its web port.
sub base { 'http://127.0.0.1:' . (eval { Slim::Utils::Prefs::preferences('server')->get('httpport') } || 9000) }

sub _available {
	my $cb = shift;
	return $cb->($canVal) if time() - $canAt < CAN;
	Plugins::MallardHelper::Ask::ask(undef, ['can', 'musicartistinfo', 'albumcovers', '?'], sub {
		my $r = shift;
		$canVal = $r && defined $r->{_can} && "$r->{_can}" eq '1' ? 1 : 0;
		$canAt = time();
		$cb->($canVal);
	});
}

# The sources for [title] by [artist] ([mbid]: the files' MusicBrainz id), in the server's order: each a step taking
# [then], which it calls with its candidates ([{ url, source }], none when it can't say).
sub producers {
	my ($title, $artist, $mbid) = @_;
	return (
		sub { my $then = shift; _available(sub {
			return $then->([]) unless shift;
			Plugins::MallardHelper::Ask::ask(undef, ['musicartistinfo', 'albumcovers', "artist:$artist", "album:$title"], sub {
				$then->(Plugins::MallardHelper::Covers::maiCovers(shift, sub { Plugins::MallardHelper::Covers::absolute($_[0], base()) }));
			});
		}) },
		sub { my $then = shift; $then->(Plugins::MallardHelper::JS::truthy($mbid) ? [{ url => Plugins::MallardHelper::Covers::caaReleaseUrl($mbid), source => 'Cover Art Archive' }] : []) },
		sub { my $then = shift; return $then->([]) unless length $artist;
			my $q = 'releasegroup:"' . Plugins::MallardHelper::MusicBrainz::quote($title) . '" AND artist:"' . Plugins::MallardHelper::MusicBrainz::quote($artist) . '"';
			Plugins::MallardHelper::MusicBrainz::get(_rgBase() . '/?query=' . Plugins::MallardHelper::JS::encodeURIComponent($q) . '&fmt=json&limit=5', sub {
				my $id = Plugins::MallardHelper::Covers::rgMatch(shift, $title, $artist);
				$then->(defined $id ? [{ url => Plugins::MallardHelper::Covers::caaReleaseGroupUrl($id), source => 'Cover Art Archive' }] : []);
			});
		},
		sub { my $then = shift; return $then->([]) unless length $artist;
			Plugins::MallardHelper::Web::getJson("$ITUNES_BASE/search?term=" . Plugins::MallardHelper::JS::encodeURIComponent("$artist $title") . '&entity=album&limit=5', {}, 12, sub {
				my $hit = Plugins::MallardHelper::Covers::itunesMatch(shift, $title, $artist);
				$then->($hit ? [$hit] : []);
			});
		},
	);
}

# Every source's candidates, best first, deduped, twelve at most, to [cb].
sub candidates {
	my ($title, $artist, $mbid, $cb) = @_;
	my (@out, %seen);
	my @steps = producers($title, $artist, $mbid);
	my $next; $next = sub {
		my $step = shift @steps or do { undef $next; splice @out, 12 if @out > 12; return $cb->(\@out) };
		$step->(sub { for (@{ shift() || [] }) { push @out, $_ if $_ && length($_->{url} // '') && !$seen{ $_->{url} }++ } $next->() });
	};
	$next->();
}

sub _deadline {
	my ($secs, $look, $cb) = @_;
	my ($answered, $key) = (0, 'mallard-covers-' . ++$n);
	my $once = sub { return if $answered++; Slim::Utils::Timers::killTimers($key, \&_late); $cb->(@_) };
	Slim::Utils::Timers::setTimer($key, Time::HiRes::time() + $secs, \&_late, sub { $once->(undef) });
	$look->($once);
}
sub _late { my (undef, $fail) = @_; $fail->() }

sub _candidates {
	my ($q, $done) = @_;
	my $o = Plugins::MallardHelper::JS::str(_q($q->{offset}) // '');
	my $offset = $o =~ /^$Plugins::MallardHelper::JS::WS*([+-]?[0-9]+)/ ? 0 + $1 : undef;   # parseInt
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my $rec = defined $offset && $ix ? $ix->{byOffset}{$offset} : undef;
		my $pick = sub { my ($v, $own) = @_; Plugins::MallardHelper::JS::trim(Plugins::MallardHelper::JS::truthy($v) ? Plugins::MallardHelper::JS::str($v) : $rec && Plugins::MallardHelper::JS::truthy($own) ? Plugins::MallardHelper::JS::str($own) : '') };
		my ($title, $artist) = ($pick->(_q($q->{title}), $rec && $rec->{title}), $pick->(_q($q->{artist}), $rec && $rec->{subtitle}));
		return $done->(400, { error => 'title required' }) unless length $title;
		_deadline(30, sub { candidates($title, $artist, $rec && $rec->{mbid}, shift) }, sub { $done->(200, { candidates => shift || [] }) });
	});
}

# A picture past the URL guard, to [cb]: ($bytes, $type) or (undef).
sub fetchImage {
	my ($url, $cb) = @_;
	Plugins::MallardHelper::UrlGuard::check($url, sub {
		return $cb->(undef) if @_;   # refused
		Plugins::MallardHelper::Web::getImage($url, { 'User-Agent' => $Plugins::MallardHelper::MusicBrainz::UA }, 20, MAX_IMAGE, $cb);
	});
}

sub _thumb {
	my ($q, $done) = @_;
	my $url = Plugins::MallardHelper::JS::str(_q($q->{url}) // '');
	return $done->(400, undef) unless $url =~ m{^https?://}i;
	_deadline(15, sub { my $cb = shift; fetchImage($url, sub { $cb->(@_ ? [@_] : undef) }) }, sub {
		my $got = shift;
		return $done->(404, undef) unless $got && defined $got->[0];
		$done->(200, \$got->[0], { 'Content-Type' => $got->[1], 'Cache-Control' => 'public, max-age=3600' });
	});
}

1;
