#!/usr/bin/perl
# What Lyrion and its machine were doing, for the diagnostic log (item 170; Perf.pm). Read from a made-up /proc: Lyrion's
# memory, the programs it runs, the machine's cores, memory, load and uptime; the timer lateness window; the plugins
# line (Lyrion's own left out); and a heavy job's line written only while diagnostic logging is on.
use strict;
use warnings;
no warnings qw(redefine once);
use FindBin;
use File::Temp qw(tempdir);
use File::Path qw(make_path);

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

BEGIN { unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh } }
use Plugins::MallardHelper::Perf;

my $on = 0;
my @lines;
package Plugins::MallardHelper::ApiDiagnostics; sub on { $on } sub line { push @lines, "[$_[1]] $_[2]" }
package Slim::Utils::PluginManager; sub dataForPlugin { { 'Plugins::Qobuz::Plugin' => { version => '3.6.1' }, 'Plugins::MusicArtistInfo::Plugin' => { version => '1.9' } }->{ $_[1] } }
package main;

my $proc = tempdir(CLEANUP => 1);
sub put { my ($f, $s) = @_; (my $d = "$proc/$f") =~ s{/[^/]+$}{}; make_path($d); open(my $fh, '>', "$proc/$f") or die; print $fh $s; close $fh }
put('100/status', "Name:\tperl\nVmPeak:\t 900000 kB\nVmSize:\t  812000 kB\nVmHWM:\t  420000 kB\nVmRSS:\t  307200 kB\n");
put('100/stat', "100 (perl) S 1 100 100 0");
put('201/stat', "201 (opusenc) S 100 201 201 0");
put('201/status', "VmRSS:\t 10240 kB\n");
put('202/stat', "202 (opusenc) R 100 202 202 0");
put('202/status', "VmRSS:\t 10240 kB\n");
put('203/stat', "203 (sox) S 100 203 203 0");
put('203/status', "VmRSS:\t 3072 kB\n");
put('300/stat', "300 (my (odd) name) S 999 300 300 0");   # another parent's: left out, the odd name read whole
put('cpuinfo', "processor\t: 0\nmodel name\t: x\n\nprocessor\t: 1\n\nprocessor\t: 2\n\nprocessor\t: 3\n");
put('meminfo', "MemTotal:        8048576 kB\nMemFree:          100000 kB\nMemAvailable:    2097152 kB\n");
put('loadavg', "0.52 0.48 0.40 1/234 5678\n");
put('uptime', "93784.12 300000.00\n");
$Plugins::MallardHelper::Perf::PROC = $proc;

print "Lyrion's memory\n";
my $m = Plugins::MallardHelper::Perf::memory(100);
ok('its resident memory and peak, in KB', $m && $m->{rss} == 307200 && $m->{peak} == 420000);
ok('a process with no status: unknown, never a guess', !defined Plugins::MallardHelper::Perf::memory(555));
{ local $Plugins::MallardHelper::Perf::OS = 'MSWin32'; local $Plugins::MallardHelper::Perf::PROC = "$proc/none";
  ok('no /proc and not macOS: unknown', !defined Plugins::MallardHelper::Perf::memory(100)) }

print "What Lyrion runs\n";
my $k = Plugins::MallardHelper::Perf::children(100);
ok('its own children only', $k && join(',', map { $_->{name} } @$k) eq 'opusenc,opusenc,sox');
ok('said once each, with how many and their memory', Plugins::MallardHelper::Perf::childrenLine($k) eq 'opusenc ×2 (20 MB), sox (3 MB)');
ok('none', Plugins::MallardHelper::Perf::childrenLine([]) eq 'none');
ok('unread', Plugins::MallardHelper::Perf::childrenLine(undef) eq 'unknown on this system');

print "The machine\n";
my $mc = Plugins::MallardHelper::Perf::machine();
ok('cores, memory, load, uptime', $mc->{cores} == 4 && $mc->{total} == 8048576 && $mc->{available} == 2097152 && "@{ $mc->{load} }" eq '0.52 0.48 0.40' && int($mc->{up}) == 93784);
ok('said plainly', Plugins::MallardHelper::Perf::machineLine($mc) eq '4 cores, memory 2048 MB free of 7860 MB, load 0.52 0.48 0.40, up 1d 2h');
ok('nothing readable: unknown', Plugins::MallardHelper::Perf::machineLine({}) eq 'unknown on this system');

print "Lyrion's timers\n";
ok('no readings yet', Plugins::MallardHelper::Perf::lagLine() eq 'not measured yet');
my $at = 1700000000;
Plugins::MallardHelper::Perf::lateBy($_->[0], $at + $_->[1]) for [0.002, 1], [0.004, 2], [0.900, 3], [0.300, 4], [-0.001, 5];
my $l = Plugins::MallardHelper::Perf::lagLine();
ok('average, worst and stalls of a quarter second or more', $l =~ /^late by 241 ms on average, 900 ms at worst \(at [0-9:]{8}\), 2 stalls of 250 ms or more in 5 readings$/) or print "    $l\n";
ok('each snapshot a new window', Plugins::MallardHelper::Perf::lagLine() eq 'not measured yet');

print "CPU\n";
ok('nothing to compare the first time', !Plugins::MallardHelper::Perf::cpu());
my $x = 0; $x += sqrt($_) for 1 .. 300000;
my @c = Plugins::MallardHelper::Perf::cpu();
ok('then a percentage over the time since', @c == 3 && $c[0] >= 0 && $c[2] > 0);

print "The other plugins\n";
my $p = Plugins::MallardHelper::Perf::plugins([qw(Slim::Plugin::Favorites::Plugin Plugins::Qobuz::Plugin Plugins::MusicArtistInfo::Plugin Plugins::Unknown)]);
ok("Lyrion's own left out; names and versions, sorted", $p && join('; ', @$p) eq 'MusicArtistInfo 1.9; Qobuz 3.6.1; Unknown');

print "A heavy job\n";
Plugins::MallardHelper::Perf::job('Library index build', 2.345, '1200 albums');
ok('nothing written while logging is off', !@lines);
$on = 1;
Plugins::MallardHelper::Perf::job('Library index build', 2.345, '1200 albums');
Plugins::MallardHelper::Perf::job('Label scan', 75.4);
ok('written while on, with how long it took', "@lines" eq '[perf] Library index build took 2.3 s (1200 albums) [perf] Label scan took 75 s');

print "\n$pass/" . ($pass + $fail) . " performance tests passed.\n";
exit($fail ? 1 : 0);
