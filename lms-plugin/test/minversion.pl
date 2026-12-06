#!/usr/bin/perl
# THE PLUGIN COMPILES ON THE OLDEST PERL LYRION RUNS ON (slimserver.pl `require 5.010`; the generic tarballs on old NAS
# boxes): every module of Mallard helper needs Perl 5.10 at most — no /a regex flag, no s///r, no postfix deref, no
# signatures. Run in CI (.github/workflows/ci.yml) with Perl::MinimumVersion; fails naming each file that needs more.
use strict;
use warnings;
use FindBin;
use Perl::MinimumVersion;
my $floor = version->parse('5.010');
my @over;
for my $f (glob "$FindBin::Bin/../MallardHelper/*.pm $FindBin::Bin/../MallardHelper/*.pl $FindBin::Bin/../MallardHelper/ListenLater/*.pm") {
	my $o = Perl::MinimumVersion->new($f) or die "$f: could not be parsed\n";
	my $v = $o->minimum_version;
	push @over, "$f needs Perl $v" if $v > $floor;
}
if (@over) { print "not ok - the plugin needs more than Perl 5.10:\n", map { "  $_\n" } @over; exit 1 }
print "ok - every module of the plugin compiles on Perl 5.10\n";
