package Plugins::MallardHelper::OnlineRescan;

# LYRION'S ONLINE LIBRARY KEPT UP BY THE PLUGIN (owner, 3 Dec, bug-list item 147: "feed back to LMS to rescan the library
# (6, 3, 1 a day)"; chosen: a minute after a change made in Mallard, and 3 times a day). Lyrion imports the albums
# favourited in Qobuz or TIDAL into its own library with `rescan onlinelibrary`, which its OnlineLibrary plugin runs
# itself only when its hourly check says so — so an album added from Mallard could wait an hour to reach the library,
# and wasn't there when its name was tapped. The plugin runs Lyrion's own command:
#   changed()        a favourite was added or removed through Mallard: the rescan a minute later (several changes, one)
#   the schedule     settings.onlineRescans times a day (0 off, 1, 3, 6; 3 when unset), the last run kept in the
#                    plugin's prefs (onlineRescanAt), looked at every 10 minutes
# Never while Lyrion scans (asked again 5 minutes later), and only while Lyrion's Online Music Library is on with Qobuz
# or TIDAL switched on in it. Everything stays in Lyrion: without Mallard its library is as complete.
#   perDay($settings)               the schedule's runs a day
#   due($now, $last, $perDay)       whether a scheduled run is due (a first look only starts the clock)

use strict;
use Time::HiRes ();

use constant AFTER => 60;          # a change, then the rescan this many seconds later
use constant LOOK => 600;          # the schedule looked at this often
use constant BUSY => 300;          # Lyrion scanning: asked again this much later
use constant DEFAULT => 3;
our @CHOICES = (0, 1, 3, 6);

my $log;

sub perDay {
	my $s = shift;
	my $v = ref $s eq 'HASH' ? $s->{onlineRescans} : undef;
	return DEFAULT unless defined $v && !ref $v && "$v" =~ /^\d+$/;
	return (grep { $_ == $v } @CHOICES) ? 0 + $v : DEFAULT;
}

sub due {
	my ($now, $last, $n) = @_;
	return 0 unless $n && $n > 0 && defined $last && $last > 0;
	return $now - $last >= 86400 / $n ? 1 : 0;
}

# ---- Lyrion ------------------------------------------------------------------------------------------------------------
sub _prefs { Slim::Utils::Prefs::preferences('plugin.mallardhelper') }

# Lyrion's Online Music Library on, with Qobuz or TIDAL switched on in it.
sub usable {
	my $state = eval { Slim::Utils::Prefs::preferences('plugin.state')->get('OnlineLibrary') } // '';
	return 0 unless $state eq 'enabled';
	my $ol = eval { Slim::Utils::Prefs::preferences('plugin.onlinelibrary') } or return 0;
	return (grep { ($ol->get($_) // 0) } qw(enable_PLUGIN_QOBUZ enable_PLUGIN_TIDAL)) ? 1 : 0;
}

sub _settings { my ($d) = Plugins::MallardHelper::Store::doc('settings'); ref $d eq 'HASH' ? $d : {} }

# Lyrion's `rescan onlinelibrary`, now: 1 when asked, 0 when it couldn't be (scanning: tried again later; not usable).
sub run {
	my $why = shift // 'schedule';
	return 0 unless usable();
	if (eval { Slim::Music::Import->stillScanning }) {
		Slim::Utils::Timers::killTimers(undef, \&_retry);
		Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + BUSY, \&_retry, $why);
		return 0;
	}
	$log->info("asking Lyrion to import the online library ($why)") if $log;
	eval { Slim::Control::Request::executeRequest(undef, ['rescan', 'onlinelibrary']) };
	_prefs()->set('onlineRescanAt', time());
	return 1;
}
sub _retry { my (undef, $why) = @_; run($why) }

sub changed {
	Slim::Utils::Timers::killTimers(undef, \&_afterChange);
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + AFTER, \&_afterChange);
}
sub _afterChange { run('a change made in Mallard') }

sub _look {
	Slim::Utils::Timers::killTimers(undef, \&_look);
	my $last = _prefs()->get('onlineRescanAt');
	if (!defined $last || $last !~ /^\d+$/ || $last > time()) { _prefs()->set('onlineRescanAt', time()) }   # the clock starts
	elsif (due(time(), $last, perDay(_settings()))) { run('schedule') }
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + LOOK, \&_look);
}

sub init {
	$log = shift;
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + LOOK, \&_look);
}

1;
