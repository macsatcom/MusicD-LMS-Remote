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
use JSON::XS;
use Slim::Control::Request;
use Slim::Utils::Log;
use Slim::Utils::Prefs;

use constant MAX  => 16 * 1024 * 1024;
use constant NAME => qr/^[a-z0-9][a-z0-9._-]{0,63}$/;

my ($log, $dbh);
my %view;   # name → [rev, decoded]: view()'s shared copies, dropped on every write here
my $listedAt = 0;   # when a server's mirror (lib/pluginstore.js, every 15 s) last asked for the list

# JSON as CHARACTERS, both ways: Lyrion's JSON-RPC hands a command its params decoded, and SQLite (sqlite_unicode) gives
# text back decoded. from_json/to_json are UTF-8 BYTE coders, which refused every document with a letter outside ASCII
# (an album by Björk) and would have double-encoded what they wrote.
my $JSON = JSON::XS->new->allow_nonref;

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
	$listedAt = time();
	my $db = db() or return _fail($request, "the plugin's database can't be opened");
	my $rows = eval { $db->selectall_arrayref('SELECT name, rev, LENGTH(value), at FROM docs ORDER BY name') } or return _fail($request, "the plugin's database can't be read");
	$request->addResult('count', 0 + @$rows);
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
	return _fail($request, 'value: not JSON') unless eval { $JSON->decode($value); 1 };   # a check only: the text is kept as it came
	delete $view{$name};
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


# ---- for the plugin's own code (Index.pm, Api.pm) ---------------------------------------------------------------------
# Document [name] decoded, and its revision; (undef, 0) when there is none or it can't be read.
sub doc {
	my $name = shift;
	my $db = db() or return (undef, 0);
	my $r = eval { $db->selectrow_arrayref('SELECT rev, value FROM docs WHERE name = ?', undef, $name) } or return (undef, 0);
	my $v = eval { $JSON->decode($r->[1]) };
	return ($v, $r->[0]);
}

# Document [name] for READING ONLY, decoded once and shared (value, revision): the plugin's own readers on every request
# (settings, plays, favourites, the labels' documents) were decoding it each time, on Lyrion's one thread — the Library's
# label facet three documents per album. Dropped on every write here (put, _set: every write goes through them). NEVER
# change what it returns: read a private copy with doc() to change and put.
sub view {
	my $name = shift;
	my $c = $view{$name};
	return ($c->[1], $c->[0]) if $c;
	my ($v, $rev) = doc($name);
	$view{$name} = [$rev, $v];
	return ($v, $rev);
}

# Every document's revision, { name => rev } (what a change to any of them is seen by).
sub revs {
	my $db = db() or return {};
	my $rows = eval { $db->selectall_arrayref('SELECT name, rev FROM docs') } || [];
	return { map { $_->[0] => $_->[1] } @$rows };
}

# Document [name] written over revision [rev] (0: new); the new revision, or undef when a newer copy is there.
sub put {
	my ($name, $value, $rev) = @_;
	delete $view{$name};
	my $db = db() or return undef;
	my $text = $JSON->encode($value);
	my $n = eval {
		$rev ? $db->do('UPDATE docs SET rev = rev + 1, value = ?, at = ? WHERE name = ? AND rev = ?', undef, $text, time(), $name, $rev)
			: $db->do('INSERT OR IGNORE INTO docs (name, rev, value, at) VALUES (?, 1, ?, ?)', undef, $name, $text, time());
	};
	return undef if !$n || $n eq '0E0';
	return ($rev || 0) + 1;
}

# A Mallard server is mirroring the documents (it asked for the list within a minute). While one is, the plugin WRITES
# NOTHING the server keeps too: a write here is "changed in Lyrion" to the server, which takes Lyrion's copy and restarts.
# What the plugin would write (a merge's rescan repair) the server makes itself, and pushes.
sub mirrored { time() - $listedAt < 60 }

1;
