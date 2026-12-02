#!/usr/bin/perl
# ListenBrainz Fresh Releases' playlist covers in the plugin (MppReviews.pm lbfMore, item 75), against stand-ins for Lyrion's
# timer: each playlist's page read once, its first four albums' covers set, the answer given ONCE — when every page has
# answered, or when the wait runs out with one still out; what was found kept for the next visit.
use strict;
use warnings;
use FindBin;

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my @timers;
BEGIN {
	$INC{'Slim/Utils/Timers.pm'} = 1;
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
package Slim::Utils::Timers; sub setTimer { my ($obj, $when, $sub) = @_; push @timers, $sub }
package main;
require Plugins::MallardHelper::MppReviews;

my $I = 'plugins/ListenBrainzFreshReleases/html/images/';
my $pl = sub { my ($id, $text, $img) = @_; { text => $text, type => 'playlist', image => $I . $img, params => { item_id => $id } } };
my $tr = sub { my ($n, $album, $icon) = @_; { text => "Song $n\nArtist \x{2013} $album", type => 'audio', icon => $icon } };
my $page = sub { { item_loop => [ map { Plugins::MallardHelper::MppReviews::lbfAsPlaylist($_) }
	$pl->('2.1', "W/C 24 November 2026\n47 of 50 tracks matched", 'playlist-weekly-jams.png'), $pl->('2.2', 'Tuesday', 'playlist-daily-jams.png'),
	$pl->('2.3', 'W/C 24 November 2026', 'playlist-weekly-exploration.png') ] } };
my %pages = ('2.1' => { item_loop => [ $tr->(1, 'A', '/imageproxy/https%3A%2F%2Fstatic.qobuz.com%2Fa.jpg/image.jpg'), $tr->(2, 'A', '/imageproxy/https%3A%2F%2Fstatic.qobuz.com%2Fa.jpg/image.jpg'),
	$tr->(3, 'B', '/music/123/cover.jpg'), $tr->(4, 'C', 'https://resources.tidal.com/c.jpg'), $tr->(5, 'D', '/music/a3f9c210/cover'), $tr->(6, 'E', '/music/10/cover.jpg') ] },
	'2.2' => { item_loop => [ { text => 'Still being built', type => 'text' } ] });
my (@asked, @held);
my $peek = sub { my ($it, $n, $cb) = @_; push @asked, $it->{params}{item_id}; my $p = $pages{ $it->{params}{item_id} }; $p ? $cb->($p) : push @held, $cb };   # 2.3 never answers

my ($answers, $got) = (0, undef);
my $r = $page->();
Plugins::MallardHelper::MppReviews::lbfMore($r, $peek, sub { $answers++; $got = shift });
ok('each playlist\'s page read once (' . join(',', @asked) . ')', join(',', @asked) eq '2.1,2.2,2.3');
ok('no answer while a page is still out', $answers == 0);
$_->() for splice @timers;   # the wait runs out
ok('the answer, once, when the wait ran out', $answers == 1);
my $jams = $got->{item_loop}[0];
ok('Weekly Jams named by its picture', $jams->{mpp_title} eq 'Weekly Jams' && $jams->{mpp_subtitle} eq "W/C 24 November 2026 \x{b7} 47 of 50 tracks matched");
ok('its first four albums\' covers, one each (' . join(',', @{ $jams->{mpp_covers} || [] }) . ')',
	@{ $jams->{mpp_covers} || [] } == 4 && $jams->{mpp_covers}[0] =~ /^url-/ && $jams->{mpp_covers}[1] eq '123' && $jams->{mpp_covers}[3] eq 'a3f9c210');
ok('a playlist still being built: no covers', !$got->{item_loop}[1]{mpp_covers});
$_->({ item_loop => [] }) for splice @held;   # the late page answers after all
ok('a late page doesn\'t answer twice', $answers == 1);

@asked = (); $answers = 0; %pages = ('2.2' => $pages{'2.2'}, '2.3' => { item_loop => [] });
Plugins::MallardHelper::MppReviews::lbfMore($page->(), $peek, sub { $answers++; $got = shift });
ok('kept: Weekly Jams not read again (' . join(',', @asked) . ')', join(',', @asked) eq '2.2,2.3');
ok('answered as soon as every page has', $answers == 1 && @{ $got->{item_loop}[0]{mpp_covers} } == 4);
$_->() for splice @timers;
ok('the wait running out after does nothing', $answers == 1);

print "\n$pass/" . ($pass + $fail) . " playlist-cover tests passed.\n";
exit($fail ? 1 : 0);
