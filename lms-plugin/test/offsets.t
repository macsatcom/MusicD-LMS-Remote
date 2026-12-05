#!/usr/bin/perl
# Stable offsets (item 233; Offsets.pm): an album keeps its offset from build to build, a new one gets a number never
# used, so an offset from a page opened before a rebuild names the same album or none — never the one next to it.
use strict;
use warnings;
use FindBin;
use File::Temp qw(tempdir);

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my $D = tempdir(CLEANUP => 1);
BEGIN { unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh } }
package Prefs { sub get { $D } }
{ no warnings 'once'; *Slim::Utils::Prefs::preferences = sub { bless {}, 'Prefs' } }
package main;
require Plugins::MallardHelper::Offsets;
my $O = 'Plugins::MallardHelper::Offsets';

# rows as Lyrion gives them: the offset is the place
sub rows { my $i = 0; [ map { my ($t, $a, $x) = @$_; +{ title => $t, subtitle => $a, extid => $x, offset => $i++ } } @_ ] }
sub at { my ($rows, $t) = @_; my ($r) = grep { $_->{title} eq $t } @$rows; $r ? $r->{offset} : undef }

my $r1 = rows([qw(Abbey Beatles)], [qw(Blue Mitchell)], [qw(Kid Radiohead)]);
$O->can('stable')->($r1);
ok('the first build: the offsets are the places (nothing moves at the upgrade)', at($r1, 'Abbey') == 0 && at($r1, 'Blue') == 1 && at($r1, 'Kid') == 2);

# an album added before the others (A comes first)
my $r2 = rows(['Aja', 'Steely Dan'], [qw(Abbey Beatles)], [qw(Blue Mitchell)], [qw(Kid Radiohead)]);
$O->can('stable')->($r2);
ok('an album added: every other keeps its offset', at($r2, 'Abbey') == 0 && at($r2, 'Blue') == 1 && at($r2, 'Kid') == 2);
ok('…the new one a number never used', at($r2, 'Aja') == 3);

# one gone, then back: the gone one's number is never given to another
my $r3 = rows(['Aja', 'Steely Dan'], [qw(Abbey Beatles)], [qw(Kid Radiohead)]);
$O->can('stable')->($r3);
ok('an album gone: the rest keep theirs', at($r3, 'Aja') == 3 && at($r3, 'Kid') == 2);
my $r4 = rows(['Zen', 'X'], ['Aja', 'Steely Dan'], [qw(Abbey Beatles)], [qw(Kid Radiohead)]);
$O->can('stable')->($r4);
ok('…its number (1) never given to a new one', at($r4, 'Zen') == 4);
# a scan part-way (or Lyrion's library cleared and scanned again): an album missing from one build gets its number back
my $r4b = rows(['Zen', 'X'], ['Aja', 'Steely Dan'], [qw(Abbey Beatles)], [qw(Blue Mitchell)], [qw(Kid Radiohead)]);
$O->can('stable')->($r4b);
ok('…and when it comes back, its own number again (1), not a new one', at($r4b, 'Blue') == 1 && at($r4b, 'Zen') == 4);

# two albums Lyrion names alike, and a Qobuz copy beside a file of the same name
my $p = $O->can('assign')->(rows([qw(Hits X)], [qw(Hits X)], ['Hits', 'X', 'qobuz:album:1']), undef);
my $again = rows([qw(Hits X)], [qw(Hits X)], ['Hits', 'X', 'qobuz:album:1']);
$O->can('assign')->($again, $p);
ok('same names: each its own offset, kept', join(',', map { $_->{offset} } @$again) eq '0,1,2');
ok('the map holds every key once', keys(%{ $p->{keys} }) == 3 && $p->{next} == 3);

# restarted: the map is read back from the cache folder
my $r5 = rows(['Zen', 'X'], ['Aja', 'Steely Dan'], [qw(Abbey Beatles)], [qw(Kid Radiohead)]);
$O->can('stable')->($r5);
ok('after a restart: the same offsets', at($r5, 'Zen') == 4 && at($r5, 'Aja') == 3 && at($r5, 'Abbey') == 0);

print "\n$pass/" . ($pass + $fail) . " stable offset tests passed.\n";
exit($fail ? 1 : 0);
