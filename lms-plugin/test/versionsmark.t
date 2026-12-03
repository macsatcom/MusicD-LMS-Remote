#!/usr/bin/perl
# An album's Versions say their + / − as the service's library says now (owner, 3 Dec, item 140: three versions added to
# Qobuz from Versions still showed + until Lyrion imported them): ApiStreamingLib::mark over stand-ins for Qobuz's
# favourites and TIDAL's collection.
use strict;
use warnings;
use utf8;
use FindBin;
binmode STDOUT, ':utf8';

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my ($favs, $tidalAsks) = ({ read => 1, ids => {}, byKey => {} }, 0);
BEGIN {
	$INC{$_} = 1 for map { "Plugins/MallardHelper/$_.pm" } qw(ApiQobuz Ask Index SmartSources);
	$INC{'Slim/Player/Client.pm'} = 1;
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
package Slim::Player::Client; sub clients { ('client') }
package Plugins::MallardHelper::ApiQobuz; sub favourites { $_[1]->($favs) } sub forget {}
package Plugins::MallardHelper::Ask; sub ask { $tidalAsks++; $_[2]->({ count => 1, albums_loop => [ { id => 77 } ] }) }
package main;
require Plugins::MallardHelper::ApiStreamingLib;

my $Q = Plugins::MallardHelper::QobuzMenu::favKey('Emerson, Lake & Palmer (Deluxe)', 'Emerson, Lake & Palmer');
$favs->{byKey}{$Q} = { title => 'Emerson, Lake & Palmer (Deluxe)' };
my $version = sub { my ($src, $title, $url) = @_; { kind => 'service', source => $src, row => { title => $title, subtitle => 'Emerson, Lake & Palmer (1970)', ($url ? (url => $url) : ()) } } };
my @v = (
	{ kind => 'library', source => 'qobuz', album => { title => 'Emerson, Lake & Palmer' } },
	{ kind => 'library', source => 'library', album => { title => 'Emerson, Lake & Palmer' } },
	$version->('qobuz', 'Emerson, Lake & Palmer (Deluxe)'),
	$version->('qobuz', 'Emerson, Lake & Palmer (Deluxe Version)'),
	$version->('tidal', 'Emerson, Lake & Palmer', 'tidal://album:77'),
	$version->('tidal', 'Emerson, Lake & Palmer (Remaster)', 'tidal://album:78'),
);
my $called = 0;
Plugins::MallardHelper::ApiStreamingLib::mark(\@v, sub { $called++ });
my $on = sub { my $x = $_[0]{in_service}; defined $x ? ($$x ? 1 : 0) : undef };
ok('answered once', $called == 1);
ok('a library copy from Qobuz is in it; your own files say nothing', $on->($v[0]) == 1 && !defined $on->($v[1]));
ok('a Qobuz version in its favourites is in it (named, its year off the artist)', $on->($v[2]) == 1);
ok('one not in them is not', $on->($v[3]) == 0);
ok('TIDAL by its collection\'s ids, read once', $on->($v[4]) == 1 && $on->($v[5]) == 0 && $tidalAsks == 1);

# Qobuz's favourites never read whole: not known, never "not in it" (item 58)
$favs = { read => 0 };
my @w = ($version->('qobuz', 'Emerson, Lake & Palmer (Deluxe Version)'));
Plugins::MallardHelper::ApiStreamingLib::mark(\@w, sub {});
ok('favourites not read: left unsaid', !exists $w[0]{in_service});

print "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
