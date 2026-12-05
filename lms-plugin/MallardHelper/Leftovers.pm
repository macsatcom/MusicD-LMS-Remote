package Plugins::MallardHelper::Leftovers;

# A STREAMING SERVICE'S ALBUMS LEFT BEHIND (owner, 3 Dec, bug-list item 159: "I have uninstalled the tidal plugin but it
# still shows a number of albums synced. If Mallard detects no tidal plugin it needs to give an option to clear entries").
# Lyrion's Online Music Library imports a service's favourites as tracks addressed by the service (tidal://…, qobuz://…);
# only that service's own importer ever removes them, and with its plugin gone it never runs, so they stay for good
# (no rescan removes them; only Clear library and rescan everything does). Clear takes them out as that importer would:
# Lyrion's own Slim::Utils::Scanner::Local::deleted for each track — then the service's ALBUMS and ARTISTS through
# Lyrion's own Album->rescan / Contributor->rescan, which remove each one left with no track (owner, 5 Dec, item 210:
# "Clear doesn't work"). deleted() rescans a track's album only for a track it still knows as audio; with the service's
# plugin gone its tracks may not be (the other branch deletes just the row), and the first Clear left 28 TIDAL albums
# with no tracks that no later Clear could reach, since it started from the tracks.
#   urls($tag)              the url prefixes of a service's tracks (TIDAL's older ones are wimp://)
#   clear($tag, $cb)        refused while the service's plugin is there or Lyrion scans; else every track of it removed,
#                           a few at a time between Lyrion's other work, then its albums and artists left with none,
#                           then the plugin's index rebuilt; $cb->({ ok, tracks, albums }) or $cb->({ error, why })

use strict;
use Plugins::MallardHelper::Nested;
use Time::HiRes ();
use Plugins::MallardHelper::Services;

use constant BATCH => 25;          # tracks removed a turn
our %PREFIX = (qobuz => ['qobuz:'], tidal => ['tidal:', 'wimp:']);

my $log;
my $running;

sub urls { my $t = shift; $PREFIX{ defined $t ? $t : '' } || [] }

# The SQL that lists a service's tracks: its url prefixes, or its extid's as Lyrion's own importer counts them
# (OnlineLibraryBase getLibraryStats), and nothing else (a local file's url is file://, and it has no extid).
sub sql {
	my $p = urls(shift);
	return undef unless @$p;
	return 'SELECT url FROM tracks WHERE ' . join(' OR ', (map { "url LIKE '$_%'" } @$p), (map { "extid LIKE '$_%'" } @$p));
}

# The SQL that lists a service's albums or artists ([table] albums | contributors) by their extid (tidal:album:…).
sub idsSql {
	my ($tag, $table) = @_;
	my $p = urls($tag);
	return undef unless @$p && ($table eq 'albums' || $table eq 'contributors');
	return "SELECT id FROM $table WHERE " . join(' OR ', map { "extid LIKE '$_%'" } @$p);
}

sub _ids { my ($tag, $table) = @_; eval { Slim::Schema->dbh->selectcol_arrayref(idsSql($tag, $table)) } || [] }
sub _say { my $m = shift; eval { Plugins::MallardHelper::ApiDiagnostics::line('info', 'leftovers', $m) }; $log->info($m) if $log }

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
	my $albumsBefore = _ids($tag, 'albums');
	_say('clearing ' . (0 + @$urls) . " $tag tracks and " . (0 + @$albumsBefore) . " $tag albums left in Lyrion's library");
	$running = 1;
	my $done = 0;
	my $step; $step = sub {
		return if Plugins::MallardHelper::Nested::later($step);
		my @now = splice(@$urls, 0, BATCH);
		for my $url (@now) { eval { Slim::Utils::Scanner::Local::deleted($url) }; $log->warn("couldn't remove $url: $@") if $@ && $log; $done++ }
		if (@$urls) { Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 0.05, $step); return }
		undef $step; $running = 0;
		# its albums and artists left with no track (whichever way deleted() went), by Lyrion's own rescans
		my $albums = _ids($tag, 'albums');
		eval { Slim::Schema::Album->rescan(@$albums) } if @$albums;
		my $artists = _ids($tag, 'contributors');
		eval { Slim::Schema::Contributor->rescan($artists) } if @$artists;
		my $left = 0 + @{ _ids($tag, 'albums') };
		my $gone = @$albumsBefore - $left;
		_say("cleared $done $tag tracks and $gone albums" . ($left ? "; $left albums still have tracks" : ''));
		# Lyrion keeps its album counts until a scan is done (Queries.pm $cache): dropped here too, or the index is built
		# from the old count; answered once the index is the new one, so the screen that asked reads it.
		eval { Slim::Schema->wipeCaches };
		eval { Slim::Control::Queries->wipeCaches };
		eval { Slim::Control::Request::notifyFromArray(undef, ['library', 'changed', 1]) };
		Plugins::MallardHelper::Index::rebuild();
		Plugins::MallardHelper::Index::ready(sub { $cb->({ ok => \1, tracks => 0 + $done, albums => 0 + $gone }) });
	};
	$step->();
}

sub init { $log = shift }

1;
