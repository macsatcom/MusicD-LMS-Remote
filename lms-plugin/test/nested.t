#!/usr/bin/perl
# Our timers wait out Lyrion's own work (bug-list item 224): Nested.pm's later() on its own, then every timer of ours
# that does work, each of which must open with it.
use strict;
use warnings;
use FindBin;
use lib "$FindBin::Bin/../..";
use Test::More;

my @timers;
my @killed;
{
	no strict 'refs';
	*{'Slim::Utils::Timers::setTimer'} = sub { my (undef, $at, $code, @args) = @_; push @timers, [$at, $code, @args] };
	*{'Slim::Utils::Timers::killTimers'} = sub { my (undef, $code) = @_; push @killed, $code; @timers = grep { $_->[1] != $code } @timers };
}
require Time::HiRes;
require 'lms-plugin/MallardHelper/Nested.pm';

# Lyrion's own: a NAMED sub, as main.pm's (a glob-assigned anonymous one is "__ANON__" to caller)
sub main::idleStreams { $_[0]->() }

my $code = sub { 1 };
is(Plugins::MallardHelper::Nested::nested(), 0, 'outside Lyrion\'s work: not nested');
is(Plugins::MallardHelper::Nested::later($code), 0, 'outside: later() does nothing');
is(0 + @timers, 0, 'outside: no timer');

my ($was, $put) = (undef, undef);
main::idleStreams(sub { $was = Plugins::MallardHelper::Nested::nested(); $put = Plugins::MallardHelper::Nested::later($code, 2, 'why') });
is($was, 1, 'inside idleStreams: nested');
is($put, 1, 'inside: later() puts it off');
is(0 + @timers, 1, 'one timer');
ok($timers[0][1] == $code, 'for the same code');
is_deeply([ @{ $timers[0] }[2 .. $#{ $timers[0] }] ], ['why'], 'with its arguments');
my $in = $timers[0][0] - Time::HiRes::time();
ok($in > 1.5 && $in <= 2, 'in the seconds asked');
main::idleStreams(sub { deeper() });
sub deeper { Plugins::MallardHelper::Nested::later($code) }
is(0 + @timers, 1, 'put off again: still one timer (the old one killed)');
$in = $timers[0][0] - Time::HiRes::time();
ok($in > 0.3 && $in <= 0.5, 'half a second by default, never 0 (which would fire in the same pass)');

# Every timer of ours that does work opens with the guard. [file, the sub's name or the closure's variable]
my @guarded = (
	['Plays.pm', '_tick'], ['Radio.pm', '_tick'], ['Index.pm', '_soon'], ['Index.pm', '$step'],
	['LyrionPlays.pm', '_flush'], ['LabelScan.pm', '_hourly'], ['SmartBuild.pm', '_tick'], ['ReleaseDates.pm', '$next'],
	['OnlineRescan.pm', '_look'], ['OnlineRescan.pm', '_retry'], ['OnlineRescan.pm', '_afterChange'],
	['LaterCovers.pm', '_pass'], ['LaterCovers.pm', '$next'], ['Backup.pm', '_tick'], ['Leftovers.pm', '$step'],
	['FileTags.pm', 'look'], ['FileTags.pm', '$step'], ['Phones.pm', '_sweep'],
	['LyrionViews.pm', '_step'], ['LyrionViews.pm', '_look'], ['IndexJob.pm', '$look'],
);
my $dir = "$FindBin::Bin/../MallardHelper";
for my $g (@guarded) {
	my ($file, $name) = @$g;
	open(my $fh, '<', "$dir/$file") or die "$file: $!";
	my $src = do { local $/; <$fh> };
	my $open = $name =~ /^\$(\w+)/ ? qr/my \$$1; \$$1 = sub \{\s*/ : qr/\nsub \Q$name\E \{\s*(?:my \([^)]*\) = \@_; )?/;
	my $ref = $name =~ /^\$/ ? quotemeta($name) : "\\\\&\Q$name\E";
	# the guard among its first three lines (a killTimers or a "not working" return may come first)
	like($src, qr/$open(?:[^\n]*\n\s*){0,2}return if Plugins::MallardHelper::Nested::later\($ref[,)]/, "$file $name opens with Nested::later");
	like($src, qr/\nuse Plugins::MallardHelper::Nested;\n|require Plugins::MallardHelper::Nested/, "$file loads Nested") if $name !~ /^\$/;
}

done_testing();
