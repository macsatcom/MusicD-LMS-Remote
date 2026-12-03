package Plugins::MallardHelper::Later;

# LISTEN LATER, BUILT IN (owner, 3 Dec, item 130: "add this plugin to my plugin and make it work"). SimonArnold002's
# Listen Later (MIT; its licence is ListenLater/LICENSE) is carried in ListenLater/, its packages renamed under this
# plugin's and nothing else changed but what MALLARD comments mark. It keeps Listen Later's own commands (listenlater …),
# its menu, its settings (plugin.listenlater) and its database (<cachedir>/listenlater.db) — so a list saved with the
# original carries straight over, and the apps' Listen Later screens, which read those, work as they did.
#
# It runs only while the original plugin is NOT running: the two would register the same commands over one database.
# With the original installed this stays off and says so in the log; remove it in Lyrion and restart.
# What the copy adds: covers and album ids for the rows saved without them (LaterCovers.pm).

use strict;
use Slim::Utils::PluginManager;

use constant ORIGINAL => 'Plugins::ListenLater::Plugin';
use constant CLASS    => 'Plugins::MallardHelper::ListenLater::Plugin';

my ($log, $on);

# Is the built-in Listen Later running?
sub on { $on ? 1 : 0 }

sub init {
	$log = shift;
	if (Slim::Utils::PluginManager->isEnabled(ORIGINAL)) {
		$log->warn('Listen Later: the Listen Later plugin is installed, so the Mallard Plugin\'s own copy stays off — remove that plugin and restart Lyrion to use it');
		return;
	}
	my $ok = eval { require Plugins::MallardHelper::ListenLater::Plugin; CLASS->initPlugin; 1 };
	return $log->error("Listen Later could not start: $@") unless $ok;
	$on = 1;
	require Plugins::MallardHelper::LaterCovers;
	Plugins::MallardHelper::LaterCovers::init($log);
}

sub postinit {
	return unless $on;
	eval { CLASS->postinitPlugin; 1 } or $log->error("Listen Later: $@");
}

sub shutdown {
	return unless $on;
	eval { CLASS->shutdownPlugin; 1 } or $log->error("Listen Later: $@");
}

1;
