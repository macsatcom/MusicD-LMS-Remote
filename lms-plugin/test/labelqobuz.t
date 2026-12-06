#!/usr/bin/perl
# A Qobuz album's label (item 242; LabelScan.pm lookup, ById.pm qobuzLabel): read from the Qobuz plugin's own API album,
# never through Lyrion's album info menu (each ask runs every plugin's album-info handler on Lyrion's one thread, and the
# old way asked it up to four times an album). The menu is asked only when Qobuz can't be.
use strict;
use warnings;
use utf8;
use FindBin;
binmode STDOUT, ":utf8";

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my (@asks, $qobuzOn, %albums);
BEGIN {
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
	$INC{"Plugins/MallardHelper/$_.pm"} = 1 for qw(Perf Ask Gate Labels MusicBrainz Search Settings Store Web);
	$INC{"Slim/$_.pm"} = 1 for qw(Control/Request Utils/Log Utils/PluginManager Utils/Prefs Utils/Timers);
}
package Slim::Utils::Timers; sub setTimer {} sub killTimers {}
package Slim::Utils::Log; sub logger { bless {}, 'L' } package L; sub warn {} sub info {} sub debug {}
package Slim::Utils::Prefs; sub preferences { bless {}, 'P' } package P; sub get {}
package Slim::Utils::PluginManager; sub isEnabled { $qobuzOn }
package Slim::Control::Request; sub addDispatch {}
package QobuzAPI; sub new { bless {}, shift } sub getAlbum { my ($s, $cb, $id) = @_; $cb->($albums{$id}) }
package Plugins::Qobuz::Plugin; sub getAPIHandler { QobuzAPI->new }
package Plugins::MallardHelper::Gate; sub new { bless {}, 'Plugins::MallardHelper::Gate' } sub slot { $_[1]->() }
package Plugins::MallardHelper::Ask;
# Lyrion's album info: a Qobuz section, and in it the label line
sub ask { my (undef, $words, $cb) = @_; push @asks, "@$words";
	return $cb->({ item_loop => [ { text => 'Music Label: Menu Records' } ] }) if grep { /^item_id:/ } @$words;
	$cb->({ item_loop => [ { text => 'On Qobuz', id => '3' } ] }) }
package Plugins::MallardHelper::Search; sub qobuzIdFromExtid { my $e = shift // ''; $e =~ /^qobuz:album:(.+)$/ ? $1 : undef }
package Plugins::MallardHelper::Labels; sub isLikelyNotALabel { 0 }
package Plugins::MallardHelper::Web; sub getJson { my $cb = pop; $cb->(undef) }
package main;
require Plugins::MallardHelper::LabelScan;

my $lookup = sub { my $al = shift; my @got; Plugins::MallardHelper::LabelScan::lookup($al, \my $off, sub { @got = @_ }); return @got };
my $al = { id => 12, extid => 'qobuz:album:abc', title => 'Ommadawn', subtitle => 'Mike Oldfield' };

$qobuzOn = 1; %albums = (abc => { id => 'abc', label => { name => ' Virgin ' } });
@asks = ();
my ($label, $from) = $lookup->($al);
ok('the label read from the Qobuz plugin\'s album: ' . ($label // 'none'), ($label // '') eq 'Virgin' && $from eq 'lyrion');
ok('Lyrion\'s album info never asked (' . scalar(@asks) . ')', !@asks);

%albums = (abc => { id => 'abc' });   # Qobuz holds the album, with no label
@asks = ();
($label) = $lookup->($al);
ok('Qobuz has none: no label from it', !defined $label);
ok('…and the album info menu still not asked', !@asks);

$qobuzOn = 0;   # Qobuz not there: Lyrion's album info, once
@asks = ();
($label, $from) = $lookup->($al);
ok('Qobuz not enabled: the label from Lyrion\'s album info', ($label // '') eq 'Menu Records');
ok('…its section asked once: ' . scalar(@asks) . ' asks', @asks == 2);

$qobuzOn = 1; %albums = ();   # Qobuz can't find it: the same
@asks = ();
($label) = $lookup->($al);
ok('Qobuz without the album: Lyrion\'s album info', ($label // '') eq 'Menu Records' && @asks == 2);

print "\n$pass/" . ($pass + $fail) . " Qobuz label tests passed.\n";
exit($fail ? 1 : 0);
