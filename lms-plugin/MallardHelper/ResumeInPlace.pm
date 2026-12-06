package Plugins::MallardHelper::ResumeInPlace;

# THIS PHONE RESUMES WHERE IT PAUSED (owner, 6 Dec, item 259: "Playback to the Android app on the FiiO R7 has stopped a few
# times and I don't know why"). Lyrion resumes a paused player whose stream has run ahead — nothing streaming, the next
# track already sent — by RESTARTING the paused track at the paused place (StreamingController's _JumpOrResume: a Resume,
# or a Pause toggle, in PAUSED with streaming IDLE and a resumeTime). A phone's player is always that far ahead: a track it
# plays by its id is let go at once and said delivered (Relay.pm _fromPlugin). So every resume reopened the track — for a
# Qobuz one that failed ("stream failed to open [qobuz://18440954.flac]", 10:36:57) and Lyrion SKIPPED to the next track.
# The phone needs none of it: its player holds the paused track and only has to go on. So for a phone player, alone in its
# group, paused with nothing streaming and its relay holding the paused track for a phone that is listening
# (Phones::resumesInPlace), the controller's resumeTime is dropped just before Lyrion acts: _JumpOrResume then takes
# _Resume, Lyrion sends strm u, the relay tells the phone "resume" and it plays on from where it stopped.
#   init()            wraps StreamingController's resume and pause once (a method call: resolved when called)
#   inPlace($ctrl)    1 when [ctrl]'s resume should be in place (resumeTime then dropped)

use strict;

my $wrapped;

sub init {
	my $log = shift;
	return if $wrapped++;
	my $SC = 'Slim::Player::StreamingController';
	for my $name (qw(resume pause)) {
		my $orig = $SC->can($name) or next;
		no strict 'refs';
		no warnings 'redefine';
		*{"${SC}::$name"} = sub {
			my $ctrl = $_[0];
			if (eval { inPlace($ctrl) }) {
				$ctrl->{resumeTime} = undef;
				$log->info("phone player $ctrl->{masterId}: resumed where it paused (no restart of the track)") if $log;
			}
			goto &$orig;
		};
	}
}

sub inPlace {
	my $ctrl = shift;
	return 0 unless ref $ctrl && $ctrl->isPaused && ($ctrl->{streamingState} // -1) == 0;   # PAUSED, streaming IDLE: Lyrion would restart
	return 0 unless defined $ctrl->{resumeTime};
	my @players = @{ $ctrl->{players} || [] };
	return 0 unless @players == 1;
	my $id = eval { $players[0]->id } // '';
	return 0 unless Plugins::MallardHelper::Phones::isPhonePlayer($id);
	return Plugins::MallardHelper::Phones::resumesInPlace($id) ? 1 : 0;
}

1;
