package Plugins::MallardHelper::Leftovers;

# A STREAMING SERVICE'S ALBUMS LEFT BEHIND (owner, 3 Dec, bug-list item 159: "I have uninstalled the tidal plugin but it
# still shows a number of albums synced. If Mallard detects no tidal plugin it needs to give an option to clear entries").
# Lyrion's Online Music Library imports a service's favourites as tracks addressed by the service (tidal://…, qobuz://…);
# only that service's own importer ever removes them, and with its plugin gone it never runs, so they stay for good
# (no rescan removes them; only Clear library and rescan everything does). Clear takes them out as that importer would:
# Lyrion's own Slim::Utils::Scanner::Local::deleted for each track, which also drops an album left with none.
#   urls($tag)              the url prefixes of a service's tracks (TIDAL's older ones are wimp://)
#   clear($tag, $cb)        refused while the service's plugin is there or Lyrion scans; else every track of it removed,
#                           a few at a time between Lyrion's other work, then the plugin's index rebuilt;
#                           $cb->({ ok, tracks }) or $cb->({ error, why })

use strict;
use Time::HiRes ();
use Plugins::MallardHelper::Services;

use constant BATCH => 25;          # tracks removed a turn
our %PREFIX = (qobuz => ['qobuz:'], tidal => ['tidal:', 'wimp:']);

my $log;
my $running;

sub urls { my $t = shift; $PREFIX{ defined $t ? $t : '' } || [] }

# The SQL that lists a service's tracks: its url prefixes, and nothing else (a local file's url is file://).
sub sql {
	my $p = urls(shift);
	return undef unless @$p;
	return 'SELECT url FROM tracks WHERE ' . join(' OR ', map { "url LIKE '$_%'" } @$p);
}

# Whether Lyrion has the service's plugin: its `<tag> items` command registered (Lyrion's own `can`).
sub _installed {
	my $tag = shift;
	my $r = eval { Slim::Control::Request::executeRequest(undef, ['can', $tag, 'items', '?']) } or return 1;   # can't say: there
	return $r->getResult('_can') ? 1 : 0;
}

sub clear {
	my ($tag, $cb) = @_;
	my $sql = sql($tag) or return $cb->({ error => 'unknown', why => 'That service is not one Mallard knows.' });
	my $name = $Plugins::MallardHelper::Services::SERVICE_LABEL{$tag} || $tag;
	return $cb->({ error => 'installed', why => "The $name plugin is installed: its albums leave the library when they are taken out of your $name favourites." }) if _installed($tag);
	return $cb->({ error => 'scanning', why => 'Lyrion is scanning. Try again when it has finished.' }) if eval { Slim::Music::Import->stillScanning };
	return $cb->({ error => 'busy', why => 'Already clearing.' }) if $running;
	my $urls = eval { Slim::Schema->dbh->selectcol_arrayref($sql) } || [];
	$log->info('clearing ' . (0 + @$urls) . " $tag tracks left in Lyrion's library") if $log;
	$running = 1;
	my $done = 0;
	my $step; $step = sub {
		my @now = splice(@$urls, 0, BATCH);
		for my $url (@now) { eval { Slim::Utils::Scanner::Local::deleted($url) }; $log->warn("couldn't remove $url: $@") if $@ && $log; $done++ }
		if (@$urls) { Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 0.05, $step); return }
		undef $step; $running = 0;
		# Lyrion keeps its album counts until a scan is done (Queries.pm $cache): dropped here too, or the index is built
		# from the old count; answered once the index is the new one, so the screen that asked reads it.
		eval { Slim::Schema->wipeCaches };
		eval { Slim::Control::Queries->wipeCaches };
		eval { Slim::Control::Request::notifyFromArray(undef, ['library', 'changed', 1]) };
		Plugins::MallardHelper::Index::rebuild();
		Plugins::MallardHelper::Index::ready(sub { $cb->({ ok => \1, tracks => 0 + $done }) });
	};
	$step->();
}

sub init { $log = shift }

1;
