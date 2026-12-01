package Plugins::MallardHelper::Store;

# YOUR DATA IN LYRION (owner, bug-list item 70: Step 2 of moving the Mallard server into the plugin): the household's
# own data — favourites, album edits, merges, versions, Dynamic Playlists, Home, settings, Smart Picks… — kept by the
# plugin in its own database, so it lives with Lyrion and no longer only in the server's container. Each is a DOCUMENT
# (the server's JSON file, as it is) under its name, with a revision: a write names the revision it was read at, and one
# made over a newer copy is REFUSED (`conflict`) — the writer reads again; nothing is ever silently overwritten.
#
#   mallard store list                                   -> count, docs_loop [{ name, rev, size, at }]
#   mallard store get name:<n>                           -> name, rev, at, value (the JSON text); rev 0, no value: none
#   mallard store set name:<n> rev:<read at> value:<json> -> name, rev (the new one) | error, conflict 1, rev (the current)
#
# The file is <prefs>/plugin/mallard.db — PREFS, not the cache folder: the owner's data must survive a cache clear.
# SQLite through DBI, which Lyrion itself ships on every platform it runs on. A value is checked to be JSON and is at
# most MAX bytes. Secrets (API keys, passwords, Tailscale's state) are never sent here: the server keeps those.

use strict;

use File::Spec::Functions qw(catdir catfile);
use JSON::XS::VersionOneAndTwo;
use Slim::Control::Request;
use Slim::Utils::Log;
use Slim::Utils::Prefs;

use constant MAX  => 16 * 1024 * 1024;
use constant NAME => qr/^[a-z0-9][a-z0-9._-]{0,63}$/;

my ($log, $dbh);

sub init {
	$log = shift;
	#                                                               needsClient isQuery hasTags function
	Slim::Control::Request::addDispatch(['mallard', 'store', 'list'], [0, 1, 1, \&_list]);
	Slim::Control::Request::addDispatch(['mallard', 'store', 'get'],  [0, 1, 1, \&_get]);
	Slim::Control::Request::addDispatch(['mallard', 'store', 'set'],  [0, 0, 1, \&_set]);
}

# The database, opened (and made) on first use; undef when it can't be — every command then says so, never "empty".
sub db {
	return $dbh if $dbh;
	my $dir = catdir(Slim::Utils::Prefs::dir(), 'plugin');
	mkdir $dir unless -d $dir;
	my $file = catfile($dir, 'mallard.db');
	$dbh = eval {
		require DBI;
		my $h = DBI->connect("dbi:SQLite:dbname=$file", '', '', { RaiseError => 1, PrintError => 0, AutoCommit => 1, sqlite_unicode => 1 });
		$h->do('CREATE TABLE IF NOT EXISTS docs (name TEXT PRIMARY KEY, rev INTEGER NOT NULL, value TEXT NOT NULL, at INTEGER NOT NULL)');
		$h;
	};
	$log->error("mallard store: can't open $file: $@") if !$dbh && $log;
	return $dbh;
}

sub _fail { my ($request, $why) = @_; $request->addResult('error', $why); $request->setStatusDone(); }

sub _list {
	my $request = shift;
	my $db = db() or return _fail($request, "the plugin's database can't be opened");
	my $rows = eval { $db->selectall_arrayref('SELECT name, rev, LENGTH(value), at FROM docs ORDER BY name') } or return _fail($request, "the plugin's database can't be read");
	$request->addResult('count', scalar @$rows);
	my $i = 0;
	for my $r (@$rows) {
		$request->addResultLoop('docs_loop', $i, 'name', $r->[0]);
		$request->addResultLoop('docs_loop', $i, 'rev',  $r->[1]);
		$request->addResultLoop('docs_loop', $i, 'size', $r->[2]);
		$request->addResultLoop('docs_loop', $i, 'at',   $r->[3]);
		$i++;
	}
	$request->setStatusDone();
}

sub _get {
	my $request = shift;
	my $name = $request->getParam('name') // '';
	return _fail($request, 'name: a-z, 0-9, . _ - (64 at most)') unless $name =~ NAME;
	my $db = db() or return _fail($request, "the plugin's database can't be opened");
	my $r = eval { $db->selectrow_arrayref('SELECT rev, value, at FROM docs WHERE name = ?', undef, $name) };
	return _fail($request, "the plugin's database can't be read") if $@;
	$request->addResult('name', $name);
	$request->addResult('rev', $r ? $r->[0] : 0);
	if ($r) { $request->addResult('value', $r->[1]); $request->addResult('at', $r->[2]); }
	$request->setStatusDone();
}

sub _set {
	my $request = shift;
	my $name  = $request->getParam('name') // '';
	my $rev   = $request->getParam('rev');
	my $value = $request->getParam('value');
	return _fail($request, 'name: a-z, 0-9, . _ - (64 at most)') unless $name =~ NAME;
	return _fail($request, 'rev: the revision it was read at (0 for a new one)') unless defined $rev && $rev =~ /^\d+$/;
	return _fail($request, 'value: required') unless defined $value;
	return _fail($request, 'value: ' . MAX . ' bytes at most') if length($value) > MAX;
	return _fail($request, 'value: not JSON') unless eval { from_json($value); 1 };   # a check only: the text is kept as it came
	my $db = db() or return _fail($request, "the plugin's database can't be opened");
	my $now = time();
	# one statement: written only over the revision it was read at, so two writers can't both win
	my $n = eval {
		$rev == 0
			? $db->do('INSERT OR IGNORE INTO docs (name, rev, value, at) VALUES (?, 1, ?, ?)', undef, $name, $value, $now)
			: $db->do('UPDATE docs SET rev = rev + 1, value = ?, at = ? WHERE name = ? AND rev = ?', undef, $value, $now, $name, $rev);
	};
	return _fail($request, "the plugin's database can't be written") if $@;
	my $cur = eval { $db->selectrow_arrayref('SELECT rev FROM docs WHERE name = ?', undef, $name) };
	$request->addResult('name', $name);
	$request->addResult('rev', $cur ? $cur->[0] : 0);
	if (!$n || $n eq '0E0') {
		$request->addResult('error', 'a newer copy is there: read it again');
		$request->addResult('conflict', 1);
	}
	$request->setStatusDone();
}

1;
