#!/usr/bin/perl
# A PERL WITHOUT THE UNICODE MODULES STILL RUNS THE PLUGIN (lms-plugin/MallardHelper/Fold.pm): a minimal install can
# leave out Unicode::Normalize and Unicode::Collate, and a module the plugin can't load would kill all of it. Here both
# are hidden: the folding and the order fall back, and Lyrion's log is told once.
use strict;
use warnings;
use FindBin;
my %hidden = map { $_ => 1 } ('Unicode/Normalize.pm', 'Unicode/Collate.pm');
unshift @INC, sub { my (undef, $f) = @_; die "Can't locate $f (hidden by the test)\n" if $hidden{$f}; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; $fh };
my ($n, $bad) = (0, 0);
sub ok { my ($name, $got) = @_; $n++; if ($got) { print "ok $n - $name\n" } else { $bad++; print "not ok $n - $name\n" } }
my @said;
my $log = bless {}, 'StandInLog';
sub StandInLog::error { push @said, $_[1] }
require Plugins::MallardHelper::Fold;
Plugins::MallardHelper::Fold::init($log);
ok('the plugin loads without them', 1);
ok('Lyrion is told, once, naming both', @said == 1 && $said[0] =~ /Unicode::Normalize/ && $said[0] =~ /Unicode::Collate/);
Plugins::MallardHelper::Fold::init($log);
ok('…and only once', @said == 1);
ok('no folding: the text as it is', Plugins::MallardHelper::Fold::nfkd("Bj\x{f6}rk") eq "Bj\x{f6}rk");
ok('order by plain lower case', Plugins::MallardHelper::Fold::cmpLocale('apple', 'Banana') < 0 && Plugins::MallardHelper::Fold::cmpBase('ABBA', 'abba') == 0);
require Plugins::MallardHelper::Search;
ok('the search still runs', length Plugins::MallardHelper::Search::normalize('The Beatles'));
print "1..$n\n";
exit($bad ? 1 : 0);
