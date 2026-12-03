#!/usr/bin/perl
# The phone's plays in Lyrion's own play counts (item 149; LyrionPlays.pm): each play the phone made away from home counts
# as Lyrion counts its own players' plays — the track's persistent row, playcount + 1, lastplayed — never while Lyrion
# scans (held, counted when the scan is over); a library file by its id, a Qobuz/TIDAL track by its address.
use strict;
use warnings;
use FindBin;

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my (@timers, $scanning, %tracks, @likes);
BEGIN {
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
package Row { sub new { bless { playcount => $_[1], lastplayed => $_[2], updates => 0 }, $_[0] } sub playcount { $_[0]{playcount} } sub lastplayed { $_[0]{lastplayed} }
	sub set { $_[0]{ $_[1] } = $_[2] } sub update { $_[0]{updates}++ } }
package Track { sub retrievePersistent { $_[0]{row} } }
package Found { sub first { $_[0]{t} } }
package main;
{ no warnings 'once';
	*Slim::Music::Import::stillScanning = sub { $scanning };
	*Slim::Schema::find = sub { $tracks{ $_[2] } };
	*Slim::Schema::search = sub { my $like = $_[2]{url}{like}; push @likes, $like; bless { t => $tracks{$like} }, 'Found' };
	*Slim::Utils::Timers::setTimer = sub { push @timers, { code => $_[2] } };
	*Slim::Utils::Timers::killTimers = sub { my $code = $_[1]; @timers = grep { $_->{code} != $code } @timers };
}
require Plugins::MallardHelper::LyrionPlays;
my $L = 'Plugins::MallardHelper::LyrionPlays';

ok('a Qobuz or TIDAL id: its address in Lyrion\'s tracks', $L->can('urlLike')->('qobuz-123') eq 'qobuz://123.%' && $L->can('urlLike')->('tidal-9') eq 'tidal://9.%');
ok('anything else: none', !defined $L->can('urlLike')->('12') && !defined $L->can('urlLike')->('spotify-1') && !defined $L->can('urlLike')->(undef));

my $file = Row->new(4, 1_700_000_000);
my $stream = Row->new(undef, undef);
%tracks = (11 => bless({ row => $file }, 'Track'), 'qobuz://777.%' => bless({ row => $stream }, 'Track'));
my $ts = 1_800_000_000_000;
$L->can('count')->([ { id => '11', ts => $ts }, { id => 'qobuz-777', ts => $ts + 5000 }, { id => '99', ts => $ts }, { ts => $ts }, 'x' ]);
ok('a library file: playcount + 1, lastplayed the play\'s time', $file->{playcount} == 5 && $file->{lastplayed} == 1_800_000_000 && $file->{updates} == 1);
ok('a Qobuz track Lyrion imported: found by its address, counted from none', $stream->{playcount} == 1 && $stream->{lastplayed} == 1_800_000_005 && "@likes" eq 'qobuz://777.%');
ok('a track Lyrion hasn\'t, a play with no id: passed over', !@timers);

$L->can('count')->([ { id => '11', ts => $ts - 86_400_000 } ]);
ok('an older play: counted, lastplayed not moved back', $file->{playcount} == 6 && $file->{lastplayed} == 1_800_000_000);

$scanning = 1;
$L->can('count')->([ { id => '11', ts => $ts + 60_000 } ]);
ok('while Lyrion scans: held, looked at again later', $file->{playcount} == 6 && @timers == 1);
$scanning = 0;
my @t = @timers; @timers = (); $_->{code}->() for @t;
ok('the scan over: counted then, once', $file->{playcount} == 7 && $file->{lastplayed} == 1_800_000_060);
$L->can('count')->([]);
ok('nothing held twice', $file->{playcount} == 7);

print "\n$pass passed, $fail failed\n";
exit($fail ? 1 : 0);
