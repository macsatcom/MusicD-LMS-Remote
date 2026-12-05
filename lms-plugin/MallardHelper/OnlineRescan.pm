package Plugins::MallardHelper::OnlineRescan;

# LYRION'S ONLINE LIBRARY KEPT UP BY THE PLUGIN (owner, 3 Dec, bug-list item 147: "feed back to LMS to rescan the library
# (6, 3, 1 a day)"; chosen: a minute after a change made in Mallard, and 3 times a day). Lyrion imports the albums
# favourited in Qobuz or TIDAL into its own library with `rescan onlinelibrary`, which its OnlineLibrary plugin runs
# itself only when its hourly check says so — so an album added from Mallard could wait an hour to reach the library,
# and wasn't there when its name was tapped. The plugin runs Lyrion's own command:
#   changed()        a favourite was added or removed through Mallard: the rescan a minute later (several changes, one)
#   the schedule     settings.onlineRescans times a day (0 off, 1, 3, 6; 3 when unset), the last run kept in the
#                    plugin's prefs (onlineRescanAt), looked at every 10 minutes
#   a change made in Qobuz's or TIDAL's own app (item 188): every 10 minutes, and when a Qobuz or TIDAL page is opened in
#                    Mallard (looked(), at most every 2 minutes), each plugin's own onlineLibraryNeedsUpdate is asked —
#                    the one cheap question Lyrion's own poll asks only hourly — and the import runs when one says yes
#                    (at most every 20 minutes, so an import that fails can't loop). Off (0) checks nothing.
# Never while Lyrion scans (asked again 5 minutes later), and only while Lyrion's Online Music Library is on with Qobuz
# or TIDAL switched on in it. Everything stays in Lyrion: without Mallard its library is as complete.
#   perDay($settings)               the schedule's runs a day
#   due($now, $last, $perDay)       whether a scheduled run is due (a first look only starts the clock)

use strict;
use Plugins::MallardHelper::Nested;
use Time::HiRes ();

use constant AFTER => 60;          # a change, then the rescan this many seconds later
use constant LOOK => 600;          # the schedule looked at this often
use constant BUSY => 300;          # Lyrion scanning: asked again this much later
use constant DEFAULT => 3;
use constant GAP => 1200;          # a change seen in Qobuz or TIDAL: imported at most this often
use constant PEEK => 120;          # a Qobuz or TIDAL page opened: asked at most this often
use constant WAIT => 20;           # a plugin that doesn't answer: given up after this long
our @CHOICES = (0, 1, 3, 6);

my $log;
my $checking = 0;
our ($checkedAt, $foundAt) = (0, 0);   # when last asked, when a change was last imported (the test resets them)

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
sub _retry { my (undef, $why) = @_; return if Plugins::MallardHelper::Nested::later(\&_retry, 0, $why); run($why) }

# The plugins Lyrion imports from, switched on in its Online Music Library: found as Lyrion's poll finds them (an enabled
# plugin with onlineLibraryNeedsUpdate, its install.xml's onlineLibrary, the pref enable_<name> exactly 1).
sub _importers {
	my $ol = eval { Slim::Utils::Prefs::preferences('plugin.onlinelibrary') } or return ();
	my @mods;
	for my $m (eval { Slim::Utils::PluginManager->enabledPlugins() }) {
		next unless defined $m && $m =~ /^Plugins::/ && $m->can('onlineLibraryNeedsUpdate');
		my $data = eval { Slim::Utils::PluginManager->dataForPlugin($m) };
		next unless ref $data eq 'HASH' && $data->{onlineLibrary} && $data->{name};
		push @mods, $m if (($ol->get('enable_' . $data->{name}) // 0) . '') eq '1';
	}
	return @mods;
}

# [cb]->(1) when a plugin says its favourites changed since Lyrion last imported them, else (0): each plugin's own check,
# one after another, each answered once, all given up after WAIT seconds. A plugin with no account answers -1: "no" here —
# Lyrion's poll switches the service off for good on it; Mallard never touches that pref.
my $late;
sub check {
	my $cb = shift || sub {};
	return $cb->(0) if $checking || !usable();
	my @left = _importers() or return $cb->(0);
	($checking, $checkedAt) = (1, time());
	my ($said, $over, $next) = (0, 0);
	my $finish = sub {
		return if $over++;
		$checking = 0; undef $next;
		Slim::Utils::Timers::killTimers(undef, $late) if $late;
		$cb->($said);
	};
	$late = sub { $log->info('online library: a plugin didn\'t say whether its favourites changed') if $log; $finish->() };
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + WAIT, $late);
	$next = sub {
		my $m = shift @left or return $finish->();
		my $once = 0;
		my $answer = sub {
			return if $once++ || $over;
			my $r = shift;
			$said = 1 if $r && "$r" ne '-1';
			$said ? $finish->() : $next->();
		};
		eval { $m->onlineLibraryNeedsUpdate($answer); 1 } or do { $log->warn("online library: $m: $@") if $log; $answer->(0) };
	};
	$next->();
}

# A change in Qobuz's or TIDAL's own app looked for: imported when one says so (never while off, never twice in GAP).
sub _changes {
	return if perDay(_settings()) == 0 || time() - $foundAt < GAP;
	check(sub { return unless shift; $foundAt = time(); run('a change in Qobuz or TIDAL') });
}

# A Qobuz or TIDAL page opened in Mallard (ApiApps): looked for now, unless asked in the last PEEK seconds.
sub looked { _changes() if time() - $checkedAt >= PEEK }

sub changed {
	Slim::Utils::Timers::killTimers(undef, \&_afterChange);
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + AFTER, \&_afterChange);
}
sub _afterChange { return if Plugins::MallardHelper::Nested::later(\&_afterChange); run('a change made in Mallard') }

sub _look {
	return if Plugins::MallardHelper::Nested::later(\&_look);
	Slim::Utils::Timers::killTimers(undef, \&_look);
	my $last = _prefs()->get('onlineRescanAt');
	if (!defined $last || $last !~ /^\d+$/ || $last > time()) { _prefs()->set('onlineRescanAt', time()) }   # the clock starts
	elsif (due(time(), $last, perDay(_settings()))) { run('schedule') }
	else { _changes() }
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + LOOK, \&_look);
}

sub init {
	$log = shift;
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + LOOK, \&_look);
}

1;
