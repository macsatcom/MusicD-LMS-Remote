#!/usr/bin/perl
# Random album radio queues ONE album per player at a time (item 225; Radio.pm runFor): while the library index is
# still being built, every look of the 3 s tick used to wait for it again, and when it came each of them queued an album.
use strict;
use warnings;
use FindBin;

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

my (@waiting, @played, %status);
BEGIN {
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}
{ no warnings 'once';
	*Slim::Player::Client::getClient = sub { $status{ $_[0] } ? bless({ id => $_[0] }, 'Client') : undef };
	*Plugins::MallardHelper::ApiZones::statusOf = sub { $status{ $_[0]{id} } };
	*Plugins::MallardHelper::ApiPlayers::pref = sub { undef };
	*Plugins::MallardHelper::Index::ready = sub { push @waiting, $_[0] };   # the index is being built: answered later
	*Plugins::MallardHelper::Album::playRecord = sub { push @played, [ $_[0]{id}, $_[1]{title}, $_[2] ] };
}
require Plugins::MallardHelper::Radio;
my $runFor = \&Plugins::MallardHelper::Radio::runFor;
my $ix = { records => [ { title => 'A' } ] };
sub answer { my @w = splice(@waiting); $_->($ix) for @w }

# the last track playing: radio queues the next album
%status = (p1 => { mode => 'play', total => 3, index => 2 }, p2 => { mode => 'play', total => 1, index => 0 });
$runFor->('p1', 0) for 1 .. 5;    # five looks while the index builds
ok('five looks while the index is built: one wait for it', 0 + @waiting == 1);
$runFor->('p2', 0);
ok('another player waits on its own', 0 + @waiting == 2);
answer();
ok('the index ready: one album for each player, never five', 0 + @played == 2 && (grep { $_->[0] eq 'p1' } @played) == 1);
ok('…queued, not played over what plays', !grep { $_->[2] ne 'queue' } @played);

# an index with nothing in it lets the next look ask again
@played = ();
my $empty = { records => [] };
$status{p3} = { mode => 'play', total => 2, index => 1 };
$runFor->('p3', 0);
my @w = splice(@waiting); $_->($empty) for @w;
$runFor->('p3', 0);
ok('an empty index answered: the next look waits again', 0 + @waiting == 1);
answer();
ok('…and queues its album', 0 + @played == 1);

print "\n$pass/" . ($pass + $fail) . " radio tests passed.\n";
exit($fail ? 1 : 0);
