package Plugins::MallardHelper::Index;

# THE LIBRARY'S INDEX, BUILT INSIDE LYRION (bug-list item 70, Step 3): what the server's buildIndex makes, made here —
# Lyrion's own `albums` rows (sort:album; each album then keeps its offset from build to build, Offsets.pm) with their facts
# (Library.pm), the owner's edits laid over them, merges collapsed (a repair written back to the store), the records
# (Search.pm), the facts stamped (Rows.pm) and the versions grouped (Layers.pm) — from the store's documents, which the
# server mirrors (lib/pluginstore.js). Lyrion has ONE thread: the rows are read a page at a time, each page in a timer
# of its own. Built again when a scan ends, when the album count moves, or when the edits, merges or versions change.
# Rescued covers (ArtStore.pm) are laid on after the edits, as the server's buildIndex does.
# The rows each build read are kept on disk (IndexDisk.pm, item 243): after a restart the first ask is answered from them at
# once, and from them while a new build runs when Lyrion's library moved meanwhile.
# The rows and facts are read by a helper program off Lyrion's thread (IndexJob.pm, IndexHelper.pl: item 241); Lyrion's
# thread lays the store's documents on and swaps the index in. Where the program can't run, they are read here as before.

use strict;
use Plugins::MallardHelper::Nested;
use Plugins::MallardHelper::Perf;
use Plugins::MallardHelper::DiscSets;
use Time::HiRes;
use Slim::Control::Request;
use Slim::Utils::Timers;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::Rows;
use Plugins::MallardHelper::Layers;
use Plugins::MallardHelper::Albums;
use Plugins::MallardHelper::Library;
use Plugins::MallardHelper::Store;
use Plugins::MallardHelper::Offsets;
use Plugins::MallardHelper::IndexDisk;
use Plugins::MallardHelper::IndexJob;

use constant PAGE   => 1000;
use constant TAGS   => 'laySjeEMKgGwW';
use constant CHECK  => 10;   # seconds between looks at whether the library moved

my ($log, $index, $sig, $checkedAt, $building, @waiters) = (undef, undef, '', 0, 0);
my $buildStarted = 0;
my $diskTried = 0;   # the rows kept on disk looked for once, at the first ask (item 243)
my $progress = 0;   # how far the build is, 0..1 (/api/search-status)

my $mustWait = 0;   # a write here changed what it is built from: the next answer waits for the build (they see their change)
# WHICH WRITE A BUILD SAW (item 226): every write here (invalidate, rebuild) is one more; a build answers only those who
# waited for a write it started after, and another build is made at once for the rest — a build already running when the
# write came read Lyrion's rows before it, so its answer would be the old library to the one who just changed it.
my $gen = 0;

sub init {
	$log = shift;
	Plugins::MallardHelper::IndexJob::init($log);
	# a scan done: built AGAIN AT ONCE, in the background (not by the first screen that asks after it)
	Slim::Control::Request::subscribe(sub {
		$checkedAt = 0;
		Slim::Utils::Timers::killTimers(undef, \&_soon);
		Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 2, \&_soon);
	}, [['rescan'], ['done']]);
}
sub _soon { return if Plugins::MallardHelper::Nested::later(\&_soon); ready(sub {}) }

# What the index reflects: Lyrion's last scan, its album count, and the revisions of the documents laid over it.
sub signature {
	my $count = eval { Slim::Control::Request::executeRequest(undef, ['albums', 0, 1])->getResult('count') } // 0;
	my $scan = eval { Slim::Music::Import->lastScanTime } // 0;
	my $revs = Plugins::MallardHelper::Store::revs();
	return join '|', $scan, $count, map { $revs->{$_} // 0 } qw(album-edits album-merges album-versions);
}

sub current { $index }
# The versions grouped again on the index now ([records] its records): a release group found after the build (item 121).
sub regroup {
	my $records = shift;
	return unless $index && $records && $index->{records} == $records;
	my ($versions) = Plugins::MallardHelper::Store::doc('album-versions');
	Plugins::MallardHelper::Layers::applyVersions($index, $versions || {});
	$index->{builtAt} = int(Time::HiRes::time() * 1000);
}
sub building { $building }
sub progress { $progress }
# Something the index is built from was just written here: the next ready() looks at the signature at once.
sub invalidate { $gen++; $checkedAt = 0; $mustWait = 1 }
# Built again, whatever the signature says (the apps' Reindex).
sub rebuild { $gen++; $sig = ''; $checkedAt = 0; $mustWait = 1; ready(sub {}) }

# [cb] called with the index once it is current (at once when it is).
sub ready {
	my $cb = shift;
	_fromDisk() if !$index && !$diskTried++;
	# never the old one while a build a write asked for runs (rebuild: its ready() just looked, so CHECK alone would pass)
	if ($index && !($building && $mustWait) && time() - $checkedAt < CHECK) { return $cb->($index) }
	my $now = signature();
	$checkedAt = time();
	return $cb->($index) if $index && $now eq $sig;
	# Lyrion's library changed under it (a scan, an online import): answered from the index there is while the new one is
	# built (the owner's sluggish screens, 1 Dec: a whole build waited by whichever screen asked first); a change written
	# here waits, so whoever made it sees it.
	if ($index && !$mustWait) { build($now) unless $building; return $cb->($index) }
	push @waiters, [$cb, $gen];
	build($now) unless $building;
}

# What Lyrion's library was ([sig] a signature): its last scan and album count, what the rows kept on disk depend on.
sub _lyrion { join '|', (split /\|/, shift // '', -1)[0, 1] }

# After a restart (item 243): the index made at once from the rows the last build read, the store's documents laid on as
# usual. Lyrion's library unchanged since: it is the current index. Changed: it answers while a build reads the new rows.
sub _fromDisk {
	my ($rows, $facts, $lyrion) = Plugins::MallardHelper::IndexDisk::read() or return;
	my $now = signature();
	my $same = _lyrion($now) eq $lyrion;
	$buildStarted = Time::HiRes::time();
	return unless _finish($rows, $facts, $same ? $now : 'disk', $gen, undef, 'disk');
	build($now) unless $same || $building;
}

sub build {
	my $want = shift // signature();
	my $saw = $gen;
	$building = 1;
	$buildStarted = Time::HiRes::time();
	$progress = 0;
	# read by the helper program (item 241): here only its rows laid on; its file is the one kept on disk (item 243)
	return if Plugins::MallardHelper::IndexJob::start(_lyrion($want), sub {
		my ($rows, $facts, $file) = @_;
		return _here($want, $saw) unless $rows;
		Plugins::MallardHelper::IndexDisk::adopt($file) if _finish($rows, $facts, $want, $saw, undef, 'helper');
	}, sub { $progress = shift });
	_here($want, $saw);
}

# The rows read on Lyrion's thread, a page at a time (where the helper program can't run).
sub _here {
	my ($want, $saw) = @_;
	my $count = eval { Slim::Control::Request::executeRequest(undef, ['albums', 0, 1])->getResult('count') } // 0;
	my (@rows, %facts);
	my $start = 0;
	my $step; $step = sub {
		return if Plugins::MallardHelper::Nested::later($step);
		# a row that can't be read ends the build as a failure, never leaves it "building" for good (item 226)
		my $more = eval {
			my $q = eval { Slim::Control::Request::executeRequest(undef, ['albums', $start, PAGE, 'tags:' . TAGS, 'sort:album']) };
			my $loop = ($q && $q->getResult('albums_loop')) || [];
			my $f = eval { Plugins::MallardHelper::Library::facts([ map { $_->{id} } @$loop ]) } || {};
			@facts{ keys %$f } = values %$f;
			push @rows, Plugins::MallardHelper::Rows::albumRecord($loop->[$_], $start + $_) for 0 .. $#$loop;
			$start += @$loop;
			$progress = $count ? ($start < $count ? $start / $count : 1) : 1;
			@$loop && $start < $count ? 1 : 0;
		};
		if ($more) { Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 0.01, $step); return }
		my $err = defined $more ? undef : ($@ || 'unknown');
		undef $step;
		my $kept = $err ? undef : Plugins::MallardHelper::IndexDisk::encode(\@rows, \%facts, _lyrion($want));   # before _finish changes them
		my $built = _finish($err ? undef : \@rows, \%facts, $want, $saw, $err);
		Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 1, sub { Plugins::MallardHelper::IndexDisk::keep($kept) }) if $built && defined $kept;
	};
	$step->();
}

# [how] 'disk': made from the rows kept on disk (item 243) — nothing written back (a merge repair) and nothing started from
# it (covers, labels, release dates): those wait for an index made from Lyrion's rows now. 'helper': the helper program's
# rows (item 241). The index made, or undef.
sub _finish {
	my ($rows, $facts, $want, $saw, $err, $how) = @_;
	my $disk = ($how // '') eq 'disk';
	$saw //= $gen;
	my $built = $err ? undef : eval {
		Plugins::MallardHelper::Offsets::stable($rows);   # each album keeps its offset from build to build (item 233)
		my ($edits) = Plugins::MallardHelper::Store::doc('album-edits');
		my %edits = map { $_->[0] => $_->[1] } @{ ($edits && $edits->{entries}) || [] };
		Plugins::MallardHelper::Albums::applyEdit($_, \%edits) for @$rows;
		for (grep { !$_->{coverId} } @$rows) {   # a cover the plugin found for an album with none (ArtStore.pm)
			my $k = Plugins::MallardHelper::ArtStore::storedFor($_->{origTitle} || $_->{title}, $_->{origArtist} || $_->{subtitle});
			$_->{coverId} = $k if $k;
		}
		my ($merges, $mrev) = Plugins::MallardHelper::Store::doc('album-merges');
		# the disc sets Lyrion shows as one album per disc, joined by themselves (DiscSets.pm, item 79)
		my $stored = ref $merges eq 'HASH' ? ($merges->{entries} || []) : ($merges || []);
		my %taken = map { ($_->{key} => 1) } map { @{ $_->{parts} } } grep { ref $_ eq 'HASH' && ref $_->{parts} eq 'ARRAY' } @$stored;
		my $auto = Plugins::MallardHelper::DiscSets::discSets($rows, \%taken, ref $merges eq 'HASH' && ref $merges->{refused} eq 'ARRAY' ? $merges->{refused} : []);
		my $r = Plugins::MallardHelper::Layers::applyMerges($rows, [ @$stored, @$auto ]);
		# the repair is used at once; it is KEPT only when no server mirrors the store (Store.pm mirrored: it repairs too)
		if (!$disk && @{ $r->[1] } && $merges && Plugins::MallardHelper::Layers::healParts($merges, $r->[1]) && !Plugins::MallardHelper::Store::mirrored()) {
			Plugins::MallardHelper::Store::put('album-merges', $merges, $mrev) or $log && $log->warn('mallard index: a merge repair met a newer copy; next build');
		}
		my $ix = Plugins::MallardHelper::Search::loadRecords(Plugins::MallardHelper::Search::makeIndex(), $r->[0]);
		$ix->{autoMerges} = $auto;
		Plugins::MallardHelper::Rows::stampFacts($ix->{records}, $facts);
		Plugins::MallardHelper::ReleaseDates::stampFromStore($ix->{records}, 1);   # the day each came out (item 85) and its release group (item 121)
		my ($versions) = Plugins::MallardHelper::Store::doc('album-versions');
		Plugins::MallardHelper::Layers::applyVersions($ix, $versions || {});
		$ix;
	};
	Plugins::MallardHelper::Perf::job($disk ? 'Library index from disk' : ($how // '') eq 'helper' ? 'Library index build (helper program)' : 'Library index build', Time::HiRes::time() - $buildStarted, $built ? (0 + @{ $built->{records} }) . ' albums' : 'failed');
	if ($built) { $built->{builtAt} = int(Time::HiRes::time() * 1000); $index = $built; $sig = $want; $log->info('mallard index: ' . (0 + @{ $built->{records} }) . ' albums' . ($disk ? ' (from disk)' : ($how // '') eq 'helper' ? ' (read by the helper program)' : '')) if $log }
	else { $err //= $@; $log->error("mallard index: the build failed: $err") if $log }
	$building = 0;
	$progress = 1;
	$checkedAt = time();
	# those who waited for a write this build started after wait on, for one made now (a failed build answers everyone:
	# never a build after a build that can't succeed)
	my @w = splice @waiters;
	my @later = $built ? grep { $_->[1] > $saw } @w : ();
	my %later = map { ($_ => 1) } @later;
	if ($built && $gen > $saw) { $sig = '' } else { $mustWait = 0 }
	$_->[0]->($index) for grep { !$later{$_} } @w;
	if (@later) { push @waiters, @later; build() unless $building }
	return $built if $disk;
	Plugins::MallardHelper::ArtStore::sweep($index->{records}) if $index && $built;   # covers for albums with none, in the background
	Plugins::MallardHelper::LabelScan::start() if $index && $built;
	Plugins::MallardHelper::ReleaseDates::start($index->{records}) if $index && $built;   # release dates not asked yet (item 85)   # labels for albums with none (only while Labels is on and no server finds them)
	return $built;
}

1;
