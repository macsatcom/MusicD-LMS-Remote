#!/usr/bin/perl
# A paused phone goes on where it stopped (item 259; ResumeInPlace.pm): Lyrion's resume of a phone player that is paused
# with nothing streaming no longer restarts the track (its resumeTime is dropped, so _JumpOrResume takes _Resume) — only
# for a phone player alone in its group whose relay holds the track; any other player resumes as Lyrion always did.
# Run on a stand-in for Lyrion's StreamingController.
use strict;
use warnings;
use FindBin;

my ($pass, $fail) = (0, 0);
sub ok { my ($label, $cond) = @_; if ($cond) { $pass++; print "  [PASS] $label\n" } else { $fail++; print "  [FAIL] $label\n" } }

BEGIN {
	unshift @INC, sub { my (undef, $f) = @_; return unless $f =~ m{^Plugins/MallardHelper/(.+)$}; open(my $fh, '<', "$FindBin::Bin/../MallardHelper/$1") or return; return $fh };
}

# Lyrion's controller, as far as the wrapper reads it; resume/pause note the resumeTime they were called with.
package Slim::Player::StreamingController {
	our @seen;
	sub isPaused { $_[0]{playingState} == 4 }
	sub resume { push @seen, ['resume', $_[0]{resumeTime}] }
	sub pause { push @seen, ['pause', $_[0]{resumeTime}] }
}
package Player { sub id { $_[0]{id} } }
package Log { our @lines; sub info { push @lines, $_[1] } }
package main;

my %holds;
{ no warnings 'once';   # Phones.pm's two answers, stood in (its isPhonePlayer: a "02:6d:" MAC)
	*Plugins::MallardHelper::Phones::isPhonePlayer = sub { ($_[0] // '') =~ /^02:6d:/i ? 1 : 0 };
	*Plugins::MallardHelper::Phones::resumesInPlace = sub { $holds{ $_[0] } ? 1 : 0 };
}
require Plugins::MallardHelper::ResumeInPlace;
Plugins::MallardHelper::ResumeInPlace::init(bless {}, 'Log');
Plugins::MallardHelper::ResumeInPlace::init(bless {}, 'Log');   # twice: wrapped once

my $PHONE = '02:6d:5d:fd:6b:bd';
sub ctrl {
	my %o = @_;
	return bless { playingState => 4, streamingState => 0, resumeTime => 212.1, masterId => $PHONE,
		players => [ map { bless { id => $_ }, 'Player' } @{ $o{ids} || [$PHONE] } ], %o }, 'Slim::Player::StreamingController';
}
sub last_seen { my $r = $Slim::Player::StreamingController::seen[-1]; return $r ? $r->[1] : 'none' }

$holds{$PHONE} = 1;
ctrl()->resume;
ok('a paused phone player with nothing streaming resumes in place (resumeTime dropped)', !defined last_seen());
ok('…said in the log', grep { /resumed where it paused/ } @Log::lines);
ctrl()->pause;
ok('the Pause toggle in PAUSED resumes in place too', !defined last_seen());
ok('wrapped once: one call each', @Slim::Player::StreamingController::seen == 2);

ctrl(streamingState => 1)->resume;
ok('still streaming: left to Lyrion (it resumes in place itself)', (last_seen() // 0) == 212.1);
ctrl(playingState => 3)->pause;
ok('a playing player\'s pause keeps its resumeTime', (last_seen() // 0) == 212.1);
ctrl(ids => ['d8:9e:f3:87:a0:ad'], masterId => 'd8:9e:f3:87:a0:ad')->resume;
ok('another player restarts as Lyrion always did', (last_seen() // 0) == 212.1);
ctrl(ids => [$PHONE, 'd8:9e:f3:87:a0:ad'])->resume;
ok('a phone in a synced group: left to Lyrion', (last_seen() // 0) == 212.1);
$holds{$PHONE} = 0;
ctrl()->resume;
ok('a relay that no longer holds the track: Lyrion restarts it', (last_seen() // 0) == 212.1);

print "\n$pass/" . ($pass + $fail) . " resume-in-place tests passed.\n";
exit($fail ? 1 : 0);
