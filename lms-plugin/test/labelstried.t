#!/usr/bin/perl
# The albums a label scan tried and missed (item 232; LabelScan.pm _save/_saveTried): ADDED to what the store holds when
# the scan ends, never put back whole from the copy read when it began (which wrote over anything that came meanwhile).
use strict;
use warnings;
use FindBin;

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my %docs;   # name → [doc, rev]
BEGIN {
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
	$INC{"Plugins/MallardHelper/$_.pm"} = 1 for qw(Perf Ask ById Gate JS LabelSources Labels MusicBrainz Search Settings Store Web);
}
{ no warnings 'once';
	*Plugins::MallardHelper::Gate::new = sub { bless {}, 'Gate' };
	*Plugins::MallardHelper::Store::doc = sub { my $d = $docs{ $_[0] } || [undef, 0]; ($d->[0], $d->[1]) };
	*Plugins::MallardHelper::Store::put = sub { my ($n, $v, $rev) = @_; my $d = $docs{$n} ||= [undef, 0]; return undef if $rev != $d->[1]; $docs{$n} = [$v, $d->[1] + 1]; $d->[1] + 1 };
}
require Plugins::MallardHelper::LabelScan;
my $now = int(time() * 1000);
my $day = 86_400_000;

# the scan began reading { a }; meanwhile { b } came (a restore); it ends having tried c
$docs{'labels-tried'} = [ { a => $now - $day }, 1 ];
my $tried = { %{ $docs{'labels-tried'}[0] } };
$docs{'labels-tried'} = [ { a => $now - $day, b => $now - 2 * $day }, 2 ];
$tried->{c} = $now;
Plugins::MallardHelper::LabelScan::_save({}, $tried);
my $got = $docs{'labels-tried'}[0];
ok('what the scan tried is kept', defined $got->{c});
ok('…beside what came meanwhile', defined $got->{b} && defined $got->{a});

# one tried over 30 days ago is let go; a newer time for one wins
$docs{'labels-tried'} = [ { old => $now - 31 * $day, a => $now - 5 * $day }, 3 ];
Plugins::MallardHelper::LabelScan::_save({}, { a => $now });
$got = $docs{'labels-tried'}[0];
ok('over 30 days: let go', !exists $got->{old});
ok('the newer time kept', $got->{a} == $now);

print "\n$pass/" . ($pass + $fail) . " labels-tried tests passed.\n";
exit($fail ? 1 : 0);
