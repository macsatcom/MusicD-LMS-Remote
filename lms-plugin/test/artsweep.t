#!/usr/bin/perl
# Covers found for albums with none, after each index build (item 231; ArtStore.pm sweep): a sweep asked for while one
# runs (the next build ended) is never dropped — the running one, over the old index's records, stops at its next album
# and the newest records are swept.
use strict;
use warnings;
use FindBin;

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my @asked;   # [title, cb]
BEGIN {
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
	$INC{$_} = 1 for qw(Plugins/MallardHelper/Covers.pm Plugins/MallardHelper/MusicBrainz.pm Plugins/MallardHelper/Web.pm);
}
require Plugins::MallardHelper::ArtStore;
{ no warnings qw(redefine once); *Plugins::MallardHelper::ArtStore::resolve = sub { push @asked, [ $_[0], $_[3] ] } }
sub answer { my $a = shift @asked; $a->[1]->(shift) }
my $sweep = \&Plugins::MallardHelper::ArtStore::sweep;

my @old = map { { title => "Old $_", subtitle => 'X' } } 1 .. 3;
my @new = map { { title => "New $_", subtitle => 'X' } } 1 .. 2;
$sweep->(\@old);
ok('the first sweep asks for its first album', @asked == 1 && $asked[0][0] eq 'Old 1');
$sweep->(\@new);                     # the next build ended meanwhile
ok('a second sweep while it runs: nothing asked at once', @asked == 1);
answer('k1');
ok('the old sweep stops at its next album; the newest records are swept', @asked == 1 && $asked[0][0] eq 'New 1');
answer(undef);
ok('…on to their next', @asked == 1 && $asked[0][0] eq 'New 2');
answer('k2');
ok('…and done, the cover kept on the newest record', !@asked && ($new[1]{image_key} // '') eq 'k2');
$sweep->(\@new);
ok('a sweep later: only what still has none', @asked == 1 && $asked[0][0] eq 'New 1');

print "\n$pass/" . ($pass + $fail) . " artwork sweep tests passed.\n";
exit($fail ? 1 : 0);
